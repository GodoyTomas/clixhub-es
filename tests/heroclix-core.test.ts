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
  flipCoin,
  getAvailableUnitActions,
  getEffectiveCombatStats,
  POINT_LIMIT_OPTIONS,
  rollMultiDice,
} from '../src/lib/match-rules';
import { normalizeHcListItem } from '../src/lib/hcunits-normalize';
import { SEED_UNITS } from '../src/data/seed-units';
import { decodeSharedTeam, encodeSharedTeam } from '../src/lib/team-share';
import { detectPacTerms, translateWithGlossary } from '../src/lib/translator';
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
