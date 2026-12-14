import test from 'node:test';
import assert from 'node:assert/strict';
import { getPacPower, PAC_BY_ID, PAC_POWERS } from '../src/data/pac-powers';
import {
  applyClearingPhase,
  applyDamageWithStopRule,
  calculateThemeTeam,
} from '../src/lib/match-rules';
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
