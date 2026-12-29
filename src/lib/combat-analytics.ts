import { getActiveEquipmentBonuses } from '@/lib/equipment-effects';
import {
  unitCanUseTeamAbility,
  unitHasCombatPower,
  unitHasMystics,
  unitHasTeamAbility,
} from '@/lib/combat-windows';
import { getUnitSizeProfile } from '@/lib/size-rules';
import {
  MatchHistoryRecord,
  MatchSession,
  MatchUnitState,
  TerrainMarker,
  Unit,
} from '@/types/heroclix';

export interface HitProbabilityResult {
  neededRoll: number;
  /** Exact probability of hitting (0–100, rounded to 1 decimal) factoring 6-6 auto-hit & 1-1 auto-miss */
  hitPercent: number;
  /** Exact probability of hitting with 1 Probability Control reroll */
  hitWithProbPercent: number;
  critPercent: number;
  critMissPercent: number;
  verdict: 'muy_alta' | 'favorable' | 'pareja' | 'dificil' | 'solo_crit';
  label: string;
}

/**
 * Exact HeroClix 2d6 hit probability calculator over all 36 dice outcomes:
 * - (6,6) is ALWAYS a Critical Hit (auto-hit)
 * - (1,1) is ALWAYS a Critical Miss (auto-miss)
 * - All other outcomes hit iff d1 + d2 + attackStat >= defenderDefense
 */
export function calculate2d6HitProbability(
  attackStat: number,
  defenderDefense: number
): HitProbabilityResult {
  const neededRoll = defenderDefense - attackStat;
  let hitCount = 0;
  for (let d1 = 1; d1 <= 6; d1++) {
    for (let d2 = 1; d2 <= 6; d2++) {
      if (d1 === 1 && d2 === 1) continue; // Critical Miss always misses
      if (d1 === 6 && d2 === 6) {
        hitCount++; // Critical Hit always hits
        continue;
      }
      if (d1 + d2 >= neededRoll) {
        hitCount++;
      }
    }
  }
  const p = hitCount / 36;
  const pWithProb = 1 - Math.pow(1 - p, 2);
  const hitPercent = Math.round(p * 1000) / 10;
  const hitWithProbPercent = Math.round(pWithProb * 1000) / 10;

  let verdict: HitProbabilityResult['verdict'] = 'pareja';
  let label = `${neededRoll}+`;
  if (neededRoll <= 3) {
    verdict = 'muy_alta';
    label = '3+ (casi seguro)';
  } else if (neededRoll > 12) {
    verdict = 'solo_crit';
    label = 'Solo Crit (6-6)';
  } else if (hitPercent >= 72) {
    verdict = 'muy_alta';
    label = `${neededRoll}+`;
  } else if (hitPercent >= 55) {
    verdict = 'favorable';
    label = `${neededRoll}+`;
  } else if (hitPercent >= 38) {
    verdict = 'pareja';
    label = `${neededRoll}+`;
  } else {
    verdict = 'dificil';
    label = `${neededRoll}+`;
  }

  return {
    neededRoll,
    hitPercent,
    hitWithProbPercent,
    critPercent: 2.8,
    critMissPercent: 2.8,
    verdict,
    label,
  };
}

export interface ReactiveAlertItem {
  unitInstanceId: string;
  unitName: string;
  tags: Array<{
    id: string;
    label: string;
    timing: string;
    color: 'purple' | 'amber' | 'sky' | 'rose' | 'indigo';
  }>;
}

/**
 * Scans the DEFENDING player's living figures for powers/TAs that can trigger during
 * the active player's turn so the defender never misses a reactive trigger!
 */
export function getOpponentReactiveAlerts(
  opponentUnits: MatchUnitState[],
  unitMap: Map<string, Unit>
): ReactiveAlertItem[] {
  const results: ReactiveAlertItem[] = [];

  for (const mu of opponentUnits) {
    if (mu.isKO) continue;
    const cat = unitMap.get(mu.unitId) ?? null;
    if (!cat) continue;

    const tags: ReactiveAlertItem['tags'] = [];
    const probAvailable =
      unitHasCombatPower(cat, mu, 'damage', 'probability_control') &&
      !mu.usedFreePowersThisTurn?.includes('probability_control');

    if (probAvailable) {
      tags.push({
        id: 'prob',
        label: '🔮 Prob Control',
        timing: 'Re-tirar 2d6 rival o Break Away (Rango mín. 4)',
        color: 'purple',
      });
    }
    if (unitHasCombatPower(cat, mu, 'damage', 'shape_change')) {
      tags.push({
        id: 'sc',
        label: '🎭 Shape Change',
        timing: 'Paso 2 · Al ser elegido objetivo (1d6: 5–6)',
        color: 'purple',
      });
    }
    if (unitHasCombatPower(cat, mu, 'defense', 'super_senses')) {
      tags.push({
        id: 'ss',
        label: '👁️ Super Senses',
        timing: 'Paso 5 · Al ser impactado (1d6: 5–6 evade)',
        color: 'amber',
      });
    }
    if (unitHasCombatPower(cat, mu, 'defense', 'mastermind')) {
      tags.push({
        id: 'mm',
        label: '🧠 Mastermind',
        timing: 'Paso 5 · Transferir impacto a aliado adyacente',
        color: 'purple',
      });
    }
    if (unitHasCombatPower(cat, mu, 'defense', 'impervious')) {
      tags.push({
        id: 'imp',
        label: '🛡️ Impervious',
        timing: 'Paso 7 · 1d6: 5–6 reduce a 0, 1–4 reduce -2',
        color: 'indigo',
      });
    }
    if (unitHasCombatPower(cat, mu, 'defense', 'defend')) {
      const c = cat.dial.find((d) => d.click === mu.currentClick);
      const val = typeof c?.defense.value === 'number' ? c.defense.value : null;
      tags.push({
        id: 'def',
        label: `🛡️ Defend${val ? ` (${val})` : ''}`,
        timing: 'Paso 3 · Presta su Defensa impresa a aliados adyacentes',
        color: 'sky',
      });
    }
    if (unitCanUseTeamAbility(cat, mu, 'defenders', opponentUnits, unitMap)) {
      const c = cat.dial.find((d) => d.click === mu.currentClick);
      const val = typeof c?.defense.value === 'number' ? c.defense.value : null;
      tags.push({
        id: 'ta-defenders',
        label: `🛡️ TA Defenders${val ? ` (${val})` : ''}`,
        timing: 'Paso 3 (Pasivo) · Comparte Defensa impresa entre aliados adyacentes con Defenders',
        color: 'sky',
      });
    }
    if (unitCanUseTeamAbility(cat, mu, 'justice-society', opponentUnits, unitMap)) {
      const c = cat.dial.find((d) => d.click === mu.currentClick);
      const val = typeof c?.defense.value === 'number' ? c.defense.value : null;
      tags.push({
        id: 'ta-jsa',
        label: `🛡️ TA JSA${val ? ` (${val})` : ''}`,
        timing: 'Paso 3 (Pasivo) · Comparte Defensa impresa entre aliados adyacentes con Justice Society',
        color: 'sky',
      });
    }
    if (unitHasMystics(cat, mu, opponentUnits, unitMap)) {
      tags.push({
        id: 'mys',
        label: '✨ Mystics',
        timing: 'Paso 8 · 1 daño penetrante al atacante si recibe ≥ 1 daño (Invincible reduce a 0)',
        color: 'rose',
      });
    }
    if (
      unitHasTeamAbility(cat, 'power-cosmic') ||
      unitHasTeamAbility(cat, 'quintessence') ||
      unitHasTeamAbility(cat, 'cosmic-energy')
    ) {
      tags.push({
        id: 'sg',
        label: '🌌 SAFEGUARD: Outwit',
        timing: 'Inmune a Outwit rival',
        color: 'sky',
      });
    }
    if (getUnitSizeProfile(cat).hasColossalRetaliation) {
      tags.push({
        id: 'ret',
        label: '🌋 Colossal Retaliation',
        timing: 'Si dañan a un aliado, contraataca FREE en tu próximo turno',
        color: 'rose',
      });
    }
    if (getActiveEquipmentBonuses(mu.equippedItems).grantedPowerIds.includes('combat_reflexes')) {
      tags.push({
        id: 'cr',
        label: '🥋 Combat Reflexes (+2 CLOSE)',
        timing: 'Pasivo cuerpo a cuerpo',
        color: 'sky',
      });
    }

    if (tags.length > 0) {
      results.push({
        unitInstanceId: mu.instanceId,
        unitName: mu.name,
        tags,
      });
    }
  }

  return results;
}

/**
 * Automatically expires temporary terrain markers (Barrier / Smoke Cloud) at the start
 * of their owner's next turn per PAC 2026!
 */
export function expireTerrainMarkersForPlayerTurn(
  markers: TerrainMarker[],
  startingPlayerId: 'p1' | 'p2'
): { remaining: TerrainMarker[]; expired: TerrainMarker[] } {
  const remaining: TerrainMarker[] = [];
  const expired: TerrainMarker[] = [];
  for (const m of markers) {
    if (m.expiresOnPlayerId === startingPlayerId) {
      expired.push(m);
    } else {
      remaining.push(m);
    }
  }
  return { remaining, expired };
}

export interface ComputedMatchSummary {
  winnerSide: 'p1' | 'p2' | 'tie';
  winnerLabel: string;
  p1Name: string;
  p1TeamName: string;
  p1VP: number;
  p1Survivors: number;
  p1Total: number;
  p2Name: string;
  p2TeamName: string;
  p2VP: number;
  p2Survivors: number;
  p2Total: number;
  turnsPlayed: number;
  pointLimit: number;
  critHits: number;
  critMisses: number;
  totalKOs: number;
  mvp?: {
    name: string;
    teamSide: 'p1' | 'p2';
    reason: string;
    score: number;
  };
  whatsappText: string;
  historyRecord: MatchHistoryRecord;
}

export function computeMatchSummaryStats(
  session: MatchSession,
  p1VP: number,
  p2VP: number
): ComputedMatchSummary {
  const p1 = session.players?.[0];
  const p2 = session.players?.[1];
  const p1Name = p1?.name ?? 'Jugador 1';
  const p2Name = p2?.name ?? 'Jugador 2';
  const p1TeamName = p1?.teamName ?? session.teamName ?? 'Equipo 1';
  const p2TeamName = p2?.teamName ?? 'Equipo 2';
  const pointLimit = session.pointLimit ?? p1?.pointLimit ?? 300;
  const turnsPlayed = session.turnNumber ?? 1;

  const p1Units = p1?.units ?? session.units ?? [];
  const p2Units = p2?.units ?? [];
  const p1Survivors = p1Units.filter((u) => !u.isKO).length;
  const p2Survivors = p2Units.filter((u) => !u.isKO).length;
  const totalKOs =
    p1Units.filter((u) => u.isKO).length + p2Units.filter((u) => u.isKO).length;

  const logs = session.log ?? [];
  let critHits = 0;
  let critMisses = 0;
  const perfMap = new Map<
    string,
    { name: string; side: 'p1' | 'p2'; hits: number; crits: number; kos: number; actions: number }
  >();

  const registerUnits = (list: MatchUnitState[], side: 'p1' | 'p2') => {
    for (const u of list) {
      if (!perfMap.has(u.name)) {
        perfMap.set(u.name, { name: u.name, side, hits: 0, crits: 0, kos: 0, actions: 0 });
      }
    }
  };
  registerUnits(p1Units, 'p1');
  registerUnits(p2Units, 'p2');

  for (const entry of logs) {
    const msg = entry.message;
    if (/CRITICAL HIT/i.test(msg)) critHits++;
    if (/CRITICAL MISS/i.test(msg)) critMisses++;

    // Attribute hits/crits/KOs to named units in log
    perfMap.forEach((stat) => {
      if (msg.includes(stat.name)) {
        if (/¡IMPACTO!|CRITICAL HIT/i.test(msg) && msg.indexOf(stat.name) < msg.indexOf('→')) {
          stat.hits++;
          if (/CRITICAL HIT/i.test(msg)) stat.crits++;
        }
        if (entry.category === 'ko' && new RegExp(`por.*${stat.name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}`, 'i').test(msg)) {
          stat.kos++;
        }
        if (entry.category === 'action' || entry.category === 'power') {
          stat.actions++;
        }
      }
    });
  }

  let winnerSide: 'p1' | 'p2' | 'tie' = 'tie';
  if (p1VP > p2VP) winnerSide = 'p1';
  else if (p2VP > p1VP) winnerSide = 'p2';
  else if (p1Survivors > p2Survivors) winnerSide = 'p1';
  else if (p2Survivors > p1Survivors) winnerSide = 'p2';

  const winnerLabel =
    winnerSide === 'p1'
      ? `🏆 Victoria de ${p1Name} (${p1TeamName})`
      : winnerSide === 'p2'
      ? `🏆 Victoria de ${p2Name} (${p2TeamName})`
      : '🤝 Empate técnico';

  // Pick MVP (prioritizing KOs > Crits > Hits > Surviving high-point star)
  let bestMvp: ComputedMatchSummary['mvp'] | undefined;
  perfMap.forEach((stat) => {
    const unitObj = [...p1Units, ...p2Units].find((u) => u.name === stat.name);
    const survivedBonus = unitObj && !unitObj.isKO ? 2 : 0;
    const winnerBonus = winnerSide !== 'tie' && stat.side === winnerSide ? 1.5 : 0;
    const score =
      stat.kos * 6 + stat.crits * 4 + stat.hits * 2 + stat.actions * 0.5 + survivedBonus + winnerBonus;
    if (!bestMvp || score > bestMvp.score) {
      const parts: string[] = [];
      if (stat.kos > 0) parts.push(`${stat.kos} KO(s)`);
      if (stat.crits > 0) parts.push(`${stat.crits} Crit(s)`);
      if (stat.hits > 0) parts.push(`${stat.hits} impacto(s)`);
      if (unitObj && !unitObj.isKO) parts.push('sobrevivió en mesa');
      bestMvp = {
        name: stat.name,
        teamSide: stat.side,
        reason: parts.length > 0 ? parts.join(' · ') : 'Figura clave del equipo',
        score,
      };
    }
  });

  const whatsappText = [
    `⚡ *ClixHub ES — Resultado de Partida (${pointLimit} pts)*`,
    winnerLabel,
    `• *${p1Name}* (${p1TeamName}): *${p1VP} PV* (${p1Survivors}/${p1Units.length} en pie)`,
    `• *${p2Name}* (${p2TeamName}): *${p2VP} PV* (${p2Survivors}/${p2Units.length} en pie)`,
    `📊 ${turnsPlayed} turnos · 💥 ${totalKOs} KOs · 🔥 ${critHits} Crit Hits · 💀 ${critMisses} Crit Misses`,
    bestMvp ? `⭐ *MVP:* ${bestMvp.name} (${bestMvp.reason})` : '',
  ]
    .filter(Boolean)
    .join('\n');

  const historyRecord: MatchHistoryRecord = {
    id: `mh-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    dateIso: new Date().toISOString(),
    p1Name,
    p1TeamName,
    p1VP,
    p2Name,
    p2TeamName,
    p2VP,
    pointLimit,
    turnsPlayed,
    winnerLabel,
    mvpName: bestMvp?.name,
    mvpReason: bestMvp?.reason,
    critHits,
    critMisses,
    totalKOs,
  };

  return {
    winnerSide,
    winnerLabel,
    p1Name,
    p1TeamName,
    p1VP,
    p1Survivors,
    p1Total: p1Units.length,
    p2Name,
    p2TeamName,
    p2VP,
    p2Survivors,
    p2Total: p2Units.length,
    turnsPlayed,
    pointLimit,
    critHits,
    critMisses,
    totalKOs,
    mvp: bestMvp,
    whatsappText,
    historyRecord,
  };
}
