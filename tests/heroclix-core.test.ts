import test from 'node:test';
import assert from 'node:assert/strict';
import { getPacPower, PAC_BY_ID, PAC_POWERS } from '../src/data/pac-powers';
import { RULES_VERSION, RULE_SECTIONS } from '../src/data/rules-data';
import {
  applyClearingPhase,
  applyDamageWithStopRule,
  calculateDamageAfterReducers,
  calculateDefenderEffectiveDefense,
  calculateThemeTeam,
  describeClickPowersSummary,
  detectTextRollHint,
  expireEffectsForPlayerTurn,
  flipCoin,
  getAvailableUnitActions,
  getEffectiveCombatStats,
  getMaxClickNumber,
  getPreviousValidClick,
  isUnitFirstTurnImmune,
  POINT_LIMIT_OPTIONS,
  rollMultiDice,
} from '../src/lib/match-rules';
import { detectSpecialMechanics } from '../src/lib/special-mechanics';
import {
  getActiveEquipmentBonuses,
  parseEquipmentFromCustomText,
  parseEquipmentFromUnit,
} from '../src/lib/equipment-effects';
import {
  canUnitPickUpMapObject,
  createDefaultMatchMapObjects,
  shouldAutoDropHeldObjectOnClick,
  unitHasSuperStrength,
} from '../src/lib/map-objects';
import {
  getBreakAwaySizeBonus,
  getSizeCombatNote,
  getUnitSizeProfile,
} from '../src/lib/size-rules';
import { normalizeHcListItem } from '../src/lib/hcunits-normalize';
import { SEED_UNITS } from '../src/data/seed-units';
import { decodeSharedTeam, encodeSharedTeam } from '../src/lib/team-share';
import {
  detectPacTerms,
  getReadableSpanishText,
  translateImprovedCode,
  translateWithGlossary,
} from '../src/lib/translator';
import { MatchUnitState, SavedTeam } from '../src/types/heroclix';

test('PAC_POWERS tiene exactamente 48 poderes (12 por cada slot) y alias energy_shield', () => {
  assert.equal(PAC_POWERS.length, 48);
  for (const slot of ['speed', 'attack', 'defense', 'damage'] as const) {
    const slotPowers = PAC_POWERS.filter((p) => p.slot === slot);
    assert.equal(slotPowers.length, 12, `El slot ${slot} debe tener 12 poderes`);
    const uniqueColors = new Set(slotPowers.map((p) => p.color));
    assert.equal(uniqueColors.size, 12, `El slot ${slot} debe tener 12 colores únicos`);
  }
  assert.equal(PAC_BY_ID.energy_shield?.id, 'energy_shield_deflection');
  assert.equal(getPacPower('speed', 'darkgreen')?.id, 'charge');
  assert.equal(getPacPower('damage', 'black')?.id, 'outwit');
});

test('applyDamageWithStopRule detiene el giro exactamente en un STOP click y detecta KO', () => {
  const dial = [
    { click: 1 },
    { click: 2 },
    { click: 3, is_stop_click: true },
    { click: 4 },
    { click: 5 },
  ];

  // 4 de daño desde clic 1 debe frenarse en clic 3 (STOP)
  const hitStop = applyDamageWithStopRule(dial, 1, 4);
  assert.equal(hitStop.nextClick, 3);
  assert.equal(hitStop.hitStopClick, 3);
  assert.equal(hitStop.isKO, false);

  // Desde el clic 3 (ya parado en STOP), 3 de daño lleva a KO (clic 6)
  const ko = applyDamageWithStopRule(dial, 3, 3);
  assert.equal(ko.nextClick, 6);
  assert.equal(ko.hitStopClick, null);
  assert.equal(ko.isKO, true);
});

test('applyClearingPhase limpia únicamente figuras que descansaron (actedThisTurn = false)', () => {
  const units: MatchUnitState[] = [
    {
      instanceId: '1',
      unitId: 'av60001',
      name: 'Black Panther',
      points: 60,
      startingClick: 1,
      currentClick: 1,
      actionTokens: 2,
      actedThisTurn: false,
      isKO: false,
    },
    {
      instanceId: '2',
      unitId: 'av60006',
      name: 'Captain America',
      points: 75,
      startingClick: 1,
      currentClick: 1,
      actionTokens: 1,
      actedThisTurn: true,
      isKO: false,
    },
  ];

  const { units: after, clearedCount } = applyClearingPhase(units);
  assert.equal(clearedCount, 1);
  assert.equal(after[0].actionTokens, 0);
  assert.equal(after[0].actedThisTurn, false);
  assert.equal(after[1].actionTokens, 1);
  assert.equal(after[1].actedThisTurn, false);
});

test('calculateThemeTeam calcula keywords compartidas, iniciativa y TTPC', () => {
  const theme = calculateThemeTeam(
    [
      { keywords: ['Avengers', 'Wakanda'] },
      { keywords: ['Avengers', 'Soldier'] },
      { keywords: ['Avengers', 'Armor'] },
    ],
    300
  );
  assert.deepEqual(theme.sharedKeywords, ['Avengers']);
  assert.equal(theme.initiativeBonus, 3);
  assert.equal(theme.ttpcUses, 3);

  const mixed = calculateThemeTeam(
    [{ keywords: ['Avengers'] }, { keywords: ['Justice League'] }],
    300
  );
  assert.deepEqual(mixed.sharedKeywords, []);
  assert.equal(mixed.ttpcUses, 0);
});

test('encodeSharedTeam / decodeSharedTeam preserva equipos y rechaza payloads inválidos', () => {
  const team: SavedTeam = {
    id: 't1',
    name: 'Vengadores 300',
    format: 'Modern',
    pointLimit: 300,
    members: [
      {
        instanceId: 'm1',
        unitId: 'av60001',
        unitCode: 'AV60-001',
        name: 'Black Panther',
        expansionCode: 'AV60',
        imageUrl: 'https://example.com/001.png',
        selectedPoints: 60,
        startingClick: 1,
        keywords: ['Avengers'],
        teamAbilities: ['avengers'],
      },
    ],
    createdAt: '2026-12-01T00:00:00Z',
    updatedAt: '2026-12-01T00:00:00Z',
  };

  const encoded = encodeSharedTeam(team);
  const decoded = decodeSharedTeam(encoded);
  assert.ok(decoded);
  assert.equal(decoded.name, 'Vengadores 300');
  assert.equal(decoded.pointLimit, 300);
  assert.equal(decoded.members.length, 1);
  assert.equal(decoded.members[0].unitId, 'av60001');

  assert.equal(decodeSharedTeam('not-valid-base64!!!'), null);
});

test('translateWithGlossary y detectPacTerms traducen terminología oficial de HeroClix', () => {
  const src =
    'FREE: Once per turn, choose an opposing character within 6 squares and line of fire. It cannot use Outwit.';
  const translated = translateWithGlossary(src);
  assert.match(translated, /casillas/);
  assert.match(translated, /línea de visión/);
  assert.match(translated, /Anular \(Outwit\)/);

  const matches = detectPacTerms(src);
  assert.ok(matches.some((m) => m.includes('Outwit')));
});

test('rollMultiDice soporta d6, d8, d10, d12, d20 y d100 con modificador y flipCoin Cara/Cruz', () => {
  for (const sides of [6, 8, 10, 12, 20, 100] as const) {
    const res = rollMultiDice(sides, 3, 2);
    assert.equal(res.rolls.length, 3);
    assert.equal(res.sides, sides);
    for (const r of res.rolls) {
      assert.ok(r >= 1 && r <= sides, `Dado d${sides} fuera de rango: ${r}`);
    }
    assert.equal(res.total, res.rawTotal + 2);
  }
  const coin = flipCoin();
  assert.ok(coin.side === 'Cara' || coin.side === 'Cruz');
  assert.equal(coin.isHeads, coin.side === 'Cara');
});

test('getAvailableUnitActions muestra opciones exactas según el clic actual, tokens y Outwit', () => {
  const unit = SEED_UNITS[0]; // Black Panther C1: Charge, Blades, Special Def, Outwit
  const baseState: MatchUnitState = {
    instanceId: 'bp-1',
    unitId: unit.id,
    name: unit.name,
    points: 60,
    startingClick: 1,
    currentClick: 1,
    actionTokens: 0,
    actedThisTurn: false,
    isKO: false,
  };

  const c1Actions = getAvailableUnitActions(unit, baseState);
  assert.ok(c1Actions.some((a) => a.id === 'charge' && a.canExecute));
  assert.ok(c1Actions.some((a) => a.id === 'outwit' && a.canExecute));

  // Con 2 tokens (agotada): Charge deshabilitado pero Outwit (FREE) sigue habilitado
  const exhausted = getAvailableUnitActions(unit, { ...baseState, actionTokens: 2 });
  assert.equal(exhausted.find((a) => a.id === 'charge')?.canExecute, false);
  assert.equal(exhausted.find((a) => a.id === 'outwit')?.canExecute, true);

  // Con Outwit en daño: Outwit desaparece de las opciones
  const outwitted = getAvailableUnitActions(unit, { ...baseState, outwittedSlots: ['damage'] });
  assert.equal(outwitted.some((a) => a.id === 'outwit'), false);
});

test('calculateDefenderEffectiveDefense y calculateDamageAfterReducers aplican reglas PAC', () => {
  const unit = SEED_UNITS[0];
  const defState: MatchUnitState = {
    instanceId: 'd1',
    unitId: unit.id,
    name: unit.name,
    points: 60,
    startingClick: 1,
    currentClick: 1,
    actionTokens: 0,
    isKO: false,
    inHindering: true,
    modifiers: { speed: 0, attack: 0, defense: 1, damage: 0 },
  };

  const rangedDef = calculateDefenderEffectiveDefense(unit, defState, 'range');
  // Base 18 + 1 Perplex + 1 Hindering = 20
  assert.equal(rangedDef.defense, 20);

  // Invulnerability reduces normal damage by 2, but not penetrating
  const invulClick = {
    click: 1,
    speed: { value: 8, color: 'none' as const },
    attack: { value: 10, color: 'none' as const },
    defense: { value: 18, color: 'darkblue' as const, power_id: 'invulnerability' },
    damage: { value: 3, color: 'none' as const },
  };
  assert.equal(calculateDamageAfterReducers(4, false, invulClick).finalDamage, 2);
  assert.equal(calculateDamageAfterReducers(4, true, invulClick).finalDamage, 4);
});

test('normalizeHcListItem mantiene alineados point_values y starting_lines cuando hay línea de 0 pts', () => {
  const u = normalizeHcListItem(
    {
      id: 'test001',
      set_id: 'av60',
      name: 'Test Unit',
      point_values: [
        { point_value: 0, click_number: 1 },
        { point_value: 75, click_number: 3 },
      ],
    },
    'AV60'
  );
  assert.deepEqual(u.point_values, [75]);
  assert.deepEqual(u.starting_lines, [3]);
});

test('POINT_LIMIT_OPTIONS cubre 300 a 1000 y detectTextRollHint detecta dado o moneda en habilidades', () => {
  assert.deepEqual([...POINT_LIMIT_OPTIONS], [300, 400, 500, 600, 700, 800, 900, 1000]);
  assert.equal(detectTextRollHint('Flip a coin: on heads heal 1 click.'), 'coin');
  assert.equal(detectTextRollHint('Lanza una moneda: si sale cara suma +1.'), 'coin');
  assert.equal(detectTextRollHint('Roll a d6. On a 5-6, evade the attack.'), 'd6');
  assert.equal(detectTextRollHint('Roll 2d6 and add to attack.'), '2d6');
  assert.equal(detectTextRollHint('Modify defense +1.'), 'none');

  const unit = SEED_UNITS[0];
  const actions = getAvailableUnitActions(unit, {
    instanceId: 'bp-test',
    unitId: unit.id,
    name: unit.name,
    points: 60,
    startingClick: 1,
    currentClick: 1,
    actionTokens: 0,
    isKO: false,
  });
  assert.ok(actions.some((a) => a.id === 'break_away' && a.hasAutoBreakAway === true));
  assert.ok(actions.some((a) => a.kind === 'SPECIAL'));
  assert.ok(actions.some((a) => a.kind === 'TRAIT'));
});

test('PAC 2026 y Reglamento 2026-2027 reflejan Rango mínimo 4, Pulse Wave 4, Quake y rotación 3 años', () => {
  assert.match(RULES_VERSION, /2026/);
  assert.match(PAC_BY_ID.outwit.description_es, /Rango mínimo 4/i);
  assert.match(PAC_BY_ID.perplex.description_es, /Rango mínimo 4/i);
  assert.match(PAC_BY_ID.probability_control.description_es, /Rango mínimo 4/i);
  assert.match(PAC_BY_ID.telekinesis.description_es, /Rango mínimo 4/i);
  assert.match(PAC_BY_ID.pulse_wave.description_es, /Rango fijo 4/i);
  assert.match(PAC_BY_ID.quake.description_es, /terreno destructible/i);
  assert.ok(RULE_SECTIONS.some((s) => s.id === 'core-2026-clarifications'));
  assert.ok(RULE_SECTIONS.some((s) => s.id === 'keyphrase-equipment-bystanders-2026'));
  assert.ok(RULE_SECTIONS.some((s) => s.id === 'formats-2027-roadmap'));
});

test('getAvailableUnitActions justifica bloqueos por límite de acciones, Outwit, Rango 0 y Battle Fury', () => {
  const unit = SEED_UNITS[0]; // Black Panther: Range 0, C1 Charge + Outwit
  const baseState: MatchUnitState = {
    instanceId: 'bp-rules',
    unitId: unit.id,
    name: unit.name,
    points: 60,
    startingClick: 1,
    currentClick: 1,
    actionTokens: 0,
    actedThisTurn: false,
    isKO: false,
  };

  // Presupuesto de acciones del turno agotado: Charge queda bloqueado con justificación, Outwit FREE sigue disponible
  const budgetFull = getAvailableUnitActions(unit, baseState, {
    actionsUsed: 3,
    actionLimit: 3,
    hasLivingEnemies: true,
    hasLivingAllies: true,
  });
  const chargeAction = budgetFull.find((a) => a.id === 'charge');
  assert.equal(chargeAction?.canExecute, false);
  assert.match(chargeAction?.disabledReason ?? '', /límite de 3 acciones/i);
  assert.equal(budgetFull.find((a) => a.id === 'outwit')?.canExecute, true);

  // Rango 0 emite ataque a distancia bloqueado con justificación explícita
  const rangeBlocked = budgetFull.find((a) => a.id === 'range_attack');
  assert.equal(rangeBlocked?.canExecute, false);
  assert.match(rangeBlocked?.disabledReason ?? '', /Rango 0/i);

  // Outwit en slot de daño emite tarjeta explícita outwitted:damage con justificación
  const outwitted = getAvailableUnitActions(unit, { ...baseState, outwittedSlots: ['damage'] });
  const outwitBlocked = outwitted.find((a) => a.id === 'outwitted:damage');
  assert.ok(outwitBlocked);
  assert.equal(outwitBlocked.canExecute, false);
  assert.match(outwitBlocked.disabledReason ?? '', /Outwit/i);
});

test('getEffectiveCombatStats suma modificadores de equipamiento 2026 y describeClickPowersSummary lista poderes', () => {
  const unit = SEED_UNITS[0];
  const equippedState: MatchUnitState = {
    instanceId: 'bp-eq',
    unitId: unit.id,
    name: unit.name,
    points: 60,
    startingClick: 1,
    currentClick: 1,
    actionTokens: 0,
    isKO: false,
    modifiers: { speed: 0, attack: 1, defense: 0, damage: 0 },
    equippedItems: [
      {
        id: 'eq-1',
        name: 'Objeto Pesado',
        effect: '+2 daño',
        modifiers: { damage: 2, defense: 1 },
      },
    ],
  };

  const baseClick = unit.dial[0];
  const stats = getEffectiveCombatStats(unit, equippedState);
  assert.equal(stats.attack, Number(baseClick.attack.value ?? 0) + 1);
  assert.equal(stats.defense, Number(baseClick.defense.value ?? 0) + 1);
  assert.equal(stats.damage, Number(baseClick.damage.value ?? 0) + 2);

  const summary = describeClickPowersSummary(unit, 1).join(' · ');
  assert.match(summary, /Carga/i);
  assert.match(summary, /Anular/i);

  const summaryOutwitted = describeClickPowersSummary(unit, 1, ['damage']).join(' · ');
  assert.doesNotMatch(summaryOutwitted, /Anular/i);
});

test('applyDamageWithStopRule maneja diales con saltos (ej. mot012 Easy Company Soldier clics 1,2,3 y 5)', () => {
  const sparseDial = [{ click: 1 }, { click: 2 }, { click: 3 }, { click: 5 }];
  // En clic 3, 1 daño lleva a clic 4 (no existe -> KO)
  const koFrom3 = applyDamageWithStopRule(sparseDial, 3, 1);
  assert.equal(koFrom3.isKO, true);
  // Generado en clic 5, 1 daño lleva a clic 6 (no existe -> KO)
  const koFrom5 = applyDamageWithStopRule(sparseDial, 5, 1);
  assert.equal(koFrom5.isKO, true);
  // En clic 1, 2 daño lleva a clic 3 (vivo)
  const alive = applyDamageWithStopRule(sparseDial, 1, 2);
  assert.equal(alive.isKO, false);
  assert.equal(alive.nextClick, 3);
});

test('detectSpecialMechanics detecta Return of Bruce Wayne, Sgt. Rock, Morlun y Inherited Technique', () => {
  const baseUnit = SEED_UNITS[0];

  // 1. Return of Bruce Wayne (Masters of Time)
  const motBatman = {
    ...baseUnit,
    id: 'mot017',
    expansion_id: 'mot',
    name: 'Batman',
    traits: [
      {
        id: 't1',
        name_en: 'RETURN OF BRUCE WAYNE',
        description_en:
          'At the beginning of your turn, you may choose one: *Replace Batman with another character with this trait on the same click number. *Heal Batman 1 click.',
      },
    ],
    special_powers: [],
  };
  const batMech = detectSpecialMechanics(motBatman);
  assert.ok(batMech.sidelineSwap);
  assert.equal(batMech.sidelineSwap.timing, 'beginning');
  assert.equal(batMech.sidelineSwap.sameClick, true);
  assert.equal(batMech.sidelineSwap.canHealAlternative, true);
  assert.equal(batMech.sidelineSwap.suggestedSetId, 'mot');

  // 2. Sgt. Rock (Masters of Time) -> mot012 Easy Company Soldier on click #5 + Formidable Resolve
  const sgtRock = {
    ...baseUnit,
    id: 'mot028',
    expansion_id: 'mot',
    name: 'Sgt. Rock',
    traits: [
      {
        id: 't-fr',
        name_en: 'FORMIDABLE RESOLVE: SGT. ROCK',
        description_en:
          "When a friendly character with the Soldier keyword is KO'd by an opposing effect, give Sgt. Rock a Formidable Resolve token. If Sgt. Rock has a Formidable Resolve token, the first time he would be KO'd instead remove all of his Formidable Resolve tokens.",
      },
    ],
    special_powers: [
      {
        id: 'sp-res',
        slot: 'attack' as const,
        name_en: 'CALLING IN THE RESERVES',
        description_en:
          "POWER: Generate a [set:mot] #012 Easy Company Soldier on click #5 within range and line of fire. This game, those characters aren't scored when KO'd.",
      },
    ],
  };
  const rockMech = detectSpecialMechanics(sgtRock);
  assert.equal(rockMech.generators.length, 1);
  assert.equal(rockMech.generators[0].targetUnitId, 'mot012');
  assert.equal(rockMech.generators[0].startingClick, 5);
  assert.equal(rockMech.generators[0].scoresVP, false);
  assert.ok(rockMech.koCounterTriggers.some((t) => t.counterName === 'Formidable Resolve' && t.preventsFirstKO));

  // 3. Morlun (Spider-Verse) -> associated_bystanders with MAX 1
  const morlun = {
    ...baseUnit,
    id: 'spv039',
    expansion_id: 'spv',
    name: 'Morlun',
    traits: [
      {
        id: 't-fd',
        name_en: 'FAMILY DINNER',
        description_en: 'Bystanders printed on his card are Inheritors and each one has [MAX 1].',
      },
    ],
    special_powers: [],
    associated_bystanders: [
      { ...baseUnit, id: 'spv039bta', name: 'Bora & Brix', point_values: [0], starting_lines: [1] },
      { ...baseUnit, id: 'spv039btb', name: 'Daemos', point_values: [0], starting_lines: [1] },
    ],
  };
  const morlunMech = detectSpecialMechanics(morlun);
  assert.equal(morlunMech.generators.length, 2);
  assert.equal(morlunMech.generators[0].maxOnMap, 1);
  assert.equal(morlunMech.generators[0].scoresVP, false);

  // 4. Lady Shiva (Fight for Gotham City) -> Inherited Technique
  const shiva = {
    ...baseUnit,
    id: 'ffgc020',
    expansion_id: 'ffgc',
    name: 'Lady Shiva',
    traits: [
      {
        id: 't-inh',
        name_en: 'INHERITED TECHNIQUE',
        description_en:
          "When Lady Shiva is KO'd, you may attach her card to an unequipped friendly character with the Martial Artist keyword. This game that character can use any Technique special powers on this card.",
      },
    ],
    special_powers: [
      {
        id: 'sp-tech',
        slot: 'attack' as const,
        name_en: 'TECHNIQUE: NERVE STRIKE',
        description_en: 'Precision Strike. When Lady Shiva hits, give each hit character an action token.',
      },
    ],
  };
  const shivaMech = detectSpecialMechanics(shiva);
  assert.ok(shivaMech.koInheritance);
  assert.equal(shivaMech.koInheritance.qualifyingKeyword, 'Martial Artist');
  assert.equal(shivaMech.koInheritance.requiresUnequipped, true);
  assert.equal(shivaMech.koInheritance.inheritablePowers[0].powerName, 'TECHNIQUE: NERVE STRIKE');

  // 5. Inherited abilities appear in getAvailableUnitActions
  const withInhActions = getAvailableUnitActions(baseUnit, {
    instanceId: 'ally-1',
    unitId: baseUnit.id,
    name: baseUnit.name,
    points: 60,
    startingClick: 1,
    currentClick: 1,
    actionTokens: 0,
    isKO: false,
    inheritedAbilities: [
      {
        id: 'inh-1',
        sourceName: 'Lady Shiva',
        powerName: 'TECHNIQUE: NERVE STRIKE',
        description: 'Precision Strike. When hits, give an action token.',
      },
    ],
  });
  assert.ok(withInhActions.some((a) => a.id === 'inherited:inh-1' && a.canExecute));
});

test('getAvailableUnitActions bloquea habilidades fuera de fase (Inicio vs Acciones vs Clearing) y getPreviousValidClick evita huecos KO', () => {
  const unit = SEED_UNITS[0]; // Black Panther C1: Charge, Outwit
  const leaderUnit = SEED_UNITS.find((u) => u.dial[0]?.damage.power_id === 'leadership') ?? {
    ...unit,
    dial: [
      {
        ...unit.dial[0],
        defense: { value: 18, color: 'gray' as const, power_id: 'willpower' },
        damage: { value: 3, color: 'lightgreen' as const, power_id: 'leadership' },
      },
    ],
  };

  const state: MatchUnitState = {
    instanceId: 'phase-test',
    unitId: leaderUnit.id,
    name: leaderUnit.name,
    points: 75,
    startingClick: 1,
    currentClick: 1,
    actionTokens: 1,
    isKO: false,
  };

  // Fase 1 (Inicio): Liderazgo/Willpower permitidos, MOVE y CLOSE bloqueados fuera de momento
  const p1Actions = getAvailableUnitActions(leaderUnit, state, {
    phase: 'beginning',
    actionsUsed: 0,
    actionLimit: 3,
    hasLivingEnemies: true,
  });
  assert.equal(p1Actions.find((a) => a.id === 'leadership')?.canExecute, true);
  assert.equal(p1Actions.find((a) => a.id === 'move')?.canExecute, false);
  assert.match(p1Actions.find((a) => a.id === 'move')?.disabledReason ?? '', /Fase 1 Inicio/i);

  // Fase 2 (Acciones): MOVE/CLOSE permitidos, Liderazgo bloqueado por fuera de momento
  const p2Actions = getAvailableUnitActions(leaderUnit, state, {
    phase: 'actions',
    actionsUsed: 0,
    actionLimit: 3,
    hasLivingEnemies: true,
  });
  assert.equal(p2Actions.find((a) => a.id === 'move')?.canExecute, true);
  assert.equal(p2Actions.find((a) => a.id === 'leadership')?.canExecute, false);
  assert.match(p2Actions.find((a) => a.id === 'leadership')?.disabledReason ?? '', /Fase 1/i);

  // Fase 3 (Clearing): todo bloqueado
  const p3Actions = getAvailableUnitActions(leaderUnit, state, {
    phase: 'clearing',
    actionsUsed: 0,
    actionLimit: 3,
    hasLivingEnemies: true,
  });
  assert.equal(p3Actions.some((a) => a.canExecute), false);

  // Dial disperso (mot012 Easy Company Soldier: 1,2,3,5): curar desde 5 salta directo a 3 (NO cae en 4 KO)
  const sparseDial = [{ click: 1 }, { click: 2 }, { click: 3 }, { click: 5 }];
  assert.equal(getMaxClickNumber(sparseDial), 5);
  assert.equal(getPreviousValidClick(sparseDial, 5, 1), 3);
  assert.equal(getPreviousValidClick(sparseDial, 6, 1), 5);
});

test('translateWithGlossary limpia markup HCUnits y traduce cartas modernas completas al español', () => {
  const bruce = translateWithGlossary(
    'At the beginning of your turn, you may choose one: *Replace Batman with another character with this trait on the same click number. *Heal Batman 1 click.'
  );
  assert.match(bruce, /Al inicio de tu turno/);
  assert.match(bruce, /Reemplaza a Batman/);
  assert.match(bruce, /mismo número de clic/);
  assert.match(bruce, /Cura a Batman 1 clic/);
  assert.doesNotMatch(bruce, /\*Replace/);

  const rock = translateWithGlossary(
    "POWER: Generate a [set:mot] #012 Easy Company Soldier on click #5 within range and line of fire. // This game, those characters aren't scored when KO'd."
  );
  assert.match(rock, /MOT #012/);
  assert.doesNotMatch(rock, /\[set:mot\]/);
  assert.doesNotMatch(rock, /\/\//);
  assert.match(rock, /no otorgan puntos de victoria al quedar KO/i);

  const staleRefreshed = getReadableSpanishText(
    'When Lady Shiva is KO\'d, you may attach her card to an unequipped friendly character with the Martial Artist keyword.',
    'When Lady Shiva is KO\'d with the Martial Artist keyword [set:ffgc]'
  );
  assert.match(staleRefreshed, /adjuntar su carta/i);
  assert.doesNotMatch(staleRefreshed, /\[set:ffgc\]/);

  assert.equal(translateImprovedCode('outdoor_blocking'), 'terreno bloqueante exterior');
  assert.equal(translateImprovedCode('elevated'), 'terreno elevado');
});

test('Regla 14.1 (First Turn Immunity), 1 acción no-FREE por figura, Poison tras moverse y expiración de Outwit/Perplex', () => {
  const unit = SEED_UNITS[0]; // Black Panther C1: Charge, Outwit
  const baseState: MatchUnitState = {
    instanceId: 't1-bp',
    unitId: unit.id,
    name: unit.name,
    points: 60,
    startingClick: 1,
    currentClick: 1,
    actionTokens: 0,
    actedThisTurn: false,
    movedThisTurn: false,
    leftStartingArea: false,
    isKO: false,
  };

  // 1. Inmunidad de Primer Turno: en Turno 1 toda figura en zona de inicio es inmune; en Turno 3 expira
  assert.equal(isUnitFirstTurnImmune(baseState, 1), true);
  assert.equal(isUnitFirstTurnImmune({ ...baseState, leftStartingArea: true }, 2), false);
  assert.equal(isUnitFirstTurnImmune(baseState, 3), false);

  // En Turno 1: MOVE permitido, pero CLOSE / Charge / Outwit bloqueados por First Turn Immunity!
  const turn1Actions = getAvailableUnitActions(unit, baseState, {
    phase: 'actions',
    turnNumber: 1,
    actionsUsed: 0,
    actionLimit: 3,
    hasLivingEnemies: true,
    hasTargetableEnemies: false,
  });
  assert.equal(turn1Actions.find((a) => a.id === 'move')?.canExecute, true);
  assert.equal(turn1Actions.find((a) => a.id === 'close_attack')?.canExecute, false);
  assert.equal(turn1Actions.find((a) => a.id === 'charge')?.canExecute, false);
  assert.equal(turn1Actions.find((a) => a.id === 'outwit')?.canExecute, false);
  assert.match(
    turn1Actions.find((a) => a.id === 'close_attack')?.disabledReason ?? '',
    /Inmunidad de Primer Turno/i
  );

  // En Turno 2 si algún rival salió de su zona de inicio (hasTargetableEnemies: true), sí se puede atacar
  const turn2Actions = getAvailableUnitActions(unit, baseState, {
    phase: 'actions',
    turnNumber: 2,
    actionsUsed: 0,
    actionLimit: 3,
    hasLivingEnemies: true,
    hasTargetableEnemies: true,
  });
  assert.equal(turn2Actions.find((a) => a.id === 'close_attack')?.canExecute, true);

  // 2. Regla de 1 acción no-FREE por personaje por turno: con actedThisTurn=true (aunque tenga 1 ficha), MOVE/CLOSE bloqueados pero Outwit (FREE) habilitado
  const afterMoveActions = getAvailableUnitActions(
    unit,
    { ...baseState, actionTokens: 1, actedThisTurn: true, movedThisTurn: true },
    {
      phase: 'actions',
      turnNumber: 3,
      actionsUsed: 1,
      actionLimit: 3,
      hasLivingEnemies: true,
      hasTargetableEnemies: true,
    }
  );
  assert.equal(afterMoveActions.find((a) => a.id === 'move')?.canExecute, false);
  assert.equal(afterMoveActions.find((a) => a.id === 'close_attack')?.canExecute, false);
  assert.match(
    afterMoveActions.find((a) => a.id === 'close_attack')?.disabledReason ?? '',
    /única acción no-FREE/i
  );
  assert.equal(afterMoveActions.find((a) => a.id === 'outwit')?.canExecute, true);

  // 3. Poison bloqueado si movedThisTurn=true (Regla 27.2j)
  const poisonUnit = {
    ...unit,
    dial: [
      {
        ...unit.dial[0],
        attack: { value: 10, color: 'orange' as const, power_id: 'poison' },
      },
    ],
  };
  const poisonAfterMove = getAvailableUnitActions(
    poisonUnit,
    { ...baseState, movedThisTurn: true },
    { phase: 'actions', turnNumber: 3, hasLivingEnemies: true, hasTargetableEnemies: true }
  );
  assert.equal(poisonAfterMove.find((a) => a.id === 'poison')?.canExecute, false);
  assert.match(poisonAfterMove.find((a) => a.id === 'poison')?.disabledReason ?? '', /ya se movió/i);

  // 4. Expiración automática de Outwit y Perplex al volver el turno de quien los aplicó (Regla 20.3)
  const afflicted: MatchUnitState[] = [
    {
      ...baseState,
      modifiers: { speed: 0, attack: 1, defense: 0, damage: 0 },
      outwittedSlots: ['defense'],
      timedEffects: [
        { id: 'e1', kind: 'perplex', slot: 'attack', delta: 1, expiresOnPlayerId: 'p1' },
        { id: 'e2', kind: 'outwit', slot: 'defense', expiresOnPlayerId: 'p1' },
      ],
    },
  ];
  // Durante el turno de p2 NO expiran todavía
  const onP2 = expireEffectsForPlayerTurn(afflicted, 'p2');
  assert.equal(onP2.expiredCount, 0);
  assert.equal(onP2.units[0].modifiers?.attack, 1);
  assert.deepEqual(onP2.units[0].outwittedSlots, ['defense']);

  // Al volver el turno de p1 SÍ expiran automáticamente
  const onP1 = expireEffectsForPlayerTurn(onP2.units, 'p1');
  assert.equal(onP1.expiredCount, 2);
  assert.equal(onP1.units[0].modifiers?.attack, 0);
  assert.deepEqual(onP1.units[0].outwittedSlots, []);
});

test('Reglas de Tamaño: Colosales, Gigantes y Diminutos (Great Size, Giant Reach, Willpower 3-6, Tiny +1 Def, Colossal Stamina)', () => {
  const baseUnit = SEED_UNITS[0];

  const colossal = {
    ...baseUnit,
    id: 'spv201',
    name: 'Spider-Rex',
    base_size: 'colossal' as const,
    combat_symbols: { ...baseUnit.combat_symbols, damage: 'colossal' as const },
    traits: [
      {
        id: 't-ret',
        name_en: 'COLOSSAL RETALIATION',
        description_en: 'FREE: If no other Colossal Retaliation power has been activated this turn...',
      },
    ],
  };

  const giant = {
    ...baseUnit,
    id: 'spv058',
    name: 'Sandman',
    combat_symbols: { ...baseUnit.combat_symbols, damage: 'giant' as const },
  };

  const tiny = {
    ...baseUnit,
    id: 'av60008',
    name: 'Ant-Man',
    combat_symbols: { ...baseUnit.combat_symbols, damage: 'tiny' as const },
  };

  const colProf = getUnitSizeProfile(colossal);
  assert.equal(colProf.size, 'colossal');
  assert.equal(colProf.hasGreatSize, true);
  assert.equal(colProf.giantReach, 3);
  assert.equal(colProf.willpowerThreshold, 3);
  assert.equal(colProf.hasColossalRetaliation, true);

  const giantProf = getUnitSizeProfile(giant);
  assert.equal(giantProf.size, 'giant');
  assert.equal(giantProf.giantReach, 2);
  assert.equal(giantProf.willpowerThreshold, 3);

  const tinyProf = getUnitSizeProfile(tiny);
  assert.equal(tinyProf.size, 'tiny');
  assert.equal(tinyProf.rangeDefenseBonus, 1);

  // Tiny recibe +1 Defensa contra ataques a distancia, pero NO cuerpo a cuerpo
  const tinyState: MatchUnitState = {
    instanceId: 'tiny-1',
    unitId: tiny.id,
    name: tiny.name,
    points: 40,
    startingClick: 1,
    currentClick: 1,
    actionTokens: 0,
    isKO: false,
  };
  const baseDef = Number(tiny.dial[0].defense.value ?? 17);
  assert.equal(calculateDefenderEffectiveDefense(tiny, tinyState, 'range').defense, baseDef + 1);
  assert.equal(calculateDefenderEffectiveDefense(tiny, tinyState, 'close').defense, baseDef);

  // Break Away por tamaño: Colosal vs Estándar es automático; Gigante vs Estándar suma +1
  assert.equal(getBreakAwaySizeBonus(colossal, [baseUnit]).auto, true);
  assert.equal(getBreakAwaySizeBonus(giant, [baseUnit]).bonus, 1);

  // Great Size otorga Willpower (3-6) en Fase 1 y Colossal Stamina habilita acción con 2 fichas
  const colState2T: MatchUnitState = {
    instanceId: 'col-1',
    unitId: colossal.id,
    name: colossal.name,
    points: 275,
    startingClick: 1,
    currentClick: 1,
    actionTokens: 2,
    isKO: false,
  };
  const colPhase1 = getAvailableUnitActions(colossal, colState2T, { phase: 'beginning', turnNumber: 3 });
  const wp = colPhase1.find((a) => a.id === 'willpower');
  assert.ok(wp && wp.canExecute);
  assert.match(wp.label, /3-6/);

  // Con 2 fichas y sin Colossal Stamina activa -> MOVE bloqueado; con colossalStaminaActive -> MOVE habilitado
  const colBlocked = getAvailableUnitActions(colossal, colState2T, {
    phase: 'actions',
    turnNumber: 3,
    actionsUsed: 0,
    actionLimit: 3,
    hasLivingEnemies: true,
    hasTargetableEnemies: true,
  });
  assert.equal(colBlocked.find((a) => a.id === 'move')?.canExecute, false);
  assert.equal(colBlocked.find((a) => a.id === 'colossal_retaliation')?.canExecute, true);

  const colUnlocked = getAvailableUnitActions(
    colossal,
    { ...colState2T, colossalStaminaActive: true },
    {
      phase: 'actions',
      turnNumber: 3,
      actionsUsed: 0,
      actionLimit: 3,
      hasLivingEnemies: true,
      hasTargetableEnemies: true,
    }
  );
  assert.equal(colUnlocked.find((a) => a.id === 'move')?.canExecute, true);
  assert.match(colUnlocked.find((a) => a.id === 'close_attack')?.label ?? '', /Giant Reach 3/);

  // Nota de LoF Great Size mutua al atacar a un Colosal
  const lofNote = getSizeCombatNote(baseUnit, colossal, 'range');
  assert.match(lofNote ?? '', /Great Size/i);
});

test('Equipamiento oficial (Utility Belt BTU 6 modos, Utility Belt FFGC, Lantern Ring) otorga poderes, rango mínimo, triggers y reductores', () => {
  const baseUnit = SEED_UNITS[0];
  const meleeHero = {
    ...baseUnit,
    id: 'test-melee',
    name: 'Batman Melee',
    range: 0,
    dial: [
      {
        click: 1,
        speed: { value: 8, color: 'none' as const },
        attack: { value: 11, color: 'none' as const },
        defense: { value: 17, color: 'none' as const },
        damage: { value: 3, color: 'none' as const },
      },
    ],
    traits: [],
    special_powers: [],
  };

  // 1. Utility Belt (BTU - Batman Team-Up) with 6-mode wheel
  const utilityBeltBtu = {
    ...baseUnit,
    id: 'btus001',
    unit_code: 'BTU #s001',
    expansion_code: 'BTU',
    expansion_name: 'Batman Team-Up',
    name: 'Utility Belt',
    point_values: [10],
    traits: [
      {
        id: 'ef',
        name_en: 'EFFECT',
        description_en:
          'When this character is equipped with the Utility Belt, choose a section and place the arrow indicator pointing to it. FREE: Roll a d6. Turn the Utility Belt clockwise a number of times equal to the result.',
      },
      {
        id: 'm1',
        name_en: 'SMOKE GRENADES',
        description_en: 'This character can use Smoke Cloud.',
        powers: ['smoke_cloud'],
      },
      {
        id: 'm2',
        name_en: 'HANDCUFFS',
        description_en: 'This character can use Incapacitate and Plasticity.',
        powers: ['incapacitate', 'plasticity'],
      },
      {
        id: 'm3',
        name_en: 'GRAPNEL GUN',
        description_en: 'This character can use Force Blast and Leap/Climb.',
        powers: ['force_blast', 'leap_climb'],
      },
      {
        id: 'm4',
        name_en: 'BATARANGS',
        description_en: 'Minimum range value of 4. This character can use Ranged Combat Expert.',
        powers: ['ranged_combat_expert'],
      },
      {
        id: 'm5',
        name_en: 'DISGUISE KIT',
        description_en: 'This character can use Shape Change and [im:characters].',
        powers: ['shape_change'],
      },
      {
        id: 'm6',
        name_en: 'FIRST AID KIT',
        description_en: 'This character can use Regeneration and Support.',
        powers: ['regeneration', 'support'],
      },
    ],
  };

  const parsedBtu = parseEquipmentFromUnit(utilityBeltBtu);
  assert.equal(parsedBtu.hasWheelRoll, true);
  assert.equal(parsedBtu.modes?.length, 6);
  assert.equal(parsedBtu.grantedPowers.length, 0); // powers come from activeModeId only!

  const batarangsMode = parsedBtu.modes!.find((m) => /batarang/i.test(m.name))!;
  const disguiseMode = parsedBtu.modes!.find((m) => /disguise/i.test(m.name))!;
  assert.ok(batarangsMode);
  assert.equal(batarangsMode.minRange, 4);
  assert.ok(batarangsMode.grantedPowers.includes('ranged_combat_expert'));

  // Equip with Smoke Grenades (default mode 0) -> grants smoke_cloud, range remains 0
  const smokeState: MatchUnitState = {
    instanceId: 'bat-eq-1',
    unitId: meleeHero.id,
    name: meleeHero.name,
    points: 75,
    startingClick: 1,
    currentClick: 1,
    actionTokens: 0,
    isKO: false,
    equippedItems: [
      {
        id: 'eq-btu',
        unitId: 'btus001',
        name: 'Utility Belt [BTU]',
        effect: parsedBtu.effect,
        modifiers: parsedBtu.modifiers,
        grantedPowers: parsedBtu.grantedPowers,
        modes: parsedBtu.modes,
        activeModeId: parsedBtu.modes![0].id,
        hasWheelRoll: parsedBtu.hasWheelRoll,
      },
    ],
  };
  const smokeActions = getAvailableUnitActions(meleeHero, smokeState, {
    phase: 'actions',
    turnNumber: 3,
    actionsUsed: 0,
    actionLimit: 3,
    hasLivingEnemies: true,
    hasTargetableEnemies: true,
  });
  assert.equal(smokeActions.find((a) => a.id === 'smoke_cloud')?.canExecute, true);
  assert.equal(smokeActions.find((a) => a.id === 'eq-wheel:eq-btu')?.canExecute, true);
  assert.equal(smokeActions.find((a) => a.id === 'range_attack')?.canExecute, false);

  // Switch active mode to Batarangs -> Range becomes 4 and Range Attack + RCE unlocks!
  const batarangState: MatchUnitState = {
    ...smokeState,
    equippedItems: [{ ...smokeState.equippedItems![0], activeModeId: batarangsMode.id }],
  };
  const batarangStats = getEffectiveCombatStats(meleeHero, batarangState);
  assert.equal(batarangStats.range, 4);
  const batarangActions = getAvailableUnitActions(meleeHero, batarangState, {
    phase: 'actions',
    turnNumber: 3,
    actionsUsed: 0,
    actionLimit: 3,
    hasLivingEnemies: true,
    hasTargetableEnemies: true,
  });
  const rangeAct = batarangActions.find((a) => a.id === 'range_attack');
  assert.equal(rangeAct?.canExecute, true);
  assert.match(rangeAct?.label ?? '', /RCE/);

  // Switch active mode to Disguise Kit -> Shape Change + Move through characters (auto Break Away)
  const disguiseBonuses = getActiveEquipmentBonuses([
    { ...smokeState.equippedItems![0], activeModeId: disguiseMode.id },
  ]);
  assert.ok(disguiseBonuses.grantedPowerIds.includes('shape_change'));
  assert.equal(disguiseBonuses.hasMoveThroughCharacters, true);

  // 2. Utility Belt (FFGC - Fight for Gotham City) -> Beginning of turn trigger
  const utilityBeltFfgc = {
    ...baseUnit,
    dial: [],
    id: 'ffgc531',
    unit_code: 'FFGC #531',
    expansion_code: 'FFGC',
    expansion_name: 'Fight for Gotham City',
    name: 'Utility Belt',
    point_values: [10],
    traits: [
      {
        id: 'ef',
        name_en: 'EFFECT',
        description_en:
          'When you assign this equipment during force construction, you may add a Utility Belt One-Shot to your Sideline. // At the beginning of your turn, you may turn a face-down Utility Belt One-Shot face-up.',
      },
    ],
  };
  const parsedFfgc = parseEquipmentFromUnit(utilityBeltFfgc);
  assert.ok(parsedFfgc.beginningTrigger);
  const ffgcState: MatchUnitState = {
    ...smokeState,
    equippedItems: [
      {
        id: 'eq-ffgc',
        unitId: 'ffgc531',
        name: 'Utility Belt [FFGC]',
        effect: parsedFfgc.effect,
        beginningTrigger: parsedFfgc.beginningTrigger,
      },
    ],
  };
  const ffgcPhase1 = getAvailableUnitActions(meleeHero, ffgcState, {
    phase: 'beginning',
    turnNumber: 2,
  });
  const ffgcPhase2 = getAvailableUnitActions(meleeHero, ffgcState, {
    phase: 'actions',
    turnNumber: 2,
  });
  assert.equal(ffgcPhase1.find((a) => a.id === 'eq-beg:eq-ffgc')?.canExecute, true);
  assert.equal(ffgcPhase2.find((a) => a.id === 'eq-beg:eq-ffgc')?.canExecute, false);

  // 3. Green Lantern Ring (BTU) -> Willpower +1 boost + POWER construct action
  const glRing = {
    ...baseUnit,
    dial: [],
    id: 'btus002',
    name: 'Green Lantern Ring',
    traits: [
      {
        id: 'ef',
        name_en: 'EFFECT',
        description_en:
          'This character can use Willpower. If this character can already use Willpower, increase the result by +1. // POWER: Generate a Green Construct bystander.',
        powers: ['willpower'],
      },
    ],
  };
  const parsedRing = parseEquipmentFromUnit(glRing);
  assert.ok(parsedRing.grantedPowers.includes('willpower'));
  assert.equal(parsedRing.actionEffect?.kind, 'POWER');
  const ringBonuses = getActiveEquipmentBonuses([
    {
      id: 'eq-gl',
      name: 'Green Lantern Ring',
      effect: parsedRing.effect,
      grantedPowers: parsedRing.grantedPowers,
      actionEffect: parsedRing.actionEffect,
    },
  ]);
  assert.equal(ringBonuses.hasWillpowerBoost, true);

  // 4. Custom equipment granting Invulnerability + Combat Reflexes applies directly in defense & reducers!
  const customArmor = parseEquipmentFromCustomText(
    'Armadura Bat',
    'Otorga Invulnerability y Combat Reflexes, +1 Defensa'
  );
  assert.ok(customArmor.grantedPowers.includes('invulnerability'));
  assert.ok(customArmor.grantedPowers.includes('combat_reflexes'));
  assert.equal(customArmor.modifiers.defense, 1);

  const armoredState: MatchUnitState = {
    ...smokeState,
    equippedItems: [
      {
        id: 'eq-arm',
        name: 'Armadura Bat',
        effect: customArmor.effect,
        modifiers: customArmor.modifiers,
        grantedPowers: customArmor.grantedPowers,
      },
    ],
  };
  // Base 17 + 1 mod + 2 Combat Reflexes (close) = 20
  const defRes = calculateDefenderEffectiveDefense(meleeHero, armoredState, 'close');
  assert.equal(defRes.defense, 20);
  // Invulnerability from equipment reduces 3 normal damage by 2 -> 1
  const redRes = calculateDamageAfterReducers(
    3,
    false,
    meleeHero.dial[0],
    [],
    false,
    customArmor.grantedPowers
  );
  assert.equal(redRes.finalDamage, 1);
});

test('Mecánicas avanzadas de equipamiento: Trick Arrow deck, Batarang swap, Peacemaker d6, Batcycle dial, Lantern Constructs, Soul Gem clearing heal, Mjolnir Giant Reach y Yaka Arrow', () => {
  const baseUnit = SEED_UNITS[0];
  const hero = {
    ...baseUnit,
    id: 'test-hero-eq',
    name: 'Green Arrow',
    range: 6,
    dial: [
      {
        click: 1,
        speed: { value: 8, color: 'none' as const },
        attack: { value: 11, color: 'none' as const },
        defense: { value: 17, color: 'none' as const },
        damage: { value: 3, color: 'none' as const },
      },
      {
        click: 2,
        speed: { value: 7, color: 'none' as const },
        attack: { value: 10, color: 'none' as const },
        defense: { value: 17, color: 'none' as const },
        damage: { value: 3, color: 'none' as const },
      },
      {
        click: 3,
        speed: { value: 7, color: 'none' as const },
        attack: { value: 10, color: 'none' as const },
        defense: { value: 16, color: 'none' as const },
        damage: { value: 2, color: 'none' as const },
      },
    ],
    traits: [],
    special_powers: [],
  };

  // 1. Trick Arrow (mot007) -> 3 face-down Trick Arrow cards from associated_cards (MOT prioritized first)
  const trickArrowUnit = {
    ...baseUnit,
    id: 'mot007',
    expansion_id: 'mot',
    expansion_code: 'MOT',
    name: 'Trick Arrow',
    traits: [
      {
        id: 'ef',
        name_en: 'EFFECT',
        description_en:
          'A force may only contain one Trick Arrow equipment. Once per game when this is equipped, place up to three Trick Arrow cards face down (you may look at them). // Once per turn when this character hits, you may flip over a face down Trick Arrow card and perform its ON REVEAL effect.',
      },
    ],
    associated_cards: [
      { ...baseUnit, id: 'msnp015a', expansion_id: 'msnp', name: 'Trick Arrow (Putty)', traits: [{ id: 't', name_en: 'EFFECT', description_en: 'ON REVEAL: Generate hindering markers.' }] },
      { ...baseUnit, id: 'mot007a', expansion_id: 'mot', name: 'Trick Arrow (Boxing Glove)', traits: [{ id: 't', name_en: 'EFFECT', description_en: 'ON REVEAL: Knock back 6 squares.' }] },
      { ...baseUnit, id: 'mot007b', expansion_id: 'mot', name: 'Trick Arrow (Fountain Pen)', traits: [{ id: 't', name_en: 'EFFECT', description_en: 'ON REVEAL: Lines of fire cannot be blocked.' }] },
      { ...baseUnit, id: 'mot007c', expansion_id: 'mot', name: 'Trick Arrow (Hypnotic)', traits: [{ id: 't', name_en: 'EFFECT', description_en: 'ON REVEAL: Mind control hit character.' }] },
    ],
  };
  const parsedArrow = parseEquipmentFromUnit(trickArrowUnit);
  assert.equal(parsedArrow.cardDeck?.kind, 'trick_arrow');
  assert.equal(parsedArrow.cardDeck?.maxCards, 3);
  assert.equal(parsedArrow.cardDeck?.pool.length, 4);
  assert.equal(parsedArrow.cardDeck?.selected.length, 3);
  assert.equal(parsedArrow.cardDeck?.selected[0].id, 'mot007a'); // MOT prioritized over MSNP
  assert.equal(parsedArrow.cardDeck?.selected[0].faceUp, false);
  assert.ok(parsedArrow.onHitEffect);

  // 2. Batarang (ffgc026) -> Swappable at beginning of turn
  const batarangUnit = {
    ...baseUnit,
    id: 'ffgc026',
    name: 'Batarang',
    traits: [
      {
        id: 'ef',
        name_en: 'EFFECT:',
        description_en:
          'At the beginning of your turn, this character may equip a [set:ffgc] #536 Batarang or [set:ffgc] #538 Batarang from outside the game.',
      },
    ],
    associated_cards: [
      { ...baseUnit, id: 'ffgc536', unit_code: 'FFGC #536', name: 'Batarang' },
      { ...baseUnit, id: 'ffgc538', unit_code: 'FFGC #538', name: 'Batarang' },
    ],
  };
  const parsedBatarang = parseEquipmentFromUnit(batarangUnit);
  assert.equal(parsedBatarang.swapEquipmentTiming, 'beginning');
  assert.equal(parsedBatarang.swapEquipmentOptions?.length, 2);

  // 3. Peacemaker's Helmet (dcxDCX-s001) -> d6_random modes
  const peacemakerHelmet = {
    ...baseUnit,
    id: 'dcxDCX-s001',
    name: "Peacemaker's Helmet",
    traits: [
      {
        id: 'ef',
        name_en: 'EFFECT',
        description_en:
          'FREE: Roll a d6. The equipped character can use the resulting effect until your next turn.\n[d:1] Screwdriver: Invulnerability.\n[d:2] Anti-Gravity: [cs:wing], Sidestep.\n[d:3] X-Ray Vision: [it:hindering,destroy_blocking].\n[d:4] Sonic Boom: KNOCKBACK. Pulse Wave.\n[d:5] Scabies For All: Poison, and they deal penetrating damage when they use it.\n[d:6]: Choose any other result.',
      },
    ],
  };
  const parsedHelmet = parseEquipmentFromUnit(peacemakerHelmet);
  assert.equal(parsedHelmet.wheelType, 'd6_random');
  assert.equal(parsedHelmet.hasWheelRoll, true);
  assert.equal(parsedHelmet.modes?.length, 5);
  assert.ok(parsedHelmet.modes![0].grantedPowers.includes('invulnerability'));
  assert.ok(parsedHelmet.modes![3].grantedPowers.includes('pulse_wave'));
  assert.ok(parsedHelmet.modes![4].grantedPowers.includes('poison'));

  // 4. Batcycle (ffgc523) -> dial modes with +Speed and PAC powers per click!
  const batcycle = {
    ...baseUnit,
    id: 'ffgc523',
    name: 'Batcycle',
    traits: [{ id: 'ef', name_en: 'EFFECT:', description_en: 'Turn Batcycle dial to any click.' }],
    dial: [
      {
        click: 1,
        speed: { value: 1, color: 'yellow' as const, power_id: 'sidestep' },
        attack: { value: 0, color: 'none' as const },
        defense: { value: 0, color: 'none' as const },
        damage: { value: 0, color: 'black' as const, power_id: 'perplex' },
      },
      {
        click: 2,
        speed: { value: 0, color: 'darkblue' as const, power_id: 'hypersonic_speed' },
        attack: { value: 0, color: 'none' as const },
        defense: { value: 0, color: 'gray' as const, power_id: 'willpower' },
        damage: { value: 0, color: 'none' as const },
      },
    ],
  };
  const parsedCycle = parseEquipmentFromUnit(batcycle);
  assert.equal(parsedCycle.wheelType, 'dial');
  assert.equal(parsedCycle.modes?.length, 2);
  assert.equal(parsedCycle.modes![0].modifiers?.speed, 1);
  assert.ok(parsedCycle.modes![0].grantedPowers.includes('sidestep'));
  assert.ok(parsedCycle.modes![0].grantedPowers.includes('perplex'));

  // 5. Soul Gem (m25aLS101) -> Sideline Active 10+, Multi-equip, +1 Def, Heals on Clearing!
  const soulGem = {
    ...baseUnit,
    dial: [],
    id: 'm25aLS101',
    name: 'Soul Gem',
    traits: [
      {
        id: 'iq',
        name_en: 'Infinity Quest',
        description_en:
          'SIDELINE ACTIVE - when a friendly characters hits with an attack roll of 10 or higher, after resolutions you may equip an Infinity Gem from your Sideline to them.',
      },
      {
        id: 'ef',
        name_en: 'EFFECT:',
        description_en:
          'Modify defense +1. When this character clears, heal them 1 click for each action token removed. // This character may be equipped with any number of Infinity Gem equipment.',
      },
    ],
  };
  const parsedSoul = parseEquipmentFromUnit(soulGem);
  assert.equal(parsedSoul.sidelineEquipMinRoll, 10);
  assert.equal(parsedSoul.healsOnClear, true);
  assert.equal(parsedSoul.allowMultipleEquip, true);
  assert.equal(parsedSoul.modifiers.defense, 1);

  const clearedRes = applyClearingPhase([
    {
      instanceId: 'soul-holder',
      unitId: hero.id,
      name: hero.name,
      points: 75,
      startingClick: 1,
      currentClick: 3,
      actionTokens: 2,
      actedThisTurn: false,
      isKO: false,
      equippedItems: [
        {
          id: 'eq-soul',
          name: 'Soul Gem',
          effect: parsedSoul.effect,
          healsOnClear: parsedSoul.healsOnClear,
        },
      ],
    },
  ]);
  assert.equal(clearedRes.units[0].actionTokens, 0);
  assert.equal(clearedRes.units[0].currentClick, 1); // healed 2 clicks (3 -> 1) for 2 removed tokens!
  assert.equal(clearedRes.healedOnClear.length, 1);

  // 6. Mjolnir (Giant Reach: 3) + Yaka Arrow (FREE 1 penetrating damage) + Lantern Ring Constructs
  const mjolnir = parseEquipmentFromUnit({
    ...baseUnit,
    id: 'cltrs001',
    name: 'Mjolnir',
    traits: [{ id: 'ef', name_en: 'EFFECT', description_en: 'Giant Reach: 3. Quake, Pulse Wave.' }],
  });
  assert.equal(mjolnir.giantReach, 3);
  const mjolnirActions = getAvailableUnitActions(
    hero,
    {
      instanceId: 'thor-1',
      unitId: hero.id,
      name: hero.name,
      points: 75,
      startingClick: 1,
      currentClick: 1,
      actionTokens: 0,
      isKO: false,
      equippedItems: [
        {
          id: 'eq-mj',
          name: 'Mjolnir',
          effect: mjolnir.effect,
          giantReach: mjolnir.giantReach,
          grantedPowers: mjolnir.grantedPowers,
        },
      ],
    },
    { phase: 'actions', turnNumber: 3, actionsUsed: 0, actionLimit: 3, hasLivingEnemies: true, hasTargetableEnemies: true }
  );
  assert.match(mjolnirActions.find((a) => a.id === 'close_attack')?.label ?? '', /Giant Reach 3/);

  const yaka = parseEquipmentFromUnit({
    ...baseUnit,
    id: 'cltrs005',
    name: 'Yaka Arrow',
    traits: [
      {
        id: 'ef',
        name_en: 'EFFECT',
        description_en:
          'FREE: Place the Yaka Arrow marker up to 4 squares away. Deal 1 penetrating damage to an opposing character on that direct line.',
      },
    ],
  });
  assert.equal(yaka.actionEffect?.kind, 'FREE');
  assert.equal(yaka.actionEffect?.dealsDamage, 1);
  assert.equal(yaka.actionEffect?.penetrating, true);

  const greenRing = parseEquipmentFromUnit({
    ...baseUnit,
    id: 'lls001',
    name: 'Green Lantern Ring',
    traits: [
      {
        id: 'ef',
        name_en: 'EFFECT:',
        description_en:
          'Willpower. // POWER: generate a Green Construct that has not been generated by this character this game. // If this character has a listed keyword, the POWER effect is activated as a FREE instead.',
      },
    ],
    associated_cards: [
      { ...baseUnit, id: 'lls012', unit_code: 'LL #s012', name: 'Sound Wave (Green)' },
      { ...baseUnit, id: 'btus009', unit_code: 'BTU #s009', name: "Catcher's Mitt (Green)" },
    ],
  });
  assert.equal(greenRing.constructPool?.length, 2);
  assert.equal(greenRing.constructFreeWithKeyword, true);
});

test('Objetos de mapa y terreno (Ligeros, Pesados, Terreno Bloqueante, Consumibles): Super Fuerza, límite 1 objeto, arrojar con Rango 0 y caída automática al perder Super Fuerza o KO', () => {
  const baseUnit = SEED_UNITS[0];
  const mapObjs = createDefaultMatchMapObjects();
  const lightObj = mapObjs.find((o) => o.kind === 'light')!;
  const heavyObj = mapObjs.find((o) => o.kind === 'heavy')!;
  const terrainObj = mapObjs.find((o) => o.kind === 'terrain_marker')!;
  const medkitObj = mapObjs.find((o) => o.kind === 'consumable')!;
  assert.ok(lightObj && heavyObj && terrainObj && medkitObj);

  const hulk = {
    ...baseUnit,
    id: 'test-hulk-obj',
    name: 'Hulk',
    range: 0,
    dial: [
      {
        click: 1,
        speed: { value: 8, color: 'lightgreen' as const, power_id: 'charge' },
        attack: { value: 11, color: 'purple' as const, power_id: 'super_strength' },
        defense: { value: 18, color: 'orange' as const, power_id: 'invulnerability' },
        damage: { value: 4, color: 'none' as const },
      },
      {
        click: 2,
        speed: { value: 7, color: 'none' as const },
        attack: { value: 10, color: 'none' as const },
        defense: { value: 17, color: 'none' as const },
        damage: { value: 3, color: 'none' as const },
      },
    ],
    traits: [],
    special_powers: [],
  };

  const hulkC1: MatchUnitState = {
    instanceId: 'hulk-1',
    unitId: hulk.id,
    name: hulk.name,
    points: 100,
    startingClick: 1,
    currentClick: 1,
    actionTokens: 0,
    isKO: false,
  };
  const hulkC2: MatchUnitState = { ...hulkC1, currentClick: 2 };

  // Clic 1 tiene Super Fuerza -> puede levantar Pesado y Terreno Bloqueante
  assert.equal(unitHasSuperStrength(hulk, hulkC1), true);
  assert.equal(canUnitPickUpMapObject(hulk, hulkC1, heavyObj).allowed, true);
  assert.equal(canUnitPickUpMapObject(hulk, hulkC1, terrainObj).allowed, true);

  // Clic 2 NO tiene Super Fuerza -> bloqueado para Pesado/Terreno, pero permitido para Ligero/Consumible
  assert.equal(unitHasSuperStrength(hulk, hulkC2), false);
  assert.equal(canUnitPickUpMapObject(hulk, hulkC2, heavyObj).allowed, false);
  assert.match(canUnitPickUpMapObject(hulk, hulkC2, heavyObj).reason ?? '', /Super Strength/i);
  assert.equal(canUnitPickUpMapObject(hulk, hulkC2, lightObj).allowed, true);
  assert.equal(canUnitPickUpMapObject(hulk, hulkC2, medkitObj).allowed, true);

  // Límite de 1 objeto en mano a la vez
  const holdingHeavy: MatchUnitState = { ...hulkC1, heldObject: { ...heavyObj, status: 'held' } };
  assert.equal(canUnitPickUpMapObject(hulk, holdingHeavy, lightObj).allowed, false);
  assert.match(canUnitPickUpMapObject(hulk, holdingHeavy, lightObj).reason ?? '', /máximo 1 objeto/i);

  // Caída automática por regla basada en estado: perder Super Fuerza (C1 -> C2) o KO suelta Objeto Pesado
  assert.deepEqual(shouldAutoDropHeldObjectOnClick(hulk, holdingHeavy, 2, false), {
    mustDrop: true,
    reason: 'lost_super_strength',
  });
  assert.deepEqual(shouldAutoDropHeldObjectOnClick(hulk, holdingHeavy, 3, true), {
    mustDrop: true,
    reason: 'ko',
  });
  // Un Objeto Ligero NO cae al cambiar de clic si sigue vivo, pero SÍ cae al KO
  const holdingLight: MatchUnitState = { ...hulkC1, heldObject: { ...lightObj, status: 'held' } };
  assert.equal(shouldAutoDropHeldObjectOnClick(hulk, holdingLight, 2, false).mustDrop, false);
  assert.equal(shouldAutoDropHeldObjectOnClick(hulk, holdingLight, 3, true).mustDrop, true);

  // Acciones en partida con Objeto Pesado en figura Rango 0 -> habilita obj-close (+2) y obj-throw (Rango 6 · 3 DAÑ)
  const actionsHeavy = getAvailableUnitActions(hulk, holdingHeavy, {
    phase: 'actions',
    turnNumber: 3,
    actionsUsed: 0,
    actionLimit: 3,
    hasLivingEnemies: true,
    hasTargetableEnemies: true,
  });
  assert.equal(actionsHeavy.find((a) => a.id === 'obj-close')?.canExecute, true);
  assert.equal(actionsHeavy.find((a) => a.id === 'obj-throw')?.canExecute, true);
  assert.match(actionsHeavy.find((a) => a.id === 'obj-throw')?.label ?? '', /Rango 6 · 3 DAÑ/);

  // Acciones con Botiquín consumible: bloqueado en Clic 1 (sano), habilitado en Clic 2 (herido)
  const medC1 = getAvailableUnitActions(
    hulk,
    { ...hulkC1, heldObject: { ...medkitObj, status: 'held' } },
    { phase: 'actions', turnNumber: 3 }
  );
  const medC2 = getAvailableUnitActions(
    hulk,
    { ...hulkC2, heldObject: { ...medkitObj, status: 'held' } },
    { phase: 'actions', turnNumber: 3 }
  );
  assert.equal(medC1.find((a) => a.id === 'obj-consume')?.canExecute, false);
  assert.equal(medC2.find((a) => a.id === 'obj-consume')?.canExecute, true);
});
