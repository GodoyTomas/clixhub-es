import test from 'node:test';
import assert from 'node:assert/strict';
import { getPacPower, PAC_BY_ID, PAC_POWERS } from '../src/data/pac-powers';
import { RULES_VERSION, RULE_SECTIONS } from '../src/data/rules-data';
import {
  analyzeSpecialAbilityAction,
  applyClearingPhase,
  applyDamageWithStopRule,
  calculateDamageAfterReducers,
  calculateDefenderEffectiveDefense,
  calculateThemeTeam,
  countPowerUsesThisTurn,
  describeClickPowersSummary,
  detectTextRollHint,
  expireEffectsForPlayerTurn,
  extractGrantedStandardPowersFromText,
  flipCoin,
  getAllActiveStandardPowerIds,
  getAvailableUnitActions,
  getEffectiveCombatStats,
  getMaxClickNumber,
  getPowerMaxUsesPerTurn,
  getPreviousValidClick,
  isUnitFirstTurnImmune,
  POINT_LIMIT_OPTIONS,
  rollFirstPlayerInitiative,
  rollMultiDice,
} from '../src/lib/match-rules';
import { detectSpecialMechanics, detectTeamUpMechanic } from '../src/lib/special-mechanics';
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
  attackerHasSafeguardMystics,
  buildPreAttackCombatContext,
  canProbTargetSide,
  OFFICIAL_ATTACK_SEQUENCE_STEPS,
  resolveAttackResolutionStep,
  unitCanUseTeamAbility,
  unitHasMystics,
  unitHasTeamAbility,
} from '../src/lib/combat-windows';
import {
  calculate2d6HitProbability,
  computeMatchSummaryStats,
  expireTerrainMarkersForPlayerTurn,
  getOpponentReactiveAlerts,
} from '../src/lib/combat-analytics';
import { validateTeamFormat } from '../src/lib/format-validator';
import { getRarityVisualStyle, getTeamAbilityBadge } from '../src/lib/visual-badges';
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
import {
  applyEndTurnTransitionToPlayers,
  applyEquipFromReserveToPlayers,
  applyPostKoCountersToPlayers,
  applySidelineSwapToPlayers,
  equippedToReserve,
  reserveToEquipped,
} from '../src/lib/match-lifecycle';
import { MatchPlayerState, MatchUnitState, SavedTeam, TerrainMarker } from '../src/types/heroclix';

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

test('calculateThemeTeam calcula keywords compartidas e iniciativa +3 fija (TTPC eliminado desde 2023)', () => {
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
  assert.equal(theme.ttpcUses, 0);

  const mixed = calculateThemeTeam(
    [{ keywords: ['Avengers'] }, { keywords: ['Justice League'] }],
    300
  );
  assert.deepEqual(mixed.sharedKeywords, []);
  assert.equal(mixed.initiativeBonus, 0);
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

  // Fase 2 (Acciones): MOVE/CLOSE permitidos; Liderazgo sigue habilitado si aún no se gastó ninguna acción, y se bloquea tras la 1ra acción
  const p2Actions = getAvailableUnitActions(leaderUnit, state, {
    phase: 'actions',
    actionsUsed: 0,
    actionLimit: 3,
    hasLivingEnemies: true,
  });
  assert.equal(p2Actions.find((a) => a.id === 'move')?.canExecute, true);
  assert.equal(p2Actions.find((a) => a.id === 'leadership')?.canExecute, true);

  const p2AfterAct = getAvailableUnitActions(leaderUnit, state, {
    phase: 'actions',
    actionsUsed: 1,
    actionLimit: 3,
    hasLivingEnemies: true,
  });
  assert.equal(p2AfterAct.find((a) => a.id === 'leadership')?.canExecute, false);
  assert.match(p2AfterAct.find((a) => a.id === 'leadership')?.disabledReason ?? '', /inicio del turno/i);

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

test('Ventanas de Combate (pre-ataque, al impactar, pre-daño): Blades, Precision Strike, Empower/Enhancement, Defend (Replace Then Modify), Police/Hydra, Batman Enemy, Battle Fury, Superman Ally y Power Cosmic', () => {
  const baseUnit = SEED_UNITS[0];

  const attackerCatalog = {
    ...baseUnit,
    id: 'cw-atk',
    name: 'Wolverine',
    range: 6,
    team_abilities: ['batman-enemy', 'superman-ally'],
    dial: [
      {
        click: 1,
        speed: { value: 9, color: 'lightgreen' as const, power_id: 'charge' },
        attack: { value: 10, color: 'red' as const, power_id: 'blades_claws_fangs' },
        defense: { value: 17, color: 'orange' as const, power_id: 'toughness' },
        damage: { value: 3, color: 'yellow' as const, power_id: 'battle_fury' },
      },
    ],
    traits: [
      {
        id: 't-ps',
        name_en: 'ADAMANTIUM EDGE',
        description_en: 'Precision Strike. Energy Explosion.',
      },
    ],
    special_powers: [],
  };

  const empowerAllyCatalog = {
    ...baseUnit,
    id: 'cw-emp',
    name: 'Cyclops',
    team_abilities: ['batman-enemy', 'police'],
    dial: [
      {
        click: 1,
        speed: { value: 8, color: 'none' as const },
        attack: { value: 12, color: 'none' as const },
        defense: { value: 17, color: 'none' as const },
        damage: { value: 3, color: 'purple' as const, power_id: 'empower' },
      },
    ],
    traits: [],
    special_powers: [],
  };

  const enhancementAllyCatalog = {
    ...baseUnit,
    id: 'cw-enh',
    name: 'Nick Fury',
    team_abilities: ['hydra'],
    dial: [
      {
        click: 1,
        speed: { value: 8, color: 'none' as const },
        attack: { value: 10, color: 'none' as const },
        defense: { value: 17, color: 'none' as const },
        damage: { value: 3, color: 'pink' as const, power_id: 'enhancement' },
      },
    ],
    traits: [],
    special_powers: [],
  };

  const defenderCatalog = {
    ...baseUnit,
    id: 'cw-def',
    name: 'Silver Surfer',
    team_abilities: ['power-cosmic', 'mystics'],
    dial: [
      {
        click: 1,
        speed: { value: 10, color: 'none' as const },
        attack: { value: 11, color: 'none' as const },
        defense: { value: 17, color: 'yellow' as const, power_id: 'super_senses' },
        damage: { value: 3, color: 'lightblue' as const, power_id: 'shape_change' },
      },
    ],
    traits: [],
    special_powers: [],
  };

  const defendAllyCatalog = {
    ...baseUnit,
    id: 'cw-def-ally',
    name: 'Captain America',
    team_abilities: [],
    dial: [
      {
        click: 1,
        speed: { value: 8, color: 'none' as const },
        attack: { value: 11, color: 'none' as const },
        defense: { value: 19, color: 'brown' as const, power_id: 'defend' },
        damage: { value: 3, color: 'none' as const },
      },
    ],
    traits: [],
    special_powers: [],
  };

  const unitMap = new Map<string, typeof baseUnit>([
    [attackerCatalog.id, attackerCatalog],
    [empowerAllyCatalog.id, empowerAllyCatalog],
    [enhancementAllyCatalog.id, enhancementAllyCatalog],
    [defenderCatalog.id, defenderCatalog],
    [defendAllyCatalog.id, defendAllyCatalog],
  ]);

  const atkState: MatchUnitState = {
    instanceId: 'u-atk',
    unitId: attackerCatalog.id,
    name: attackerCatalog.name,
    points: 80,
    startingClick: 1,
    currentClick: 1,
    actionTokens: 0,
    isKO: false,
    equippedItems: [
      {
        id: 'eq-precision',
        name: 'Precision Blade',
        effect: 'Precision Strike.',
        grantedPowers: ['precision_strike'],
      },
    ],
  };
  const empState: MatchUnitState = {
    instanceId: 'u-emp',
    unitId: empowerAllyCatalog.id,
    name: empowerAllyCatalog.name,
    points: 60,
    startingClick: 1,
    currentClick: 1,
    actionTokens: 0,
    isKO: false,
    equippedItems: [
      {
        id: 'eq-blue-ring',
        name: 'Blue Lantern Ring',
        effect: 'Empower. Friendly characters using this Empower also modify attack +1.',
        grantedPowers: ['empower'],
      },
    ],
  };
  const enhState: MatchUnitState = {
    instanceId: 'u-enh',
    unitId: enhancementAllyCatalog.id,
    name: enhancementAllyCatalog.name,
    points: 50,
    startingClick: 1,
    currentClick: 1,
    actionTokens: 0,
    isKO: false,
  };
  const defState: MatchUnitState = {
    instanceId: 'u-def',
    unitId: defenderCatalog.id,
    name: defenderCatalog.name,
    points: 120,
    startingClick: 1,
    currentClick: 1,
    actionTokens: 1,
    inHindering: true,
    isKO: false,
  };
  const defAllyState: MatchUnitState = {
    instanceId: 'u-def-ally',
    unitId: defendAllyCatalog.id,
    name: defendAllyCatalog.name,
    points: 75,
    startingClick: 1,
    currentClick: 1,
    actionTokens: 0,
    isKO: false,
  };

  // 1. CLOSE attack context: Blades + Precision Strike + Battle Fury (anula Shape Change!) + Empower (con Blue Lantern Ring +1 ATQ/+1 DAÑ) + Batman Enemy (10 -> 12) + Defend (17 -> 19) + Power Cosmic SAFEGUARD: Outwit + Mystics
  const closeCtx = buildPreAttackCombatContext({
    attacker: atkState,
    attackerUnit: attackerCatalog,
    attackerAllies: [atkState, empState, enhState],
    defender: defState,
    defenderUnit: defenderCatalog,
    defenderAllies: [defState, defAllyState],
    attackKind: 'close',
    actionId: 'close_attack',
    unitMap,
  });
  assert.equal(closeCtx.attackerHasBlades, true);
  assert.equal(closeCtx.attackerHasPrecisionStrike, true);
  assert.equal(closeCtx.attackerHasBattleFury, true);
  assert.equal(closeCtx.attackerIgnoresHindering, true); // Superman Ally TA!
  assert.equal(closeCtx.defenderHasShapeChange, false); // Ignored by Battle Fury!
  assert.equal(closeCtx.attackerIgnoresShapeChange, true);
  assert.equal(closeCtx.defenderHasSafeguardOutwit, true); // Power Cosmic!
  assert.equal(closeCtx.defenderHasSuperSenses, true);
  assert.equal(closeCtx.defenderHasMystics, true);
  assert.equal(closeCtx.damageSupportAllies.length, 1);
  assert.equal(closeCtx.damageSupportAllies[0].kind, 'empower');
  assert.equal(closeCtx.damageSupportAllies[0].attackDelta, 1); // Blue Lantern Ring bonus!
  assert.equal(closeCtx.damageSupportAllies[0].damageDelta, 1);
  assert.equal(closeCtx.attackReplaceAllies.length, 1);
  assert.equal(closeCtx.attackReplaceAllies[0].replaceValue, 12); // Batman Enemy TA!
  assert.equal(closeCtx.defendAllies.length, 1);
  assert.equal(closeCtx.defendAllies[0].replaceValue, 19); // Defend!

  // 2. RANGE attack context: Enhancement + Police/Hydra (-1 DEF each)
  const rangeCtx = buildPreAttackCombatContext({
    attacker: atkState,
    attackerUnit: attackerCatalog,
    attackerAllies: [atkState, empState, enhState],
    defender: defState,
    defenderUnit: defenderCatalog,
    defenderAllies: [defState, defAllyState],
    attackKind: 'range',
    actionId: 'range_attack',
    unitMap,
  });
  assert.equal(rangeCtx.attackerHasBlades, false); // Blades is CLOSE only
  assert.equal(rangeCtx.damageSupportAllies.length, 1);
  assert.equal(rangeCtx.damageSupportAllies[0].kind, 'enhancement');
  assert.equal(rangeCtx.policeHydraAllies.length, 2); // Cyclops (Police) + Nick Fury (Hydra)!

  // 3. Replace Then Modify for Defend + Ignore Hindering (Superman Ally) + Police/Hydra (-2 DEF)
  const defWithCombatReflexes = {
    ...defenderCatalog,
    dial: [
      {
        ...defenderCatalog.dial[0],
        defense: { value: 17, color: 'lightgreen' as const, power_id: 'combat_reflexes' },
      },
    ],
  };
  const closeDefCalc = calculateDefenderEffectiveDefense(defWithCombatReflexes, defState, 'close', {
    defendReplacePrintedDef: 19,
  });
  assert.equal(closeDefCalc.defense, 21); // 17 replaced by 19, THEN +2 Combat Reflexes = 21!

  const rangeDefIgnoreHind = calculateDefenderEffectiveDefense(defenderCatalog, defState, 'range', {
    ignoreHindering: true,
    extraDefenseDelta: -2,
  });
  assert.equal(rangeDefIgnoreHind.defense, 15); // 17 (Hindering +1 ignored!) - 2 Police/Hydra = 15

  // 4. Precision Strike enforces minimum 1 damage against Invulnerability, Invincible AND Impervious 5-6!
  const invulnClick = {
    click: 1,
    speed: { value: 8, color: 'none' as const },
    attack: { value: 10, color: 'none' as const },
    defense: { value: 18, color: 'orange' as const, power_id: 'invulnerability' },
    damage: { value: 3, color: 'none' as const },
  };
  const impervClick = {
    ...invulnClick,
    defense: { value: 18, color: 'purple' as const, power_id: 'impervious' },
  };
  const invincClick = {
    ...invulnClick,
    defense: { value: 18, color: 'pink' as const, power_id: 'invincible' },
  };
  assert.equal(
    calculateDamageAfterReducers(2, false, invulnClick, [], false, [], false).finalDamage,
    0
  );
  assert.equal(
    calculateDamageAfterReducers(2, false, invulnClick, [], false, [], true).finalDamage,
    1
  );
  assert.equal(
    calculateDamageAfterReducers(3, false, impervClick, [], true, [], false).finalDamage,
    0
  );
  assert.equal(
    calculateDamageAfterReducers(3, false, impervClick, [], true, [], true).finalDamage,
    1
  );
  assert.equal(
    calculateDamageAfterReducers(2, false, invincClick, [], false, [], true).finalDamage,
    1
  );

  // 5. Power Cosmic grants Willpower in Phase 1 & Energy Explosion shows as RANGE action in Phase 2
  assert.equal(unitHasTeamAbility(defenderCatalog, 'power-cosmic'), true);
  const defP1Actions = getAvailableUnitActions(defenderCatalog, defState, {
    phase: 'beginning',
    turnNumber: 3,
    hasLivingEnemies: true,
    hasTargetableEnemies: true,
  });
  assert.equal(defP1Actions.find((a) => a.id === 'willpower')?.canExecute, true);

  const eeUnit = {
    ...baseUnit,
    id: 'cw-ee',
    name: 'Iron Man',
    range: 6,
    dial: [
      {
        click: 1,
        speed: { value: 8, color: 'none' as const },
        attack: { value: 11, color: 'orange' as const, power_id: 'energy_explosion' },
        defense: { value: 18, color: 'none' as const },
        damage: { value: 3, color: 'none' as const },
      },
    ],
    traits: [],
    special_powers: [],
  };
  const eeActions = getAvailableUnitActions(
    eeUnit,
    { ...atkState, unitId: eeUnit.id, name: eeUnit.name },
    { phase: 'actions', turnNumber: 3, hasLivingEnemies: true, hasTargetableEnemies: true }
  );
  assert.equal(eeActions.find((a) => a.id === 'energy_explosion')?.canExecute, true);
});

test('Secuencia Oficial de Ataque HeroClix 2026 (resolveAttackResolutionStep): orden exacto Prob → Super Senses → Mastermind → Blades → Impervious → Aplicar → Post-resolución y salto automático', () => {
  assert.equal(OFFICIAL_ATTACK_SEQUENCE_STEPS.length, 8);

  const baseParams = {
    applied: false,
    hit: true,
    evaded: null as boolean | null,
    probWindowClosed: false,
    hasAnyProbAvailable: true,
    hasSuperSenses: true,
    hasMastermind: true,
    mastermindResolved: false,
    hasLivingMastermindAlly: true,
    canRollBladesNow: true,
    bladesResolved: false,
    damageType: 'normal' as const,
    recipientHasImpervious: true,
    imperviousSaved: null as boolean | null,
    attackerName: 'Wolverine',
    defenderName: 'Spider-Man',
    recipientName: 'Spider-Man',
    attackerPlayerName: 'Jugador 1',
    defenderPlayerName: 'Jugador 2',
  };

  // Paso 4: Prob Control sobre 2d6 (como el ataque IMPACTÓ, decide el Defensor ANTES de Super Senses/Blades!)
  const s4 = resolveAttackResolutionStep(baseParams);
  assert.equal(s4.stepId, 'prob_window');
  assert.equal(s4.stepNumber, 4);
  assert.equal(s4.actorSide, 'defender');

  // Paso 5a: Super Senses (Defensor) ANTES de Mastermind y Blades!
  const s5a = resolveAttackResolutionStep({ ...baseParams, probWindowClosed: true });
  assert.equal(s5a.stepId, 'super_senses');
  assert.equal(s5a.stepNumber, 5);
  assert.equal(s5a.actorSide, 'defender');

  // Si Super Senses EVADE -> salta directo a Post-Resolución (NO Mastermind, NO Blades, NO Impervious!)
  const evadedStep = resolveAttackResolutionStep({
    ...baseParams,
    probWindowClosed: true,
    evaded: true,
  });
  assert.equal(evadedStep.stepId, 'post_resolution');
  assert.equal(evadedStep.stepNumber, 8);

  // Paso 5b: Si Super Senses falla -> Mastermind (Defensor) ANTES de Blades!
  const s5b = resolveAttackResolutionStep({
    ...baseParams,
    probWindowClosed: true,
    evaded: false,
  });
  assert.equal(s5b.stepId, 'mastermind');
  assert.equal(s5b.actorSide, 'defender');

  // Paso 6: Tras resolver Mastermind -> Blades/Claws/Fangs (Atacante) ANTES de Impervious!
  const s6 = resolveAttackResolutionStep({
    ...baseParams,
    probWindowClosed: true,
    evaded: false,
    mastermindResolved: true,
  });
  assert.equal(s6.stepId, 'blades');
  assert.equal(s6.stepNumber, 6);
  assert.equal(s6.actorSide, 'attacker');

  // Paso 7a: Tras resolver Blades -> Impervious en el receptor final (Defensor)!
  const s7a = resolveAttackResolutionStep({
    ...baseParams,
    probWindowClosed: true,
    evaded: false,
    mastermindResolved: true,
    bladesResolved: true,
  });
  assert.equal(s7a.stepId, 'impervious');
  assert.equal(s7a.stepNumber, 7);
  assert.equal(s7a.actorSide, 'defender');

  // Paso 7b: Tras resolver Impervious -> Aplicar daño final!
  const s7b = resolveAttackResolutionStep({
    ...baseParams,
    probWindowClosed: true,
    evaded: false,
    mastermindResolved: true,
    bladesResolved: true,
    imperviousSaved: false,
  });
  assert.equal(s7b.stepId, 'apply_damage');
  assert.equal(s7b.stepNumber, 7);

  // Paso 8: Tras aplicar daño -> Post-resolución!
  const s8 = resolveAttackResolutionStep({
    ...baseParams,
    probWindowClosed: true,
    evaded: false,
    mastermindResolved: true,
    bladesResolved: true,
    imperviousSaved: false,
    applied: true,
  });
  assert.equal(s8.stepId, 'post_resolution');
  assert.equal(s8.stepNumber, 8);

  // Salto automático: sin Prob, sin Super Senses, sin Mastermind, sin Blades, sin Impervious -> directo a Aplicar Daño!
  const direct = resolveAttackResolutionStep({
    ...baseParams,
    hasAnyProbAvailable: false,
    hasSuperSenses: false,
    hasMastermind: false,
    canRollBladesNow: false,
    recipientHasImpervious: false,
  });
  assert.equal(direct.stepId, 'apply_damage');

  // Ataque fallado tras cerrar Prob -> directo a Confirmar Fallo (salta Super Senses / Blades / Impervious!)
  const missed = resolveAttackResolutionStep({
    ...baseParams,
    hit: false,
    probWindowClosed: true,
  });
  assert.equal(missed.stepId, 'apply_damage');
});

test('Herramientas Pro de Mesa y Torneo: Probabilidad 2d6 exacta, Alertas Reactivas, Marcadores Temporales, Validador de Formato (Modern/Pulp/Prime/Sideline) y Resumen MVP', () => {
  // 1. Probabilidad 2d6 exacta (respetando Critical Miss 1-1 y Critical Hit 6-6)
  const p7 = calculate2d6HitProbability(10, 17); // necesita 7+ -> 21/36 = 58.3%
  assert.equal(p7.neededRoll, 7);
  assert.equal(p7.hitPercent, 58.3);
  assert.equal(p7.hitWithProbPercent, 82.6);

  const p2 = calculate2d6HitProbability(15, 17); // necesita 2+ pero 1-1 SIEMPRE falla -> 35/36 = 97.2%
  assert.equal(p2.hitPercent, 97.2);

  const p15 = calculate2d6HitProbability(5, 20); // solo impacta con 6-6 Critical Hit -> 1/36 = 2.8%
  assert.equal(p15.hitPercent, 2.8);
  assert.equal(p15.verdict, 'solo_crit');

  // 2. Expiración automática de marcadores temporales (Barrier/Smoke expiran; Water/Debris quedan)
  const markers = [
    { id: 'm1', kind: 'barrier' as const, label: 'Barrier', count: 4, ownerPlayerId: 'p1' as const, expiresOnPlayerId: 'p1' as const },
    { id: 'm2', kind: 'smoke' as const, label: 'Smoke', count: 6, ownerPlayerId: 'p2' as const, expiresOnPlayerId: 'p2' as const },
    { id: 'm3', kind: 'water' as const, label: 'Agua', count: 1, ownerPlayerId: 'p1' as const },
  ];
  const expP1 = expireTerrainMarkersForPlayerTurn(markers, 'p1');
  assert.equal(expP1.expired.length, 1);
  assert.equal(expP1.expired[0].id, 'm1');
  assert.equal(expP1.remaining.length, 2);

  // 3. Alertas reactivas del defensor
  const baseUnit = SEED_UNITS[0];
  const reactiveUnit = {
    ...baseUnit,
    id: 'ra-spidey',
    name: 'Spider-Man',
    team_abilities: ['mystics', 'power-cosmic'],
    dial: [
      {
        click: 1,
        speed: { value: 10, color: 'none' as const },
        attack: { value: 11, color: 'none' as const },
        defense: { value: 18, color: 'yellow' as const, power_id: 'super_senses' },
        damage: { value: 3, color: 'lightblue' as const, power_id: 'shape_change' },
      },
    ],
  };
  const alerts = getOpponentReactiveAlerts(
    [
      {
        instanceId: 'ra-1',
        unitId: reactiveUnit.id,
        name: reactiveUnit.name,
        points: 75,
        startingClick: 1,
        currentClick: 1,
        actionTokens: 0,
        isKO: false,
      },
    ],
    new Map([[reactiveUnit.id, reactiveUnit]])
  );
  assert.equal(alerts.length, 1);
  assert.ok(alerts[0].tags.some((t) => t.id === 'sc'));
  assert.ok(alerts[0].tags.some((t) => t.id === 'ss'));
  assert.ok(alerts[0].tags.some((t) => t.id === 'mys'));
  assert.ok(alerts[0].tags.some((t) => t.id === 'sg'));

  // 4. Validador Oficial de Torneo (Modern / Pulp / Prime / Sideline / Multi-equip)
  const primeA = { ...baseUnit, id: 'val-p1', unit_code: 'SET-001b', name: 'Batman Prime', rarity: 'Prime' as const, formats: ['Modern' as const] };
  const primeB = { ...baseUnit, id: 'val-p2', unit_code: 'SET-002b', name: 'Joker Prime', rarity: 'Prime' as const, formats: ['Modern' as const] };
  const chaseU = { ...baseUnit, id: 'val-ch', unit_code: 'SET-060', name: 'Thor Chase', rarity: 'Chase' as const, formats: ['Modern' as const] };
  const valMap = new Map<string, typeof baseUnit>([
    [primeA.id, primeA],
    [primeB.id, primeB],
    [chaseU.id, chaseU],
  ]);

  const twoPrimesRes = validateTeamFormat({
    members: [
      { instanceId: 'i1', unitId: primeA.id, unitCode: primeA.unit_code, name: primeA.name, expansionCode: 'SET', imageUrl: '', selectedPoints: 100, startingClick: 1, keywords: [], teamAbilities: [] },
      { instanceId: 'i2', unitId: primeB.id, unitCode: primeB.unit_code, name: primeB.name, expansionCode: 'SET', imageUrl: '', selectedPoints: 100, startingClick: 1, keywords: [], teamAbilities: [] },
    ],
    sideline: [],
    equipment: [],
    pointLimit: 300,
    format: 'Modern',
    unitMap: valMap,
  });
  assert.equal(twoPrimesRes.isLegal, false);
  assert.ok(twoPrimesRes.errors.some((e) => e.id === 'prime-limit'));

  const pulpChaseRes = validateTeamFormat({
    members: [
      { instanceId: 'i3', unitId: chaseU.id, unitCode: chaseU.unit_code, name: chaseU.name, expansionCode: 'SET', imageUrl: '', selectedPoints: 120, startingClick: 1, keywords: [], teamAbilities: [] },
    ],
    sideline: [],
    equipment: [],
    pointLimit: 300,
    format: 'Pulp',
    unitMap: valMap,
  });
  assert.equal(pulpChaseRes.isLegal, false);
  assert.ok(pulpChaseRes.errors.some((e) => e.id === 'pulp-i3'));

  // 5. Resumen Post-Partida MVP & WhatsApp + Emblemas de rareza / TA
  const summary = computeMatchSummaryStats(
    {
      teamName: 'Avengers',
      pointLimit: 300,
      turnNumber: 6,
      myVictoryPoints: 200,
      opponentVictoryPoints: 75,
      timerSecondsRemaining: 1200,
      timerDurationSeconds: 3000,
      units: [],
      updatedAt: new Date().toISOString(),
      players: [
        {
          id: 'p1',
          name: 'Tomás',
          teamName: 'Avengers',
          accent: 'sky',
          pointLimit: 300,
          themeKeywords: ['Avengers'],
          ttpcTotal: 2,
          ttpcUsed: 1,
          manualVictoryPoints: 0,
          units: [
            { instanceId: 'u1', unitId: 'a', name: 'Iron Man', points: 100, startingClick: 1, currentClick: 2, actionTokens: 0, isKO: false },
          ],
        },
        {
          id: 'p2',
          name: 'Lucas',
          teamName: 'X-Men',
          accent: 'rose',
          pointLimit: 300,
          themeKeywords: ['X-Men'],
          ttpcTotal: 2,
          ttpcUsed: 0,
          manualVictoryPoints: 0,
          units: [
            { instanceId: 'u2', unitId: 'b', name: 'Wolverine', points: 100, startingClick: 1, currentClick: 7, actionTokens: 0, isKO: true },
          ],
        },
      ],
      log: [
        { id: 'l1', timestamp: '10:00', turn: 3, playerName: 'Tomás', category: 'dice', message: '🎲 Iron Man → Wolverine: CRITICAL HIT! (Doble 6)' },
        { id: 'l2', timestamp: '10:01', turn: 3, playerName: 'Tomás', category: 'ko', message: '💀 Wolverine KO por Iron Man' },
      ],
    },
    200,
    75
  );
  assert.equal(summary.winnerSide, 'p1');
  assert.equal(summary.critHits, 1);
  assert.equal(summary.totalKOs, 1);
  assert.equal(summary.mvp?.name, 'Iron Man');
  assert.match(summary.whatsappText, /ClixHub ES/);
  assert.match(summary.whatsappText, /MVP:/);

  assert.equal(getRarityVisualStyle('Chase').short, 'CHASE');
  assert.equal(getTeamAbilityBadge('power-cosmic').icon, '🌌');
});

test('Regresión Poderes Blancos, Traits, FREE Range Attack (Return of Bruce Wayne) y múltiples usos / resets de Prob, Perplex y Outwit', () => {
  const baseUnit = SEED_UNITS[0];

  // 1. Poder blanco con FREE: Make a range attack + poderes PAC otorgados en blanco y en trait (NO incluye poderes negados!)
  const motBatman = {
    ...baseUnit,
    id: 'mot-bat-test',
    name: 'Batman (Return of Bruce Wayne)',
    range: 5,
    dial: [
      {
        click: 1,
        speed: { value: 9, color: 'white' as const, special_power_id: 'sp-spd' },
        attack: { value: 11, color: 'white' as const, special_power_id: 'sp-atk' },
        defense: { value: 18, color: 'white' as const, special_power_id: 'sp-def' },
        damage: { value: 3, color: 'white' as const, special_power_id: 'sp-dmg' },
      },
    ],
    traits: [
      {
        id: 't-pw',
        name_en: 'OMEGA TIME',
        powers: ['pulse_wave'],
        description_en: 'Pulse Wave. Opposing characters can\'t use Super Senses. SAFEGUARD: Outwit.',
      },
    ],
    special_powers: [
      {
        id: 'sp-spd',
        slot: 'speed' as const,
        name_en: 'BLACK ROSE',
        powers: ['sidestep'],
        description_en: 'Sidestep, Leap/Climb.',
      },
      {
        id: 'sp-atk',
        slot: 'attack' as const,
        name_en: 'BATARANG VOLLEY',
        description_en: 'Precision Strike. FREE: Make a range attack dealing penetrating damage.',
      },
      {
        id: 'sp-def',
        slot: 'defense' as const,
        name_en: 'ARMOR OF TIME',
        description_en: 'Invulnerability, Combat Reflexes.',
      },
      {
        id: 'sp-dmg',
        slot: 'damage' as const,
        name_en: 'MASTER TACTICIAN',
        description_en: 'Perplex, Outwit, Probability Control. Batman may use Perplex twice per turn.',
      },
    ],
  };

  const batState: MatchUnitState = {
    instanceId: 'bat-1',
    unitId: motBatman.id,
    name: motBatman.name,
    points: 85,
    startingClick: 1,
    currentClick: 1,
    actionTokens: 0,
    isKO: false,
  };

  // getAllActiveStandardPowerIds extrae TODOS los poderes estándar de cajas blancas y traits, SIN falsos positivos de frases negativas!
  const allP = getAllActiveStandardPowerIds(motBatman, batState);
  assert.equal(allP.has('pulse_wave'), true);
  assert.equal(allP.has('sidestep'), true);
  assert.equal(allP.has('leap_climb'), true);
  assert.equal(allP.has('precision_strike'), true);
  assert.equal(allP.has('invulnerability'), true);
  assert.equal(allP.has('combat_reflexes'), true);
  assert.equal(allP.has('perplex'), true);
  assert.equal(allP.has('outwit'), true);
  assert.equal(allP.has('probability_control'), true);
  // "Opposing characters can't use Super Senses" NO debe otorgar Super Senses a Batman!
  assert.equal(allP.has('super_senses'), false);
  assert.deepEqual(
    extractGrantedStandardPowersFromText('Opposing characters can\'t use Shape Change. SAFEGUARD: Outwit.'),
    []
  );

  // analyzeSpecialAbilityAction detecta FREE: Make a range attack como requiresTarget='enemy' + attackKind='range' + isFree=true!
  const parsedRange = analyzeSpecialAbilityAction(
    'Precision Strike. FREE: Make a range attack dealing penetrating damage.',
    undefined,
    5
  );
  assert.equal(parsedRange.isFree, true);
  assert.equal(parsedRange.isCosted, false);
  assert.equal(parsedRange.requiresTarget, 'enemy');
  assert.equal(parsedRange.attackKind, 'range');
  assert.equal(parsedRange.isPenetrating, true);

  // También detecta daño directo sin tirada (ej. mot033 Batman Smoke Cloud 1 penetrating damage)
  const parsedDirect = analyzeSpecialAbilityAction(
    'Smoke Cloud as FREE. After resolutions deal 1 penetrating damage to opposing characters occupying those markers.',
    undefined,
    5
  );
  assert.equal(parsedDirect.requiresTarget, 'enemy');
  assert.deepEqual(parsedDirect.directDamage, { amount: 1, damageType: 'penetrating' });

  // En acciones disponibles: el poder especial FREE de ataque a distancia pide objetivo enemigo y NO cobra ficha!
  const actions = getAvailableUnitActions(motBatman, batState, {
    phase: 'actions',
    turnNumber: 3,
    actionsUsed: 0,
    actionLimit: 3,
    hasLivingEnemies: true,
    hasTargetableEnemies: true,
  });
  const spAtk = actions.find((a) => a.id === 'special:sp-atk');
  assert.ok(spAtk);
  assert.equal(spAtk!.canExecute, true);
  assert.equal(spAtk!.requiresTarget, 'enemy');
  assert.equal(spAtk!.attackKind, 'range');
  assert.equal(spAtk!.costsActionToken, false);
  assert.equal(spAtk!.isPenetrating, true);

  // Y además Perplex, Outwit, Pulse Wave, Sidestep y Probability Control aparecen todos habilitados desde caja blanca/trait!
  assert.equal(actions.find((a) => a.id === 'perplex')?.canExecute, true);
  assert.equal(actions.find((a) => a.id === 'outwit')?.canExecute, true);
  assert.equal(actions.find((a) => a.id === 'pulse_wave')?.canExecute, true);
  assert.equal(actions.find((a) => a.id === 'sidestep')?.canExecute, true);
  assert.ok(actions.some((a) => a.id === 'probability_control_info'));

  // Perplex "twice per turn": después de 1 uso sigue habilitado (1/2); después de 2 usos se bloquea (2/2)!
  assert.equal(getPowerMaxUsesPerTurn(motBatman, batState, 'perplex'), 2);
  assert.equal(getPowerMaxUsesPerTurn(motBatman, batState, 'outwit'), 1);
  assert.equal(countPowerUsesThisTurn(['perplex'], 'perplex'), 1);
  const after1Perplex = getAvailableUnitActions(
    motBatman,
    { ...batState, usedFreePowersThisTurn: ['perplex'] },
    { phase: 'actions', turnNumber: 3, hasLivingEnemies: true, hasTargetableEnemies: true }
  );
  assert.equal(after1Perplex.find((a) => a.id === 'perplex')?.canExecute, true);
  const after2Perplex = getAvailableUnitActions(
    motBatman,
    { ...batState, usedFreePowersThisTurn: ['perplex', 'perplex'] },
    { phase: 'actions', turnNumber: 3, hasLivingEnemies: true, hasTargetableEnemies: true }
  );
  assert.equal(after2Perplex.find((a) => a.id === 'perplex')?.canExecute, false);

  // Reductor y Combat Reflexes desde caja blanca (defensa): +2 CLOSE y -2 Invulnerability!
  const closeDef = calculateDefenderEffectiveDefense(motBatman, batState, 'close');
  assert.equal(closeDef.defense, 20); // 18 + 2 Combat Reflexes (desde caja blanca!)
  const reduced = calculateDamageAfterReducers(
    3,
    false,
    motBatman.dial[0],
    [],
    false,
    Array.from(allP),
    false
  );
  assert.equal(reduced.finalDamage, 1); // 3 - 2 Invulnerability (desde caja blanca!)
});

test('Team Abilities Defenders, Justice Society, Wild Cards y Mystics (1 daño penetrante vs Invincible, no copiable, aura SAFEGUARD)', () => {
  const baseUnit = SEED_UNITS[0];

  const drStrange = {
    ...baseUnit,
    id: 'ta-strange',
    name: 'Doctor Strange',
    team_abilities: ['defenders', 'mystics'],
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

  const hulkDef = {
    ...baseUnit,
    id: 'ta-hulk-def',
    name: 'Hulk (Defender)',
    team_abilities: ['defenders'],
    dial: [
      {
        click: 1,
        speed: { value: 8, color: 'none' as const },
        attack: { value: 12, color: 'none' as const },
        defense: { value: 19, color: 'pink' as const, power_id: 'invincible' },
        damage: { value: 4, color: 'none' as const },
      },
    ],
    traits: [],
    special_powers: [],
  };

  const spideyWild = {
    ...baseUnit,
    id: 'ta-spidey-wc',
    name: 'Spider-Man (Wild Card)',
    team_abilities: ['spider-man'],
    dial: [
      {
        click: 1,
        speed: { value: 10, color: 'none' as const },
        attack: { value: 11, color: 'none' as const },
        defense: { value: 17, color: 'none' as const },
        damage: { value: 3, color: 'none' as const },
      },
    ],
    traits: [],
    special_powers: [],
  };

  const witchhunterBatman = {
    ...baseUnit,
    id: 'ta-witch-bat',
    name: 'Batman Witchhunter',
    team_abilities: [],
    dial: [
      {
        click: 1,
        speed: { value: 8, color: 'none' as const },
        attack: { value: 11, color: 'none' as const },
        defense: { value: 17, color: 'none' as const },
        damage: { value: 3, color: 'white' as const, special_power_id: 'sp-wh' },
      },
    ],
    traits: [],
    special_powers: [
      {
        id: 'sp-wh',
        slot: 'damage' as const,
        name_en: 'WITCHHUNTER',
        description_en: 'Enhancement. // Batman and adjacent friendly characters have SAFEGUARD: [ta:mystics].',
      },
    ],
  };

  const map = new Map<string, typeof baseUnit>([
    [drStrange.id, drStrange],
    [hulkDef.id, hulkDef],
    [spideyWild.id, spideyWild],
    [witchhunterBatman.id, witchhunterBatman],
  ]);

  const sStrange: MatchUnitState = { instanceId: 'u-st', unitId: drStrange.id, name: drStrange.name, points: 90, startingClick: 1, currentClick: 1, actionTokens: 0, isKO: false };
  const sHulk: MatchUnitState = { instanceId: 'u-hk', unitId: hulkDef.id, name: hulkDef.name, points: 120, startingClick: 1, currentClick: 1, actionTokens: 0, isKO: false };
  const sSpidey: MatchUnitState = { instanceId: 'u-sp', unitId: spideyWild.id, name: spideyWild.name, points: 75, startingClick: 1, currentClick: 1, actionTokens: 0, isKO: false };
  const sBat: MatchUnitState = { instanceId: 'u-bt', unitId: witchhunterBatman.id, name: witchhunterBatman.name, points: 60, startingClick: 1, currentClick: 1, actionTokens: 0, isKO: false };

  // 1. Defenders TA: Doctor Strange (Def 17) comparte Defensa 19 de Hulk (Defenders TA) pasivamente!
  const ctxDef = buildPreAttackCombatContext({
    attacker: sHulk,
    attackerUnit: hulkDef,
    attackerAllies: [sHulk],
    defender: sStrange,
    defenderUnit: drStrange,
    defenderAllies: [sStrange, sHulk],
    attackKind: 'close',
    actionId: 'close_attack',
    unitMap: map,
  });
  assert.equal(ctxDef.defendAllies.length, 1);
  assert.equal(ctxDef.defendAllies[0].replaceValue, 19);
  assert.match(ctxDef.defendAllies[0].label, /TA Defenders/);
  assert.equal(ctxDef.defenderHasMystics, true);

  // 2. Wild Card (Spider-Man) PUEDE copiar Defenders TA (copiable), pero NO puede copiar Mystics (uncopyable)!
  assert.equal(unitCanUseTeamAbility(spideyWild, sSpidey, 'defenders', [sSpidey, sHulk, sStrange], map), true);
  assert.equal(unitCanUseTeamAbility(spideyWild, sSpidey, 'mystics', [sSpidey, sHulk, sStrange], map), false);
  assert.equal(unitHasMystics(spideyWild, sSpidey), false);

  // 3. Mystics (1 daño penetrante) es reducido a 0 por Invincible del atacante, pero pasa Toughness/Invulnerability!
  const mysticsVsInvincible = calculateDamageAfterReducers(1, true, hulkDef.dial[0], [], false, [], false);
  assert.equal(mysticsVsInvincible.finalDamage, 0);

  // 4. Aura SAFEGUARD: [ta:mystics] de Batman Witchhunter protege a un aliado atacante de Mystics!
  assert.equal(attackerHasSafeguardMystics(sSpidey, spideyWild, [sSpidey, sBat], map), true);
  const ctxProtected = buildPreAttackCombatContext({
    attacker: sSpidey,
    attackerUnit: spideyWild,
    attackerAllies: [sSpidey, sBat],
    defender: sStrange,
    defenderUnit: drStrange,
    defenderAllies: [sStrange],
    attackKind: 'close',
    actionId: 'close_attack',
    unitMap: map,
  });
  assert.equal(ctxProtected.attackerSafeguardMystics, true);
  assert.equal(ctxProtected.defenderHasMystics, false);
});

test('Iniciativa 2d6 con Equipo Temático (Regla Oficial 2023-2026 §23.2): bono fijo +3 sin importar cantidad de figuras y re-tirada automática de empates', () => {
  // 2 figuras temáticas = +3 fijo; 5 figuras temáticas = +3 fijo (NO +5)
  const twoFigs = calculateThemeTeam(
    [{ keywords: ['Batman Family'] }, { keywords: ['Batman Family'] }],
    300
  );
  assert.equal(twoFigs.initiativeBonus, 3);

  const fiveFigs = calculateThemeTeam(
    Array.from({ length: 5 }, () => ({ keywords: ['Avengers'] })),
    500
  );
  assert.equal(fiveFigs.initiativeBonus, 3);

  // Equipo NO temático = +0
  const nonTheme = calculateThemeTeam(
    [{ keywords: ['Avengers'] }, { keywords: ['Justice League'] }],
    300
  );
  assert.equal(nonTheme.initiativeBonus, 0);

  // Simular 1 empate exacto (P1 saca 3+2 + 3 = 8 vs P2 saca 4+4 + 0 = 8), luego P1 gana (4+3 + 3 = 10 vs P2 5+3 + 0 = 8)
  const riggedDice = [3, 2, 4, 4, 4, 3, 5, 3];
  let idx = 0;
  const initRes = rollFirstPlayerInitiative(3, 0, () => riggedDice[idx++] ?? 4);
  assert.equal(initRes.tieRounds.length, 1);
  assert.equal(initRes.tieRounds[0].p1Total, 8);
  assert.equal(initRes.tieRounds[0].p2Total, 8);
  assert.equal(initRes.p1Total, 10);
  assert.equal(initRes.p2Total, 8);
  assert.equal(initRes.winner, 'p1');
});

test('Flujo completo Return of Bruce Wayne + Utility Belt (POWER) + ataques FREE de equipo y One-Shot (Shark Repellent)', () => {
  const baseUnit = SEED_UNITS[0];

  // 1. Equipo con FREE: Make a range attack -> parsea attackKind='range' y exige objetivo enemigo!
  const freeRangeWeapon = parseEquipmentFromUnit({
    ...baseUnit,
    dial: [],
    id: 'eq-free-range',
    name: 'Plasma Batarang',
    traits: [
      {
        id: 'ef',
        name_en: 'EFFECT',
        description_en: 'FREE: Make a range attack dealing penetrating damage.',
      },
    ],
  });
  assert.equal(freeRangeWeapon.actionEffect?.kind, 'FREE');
  assert.equal(freeRangeWeapon.actionEffect?.attackKind, 'range');
  assert.equal(freeRangeWeapon.actionEffect?.penetrating, true);

  // 2. Batman tras POWER: Equipar Utility Belt (actedThisTurn=true, 1 ficha) -> FREE Range Attack de equipo + Shark Repellent FREE Force Blast siguen disponibles y piden objetivo enemigo!
  const batAfterEquip: MatchUnitState = {
    instanceId: 'bat-swap-1',
    unitId: baseUnit.id,
    name: 'Batman (MOT #017)',
    points: 60,
    startingClick: 1,
    currentClick: 1,
    actionTokens: 1,
    actedThisTurn: true,
    isKO: false,
    equippedItems: [
      {
        id: 'eq-ub-1',
        name: 'Utility Belt [FFGC-531]',
        effect: 'Utility Belt One-Shot.',
        cardDeck: {
          kind: 'one_shot',
          maxCards: 1,
          pool: [],
          selected: [
            {
              id: 'ffgcOS006',
              name: 'Shark Repellent',
              description: 'Este turno puede usar Force Blast como FREE.',
              faceUp: true,
            },
          ],
          swapTiming: 'beginning',
        },
      },
      {
        id: 'eq-pr-1',
        name: 'Plasma Batarang',
        effect: freeRangeWeapon.effect,
        actionEffect: freeRangeWeapon.actionEffect,
      },
    ],
  };

  const acts = getAvailableUnitActions(baseUnit, batAfterEquip, {
    phase: 'actions',
    turnNumber: 3,
    actionsUsed: 1,
    actionLimit: 3,
    hasLivingEnemies: true,
    hasTargetableEnemies: true,
  });

  const eqAtk = acts.find((a) => a.id === 'eq-action:eq-pr-1');
  assert.ok(eqAtk);
  assert.equal(eqAtk!.canExecute, true);
  assert.equal(eqAtk!.costsActionToken, false);
  assert.equal(eqAtk!.requiresTarget, 'enemy');
  assert.equal(eqAtk!.attackKind, 'range');

  const sharkFb = acts.find((a) => a.id === 'eq-oneshot-fb:eq-ub-1:ffgcOS006');
  assert.ok(sharkFb);
  assert.equal(sharkFb!.canExecute, true);
  assert.equal(sharkFb!.costsActionToken, false);
  assert.equal(sharkFb!.requiresTarget, 'enemy');
});

test('Simulación multi-turno (6 turnos) Return of Bruce Wayne + Utility Belt BTU y FFGC: swaps repetidos, idempotencia, IDs acotados, FREE attacks y Clearing', () => {
  const baseUnit = SEED_UNITS[0];

  const makeDial = (atk = 11, def = 18, dmg = 3, spId?: string, spSlot?: 'attack' | 'damage') => [
    {
      click: 1,
      speed: { value: 8, color: 'none' as const },
      attack: {
        value: atk,
        color: spSlot === 'attack' ? ('white' as const) : ('none' as const),
        special_power_id: spSlot === 'attack' ? spId : undefined,
      },
      defense: { value: def, color: 'none' as const },
      damage: {
        value: dmg,
        color: spSlot === 'damage' ? ('white' as const) : ('none' as const),
        special_power_id: spSlot === 'damage' ? spId : undefined,
      },
    },
    {
      click: 2,
      speed: { value: 7, color: 'none' as const },
      attack: { value: atk - 1, color: 'none' as const },
      defense: { value: def - 1, color: 'none' as const },
      damage: { value: dmg, color: 'none' as const },
    },
  ];

  const batmanA = {
    ...baseUnit,
    id: 'mot001',
    unit_code: 'MOT-001',
    name: 'Batman',
    range: 0,
    traits: [
      {
        id: 't-robw-a',
        name_en: 'RETURN OF BRUCE WAYNE',
        description_en:
          'At the beginning of your turn, you may choose one: Replace Batman with another character with this trait on the same click number. Heal Batman 1 click.',
      },
    ],
    special_powers: [],
    dial: makeDial(11, 18, 3),
  };

  const batmanB = {
    ...baseUnit,
    id: 'mot017',
    unit_code: 'MOT-017',
    name: 'Batman (Vigilante)',
    range: 5,
    traits: batmanA.traits,
    special_powers: [
      {
        id: 'sp-vigilante',
        slot: 'damage' as const,
        name_en: 'VIGILANTE JUSTICE',
        description_en:
          "Ranged Combat Expert. // FREE: If Batman didn't begin the turn on the map, make a range attack.",
        powers: ['ranged_combat_expert'],
      },
    ],
    dial: makeDial(11, 17, 3, 'sp-vigilante', 'damage'),
  };

  const batmanC = {
    ...baseUnit,
    id: 'mot033',
    unit_code: 'MOT-033',
    name: 'Batman (Witchhunter)',
    range: 5,
    traits: batmanA.traits,
    special_powers: [
      {
        id: 'sp-fire',
        slot: 'attack' as const,
        name_en: "MY FIRE IS SAVED FOR FOES WHO'VE EARNED IT",
        description_en:
          "Smoke Cloud as FREE. When Batman uses it, if he didn't begin the turn on the map, after resolutions deal 1 penetrating damage to opposing characters.",
        powers: ['smoke_cloud'],
      },
    ],
    dial: makeDial(11, 18, 3, 'sp-fire', 'attack'),
  };

  const utilityBeltBtu = parseEquipmentFromUnit({
    ...baseUnit,
    dial: [],
    id: 'btus001',
    name: 'Utility Belt',
    traits: [
      {
        id: 'ef',
        name_en: 'EFFECT',
        description_en:
          'When equipped, place the Utility Belt with the arrow pointing to the image of your choice. // FREE: Roll a d6. Turn the Utility Belt clockwise.',
      },
      { id: 'm1', name_en: 'Smoke Grenades', description_en: 'Smoke Cloud', powers: ['smoke_cloud'] },
      {
        id: 'm2',
        name_en: 'Batarangs',
        description_en: 'Ranged Combat Expert, Minimum range value of 4',
        powers: ['ranged_combat_expert'],
      },
    ],
  });

  let p1: MatchPlayerState = {
    id: 'p1',
    name: 'Tomas',
    teamName: 'Bat-Family',
    accent: 'sky',
    pointLimit: 300,
    themeKeywords: ['Batman Family'],
    ttpcTotal: 3,
    ttpcUsed: 0,
    manualVictoryPoints: 0,
    units: [
      {
        instanceId: 'p1-bat-main',
        unitId: batmanA.id,
        unitCode: batmanA.unit_code,
        name: batmanA.name,
        points: 60,
        startingClick: 1,
        currentClick: 1,
        actionTokens: 0,
        actedThisTurn: false,
        usedFreePowersThisTurn: [],
        isKO: false,
        equippedItems: [
          {
            id: 'eq-btu-initial',
            unitId: 'btus001',
            name: 'Utility Belt [BTU]',
            effect: utilityBeltBtu.effect,
            modes: utilityBeltBtu.modes,
            activeModeId: utilityBeltBtu.modes![1].id, // Batarangs
            hasWheelRoll: utilityBeltBtu.hasWheelRoll,
            wheelType: utilityBeltBtu.wheelType,
          },
        ],
      },
    ],
    sideline: [
      {
        instanceId: 'sl-b',
        unitId: batmanB.id,
        unitCode: batmanB.unit_code,
        name: batmanB.name,
        expansionCode: 'MOT',
        imageUrl: '',
        selectedPoints: 60,
        startingClick: 1,
        keywords: ['Batman Family'],
        teamAbilities: ['batman-ally'],
      },
      {
        instanceId: 'sl-c',
        unitId: batmanC.id,
        unitCode: batmanC.unit_code,
        name: batmanC.name,
        expansionCode: 'MOT',
        imageUrl: '',
        selectedPoints: 60,
        startingClick: 1,
        keywords: ['Batman Family'],
        teamAbilities: ['batman-ally'],
      },
    ],
    teamEquipment: [],
  };

  let p2: MatchPlayerState = {
    id: 'p2',
    name: 'Rival',
    teamName: 'Villains',
    accent: 'rose',
    pointLimit: 300,
    themeKeywords: [],
    ttpcTotal: 0,
    ttpcUsed: 0,
    manualVictoryPoints: 0,
    units: [
      {
        instanceId: 'p2-enemy-1',
        unitId: baseUnit.id,
        name: 'Joker',
        points: 75,
        startingClick: 1,
        currentClick: 1,
        actionTokens: 0,
        actedThisTurn: false,
        usedFreePowersThisTurn: [],
        isKO: false,
        leftStartingArea: true,
      },
    ],
    sideline: [],
    teamEquipment: [],
  };

  let mapObjs = createDefaultMatchMapObjects();
  let markers: TerrainMarker[] = [
    {
      id: 'tm-smoke-1',
      kind: 'smoke',
      label: 'Smoke Cloud',
      count: 6,
      ownerPlayerId: 'p1',
      expiresOnPlayerId: 'p1',
      note: 'Expira al iniciar turno P1',
    },
  ];

  // === TURNO 1 (P1): Swap #1 Batman A -> Batman B ===
  const swap1 = applySidelineSwapToPlayers(p1, p2, mapObjs, {
    ownerId: 'p1',
    outgoingInstanceId: 'p1-bat-main',
    incoming: {
      unitId: batmanB.id,
      name: batmanB.name,
      unitCode: batmanB.unit_code,
      points: 60,
      startingClick: 1,
      sidelineInstanceId: 'sl-b',
    },
    incomingFullUnit: batmanB,
    outgoingCatalog: batmanA,
  });
  assert.equal(swap1.applied, true);
  assert.deepEqual(swap1.droppedEquipmentNames, ['Utility Belt [BTU]']);
  p1 = swap1.p1;
  p2 = swap1.p2;
  mapObjs = swap1.mapObjects;

  // Idempotencia: doble clic al mismo Batman NO duplica el Utility Belt ni corrompe sideline!
  const swap1Dup = applySidelineSwapToPlayers(p1, p2, mapObjs, {
    ownerId: 'p1',
    outgoingInstanceId: 'p1-bat-main',
    incoming: {
      unitId: batmanB.id,
      name: batmanB.name,
      unitCode: batmanB.unit_code,
      points: 60,
      startingClick: 1,
      sidelineInstanceId: 'sl-b',
    },
    incomingFullUnit: batmanB,
    outgoingCatalog: batmanA,
  });
  assert.equal(swap1Dup.applied, false);
  assert.equal(p1.teamEquipment?.length, 1);

  // Re-equipar Utility Belt en Batman B con POWER (+1 ficha, actedThisTurn=true)
  const droppedBeltId1 = p1.teamEquipment![0].id;
  const eq1 = applyEquipFromReserveToPlayers(p1, p2, 'p1-bat-main', droppedBeltId1, 'power');
  assert.equal(eq1.applied, true);
  assert.equal(eq1.nextTokens, 1);
  p1 = eq1.p1;
  p2 = eq1.p2;

  // Idempotencia: doble clic en Equipar NO duplica Utility Belt en Batman B!
  const eq1Dup = applyEquipFromReserveToPlayers(p1, p2, 'p1-bat-main', droppedBeltId1, 'power');
  assert.equal(eq1Dup.applied, false);
  assert.equal(p1.units[0].equippedItems?.length, 1);
  assert.equal(p1.units[0].equippedItems![0].activeModeId, utilityBeltBtu.modes![1].id); // Conservó Batarangs!

  // Batman B (con 1 ficha y actedThisTurn=true) SIGUE pudiendo usar VIGILANTE JUSTICE (FREE Range Attack) y girar Utility Belt!
  const batBActs = getAvailableUnitActions(batmanB, p1.units[0], {
    phase: 'actions',
    turnNumber: 3,
    actionsUsed: 1,
    actionLimit: 3,
    hasLivingEnemies: true,
    hasTargetableEnemies: true,
  });
  const vigAtk = batBActs.find((a) => a.id === 'special:sp-vigilante');
  assert.ok(vigAtk);
  assert.equal(vigAtk!.canExecute, true);
  assert.equal(vigAtk!.attackKind, 'range');
  assert.equal(vigAtk!.requiresTarget, 'enemy');
  assert.equal(batBActs.find((a) => a.id.startsWith('eq-wheel:'))?.canExecute, true);

  // Fin Turno 1 (P1 -> P2): Batman B actuó, conserva 1 ficha; sus FREE se limpian
  const endT1 = applyEndTurnTransitionToPlayers(p1, p2, markers, 'p1');
  p1 = endT1.p1;
  p2 = endT1.p2;
  markers = endT1.terrainMarkers;
  assert.equal(p1.units[0].actionTokens, 1);
  assert.equal(p1.units[0].actedThisTurn, false);
  assert.equal(p1.units[0].usedFreePowersThisTurn?.length, 0);

  // Fin Turno 2 (P2 -> P1): Marcador Smoke Cloud de P1 expira automáticamente al iniciar turno P1!
  const endT2 = applyEndTurnTransitionToPlayers(p1, p2, markers, 'p2');
  p1 = endT2.p1;
  p2 = endT2.p2;
  markers = endT2.terrainMarkers;
  assert.equal(endT2.expiredMarkers.length, 1);
  assert.equal(markers.length, 0);

  // === TURNO 3 (P1): Swap #2 Batman B -> Batman C ===
  const swap2 = applySidelineSwapToPlayers(p1, p2, mapObjs, {
    ownerId: 'p1',
    outgoingInstanceId: 'p1-bat-main',
    incoming: {
      unitId: batmanC.id,
      name: batmanC.name,
      unitCode: batmanC.unit_code,
      points: 60,
      startingClick: 1,
      sidelineInstanceId: 'sl-c',
    },
    incomingFullUnit: batmanC,
    outgoingCatalog: batmanB,
  });
  assert.equal(swap2.applied, true);
  assert.equal(swap2.preservedTokens, 1);
  assert.equal(swap2.p1.teamEquipment?.length, 1);
  p1 = swap2.p1;
  p2 = swap2.p2;

  // Re-equipar Utility Belt en Batman C con POWER (+1 ficha -> ahora 2 fichas)
  const eq2 = applyEquipFromReserveToPlayers(p1, p2, 'p1-bat-main', p1.teamEquipment![0].id, 'power');
  assert.equal(eq2.applied, true);
  assert.equal(eq2.nextTokens, 2);
  p1 = eq2.p1;
  p2 = eq2.p2;

  // Batman C con 2 fichas SIGUE pudiendo usar su poder especial FREE de daño penetrante y el Utility Belt FREE!
  const batCActs = getAvailableUnitActions(batmanC, p1.units[0], {
    phase: 'actions',
    turnNumber: 3,
    actionsUsed: 1,
    actionLimit: 3,
    hasLivingEnemies: true,
    hasTargetableEnemies: true,
  });
  const fireSpec = batCActs.find((a) => a.id === 'special:sp-fire');
  assert.ok(fireSpec);
  assert.equal(fireSpec!.canExecute, true);
  assert.equal(fireSpec!.requiresTarget, 'enemy');
  assert.equal(fireSpec!.directDamage?.amount, 1);
  assert.equal(fireSpec!.directDamage?.damageType, 'penetrating');

  // === TURNOS 4–6: Swap #3 de vuelta a Batman A + 10 ciclos de drop/re-equip -> IDs jamás crecen! ===
  let eqObj = p1.units[0].equippedItems![0];
  for (let i = 0; i < 10; i++) {
    const res = equippedToReserve(eqObj, 'swap');
    eqObj = reserveToEquipped(res);
    assert.ok(res.id.length < 40, `ID de reserva demasiado largo: ${res.id}`);
    assert.ok(eqObj.id.length < 40, `ID equipado demasiado largo: ${eqObj.id}`);
  }

  // Descanso en Turno 5 -> Clearing limpia las 2 fichas de Batman C a 0!
  const endT3 = applyEndTurnTransitionToPlayers(p1, p2, markers, 'p1');
  p1 = endT3.p1;
  assert.equal(p1.units[0].actionTokens, 2); // actuó en T3
  const endT5Rest = applyEndTurnTransitionToPlayers(p1, p2, markers, 'p1');
  p1 = endT5Rest.p1;
  assert.equal(endT5Rest.clearedCount, 1);
  assert.equal(p1.units[0].actionTokens, 0); // ¡limpió correctamente a 0!

  // Swap #3 de vuelta a Batman A desde Sideline
  const slA = p1.sideline!.find((s) => s.unitId === batmanA.id);
  assert.ok(slA, 'Batman A debe seguir en la Sideline tras 2 swaps');
  const swap3 = applySidelineSwapToPlayers(p1, p2, mapObjs, {
    ownerId: 'p1',
    outgoingInstanceId: 'p1-bat-main',
    incoming: {
      unitId: batmanA.id,
      name: batmanA.name,
      unitCode: batmanA.unit_code,
      points: 60,
      startingClick: 1,
      sidelineInstanceId: slA!.instanceId,
    },
    incomingFullUnit: batmanA,
    outgoingCatalog: batmanC,
  });
  assert.equal(swap3.applied, true);
  assert.equal(swap3.p1.units[0].unitId, batmanA.id);
  assert.equal(swap3.p1.teamEquipment?.length, 1);
  assert.equal(swap3.p1.sideline?.length, 2);
});

test('Liderazgo persiste en Turnos 1-4 (Fase 1 y Fase 2 antes de la 1ra acción) y Zatanna 48-powers no dispara falsos positivos', () => {
  const baseUnit = SEED_UNITS[0];
  const leaderUnit = {
    ...baseUnit,
    id: 'test-leader',
    name: 'Sgt. Rock',
    dial: [
      {
        click: 1,
        speed: { value: 7, color: 'none' as const },
        attack: { value: 11, color: 'none' as const },
        defense: { value: 17, color: 'none' as const },
        damage: { value: 3, color: 'gray' as const, power_id: 'leadership' },
      },
    ],
    traits: [],
    special_powers: [],
  };
  const leaderState: MatchUnitState = {
    instanceId: 'p1-lead',
    unitId: leaderUnit.id,
    name: leaderUnit.name,
    points: 65,
    startingClick: 1,
    currentClick: 1,
    actionTokens: 0,
    actedThisTurn: false,
    usedFreePowersThisTurn: [],
    isKO: false,
  };

  // Fase 1 (Inicio): habilitado
  const p1Beg = getAvailableUnitActions(leaderUnit, leaderState, {
    phase: 'beginning',
    turnNumber: 3,
    actionsUsed: 0,
    actionLimit: 4,
  });
  assert.equal(p1Beg.find((a) => a.id === 'leadership')?.canExecute, true);

  // Fase 2 (Acciones) con 0 acciones usadas: sigue habilitado para que jamás se pierda al saltar a Fase 2!
  const p2Pre = getAvailableUnitActions(leaderUnit, leaderState, {
    phase: 'actions',
    turnNumber: 3,
    actionsUsed: 0,
    actionLimit: 4,
  });
  assert.equal(p2Pre.find((a) => a.id === 'leadership')?.canExecute, true);

  // Fase 2 con >= 1 acción usada: bloqueado correctamente por momento
  const p2Post = getAvailableUnitActions(leaderUnit, leaderState, {
    phase: 'actions',
    turnNumber: 3,
    actionsUsed: 1,
    actionLimit: 4,
  });
  assert.equal(p2Post.find((a) => a.id === 'leadership')?.canExecute, false);

  // Tras transición de turno (P1 -> P2 -> P1), leadership vuelve a estar limpio y disponible!
  const p1Pl: MatchPlayerState = {
    id: 'p1',
    name: 'P1',
    teamName: 'T1',
    accent: 'sky',
    pointLimit: 300,
    themeKeywords: [],
    ttpcTotal: 0,
    ttpcUsed: 0,
    manualVictoryPoints: 0,
    units: [{ ...leaderState, usedFreePowersThisTurn: ['leadership'] }],
  };
  const p2Pl: MatchPlayerState = {
    id: 'p2',
    name: 'P2',
    teamName: 'T2',
    accent: 'rose',
    pointLimit: 300,
    themeKeywords: [],
    ttpcTotal: 0,
    ttpcUsed: 0,
    manualVictoryPoints: 0,
    units: [],
  };
  const afterP1 = applyEndTurnTransitionToPlayers(p1Pl, p2Pl, [], 'p1');
  const afterP2 = applyEndTurnTransitionToPlayers(afterP1.p1, afterP1.p2, [], 'p2');
  assert.equal(afterP2.p1.units[0].usedFreePowersThisTurn?.includes('leadership'), false);
  assert.equal(getAllActiveStandardPowerIds(leaderUnit, afterP2.p1.units[0]).has('leadership'), true);

  // Zatanna con trait de "elegir cualquier poder estándar" (48 poderes en HCUnits) NO debe activar Leadership automáticamente
  const zatanna = {
    ...baseUnit,
    id: 'mot021-test',
    name: 'Zatanna',
    dial: [
      {
        click: 1,
        speed: { value: 7, color: 'none' as const },
        attack: { value: 10, color: 'none' as const },
        defense: { value: 17, color: 'none' as const },
        damage: { value: 2, color: 'none' as const },
      },
    ],
    traits: [
      {
        id: 't-zat',
        name_en: 'REWOP A KCIP',
        description_en: 'At the beginning of your turn, you may choose a standard power.',
        powers: PAC_POWERS.map((p) => p.id),
      },
    ],
    special_powers: [],
  };
  assert.equal(getAllActiveStandardPowerIds(zatanna, { ...leaderState, unitId: zatanna.id }).has('leadership'), false);
});

test('Tokens pasivos al KO de bystanders/aliados: keywords heredadas, modificadores pasivos automáticos y triggers del propio bystander', () => {
  const baseUnit = SEED_UNITS[0];

  // 1. Figura que gana 1 Soul token al morir cualquier bystander amigo (+1 ATQ y +1 DAÑ por cada Soul token!)
  const necromancer = {
    ...baseUnit,
    id: 'necro-1',
    name: 'Necromancer',
    keywords: ['Mystical'],
    dial: [
      {
        click: 1,
        speed: { value: 7, color: 'none' as const },
        attack: { value: 10, color: 'none' as const },
        defense: { value: 17, color: 'none' as const },
        damage: { value: 2, color: 'none' as const },
      },
    ],
    traits: [
      {
        id: 't-soul',
        name_en: 'HARVEST SOULS',
        description_en:
          "When a friendly bystander is KO'd, place a Soul token on Necromancer. For each Soul token, modify attack +1 and damage +1.",
      },
    ],
    special_powers: [],
  };

  // 2. Bystander que al caer KO otorga a TODOS los aliados un token pasivo de +1 Defensa!
  const shieldDrone = {
    ...baseUnit,
    id: 'byst-drone',
    unit_type: 'bystander' as const,
    name: 'Shield Drone',
    keywords: [],
    dial: [
      {
        click: 1,
        speed: { value: 6, color: 'none' as const },
        attack: { value: 9, color: 'none' as const },
        defense: { value: 16, color: 'none' as const },
        damage: { value: 1, color: 'none' as const },
      },
    ],
    traits: [
      {
        id: 't-drone-ko',
        name_en: 'AEGIS PROTOCOL',
        description_en:
          "When Shield Drone is KO'd, give friendly characters an Aegis token. While a character has an Aegis token, modify defense +1.",
      },
    ],
    special_powers: [],
  };

  const uMap = new Map<string, typeof baseUnit>([
    [necromancer.id, necromancer],
    [shieldDrone.id, shieldDrone],
  ]);

  const p1: MatchPlayerState = {
    id: 'p1',
    name: 'P1',
    teamName: 'Bystander Team',
    accent: 'sky',
    pointLimit: 300,
    themeKeywords: [],
    ttpcTotal: 0,
    ttpcUsed: 0,
    manualVictoryPoints: 0,
    units: [
      {
        instanceId: 'u-necro',
        unitId: necromancer.id,
        name: necromancer.name,
        points: 75,
        startingClick: 1,
        currentClick: 1,
        actionTokens: 0,
        isKO: false,
      },
      {
        instanceId: 'u-drone-1',
        unitId: shieldDrone.id,
        name: shieldDrone.name,
        points: 0,
        startingClick: 1,
        currentClick: 2,
        actionTokens: 0,
        isKO: true,
        isGenerated: true,
        isBystander: true,
        generatedBy: necromancer.name,
      },
    ],
  };
  const p2: MatchPlayerState = {
    id: 'p2',
    name: 'P2',
    teamName: 'Rival',
    accent: 'rose',
    pointLimit: 300,
    themeKeywords: [],
    ttpcTotal: 0,
    ttpcUsed: 0,
    manualVictoryPoints: 0,
    units: [],
  };

  const koRes = applyPostKoCountersToPlayers(p1, p2, 'u-drone-1', uMap);
  assert.equal(koRes.grants.length, 2); // Soul token (from Necromancer) + Aegis token (from Shield Drone's own KO trigger!)
  const updatedNecro = koRes.p1.units[0];
  assert.equal(updatedNecro.counters?.find((c) => c.name === 'Soul')?.count, 1);
  assert.equal(updatedNecro.counters?.find((c) => c.name === 'Aegis')?.count, 1);

  // Verificar que los modificadores pasivos se aplican AUTOMÁTICAMENTE a los stats de combate!
  const statsAfter1 = getEffectiveCombatStats(necromancer, updatedNecro);
  assert.equal(statsAfter1.attack, 11); // 10 + 1 Soul
  assert.equal(statsAfter1.damage, 3);  // 2 + 1 Soul
  assert.equal(statsAfter1.defense, 18); // 17 + 1 Aegis

  // Un segundo bystander cae -> Soul escala a x2 (+2 ATQ, +2 DAÑ), Aegis se mantiene en +1 DEF!
  const koRes2 = applyPostKoCountersToPlayers(koRes.p1, koRes.p2, 'u-drone-1', uMap);
  const statsAfter2 = getEffectiveCombatStats(necromancer, koRes2.p1.units[0]);
  assert.equal(statsAfter2.attack, 12); // 10 + 2 Soul
  assert.equal(statsAfter2.damage, 4);  // 2 + 2 Soul
  assert.equal(statsAfter2.defense, 18); // 17 + 1 Aegis (non-scaling)
});

test('Team-Up Cards (alternate_card): normalización, parser de trait TEAM-UP y regla oficial de no repetir nombres en fuerza inicial (Sideline excluida)', () => {
  const baseUnit = SEED_UNITS[0];

  // 1. normalizeHcListItem marca alternate_card con is_team_up_card: true
  const normTu = normalizeHcListItem(
    {
      id: 'ffgc502.1',
      set_id: 'ffgc',
      name: 'Robin',
      type: 'alternate_card',
      collector_number: '502.1',
      point_values: [{ point_value: 50, click_number: 1 }],
      keywords: ['Teen Titans', 'Batman Family'],
    },
    'Fight for Gotham City'
  );
  assert.equal(normTu.is_team_up_card, true);
  assert.equal(normTu.unit_type, 'character');

  // 2. detectTeamUpMechanic parsea keyword bridge (Robin) y token inicial (Sgt. Rock mot028.01)
  const robinTu = {
    ...baseUnit,
    id: 'ffgc502.1',
    name: 'Robin',
    is_team_up_card: true,
    traits: [
      {
        id: 'tu-1',
        name_en: 'TEAM-UP: YOUNG JUSTICE IS BACK!',
        description_en:
          'When establishing themed teams, friendly characters with the Young Justice or Outsiders keywords gain the Teen Titans keyword. // If Robin is on a Teen Titans themed team, friendly characters gain +1 attack.',
      },
    ],
  };
  const robinMech = detectTeamUpMechanic(robinTu);
  assert.ok(robinMech);
  assert.deepEqual(robinMech!.keywordBridge?.fromKeywords, ['Young Justice', 'Outsiders']);
  assert.equal(robinMech!.keywordBridge?.grantsKeyword, 'Teen Titans');
  assert.ok(robinMech!.requiredThemeKeywords.includes('Teen Titans'));

  const rockTu = {
    ...baseUnit,
    id: 'mot028.01',
    name: 'Sgt. Rock',
    is_team_up_card: true,
    traits: [
      {
        id: 'tu-rock',
        name_en: "TEAM-UP: THERE'S A WAR ON!",
        description_en:
          'If Sgt. Rock is part of a Soldier themed team, friendly characters with a Formidable Resolve trait have "This character starts the game with a Formidable Resolve token."',
      },
    ],
  };
  const rockMech = detectTeamUpMechanic(rockTu);
  assert.ok(rockMech);
  assert.ok(rockMech!.requiredThemeKeywords.includes('Soldier'));
  assert.equal(rockMech!.startsWithTokenName, 'Formidable Resolve');

  // 3. Regla Oficial Team-Up Card en validateTeamFormat:
  //    - 2 figuras llamadas "Batman" en fuerza inicial + Team-Up Card -> ERROR!
  //    - 1 "Batman" en fuerza inicial + 1 "Batman" en Sideline + Team-Up Card -> LEGAL!
  const uMap = new Map<string, typeof baseUnit>([
    [robinTu.id, robinTu],
    ['bat-1', { ...baseUnit, id: 'bat-1', name: 'Batman', rarity: 'Rare', formats: ['Modern'] }],
    ['bat-2', { ...baseUnit, id: 'bat-2', name: 'Batman', rarity: 'Uncommon', formats: ['Modern'] }],
  ]);

  const invalidTeam = validateTeamFormat({
    members: [
      {
        instanceId: 'm1',
        unitId: robinTu.id,
        unitCode: 'FFGC-502.1',
        name: 'Robin',
        expansionCode: 'FFGC',
        imageUrl: '',
        selectedPoints: 50,
        startingClick: 1,
        keywords: ['Teen Titans'],
        teamAbilities: [],
        isTeamUpCard: true,
      },
      {
        instanceId: 'm2',
        unitId: 'bat-1',
        unitCode: 'MOT-001',
        name: 'Batman',
        expansionCode: 'MOT',
        imageUrl: '',
        selectedPoints: 60,
        startingClick: 1,
        keywords: ['Batman Family'],
        teamAbilities: [],
      },
      {
        instanceId: 'm3',
        unitId: 'bat-2',
        unitCode: 'MOT-017',
        name: 'Batman',
        expansionCode: 'MOT',
        imageUrl: '',
        selectedPoints: 60,
        startingClick: 1,
        keywords: ['Batman Family'],
        teamAbilities: [],
      },
    ],
    sideline: [],
    equipment: [],
    pointLimit: 300,
    format: 'Modern',
    unitMap: uMap,
  });
  assert.equal(invalidTeam.isLegal, false);
  assert.ok(invalidTeam.errors.some((e) => e.id === 'team-up-duplicate-name'));

  // Mover el segundo Batman a Sideline -> vuelve a ser 100% LEGAL!
  const validTeam = validateTeamFormat({
    members: [
      {
        instanceId: 'm1',
        unitId: robinTu.id,
        unitCode: 'FFGC-502.1',
        name: 'Robin',
        expansionCode: 'FFGC',
        imageUrl: '',
        selectedPoints: 50,
        startingClick: 1,
        keywords: ['Teen Titans'],
        teamAbilities: [],
        isTeamUpCard: true,
      },
      {
        instanceId: 'm2',
        unitId: 'bat-1',
        unitCode: 'MOT-001',
        name: 'Batman',
        expansionCode: 'MOT',
        imageUrl: '',
        selectedPoints: 60,
        startingClick: 1,
        keywords: ['Batman Family'],
        teamAbilities: [],
      },
    ],
    sideline: [
      {
        instanceId: 'sl1',
        unitId: 'bat-2',
        unitCode: 'MOT-017',
        name: 'Batman',
        expansionCode: 'MOT',
        imageUrl: '',
        selectedPoints: 60,
        startingClick: 1,
        keywords: ['Batman Family'],
        teamAbilities: [],
      },
    ],
    equipment: [],
    pointLimit: 300,
    format: 'Modern',
    unitMap: uMap,
  });
  assert.equal(validTeam.isLegal, true);
  assert.equal(validTeam.stats.teamUpCount, 1);
});

test('Probability Control Oficial PAC 2026 (§21.3b): Defensor solo sobre IMPACTO, Atacante solo sobre FALLO, SAFEGUARD Opposing Prob y Multiple Rerolls', () => {
  const baseParams = {
    applied: false,
    evaded: null as boolean | null,
    probWindowClosed: false,
    hasSuperSenses: false,
    hasMastermind: false,
    mastermindResolved: false,
    hasLivingMastermindAlly: false,
    canRollBladesNow: false,
    bladesResolved: false,
    damageType: 'normal' as const,
    recipientHasImpervious: false,
    imperviousSaved: null as boolean | null,
    attackerName: 'Batman',
    defenderName: 'Joker',
    recipientName: 'Joker',
    attackerPlayerName: 'Jugador 1',
    defenderPlayerName: 'Jugador 2',
  };

  // 1. Ataque FALLA y SOLO el Defensor (Jugador 2) tiene Prob -> Paso 4 se SALTA (jamás ofrece al Defensor re-tirar un fallo rival para perjudicarse!)
  const missOnlyDefProb = resolveAttackResolutionStep({
    ...baseParams,
    hit: false,
    attackerHasProb: false,
    defenderHasProb: true,
  });
  assert.equal(missOnlyDefProb.stepId, 'apply_damage');

  // 2. Ataque FALLA y el Atacante (Jugador 1) tiene Prob -> Paso 4 le pregunta SOLO al Atacante!
  const missAtkProb = resolveAttackResolutionStep({
    ...baseParams,
    hit: false,
    attackerHasProb: true,
    defenderHasProb: true,
  });
  assert.equal(missAtkProb.stepId, 'prob_window');
  assert.equal(missAtkProb.actorSide, 'attacker');

  // 3. Ataque IMPACTA y SOLO el Atacante (Jugador 1) tiene Prob -> Paso 4 se SALTA (jamás ofrece al Atacante sabotear su propio impacto!)
  const hitOnlyAtkProb = resolveAttackResolutionStep({
    ...baseParams,
    hit: true,
    attackerHasProb: true,
    defenderHasProb: false,
  });
  assert.equal(hitOnlyAtkProb.stepId, 'apply_damage');

  // 4. Ataque IMPACTA y el Defensor (Jugador 2) tiene Prob -> Paso 4 le pregunta SOLO al Defensor!
  const hitDefProb = resolveAttackResolutionStep({
    ...baseParams,
    hit: true,
    attackerHasProb: true,
    defenderHasProb: true,
  });
  assert.equal(hitDefProb.stepId, 'prob_window');
  assert.equal(hitDefProb.actorSide, 'defender');

  // 5. Ataque IMPACTA pero el Atacante tiene SAFEGUARD: Opposing Probability Control (ej. Poseidon mot056) -> Paso 4 se SALTA!
  const hitSafeguard = resolveAttackResolutionStep({
    ...baseParams,
    hit: true,
    attackerHasProb: false,
    defenderHasProb: true,
    attackerProtectedFromOpposingProb: true,
  });
  assert.equal(hitSafeguard.stepId, 'apply_damage');

  // 6. Detección automática de SAFEGUARD: Opposing Probability Control en buildPreAttackCombatContext
  const baseUnit = SEED_UNITS[0];
  const poseidon = {
    ...baseUnit,
    id: 'mot056-test',
    name: 'Poseidon',
    traits: [
      {
        id: 't-pos',
        name_en: 'DIVINE FAVOR',
        description_en: 'SAFEGUARD: Opposing Perplex and Opposing Probability Control.',
      },
    ],
    special_powers: [],
  };
  const ctx = buildPreAttackCombatContext({
    attacker: {
      instanceId: 'p1-pos',
      unitId: poseidon.id,
      name: poseidon.name,
      points: 100,
      startingClick: 1,
      currentClick: 1,
      actionTokens: 0,
      isKO: false,
    },
    attackerUnit: poseidon,
    attackerAllies: [],
    defender: null,
    defenderUnit: null,
    defenderAllies: [],
    attackKind: 'range',
    actionId: 'range_attack',
    unitMap: new Map([[poseidon.id, poseidon]]),
  });
  assert.equal(ctx.attackerSafeguardOpposingProb, true);
});

test('Legacy Cards (legacy_card): normalización, legalidad Modern Age vs prohibición en Pulp y coexistencia sin regla de nombre único', () => {
  const baseUnit = SEED_UNITS[0];

  // 1. normalizeHcListItem detecta type: 'legacy_card', marca is_legacy_card: true y excluye Pulp
  const legBatman = normalizeHcListItem(
    {
      id: 'btuL001',
      set_id: 'btu',
      name: 'Batman',
      type: 'legacy_card',
      collector_number: 'L001',
      rarity: 'common',
      release_date: '2026-01-15',
      point_values: [
        { point_value: 100, click_number: 1 },
        { point_value: 60, click_number: 5 },
      ],
      keywords: ['Batman Family', 'Gotham City'],
    },
    'Batman Team-Up'
  );
  assert.equal(legBatman.is_legacy_card, true);
  assert.equal(legBatman.unit_type, 'character');
  assert.ok(legBatman.formats.includes('Modern'));
  assert.equal(legBatman.formats.includes('Pulp'), false);

  const uMap = new Map<string, typeof baseUnit>([
    [legBatman.id, { ...baseUnit, ...legBatman }],
    ['bat-std', { ...baseUnit, id: 'bat-std', name: 'Batman', rarity: 'Common', formats: ['Modern', 'Pulp'] }],
  ]);

  // 2. Modern Age: Legacy Card ES legal y permite otro Batman en fuerza inicial (no es Team-Up Card!)
  const modernCheck = validateTeamFormat({
    members: [
      {
        instanceId: 'm1',
        unitId: legBatman.id,
        unitCode: 'BTU-L001',
        name: 'Batman',
        expansionCode: 'BTU',
        imageUrl: '',
        selectedPoints: 60,
        startingClick: 5,
        keywords: ['Batman Family'],
        teamAbilities: [],
        isLegacyCard: true,
      },
      {
        instanceId: 'm2',
        unitId: 'bat-std',
        unitCode: 'MOT-001',
        name: 'Batman',
        expansionCode: 'MOT',
        imageUrl: '',
        selectedPoints: 60,
        startingClick: 1,
        keywords: ['Batman Family'],
        teamAbilities: [],
      },
    ],
    sideline: [],
    equipment: [],
    pointLimit: 300,
    format: 'Modern',
    unitMap: uMap,
  });
  assert.equal(modernCheck.isLegal, true);
  assert.equal(modernCheck.stats.legacyCount, 1);

  // 3. Pulp: Legacy Card está PROHIBIDA aunque la figura vintage fuera Common!
  const pulpCheck = validateTeamFormat({
    members: [
      {
        instanceId: 'm1',
        unitId: legBatman.id,
        unitCode: 'BTU-L001',
        name: 'Batman',
        expansionCode: 'BTU',
        imageUrl: '',
        selectedPoints: 60,
        startingClick: 5,
        keywords: ['Batman Family'],
        teamAbilities: [],
        isLegacyCard: true,
      },
    ],
    sideline: [],
    equipment: [],
    pointLimit: 300,
    format: 'Pulp',
    unitMap: uMap,
  });
  assert.equal(pulpCheck.isLegal, false);
  assert.ok(pulpCheck.errors.some((e) => /Legacy Card/i.test(e.title)));
});

test('Emulación completa de partida real de 16 turnos: Return of Bruce Wayne, Utility Belt, Legacy Card, Team-Up Card, Bystanders, KO Tokens, Prob Control, Curación, STOP, Mystics y Victoria', () => {
  const baseUnit = SEED_UNITS[0];

  const makeDial = (
    clicks: Array<{
      click: number;
      spd: number;
      atk: number;
      def: number;
      dmg: number;
      stop?: boolean;
      atkSpId?: string;
      dmgSpId?: string;
      spdP?: string;
      atkP?: string;
      defP?: string;
      dmgP?: string;
    }>
  ) =>
    clicks.map((c) => ({
      click: c.click,
      is_stop_click: Boolean(c.stop),
      speed: {
        value: c.spd,
        color: c.spdP ? (PAC_BY_ID[c.spdP]?.color ?? 'none') : ('none' as const),
        power_id: c.spdP,
      },
      attack: {
        value: c.atk,
        color: c.atkSpId ? ('white' as const) : c.atkP ? (PAC_BY_ID[c.atkP]?.color ?? 'none') : ('none' as const),
        power_id: c.atkP,
        special_power_id: c.atkSpId,
      },
      defense: {
        value: c.def,
        color: c.defP ? (PAC_BY_ID[c.defP]?.color ?? 'none') : ('none' as const),
        power_id: c.defP,
      },
      damage: {
        value: c.dmg,
        color: c.dmgSpId ? ('white' as const) : c.dmgP ? (PAC_BY_ID[c.dmgP]?.color ?? 'none') : ('none' as const),
        power_id: c.dmgP,
        special_power_id: c.dmgSpId,
      },
    }));

  // === EQUIPO 1 (Tomas): Batman MOT (Return of Bruce Wayne) + Sgt. Rock Team-Up + Batman Legacy (btuL001) + Utility Belt BTU ===
  const batA = {
    ...baseUnit,
    id: 'mot001',
    unit_code: 'MOT-001',
    name: 'Batman',
    range: 0,
    keywords: ['Batman Family', 'Past'],
    traits: [
      {
        id: 't-robw',
        name_en: 'RETURN OF BRUCE WAYNE',
        description_en:
          'At the beginning of your turn, you may choose one: Replace Batman with another character with this trait on the same click number. Heal Batman 1 click.',
      },
    ],
    special_powers: [],
    dial: makeDial([
      { click: 1, spd: 8, atk: 11, def: 18, dmg: 3, spdP: 'charge' },
      { click: 2, spd: 8, atk: 11, def: 17, dmg: 3, spdP: 'charge' },
      { click: 3, spd: 7, atk: 10, def: 17, dmg: 3, defP: 'toughness' },
      { click: 4, spd: 7, atk: 10, def: 16, dmg: 2, defP: 'toughness' },
      { click: 5, spd: 6, atk: 10, def: 16, dmg: 2, stop: true },
    ]),
  };

  const batB = {
    ...batA,
    id: 'mot017',
    unit_code: 'MOT-017',
    name: 'Batman (Vigilante)',
    range: 5,
    special_powers: [
      {
        id: 'sp-vig',
        slot: 'damage' as const,
        name_en: 'VIGILANTE JUSTICE',
        description_en:
          "Ranged Combat Expert. // FREE: If Batman didn't begin the turn on the map, make a range attack.",
        powers: ['ranged_combat_expert'],
      },
    ],
    dial: makeDial([
      { click: 1, spd: 8, atk: 11, def: 17, dmg: 3, dmgSpId: 'sp-vig' },
      { click: 2, spd: 8, atk: 11, def: 17, dmg: 3, dmgSpId: 'sp-vig' },
      { click: 3, spd: 7, atk: 10, def: 17, dmg: 3, dmgSpId: 'sp-vig' },
      { click: 4, spd: 7, atk: 10, def: 16, dmg: 2 },
      { click: 5, spd: 6, atk: 10, def: 16, dmg: 2, stop: true },
    ]),
  };

  const batC = {
    ...batA,
    id: 'mot033',
    unit_code: 'MOT-033',
    name: 'Batman (Witchhunter)',
    range: 5,
    special_powers: [
      {
        id: 'sp-fire',
        slot: 'attack' as const,
        name_en: "MY FIRE IS SAVED FOR FOES WHO'VE EARNED IT",
        description_en:
          "Smoke Cloud as FREE. When Batman uses it, if he didn't begin the turn on the map, after resolutions deal 1 penetrating damage to opposing characters.",
        powers: ['smoke_cloud'],
      },
    ],
    dial: makeDial([
      { click: 1, spd: 8, atk: 11, def: 18, dmg: 3, atkSpId: 'sp-fire' },
      { click: 2, spd: 8, atk: 11, def: 17, dmg: 3, atkSpId: 'sp-fire' },
      { click: 3, spd: 7, atk: 10, def: 17, dmg: 3, atkSpId: 'sp-fire' },
      { click: 4, spd: 7, atk: 10, def: 16, dmg: 2 },
      { click: 5, spd: 6, atk: 10, def: 16, dmg: 2, stop: true },
    ]),
  };

  const sgtRockTu = {
    ...baseUnit,
    id: 'mot028.01',
    unit_code: 'MOT-028.01',
    name: 'Sgt. Rock',
    is_team_up_card: true,
    range: 6,
    keywords: ['Past', 'Soldier'],
    traits: [
      {
        id: 'tu-rock',
        name_en: "TEAM-UP: THERE'S A WAR ON!",
        description_en:
          'If Sgt. Rock is part of a Soldier themed team, friendly characters with a Formidable Resolve trait have "This character starts the game with a Formidable Resolve token."',
      },
      {
        id: 't-fr',
        name_en: 'FORMIDABLE RESOLVE: SGT. ROCK',
        description_en:
          "When a friendly character with the Soldier keyword is KO'd by an opposing effect, give Sgt. Rock a Formidable Resolve token. // If Sgt. Rock has a Formidable Resolve token, the first time he would be KO'd instead remove all of his Formidable Resolve tokens and turn him to his last non-KO click, then heal him one click for every token removed this way.",
      },
    ],
    special_powers: [],
    dial: makeDial([
      { click: 1, spd: 7, atk: 11, def: 17, dmg: 3, dmgP: 'leadership' },
      { click: 2, spd: 7, atk: 10, def: 17, dmg: 3, dmgP: 'leadership' },
      { click: 3, spd: 6, atk: 10, def: 16, dmg: 2, dmgP: 'leadership' },
      { click: 4, spd: 6, atk: 9, def: 16, dmg: 2, dmgP: 'leadership' },
    ]),
  };

  const easySoldier = {
    ...baseUnit,
    id: 'mot012',
    unit_code: 'MOT-012',
    name: 'Easy Company Soldier',
    range: 5,
    keywords: ['Past', 'Soldier'],
    traits: [],
    special_powers: [],
    dial: makeDial([
      { click: 1, spd: 7, atk: 10, def: 17, dmg: 2 },
      { click: 2, spd: 6, atk: 9, def: 16, dmg: 2 },
      { click: 3, spd: 6, atk: 9, def: 16, dmg: 1 },
      { click: 5, spd: 6, atk: 9, def: 16, dmg: 2 }, // Sparse click #5!
    ]),
  };

  const legacyKnight = {
    ...baseUnit,
    id: 'btuL001',
    unit_code: 'BTU-L001',
    name: 'Dark Knight (Legacy)',
    is_legacy_card: true,
    range: 4,
    keywords: ['Batman Family', 'Gotham City'],
    traits: [],
    special_powers: [],
    dial: makeDial([
      { click: 1, spd: 9, atk: 11, def: 18, dmg: 3, spdP: 'charge', defP: 'impervious', dmgP: 'perplex' },
      { click: 2, spd: 8, atk: 11, def: 18, dmg: 3, defP: 'invincible', dmgP: 'perplex' },
      { click: 3, spd: 8, atk: 10, def: 17, dmg: 3, defP: 'invincible' },
      { click: 4, spd: 7, atk: 10, def: 17, dmg: 2, defP: 'toughness' },
    ]),
  };

  // === EQUIPO 2 (Rival): Morlun + Scarlet Witch (Mystics + Prob) + Captain America (Leadership) + Totem Bystander ===
  const morlun = {
    ...baseUnit,
    id: 'spv039',
    unit_code: 'SPV-039',
    name: 'Morlun',
    range: 0,
    keywords: ['Monster', 'Mystical'],
    traits: [],
    special_powers: [],
    dial: makeDial([
      { click: 1, spd: 9, atk: 12, def: 18, dmg: 4, atkP: 'steal_energy', defP: 'invulnerability', dmgP: 'precision_strike' },
      { click: 2, spd: 8, atk: 11, def: 18, dmg: 3, atkP: 'steal_energy', defP: 'invulnerability' },
      { click: 3, spd: 8, atk: 11, def: 17, dmg: 3, stop: true, atkP: 'steal_energy' },
      { click: 4, spd: 7, atk: 10, def: 17, dmg: 2 },
    ]),
  };

  const scarletWitch = {
    ...baseUnit,
    id: 'av60018',
    unit_code: 'AV60-018',
    name: 'Scarlet Witch',
    range: 6,
    keywords: ['Avengers', 'Mystical'],
    team_abilities: ['mystics'],
    traits: [],
    special_powers: [],
    dial: makeDial([
      { click: 1, spd: 8, atk: 10, def: 17, dmg: 3, dmgP: 'probability_control' },
      { click: 2, spd: 7, atk: 10, def: 17, dmg: 2, dmgP: 'probability_control' },
      { click: 3, spd: 7, atk: 9, def: 16, dmg: 2, dmgP: 'outwit' },
    ]),
  };

  const capAmerica = {
    ...baseUnit,
    id: 'av60006',
    unit_code: 'AV60-006',
    name: 'Captain America',
    range: 5,
    keywords: ['Avengers', 'Soldier'],
    traits: [],
    special_powers: [],
    dial: makeDial([
      { click: 1, spd: 8, atk: 11, def: 18, dmg: 3, atkP: 'incapacitate', defP: 'defend', dmgP: 'leadership' },
      { click: 2, spd: 8, atk: 10, def: 17, dmg: 3, defP: 'toughness', dmgP: 'leadership' },
      { click: 3, spd: 7, atk: 10, def: 17, dmg: 2, defP: 'toughness' },
    ]),
  };

  const totemBystander = {
    ...baseUnit,
    id: 'byst-totem',
    unit_type: 'bystander' as const,
    name: 'Web Totem',
    keywords: ['Mystical'],
    traits: [
      {
        id: 't-totem',
        name_en: 'TOTEM SURGE',
        description_en:
          "When Web Totem is KO'd, give friendly characters a Totem Power token. While a character has a Totem Power token, modify attack +1 and damage +1.",
      },
    ],
    special_powers: [],
    dial: makeDial([{ click: 1, spd: 6, atk: 9, def: 16, dmg: 1 }]),
  };

  const uMap = new Map<string, typeof baseUnit>([
    [batA.id, batA],
    [batB.id, batB],
    [batC.id, batC],
    [sgtRockTu.id, sgtRockTu],
    [easySoldier.id, easySoldier],
    [legacyKnight.id, legacyKnight],
    [morlun.id, morlun],
    [scarletWitch.id, scarletWitch],
    [capAmerica.id, capAmerica],
    [totemBystander.id, totemBystander],
  ]);

  // Utility Belt BTU parsed cleanly with 3 key modes
  const beltSpec = parseEquipmentFromUnit({
    ...baseUnit,
    dial: [],
    id: 'btus001',
    name: 'Utility Belt',
    traits: [
      {
        id: 'ef',
        name_en: 'EFFECT',
        description_en: 'FREE: Roll a d6. Turn the Utility Belt clockwise.',
      },
      { id: 'm1', name_en: 'Smoke Grenades', description_en: 'Smoke Cloud', powers: ['smoke_cloud'] },
      { id: 'm2', name_en: 'Batarangs', description_en: 'Ranged Combat Expert, Minimum range value of 4', powers: ['ranged_combat_expert'] },
      { id: 'm3', name_en: 'First Aid Kit', description_en: 'Regeneration, Support', powers: ['regeneration', 'support'] },
    ],
  });

  let p1: MatchPlayerState = {
    id: 'p1',
    name: 'Tomas',
    teamName: 'Gotham Legacy',
    accent: 'sky',
    pointLimit: 300,
    themeKeywords: [],
    ttpcTotal: 0,
    ttpcUsed: 0,
    manualVictoryPoints: 0,
    units: [
      {
        instanceId: 'p1-bat',
        unitId: batA.id,
        unitCode: batA.unit_code,
        name: batA.name,
        points: 60,
        startingClick: 1,
        currentClick: 1,
        actionTokens: 0,
        actedThisTurn: false,
        usedFreePowersThisTurn: [],
        isKO: false,
        keywords: batA.keywords,
        equippedItems: [
          {
            id: 'eq-belt-0',
            unitId: 'btus001',
            name: 'Utility Belt [BTU]',
            effect: beltSpec.effect,
            modes: beltSpec.modes,
            activeModeId: beltSpec.modes![1].id,
            hasWheelRoll: true,
            wheelType: 'clockwise',
          },
        ],
      },
      {
        instanceId: 'p1-rock',
        unitId: sgtRockTu.id,
        unitCode: sgtRockTu.unit_code,
        name: sgtRockTu.name,
        points: 65,
        startingClick: 1,
        currentClick: 1,
        actionTokens: 0,
        actedThisTurn: false,
        usedFreePowersThisTurn: [],
        isKO: false,
        keywords: sgtRockTu.keywords,
        isTeamUpCard: true,
      },
      {
        instanceId: 'p1-leg',
        unitId: legacyKnight.id,
        unitCode: legacyKnight.unit_code,
        name: legacyKnight.name,
        points: 100,
        startingClick: 1,
        currentClick: 1,
        actionTokens: 0,
        actedThisTurn: false,
        usedFreePowersThisTurn: [],
        isKO: false,
        keywords: legacyKnight.keywords,
        isLegacyCard: true,
      },
    ],
    sideline: [
      { instanceId: 'sl-b', unitId: batB.id, unitCode: batB.unit_code, name: batB.name, expansionCode: 'MOT', imageUrl: '', selectedPoints: 60, startingClick: 1, keywords: batB.keywords, teamAbilities: [] },
      { instanceId: 'sl-c', unitId: batC.id, unitCode: batC.unit_code, name: batC.name, expansionCode: 'MOT', imageUrl: '', selectedPoints: 60, startingClick: 1, keywords: batC.keywords, teamAbilities: [] },
    ],
    teamEquipment: [],
  };

  let p2: MatchPlayerState = {
    id: 'p2',
    name: 'Rival',
    teamName: 'Mystics & Avengers',
    accent: 'rose',
    pointLimit: 300,
    themeKeywords: [],
    ttpcTotal: 0,
    ttpcUsed: 0,
    manualVictoryPoints: 0,
    units: [
      { instanceId: 'p2-morlun', unitId: morlun.id, unitCode: morlun.unit_code, name: morlun.name, points: 100, startingClick: 1, currentClick: 1, actionTokens: 0, actedThisTurn: false, usedFreePowersThisTurn: [], isKO: false, keywords: morlun.keywords },
      { instanceId: 'p2-witch', unitId: scarletWitch.id, unitCode: scarletWitch.unit_code, name: scarletWitch.name, points: 75, startingClick: 1, currentClick: 1, actionTokens: 0, actedThisTurn: false, usedFreePowersThisTurn: [], isKO: false, keywords: scarletWitch.keywords },
      { instanceId: 'p2-cap', unitId: capAmerica.id, unitCode: capAmerica.unit_code, name: capAmerica.name, points: 75, startingClick: 1, currentClick: 1, actionTokens: 0, actedThisTurn: false, usedFreePowersThisTurn: [], isKO: false, keywords: capAmerica.keywords },
    ],
    sideline: [],
    teamEquipment: [],
  };

  let mapObjs = createDefaultMatchMapObjects();
  let markers: TerrainMarker[] = [];

  const endTurn = (ending: 'p1' | 'p2') => {
    const res = applyEndTurnTransitionToPlayers(p1, p2, markers, ending);
    p1 = res.p1;
    p2 = res.p2;
    markers = res.terrainMarkers;
    return res;
  };

  // === TURNO 1 (P1): Inmunidad T1 bloquea ataques, Swap #1 Batman A->B, equipar Belt (POWER), mover Sgt. Rock, colocar Smoke ===
  assert.equal(isUnitFirstTurnImmune(p2.units[0], 1), true);
  const t1BatActs = getAvailableUnitActions(batA, p1.units[0], {
    phase: 'actions',
    turnNumber: 1,
    actionsUsed: 0,
    actionLimit: 4,
    hasLivingEnemies: true,
    hasTargetableEnemies: false,
  });
  assert.equal(t1BatActs.find((a) => a.id === 'close_attack')?.canExecute, false);

  const sw1 = applySidelineSwapToPlayers(p1, p2, mapObjs, {
    ownerId: 'p1',
    outgoingInstanceId: 'p1-bat',
    incoming: { unitId: batB.id, name: batB.name, unitCode: batB.unit_code, points: 60, startingClick: 1, sidelineInstanceId: 'sl-b' },
    incomingFullUnit: batB,
    outgoingCatalog: batA,
  });
  assert.equal(sw1.applied, true);
  p1 = sw1.p1; p2 = sw1.p2; mapObjs = sw1.mapObjects;
  assert.equal(p1.teamEquipment?.length, 1);

  const eq1 = applyEquipFromReserveToPlayers(p1, p2, 'p1-bat', p1.teamEquipment![0].id, 'power');
  assert.equal(eq1.applied, true);
  p1 = eq1.p1; p2 = eq1.p2;
  assert.equal(p1.units[0].actionTokens, 1);

  // Sgt. Rock se mueve y sale de zona de inicio; P1 coloca Smoke Cloud que expira en Turno 3
  p1.units[1] = { ...p1.units[1], actionTokens: 1, actedThisTurn: true, leftStartingArea: true };
  markers.push({ id: 'tm-1', kind: 'smoke', label: 'Smoke Cloud', count: 6, ownerPlayerId: 'p1', expiresOnPlayerId: 'p1' });
  endTurn('p1');

  // === TURNO 2 (P2): Scarlet Witch aplica Perplex (+1 ATQ) a Morlun y sale de zona de inicio ===
  assert.equal(isUnitFirstTurnImmune(p1.units[1], 2), false); // Sgt. Rock ya salió!
  assert.equal(isUnitFirstTurnImmune(p1.units[2], 2), true);  // Legacy Knight sigue inmune T2!
  p2.units[0] = {
    ...p2.units[0],
    modifiers: { speed: 0, attack: 1, defense: 0, damage: 0 },
    timedEffects: [{ id: 'ef-px-1', kind: 'perplex', slot: 'attack', delta: 1, expiresOnPlayerId: 'p2' }],
    actionTokens: 1,
    actedThisTurn: true,
    leftStartingArea: true,
  };
  p2.units[1] = { ...p2.units[1], leftStartingArea: true };
  endTurn('p2');

  // === TURNO 3 (P1): Smoke Cloud expira, Liderazgo sigue activo, Sgt. Rock genera Easy Company Soldier (C5), Batman usa VIGILANTE JUSTICE FREE + Prob Control ===
  assert.equal(markers.length, 0); // Expiró automáticamente!
  assert.equal(getAllActiveStandardPowerIds(sgtRockTu, p1.units[1]).has('leadership'), true);
  p1.units.push({
    instanceId: 'p1-sol-1',
    unitId: easySoldier.id,
    unitCode: easySoldier.unit_code,
    name: easySoldier.name,
    points: 0,
    startingClick: 5,
    currentClick: 5,
    actionTokens: 0,
    actedThisTurn: false,
    usedFreePowersThisTurn: [],
    isKO: false,
    isGenerated: true,
    isBystander: false,
    generatedBy: sgtRockTu.name,
    keywords: easySoldier.keywords,
  });
  // Batman MOT #017 ataca con VIGILANTE JUSTICE (FREE Range) -> impacta -> SOLO Defensor (Scarlet Witch) recibe ventana de Prob!
  const stepProbT3 = resolveAttackResolutionStep({
    applied: false,
    hit: true,
    evaded: null,
    probWindowClosed: false,
    attackerHasProb: false,
    defenderHasProb: true,
    hasSuperSenses: false,
    hasMastermind: false,
    mastermindResolved: false,
    hasLivingMastermindAlly: false,
    canRollBladesNow: false,
    bladesResolved: false,
    damageType: 'normal',
    recipientHasImpervious: false,
    imperviousSaved: null,
    attackerName: batB.name,
    defenderName: morlun.name,
    recipientName: morlun.name,
    attackerPlayerName: 'Tomas',
    defenderPlayerName: 'Rival',
  });
  assert.equal(stepProbT3.stepId, 'prob_window');
  assert.equal(stepProbT3.actorSide, 'defender');
  endTurn('p1');

  // === TURNO 4 (P2): Perplex de P2 expira, Morlun KO al Easy Company Soldier (C5) -> Sgt. Rock gana +1 Formidable Resolve automáticamente! ===
  assert.equal(p2.units[0].modifiers?.attack ?? 0, 0); // Perplex expiró!
  const solDmg = applyDamageWithStopRule(easySoldier.dial, 5, 1);
  assert.equal(solDmg.isKO, true);
  p1.units[3] = { ...p1.units[3], currentClick: solDmg.nextClick, isKO: true };
  const koSol1 = applyPostKoCountersToPlayers(p1, p2, 'p1-sol-1', uMap);
  p1 = koSol1.p1; p2 = koSol1.p2;
  assert.equal(p1.units[1].counters?.find((c) => c.name === 'Formidable Resolve')?.count, 1);
  // Scarlet Witch daña 2 clics a Batman (C1 -> C3) y le aplica Outwit en Defensa
  const batDmg1 = applyDamageWithStopRule(batB.dial, 1, 2);
  p1.units[0] = {
    ...p1.units[0],
    currentClick: batDmg1.nextClick,
    outwittedSlots: ['defense'],
    timedEffects: [{ id: 'ef-ow-1', kind: 'outwit', slot: 'defense', expiresOnPlayerId: 'p2' }],
  };
  endTurn('p2');

  // === TURNO 5 (P1): Swap #2 Batman B->C en MISMO Clic #3, re-equipar Belt, Mystics contra-daño ===
  const sw2 = applySidelineSwapToPlayers(p1, p2, mapObjs, {
    ownerId: 'p1',
    outgoingInstanceId: 'p1-bat',
    incoming: { unitId: batC.id, name: batC.name, unitCode: batC.unit_code, points: 60, startingClick: 1, sidelineInstanceId: 'sl-c' },
    incomingFullUnit: batC,
    outgoingCatalog: batB,
  });
  assert.equal(sw2.applied, true);
  assert.equal(sw2.targetClick, 3);
  p1 = sw2.p1; p2 = sw2.p2;
  const eq2 = applyEquipFromReserveToPlayers(p1, p2, 'p1-bat', p1.teamEquipment![0].id, 'power');
  assert.equal(eq2.applied, true);
  p1 = eq2.p1; p2 = eq2.p2;
  // Batman Legacy golpea a Scarlet Witch (C1 -> C3) -> Mystics devuelve 1 daño penetrante a Batman Legacy (C1 -> C2)!
  const witchDmg1 = applyDamageWithStopRule(scarletWitch.dial, 1, 2);
  p2.units[1] = { ...p2.units[1], currentClick: witchDmg1.nextClick };
  assert.equal(unitHasMystics(scarletWitch, p2.units[1]), true);
  const legMys = applyDamageWithStopRule(legacyKnight.dial, 1, 1);
  p1.units[2] = { ...p1.units[2], currentClick: legMys.nextClick };
  assert.equal(p1.units[2].currentClick, 2);
  endTurn('p1');

  // === TURNO 6 (P2): Morlun daña a Batman C hasta STOP (Clic #5!) y cura 1 clic con Steal Energy ===
  const batStop = applyDamageWithStopRule(batC.dial, 3, 4);
  assert.equal(batStop.hitStopClick, 5);
  assert.equal(batStop.isKO, false);
  p1.units[0] = { ...p1.units[0], currentClick: batStop.nextClick };
  endTurn('p2');

  // === TURNO 7 (P1): Curar Batman C (C5 -> C4), desequipar Belt y equiparlo en Dark Knight Legacy (modo First Aid Kit), generar 2do Soldado ===
  p1.units[0] = { ...p1.units[0], currentClick: getPreviousValidClick(batC.dial, p1.units[0].currentClick, 1) };
  assert.equal(p1.units[0].currentClick, 4);
  const droppedBelt = equippedToReserve(p1.units[0].equippedItems![0], 'drop');
  p1.units[0] = { ...p1.units[0], equippedItems: [] };
  p1.teamEquipment = [...(p1.teamEquipment ?? []), { ...droppedBelt, activeModeId: beltSpec.modes![2].id }]; // First Aid Kit!
  const eqLeg = applyEquipFromReserveToPlayers(p1, p2, 'p1-leg', droppedBelt.id, 'power');
  assert.equal(eqLeg.applied, true);
  p1 = eqLeg.p1; p2 = eqLeg.p2;
  assert.equal(getAllActiveStandardPowerIds(legacyKnight, p1.units[2]).has('support'), true);
  p1.units.push({
    instanceId: 'p1-sol-2',
    unitId: easySoldier.id,
    unitCode: easySoldier.unit_code,
    name: 'Easy Company Soldier #2',
    points: 0,
    startingClick: 5,
    currentClick: 5,
    actionTokens: 0,
    isKO: false,
    isGenerated: true,
    generatedBy: sgtRockTu.name,
    keywords: easySoldier.keywords,
  });
  endTurn('p1');

  // === TURNO 8 (P2): Rival KO al 2do Soldado -> Sgt. Rock acumula 2 Formidable Resolve y sobrevive su 1er KO! ===
  p1.units[4] = { ...p1.units[4], currentClick: 6, isKO: true };
  const koSol2 = applyPostKoCountersToPlayers(p1, p2, 'p1-sol-2', uMap);
  p1 = koSol2.p1; p2 = koSol2.p2;
  assert.equal(p1.units[1].counters?.find((c) => c.name === 'Formidable Resolve')?.count, 2);
  // Sgt. Rock recibe daño letal y evita su 1er KO gastando 2 tokens -> último clic (4) - 2 = Clic #2!
  const survivedClick = getPreviousValidClick(sgtRockTu.dial, 4, 2);
  assert.equal(survivedClick, 2);
  p1.units[1] = { ...p1.units[1], currentClick: survivedClick, isKO: false, counters: [] };
  endTurn('p2');

  // === TURNO 9 (P1): Dark Knight Legacy usa Support (First Aid Kit) para curar a Sgt. Rock (C2->C1) + Swap #3 Batman C -> Batman A! ===
  p1.units[1] = { ...p1.units[1], currentClick: getPreviousValidClick(sgtRockTu.dial, p1.units[1].currentClick, 1) };
  assert.equal(p1.units[1].currentClick, 1);
  const slA = p1.sideline!.find((s) => s.unitId === batA.id)!;
  const sw3 = applySidelineSwapToPlayers(p1, p2, mapObjs, {
    ownerId: 'p1',
    outgoingInstanceId: 'p1-bat',
    incoming: { unitId: batA.id, name: batA.name, unitCode: batA.unit_code, points: 60, startingClick: 1, sidelineInstanceId: slA.instanceId },
    incomingFullUnit: batA,
    outgoingCatalog: batC,
  });
  assert.equal(sw3.applied, true);
  p1 = sw3.p1; p2 = sw3.p2;
  endTurn('p1');

  // === TURNO 10 (P2): P2 genera Bystander "Web Totem" con token pasivo al KO ===
  p2.units.push({
    instanceId: 'p2-totem',
    unitId: totemBystander.id,
    name: totemBystander.name,
    points: 0,
    startingClick: 1,
    currentClick: 1,
    actionTokens: 0,
    isKO: false,
    isGenerated: true,
    isBystander: true,
    keywords: totemBystander.keywords,
  });
  endTurn('p2');

  // === TURNO 11 (P1): P1 KO al Web Totem -> Morlun y Scarlet Witch reciben +1 ATQ / +1 DAÑ pasivo automático! ===
  p2.units[3] = { ...p2.units[3], currentClick: 2, isKO: true };
  const koTotem = applyPostKoCountersToPlayers(p1, p2, 'p2-totem', uMap);
  p1 = koTotem.p1; p2 = koTotem.p2;
  assert.equal(getEffectiveCombatStats(morlun, p2.units[0]).attack, 13); // 12 + 1 Totem Power
  assert.equal(getEffectiveCombatStats(morlun, p2.units[0]).damage, 5);  // 4 + 1 Totem Power
  endTurn('p1');

  // === TURNO 12 (P2): Morlun (Precision Strike) ataca a Dark Knight Legacy (Invincible en C2): max 3 - 2 = 1 daño (respetado!) ===
  const legCalc = calculateDamageAfterReducers(5, false, legacyKnight.dial[1], [], false, ['invincible'], true);
  assert.equal(legCalc.finalDamage, 1);
  p1.units[2] = { ...p1.units[2], currentClick: applyDamageWithStopRule(legacyKnight.dial, 2, legCalc.finalDamage).nextClick };
  assert.equal(p1.units[2].currentClick, 3);
  endTurn('p2');

  // === TURNO 13 (P1): Batman A KO a Scarlet Witch (+75 PV para P1) ===
  const witchKo = applyDamageWithStopRule(scarletWitch.dial, p2.units[1].currentClick, 2);
  assert.equal(witchKo.isKO, true);
  p2.units[1] = { ...p2.units[1], currentClick: witchKo.nextClick, isKO: true };
  endTurn('p1');

  // === TURNO 14 (P2): Captain America usa Incapacitate sobre Dark Knight Legacy (2 fichas + Invincible en C3) -> 1 pen reducido a 0 por Invincible! ===
  const incapVsInv = calculateDamageAfterReducers(1, true, legacyKnight.dial[2], [], false, ['invincible'], false);
  assert.equal(incapVsInv.finalDamage, 0);
  endTurn('p2');

  // === TURNO 15 (P1): Turno 15 y Sgt. Rock SIGUE teniendo Liderazgo activo! P1 golpea a Morlun hasta STOP (C3) y luego lo deja KO (+100 PV)! ===
  assert.equal(getAllActiveStandardPowerIds(sgtRockTu, p1.units[1]).has('leadership'), true);
  const morStop = applyDamageWithStopRule(morlun.dial, 1, 4);
  assert.equal(morStop.hitStopClick, 3);
  assert.equal(morStop.isKO, false);
  const morKo = applyDamageWithStopRule(morlun.dial, 3, 2);
  assert.equal(morKo.isKO, true);
  p2.units[0] = { ...p2.units[0], currentClick: morKo.nextClick, isKO: true };
  endTurn('p1');

  // === TURNO 16 (P2): Cierre limpio de partida — verificar PV (0 para bystanders!), IDs acotados, cero duplicados ===
  endTurn('p2');
  const p1VP = p2.units.filter((u) => u.isKO && !u.isGenerated).reduce((s, u) => s + u.points, 0);
  const p2VP = p1.units.filter((u) => u.isKO && !u.isGenerated).reduce((s, u) => s + u.points, 0);
  assert.equal(p1VP, 175); // Scarlet Witch (75) + Morlun (100), Web Totem = 0 PV!
  assert.equal(p2VP, 0);   // 2x Easy Company Soldiers = 0 PV!
  assert.equal(p1.units[2].equippedItems?.length, 1);
  assert.ok(p1.units[2].equippedItems![0].id.length < 40);
  assert.equal(p1.teamEquipment?.length, 0);
  assert.equal(p1.sideline?.length, 2);
});

test('Simulación #2 exhaustiva: Pasiva team-wide Defenders + Mystics (doble TA), Prob en ataque/defensa (Scarlet Witch opposing-only & Strange +1 por token), Perplex, Liderazgo, CLOSE/RANGE y Utility Belt', () => {
  const baseUnit = SEED_UNITS[0];

  const makeSimpleDial = (
    clicks: Array<{
      click: number;
      spd: number;
      atk: number;
      def: number;
      dmg: number;
      defP?: string;
      dmgP?: string;
      dmgSpId?: string;
    }>
  ) =>
    clicks.map((c) => ({
      click: c.click,
      speed: { value: c.spd, color: 'none' as const },
      attack: { value: c.atk, color: 'none' as const },
      defense: {
        value: c.def,
        color: c.defP ? (PAC_BY_ID[c.defP]?.color ?? 'none') : ('none' as const),
        power_id: c.defP,
      },
      damage: {
        value: c.dmg,
        color: c.dmgSpId ? ('white' as const) : c.dmgP ? (PAC_BY_ID[c.dmgP]?.color ?? 'none') : ('none' as const),
        power_id: c.dmgP,
        special_power_id: c.dmgSpId,
      },
    }));

  // === EQUIPO 1: Batman (Belt BTU + CLOSE/RANGE) + Doctor Strange (Prob +1 uso por ficha) + Líder (Leadership + Perplex) ===
  const batman = {
    ...baseUnit,
    id: 'sim2-bat',
    name: 'Batman',
    range: 0,
    keywords: ['Batman Family'],
    traits: [],
    special_powers: [],
    dial: makeSimpleDial([
      { click: 1, spd: 8, atk: 11, def: 18, dmg: 3, defP: 'invincible' },
      { click: 2, spd: 8, atk: 11, def: 17, dmg: 3, defP: 'toughness' },
      { click: 3, spd: 7, atk: 10, def: 17, dmg: 2 },
    ]),
  };

  const drStrangeProb = {
    ...baseUnit,
    id: 'wkm26MVOP26-004',
    name: 'Doctor Strange',
    range: 6,
    keywords: ['Defenders', 'Mystical'],
    team_abilities: ['mystics'],
    traits: [],
    special_powers: [
      {
        id: 'sp-trust',
        slot: 'damage' as const,
        name_en: "TRUST ME, I'M A DOCTOR",
        description_en:
          'Probability Control. Doctor Strange may use it an additional time each turn for each action token he has.',
        powers: ['probability_control'],
      },
    ],
    dial: makeSimpleDial([
      { click: 1, spd: 8, atk: 11, def: 18, dmg: 3, dmgSpId: 'sp-trust' },
      { click: 2, spd: 7, atk: 10, def: 17, dmg: 2, dmgSpId: 'sp-trust' },
    ]),
  };

  const captainLeader = {
    ...baseUnit,
    id: 'sim2-lead',
    name: 'Nick Fury',
    range: 6,
    keywords: ['Soldier', 'S.H.I.E.L.D.'],
    traits: [
      {
        id: 't-perplex',
        name_en: 'TACTICAL GENIUS',
        description_en: 'Perplex.',
        powers: ['perplex'],
      },
    ],
    special_powers: [],
    dial: makeSimpleDial([
      { click: 1, spd: 7, atk: 10, def: 17, dmg: 2, dmgP: 'leadership' },
      { click: 2, spd: 7, atk: 10, def: 17, dmg: 2, dmgP: 'leadership' },
    ]),
  };

  // === EQUIPO 2: Pasiva que transforma a TODOS en Defenders + aliados con Mystics (doble TA: Mystics + Defenders!) ===
  const defendersAuraUnit = {
    ...baseUnit,
    id: 'sim2-def-aura',
    name: 'Valkyrie (Defenders)',
    range: 0,
    keywords: ['Defenders', 'Asgardian'],
    team_abilities: ['defenders'],
    traits: [
      {
        id: 't-all-def',
        name_en: 'DEFENDERS ASSEMBLE',
        description_en:
          'Friendly characters have [ta:defenders]. // SAFEGUARD: Outwit.',
      },
    ],
    special_powers: [],
    dial: makeSimpleDial([
      { click: 1, spd: 9, atk: 11, def: 18, dmg: 3 },
      { click: 2, spd: 8, atk: 10, def: 17, dmg: 3 },
    ]),
  };

  const scarletWitchMystic = {
    ...baseUnit,
    id: 'av60018',
    name: 'Scarlet Witch',
    range: 6,
    keywords: ['Avengers', 'Mystical'],
    team_abilities: ['mystics'], // ¡NO tiene defenders impreso — lo recibe de Valkyrie!
    traits: [],
    special_powers: [
      {
        id: 'sp-chaos',
        slot: 'damage' as const,
        name_en: 'CHAOS MAGIC',
        description_en: 'Perplex. Probability Control, but only to target opposing characters.',
        powers: ['perplex', 'probability_control'],
      },
    ],
    dial: makeSimpleDial([
      { click: 1, spd: 8, atk: 10, def: 17, dmg: 3, dmgSpId: 'sp-chaos' },
      { click: 2, spd: 7, atk: 10, def: 16, dmg: 2, dmgSpId: 'sp-chaos' },
    ]),
  };

  const mysticTank = {
    ...baseUnit,
    id: 'sim2-tank',
    name: 'Dormammu',
    range: 6,
    keywords: ['Mystical', 'Ruler'],
    team_abilities: ['mystics'], // ¡NO tiene defenders impreso — lo recibe de Valkyrie!
    traits: [],
    special_powers: [],
    dial: makeSimpleDial([
      { click: 1, spd: 8, atk: 11, def: 19, dmg: 4, defP: 'impervious' },
      { click: 2, spd: 7, atk: 11, def: 18, dmg: 3, defP: 'invulnerability' },
    ]),
  };

  const uMap = new Map<string, typeof baseUnit>([
    [batman.id, batman],
    [drStrangeProb.id, drStrangeProb],
    [captainLeader.id, captainLeader],
    [defendersAuraUnit.id, defendersAuraUnit],
    [scarletWitchMystic.id, scarletWitchMystic],
    [mysticTank.id, mysticTank],
  ]);

  const beltParsed = parseEquipmentFromUnit({
    ...baseUnit,
    dial: [],
    id: 'btus001',
    name: 'Utility Belt',
    traits: [
      { id: 'ef', name_en: 'EFFECT', description_en: 'FREE: Roll a d6. Turn the Utility Belt clockwise.' },
      { id: 'm1', name_en: 'Smoke Grenades', description_en: 'Smoke Cloud', powers: ['smoke_cloud'] },
      { id: 'm2', name_en: 'Batarangs', description_en: 'Ranged Combat Expert, Minimum range value of 4', powers: ['ranged_combat_expert'] },
    ],
  });

  let p1: MatchPlayerState = {
    id: 'p1',
    name: 'Jugador 1',
    teamName: 'Batman & Strange',
    accent: 'sky',
    pointLimit: 300,
    themeKeywords: [],
    ttpcTotal: 0,
    ttpcUsed: 0,
    manualVictoryPoints: 0,
    units: [
      { instanceId: 'p1-bat', unitId: batman.id, name: batman.name, points: 75, startingClick: 1, currentClick: 1, actionTokens: 0, actedThisTurn: false, usedFreePowersThisTurn: [], isKO: false, keywords: batman.keywords, equippedItems: [] },
      { instanceId: 'p1-strange', unitId: drStrangeProb.id, name: drStrangeProb.name, points: 90, startingClick: 1, currentClick: 1, actionTokens: 1, actedThisTurn: false, usedFreePowersThisTurn: [], isKO: false, keywords: drStrangeProb.keywords },
      { instanceId: 'p1-lead', unitId: captainLeader.id, name: captainLeader.name, points: 60, startingClick: 1, currentClick: 1, actionTokens: 0, actedThisTurn: false, usedFreePowersThisTurn: [], isKO: false, keywords: captainLeader.keywords },
    ],
    teamEquipment: [
      {
        id: 'teq-belt',
        unitId: 'btus001',
        name: 'Utility Belt [BTU]',
        points: 10,
        freeCost: false,
        effect: beltParsed.effect,
        modes: beltParsed.modes,
        activeModeId: beltParsed.modes![0].id, // Smoke Grenades inicialmente
        hasWheelRoll: true,
        wheelType: 'clockwise',
      },
    ],
  };

  let p2: MatchPlayerState = {
    id: 'p2',
    name: 'Jugador 2',
    teamName: 'Defenders Mystics',
    accent: 'rose',
    pointLimit: 300,
    themeKeywords: [],
    ttpcTotal: 0,
    ttpcUsed: 0,
    manualVictoryPoints: 0,
    units: [
      { instanceId: 'p2-valk', unitId: defendersAuraUnit.id, name: defendersAuraUnit.name, points: 75, startingClick: 1, currentClick: 1, actionTokens: 0, actedThisTurn: false, usedFreePowersThisTurn: [], isKO: false, keywords: defendersAuraUnit.keywords, leftStartingArea: true },
      { instanceId: 'p2-witch', unitId: scarletWitchMystic.id, name: scarletWitchMystic.name, points: 75, startingClick: 1, currentClick: 1, actionTokens: 0, actedThisTurn: false, usedFreePowersThisTurn: [], isKO: false, keywords: scarletWitchMystic.keywords, leftStartingArea: true },
      { instanceId: 'p2-tank', unitId: mysticTank.id, name: mysticTank.name, points: 120, startingClick: 1, currentClick: 1, actionTokens: 0, actedThisTurn: false, usedFreePowersThisTurn: [], isKO: false, keywords: mysticTank.keywords, leftStartingArea: true },
    ],
    teamEquipment: [],
  };

  // 1. VERIFICAR DOBLE TEAM ABILITY (Mystics + Defenders por pasiva de Valkyrie!)
  assert.equal(unitCanUseTeamAbility(scarletWitchMystic, p2.units[1], 'defenders', p2.units, uMap), true);
  assert.equal(unitHasMystics(scarletWitchMystic, p2.units[1], p2.units, uMap), true);
  assert.equal(unitCanUseTeamAbility(mysticTank, p2.units[2], 'defenders', p2.units, uMap), true);
  assert.equal(unitHasMystics(mysticTank, p2.units[2], p2.units, uMap), true);

  // Alertas reactivas del rival deben mostrar AMBAS (TA Defenders + Mystics) en Scarlet Witch y Dormammu!
  const alerts = getOpponentReactiveAlerts(p2.units, uMap);
  const witchAlerts = alerts.find((a) => a.unitInstanceId === 'p2-witch')!.tags.map((t) => t.id);
  assert.ok(witchAlerts.includes('ta-defenders'), 'Scarlet Witch debe mostrar alerta TA Defenders por pasiva');
  assert.ok(witchAlerts.includes('mys'), 'Scarlet Witch debe mantener alerta Mystics simultáneamente');

  // 2. EQUIPAR UTILITY BELT EN BATMAN (POWER) -> Rango 0 bloquea RANGE -> Girar a Batarangs -> Desbloquea RANGE 4 + RCE!
  const eqRes = applyEquipFromReserveToPlayers(p1, p2, 'p1-bat', 'teq-belt', 'power');
  assert.equal(eqRes.applied, true);
  p1 = eqRes.p1; p2 = eqRes.p2;
  const batSmokeActs = getAvailableUnitActions(batman, p1.units[0], {
    phase: 'actions',
    turnNumber: 3,
    actionsUsed: 0,
    actionLimit: 4,
    hasLivingEnemies: true,
    hasTargetableEnemies: true,
  });
  assert.equal(batSmokeActs.find((a) => a.id === 'range_attack')?.canExecute, false); // Rango 0 todavía!
  assert.equal(batSmokeActs.find((a) => a.id === 'smoke_cloud')?.canExecute, true);   // Smoke Grenades FREE!

  // Girar Utility Belt a Batarangs -> ahora Batman tiene Rango 4 + Ranged Combat Expert!
  p1.units[0] = {
    ...p1.units[0],
    actedThisTurn: false,
    equippedItems: [{ ...p1.units[0].equippedItems![0], activeModeId: beltParsed.modes![1].id }],
  };
  assert.equal(getEffectiveCombatStats(batman, p1.units[0]).range, 4);
  const batRangeActs = getAvailableUnitActions(batman, p1.units[0], {
    phase: 'actions',
    turnNumber: 3,
    actionsUsed: 0,
    actionLimit: 4,
    hasLivingEnemies: true,
    hasTargetableEnemies: true,
  });
  assert.equal(batRangeActs.find((a) => a.id === 'close_attack')?.canExecute, true);
  assert.equal(batRangeActs.find((a) => a.id === 'range_attack')?.canExecute, true);

  // 3. LIDERAZGO + PERPLEX (+1 ATQ a Batman) + ATAQUE A DISTANCIA CONTRA SCARLET WITCH (Def 17 reemplazada a 19 por TA Defenders de Dormammu!)
  assert.equal(getAllActiveStandardPowerIds(captainLeader, p1.units[2]).has('leadership'), true);
  assert.equal(getAllActiveStandardPowerIds(captainLeader, p1.units[2]).has('perplex'), true);
  p1.units[0] = {
    ...p1.units[0],
    modifiers: { speed: 0, attack: 1, defense: 0, damage: 0 },
    timedEffects: [{ id: 'px-1', kind: 'perplex', slot: 'attack', delta: 1, expiresOnPlayerId: 'p1' }],
  };
  assert.equal(getEffectiveCombatStats(batman, p1.units[0]).attack, 12); // 11 + 1 Perplex

  const preCtx = buildPreAttackCombatContext({
    attacker: p1.units[0],
    attackerUnit: batman,
    attackerAllies: p1.units,
    defender: p2.units[1], // Scarlet Witch (Def 17, Mystics + Defenders por pasiva!)
    defenderUnit: scarletWitchMystic,
    defenderAllies: p2.units,
    attackKind: 'range',
    actionId: 'range_attack',
    unitMap: uMap,
  });
  // Dormammu (Def 19) y Valkyrie (Def 18) aparecen como TA Defenders para Scarlet Witch!
  assert.ok(preCtx.defendAllies.some((d) => d.unitInstanceId === 'p2-tank' && d.replaceValue === 19));
  assert.equal(preCtx.defenderHasMystics, true); // ¡Y TAMBIÉN tiene Mystics!

  // Replace Then Modify: Scarlet Witch usa TA Defenders (17 -> 19) + Hindering (+1) = Def 20!
  const defWithDefenders = calculateDefenderEffectiveDefense(
    scarletWitchMystic,
    { ...p2.units[1], inHindering: true },
    'range',
    { defendReplacePrintedDef: 19 }
  );
  assert.equal(defWithDefenders.defense, 20);

  // 4. PROBABILITY CONTROL EN ATAQUE Y EN DEFENSA (§21.3b + Scarlet Witch opposing-only + Strange +1 uso por ficha!)
  // Scarlet Witch SOLO puede usar Prob contra rivales (opposing), NUNCA para su propio equipo!
  assert.equal(canProbTargetSide(scarletWitchMystic, p2.units[1], 'opposing'), true);
  assert.equal(canProbTargetSide(scarletWitchMystic, p2.units[1], 'friendly'), false);

  // Doctor Strange tiene 1 ficha de acción -> 2 usos de Probability Control este turno! (con 2 fichas tendría 3!)
  assert.equal(getPowerMaxUsesPerTurn(drStrangeProb, p1.units[1], 'probability_control'), 2);
  assert.equal(getPowerMaxUsesPerTurn(drStrangeProb, { ...p1.units[1], actionTokens: 2 }, 'probability_control'), 3);
  assert.equal(getPowerMaxUsesPerTurn(drStrangeProb, { ...p1.units[1], actionTokens: 0 }, 'probability_control'), 1);

  // Secuencia Prob-a-Prob: Batman FALLA -> Paso 4 pregunta a P1 (Strange) -> Strange re-tira e IMPACTA -> Paso 4 pregunta a P2 (Scarlet Witch) -> Witch obliga a re-tirar y FALLA -> Paso 4 vuelve a P1 (Strange aún tiene su 2do uso!)
  const probStep1 = resolveAttackResolutionStep({
    applied: false, hit: false, evaded: null, probWindowClosed: false,
    attackerHasProb: true, defenderHasProb: true,
    hasSuperSenses: false, hasMastermind: false, mastermindResolved: false, hasLivingMastermindAlly: false,
    canRollBladesNow: false, bladesResolved: false, damageType: 'normal', recipientHasImpervious: false, imperviousSaved: null,
    attackerName: 'Batman', defenderName: 'Scarlet Witch', recipientName: 'Scarlet Witch',
    attackerPlayerName: 'Jugador 1', defenderPlayerName: 'Jugador 2',
  });
  assert.equal(probStep1.actorSide, 'attacker');

  const probStep2 = resolveAttackResolutionStep({
    applied: false, hit: true, evaded: null, probWindowClosed: false,
    attackerHasProb: true, defenderHasProb: true,
    hasSuperSenses: false, hasMastermind: false, mastermindResolved: false, hasLivingMastermindAlly: false,
    canRollBladesNow: false, bladesResolved: false, damageType: 'normal', recipientHasImpervious: false, imperviousSaved: null,
    attackerName: 'Batman', defenderName: 'Scarlet Witch', recipientName: 'Scarlet Witch',
    attackerPlayerName: 'Jugador 1', defenderPlayerName: 'Jugador 2',
  });
  assert.equal(probStep2.actorSide, 'defender');

  // 5. MYSTICS CONTRA INVINCIBLE DE BATMAN: Scarlet Witch recibe daño -> dispara Mystics (1 pen) -> Batman en C1 tiene Invincible -> reducido a 0!
  const mysVsBatInv = calculateDamageAfterReducers(1, true, batman.dial[0], [], false, ['invincible'], false);
  assert.equal(mysVsBatInv.finalDamage, 0);

  // 6. DESEQUIPAR UTILITY BELT DE BATMAN -> pasa a Nick Fury -> y cuando Valkyrie cae KO, Scarlet Witch PIERDE Defenders pero CONSERVA Mystics!
  const unequippedBelt = equippedToReserve(p1.units[0].equippedItems![0], 'drop');
  p1.units[0] = { ...p1.units[0], equippedItems: [] };
  p1.teamEquipment = [unequippedBelt];
  const eqFury = applyEquipFromReserveToPlayers(p1, p2, 'p1-lead', unequippedBelt.id, 'power');
  assert.equal(eqFury.applied, true);
  p1 = eqFury.p1; p2 = eqFury.p2;
  assert.equal(p1.units[2].equippedItems?.length, 1);

  // Valkyrie cae KO -> la pasiva team-wide desaparece: Scarlet Witch conserva Mystics pero pierde Defenders!
  p2.units[0] = { ...p2.units[0], isKO: true };
  assert.equal(unitCanUseTeamAbility(scarletWitchMystic, p2.units[1], 'defenders', p2.units, uMap), false);
  assert.equal(unitHasMystics(scarletWitchMystic, p2.units[1], p2.units, uMap), true);

  // 7. FIN DE TURNO: Perplex de P1 expira cuando empieza el siguiente turno de P1!
  const end1 = applyEndTurnTransitionToPlayers(p1, p2, [], 'p1');
  assert.equal(end1.p1.units[0].modifiers?.attack, 1); // Todavía vigente durante el turno de P2!
  const end2 = applyEndTurnTransitionToPlayers(end1.p1, end1.p2, [], 'p2');
  assert.equal(end2.p1.units[0].modifiers?.attack, 0); // ¡Expiró exactamente al volver el turno de P1!
});
