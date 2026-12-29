import { getPacPower, PAC_BY_ID, PAC_POWERS } from '@/data/pac-powers';
import { getActiveEquipmentBonuses } from '@/lib/equipment-effects';
import { getUnitSizeProfile } from '@/lib/size-rules';
import { getReadableSpanishText } from '@/lib/translator';
import {
  DialClick,
  MatchPhase,
  MatchUnitState,
  PowerSlot,
  TeamMember,
  Unit,
} from '@/types/heroclix';

export type DieSides = 6 | 8 | 10 | 12 | 20 | 100;

export const POINT_LIMIT_OPTIONS = [300, 400, 500, 600, 700, 800, 900, 1000] as const;

export interface CoinFlipResult {
  side: 'Cara' | 'Cruz';
  isHeads: boolean;
}

export function flipCoin(): CoinFlipResult {
  const isHeads = Math.random() < 0.5;
  return { side: isHeads ? 'Cara' : 'Cruz', isHeads };
}

export interface MultiDiceResult {
  sides: DieSides;
  count: number;
  modifier: number;
  rolls: number[];
  rawTotal: number;
  total: number;
}

export function rollDie(sides: number = 6): number {
  const safeSides = Math.max(2, Math.floor(sides));
  return Math.floor(Math.random() * safeSides) + 1;
}

export function rollMultiDice(
  sides: DieSides,
  count: number,
  modifier = 0
): MultiDiceResult {
  const safeCount = Math.max(1, Math.min(20, Math.floor(count)));
  const rolls: number[] = [];
  for (let i = 0; i < safeCount; i++) {
    rolls.push(rollDie(sides));
  }
  const rawTotal = rolls.reduce((acc, r) => acc + r, 0);
  return {
    sides,
    count: safeCount,
    modifier,
    rolls,
    rawTotal,
    total: rawTotal + modifier,
  };
}

export function getMaxClickNumber(dial: Pick<DialClick, 'click'>[]): number {
  if (dial.length === 0) return 0;
  return Math.max(...dial.map((d) => d.click));
}

export function getPreviousValidClick(
  dial: Pick<DialClick, 'click'>[],
  currentClick: number,
  steps = 1
): number {
  if (dial.length === 0) return Math.max(1, currentClick - steps);
  const sorted = [...dial].map((d) => d.click).sort((a, b) => a - b);
  const idx = sorted.indexOf(currentClick);
  if (idx >= 0) {
    return sorted[Math.max(0, idx - steps)];
  }
  // If currently KO (past last click or in a KO gap), heal back into the nearest lower valid click
  const lower = sorted.filter((c) => c < currentClick);
  if (lower.length > 0) {
    return lower[Math.max(0, lower.length - steps)];
  }
  return sorted[0];
}

export function applyDamageWithStopRule(
  dial: Pick<DialClick, 'click' | 'is_stop_click'>[],
  currentClick: number,
  damageAmount: number
): { nextClick: number; hitStopClick: number | null; isKO: boolean } {
  if (dial.length === 0) {
    return { nextClick: currentClick, hitStopClick: null, isKO: true };
  }
  const byClick = new Map(dial.map((d) => [d.click, d]));
  const maxClickNum = Math.max(...dial.map((d) => d.click));

  if (!byClick.has(currentClick) || damageAmount <= 0) {
    const alreadyKO = !byClick.has(currentClick);
    return {
      nextClick: alreadyKO ? Math.max(currentClick, maxClickNum + 1) : currentClick,
      hitStopClick: null,
      isKO: alreadyKO,
    };
  }

  let next = currentClick;
  let hitStopClick: number | null = null;
  let isKO = false;

  for (let step = 0; step < damageAmount; step++) {
    next += 1;
    const revealed = byClick.get(next);
    if (!revealed) {
      // Any missing click number (past end OR KO gap on split/reserve dials like mot012) is KO!
      isKO = true;
      break;
    }
    if (revealed.is_stop_click) {
      hitStopClick = next;
      break;
    }
  }

  return {
    nextClick: next,
    hitStopClick,
    isKO,
  };
}

export function isUnitFirstTurnImmune(
  unit: Pick<MatchUnitState, 'isKO' | 'leftStartingArea' | 'isGenerated'>,
  turnNumber: number
): boolean {
  if (unit.isKO) return false;
  if (turnNumber > 2) return false;
  if (unit.isGenerated) return false;
  return !unit.leftStartingArea;
}

export function expireEffectsForPlayerTurn(
  units: MatchUnitState[],
  startingPlayerId: 'p1' | 'p2'
): { units: MatchUnitState[]; expiredCount: number } {
  let expiredCount = 0;
  const nextUnits = units.map((u) => {
    const effects = u.timedEffects ?? [];
    const expiring = effects.filter((e) => e.expiresOnPlayerId === startingPlayerId);
    if (expiring.length === 0) return u;
    expiredCount += expiring.length;

    const remaining = effects.filter((e) => e.expiresOnPlayerId !== startingPlayerId);
    const nextMods = { ...(u.modifiers ?? { speed: 0, attack: 0, defense: 0, damage: 0 }) };
    let nextOutwit = [...(u.outwittedSlots ?? [])];

    for (const ef of expiring) {
      if (ef.kind === 'perplex' && typeof ef.delta === 'number') {
        nextMods[ef.slot] = Math.max(-3, Math.min(3, (nextMods[ef.slot] ?? 0) - ef.delta));
      } else if (ef.kind === 'outwit') {
        const stillOutwitted = remaining.some((r) => r.kind === 'outwit' && r.slot === ef.slot);
        if (!stillOutwitted) {
          nextOutwit = nextOutwit.filter((s) => s !== ef.slot);
        }
      }
    }

    return {
      ...u,
      modifiers: nextMods,
      outwittedSlots: nextOutwit,
      timedEffects: remaining,
    };
  });

  return { units: nextUnits, expiredCount };
}

export function applyClearingPhase(units: MatchUnitState[]): {
  units: MatchUnitState[];
  clearedCount: number;
  clearedNames: string[];
  healedOnClear: Array<{ name: string; healedClicks: number; nextClick: number }>;
} {
  let clearedCount = 0;
  const clearedNames: string[] = [];
  const healedOnClear: Array<{ name: string; healedClicks: number; nextClick: number }> = [];
  const nextUnits = units.map((u) => {
    if (u.isKO) {
      return {
        ...u,
        actedThisTurn: false,
        movedThisTurn: false,
        usedFreePowersThisTurn: [],
      };
    }
    const shouldClear = !u.actedThisTurn && u.actionTokens > 0;
    const removedTokens = shouldClear ? u.actionTokens : 0;
    let nextClick = u.currentClick;
    if (shouldClear) {
      clearedCount += 1;
      clearedNames.push(u.name);
      // Soul Gem & similar clearing-heal equipment: heal 1 click per action token removed!
      if (getActiveEquipmentBonuses(u.equippedItems).healsOnClear && u.currentClick > 1) {
        nextClick = Math.max(1, u.currentClick - removedTokens);
        const healed = u.currentClick - nextClick;
        if (healed > 0) {
          healedOnClear.push({ name: u.name, healedClicks: healed, nextClick });
        }
      }
    }
    return {
      ...u,
      currentClick: nextClick,
      actionTokens: (shouldClear ? 0 : u.actionTokens) as 0 | 1 | 2,
      actedThisTurn: false,
      movedThisTurn: false,
      colossalStaminaActive: false,
      usedFreePowersThisTurn: [],
    };
  });
  return { units: nextUnits, clearedCount, clearedNames, healedOnClear };
}

export function calculateThemeTeam(
  members: Pick<TeamMember, 'keywords'>[],
  _pointLimit: number
): {
  sharedKeywords: string[];
  /** Official HeroClix 2023-2026 Comprehensive Rules (§23.2): flat +3 bonus on First Player 2d6 roll! */
  initiativeBonus: number;
  /** TTPC was permanently eliminated by WizKids in the 2023 rules overhaul (0 in 2023-2026 rules). */
  ttpcUses: number;
} {
  if (members.length < 2) {
    return { sharedKeywords: [], initiativeBonus: 0, ttpcUses: 0 };
  }
  const firstSet = new Set(members[0].keywords);
  const sharedKeywords = Array.from(firstSet).filter((kw) =>
    members.every((m) => m.keywords.includes(kw))
  );
  if (sharedKeywords.length === 0) {
    return { sharedKeywords: [], initiativeBonus: 0, ttpcUses: 0 };
  }
  return {
    sharedKeywords,
    initiativeBonus: 3,
    ttpcUses: 0,
  };
}

export interface InitiativeRollRound {
  p1Rolls: [number, number];
  p1Total: number;
  p2Rolls: [number, number];
  p2Total: number;
}

export interface FirstPlayerInitiativeResult {
  p1Rolls: [number, number];
  p1Bonus: number;
  p1Total: number;
  p2Rolls: [number, number];
  p2Bonus: number;
  p2Total: number;
  winner: 'p1' | 'p2';
  tieRounds: InitiativeRollRound[];
}

/**
 * Official HeroClix 2026 Setup Step 2 (First Player / Initiative Roll):
 * Both players roll 2d6 + Theme Team bonus (+3 flat if Theme Team, +0 otherwise).
 * Ties are automatically re-rolled until one player wins.
 */
export function rollFirstPlayerInitiative(
  p1Bonus: number,
  p2Bonus: number,
  dieRoller: () => number = () => rollDie(6)
): FirstPlayerInitiativeResult {
  const tieRounds: InitiativeRollRound[] = [];
  for (let attempt = 0; attempt < 20; attempt++) {
    const p1a = dieRoller();
    const p1b = dieRoller();
    const p2a = dieRoller();
    const p2b = dieRoller();
    const p1Total = p1a + p1b + p1Bonus;
    const p2Total = p2a + p2b + p2Bonus;
    if (p1Total !== p2Total) {
      return {
        p1Rolls: [p1a, p1b],
        p1Bonus,
        p1Total,
        p2Rolls: [p2a, p2b],
        p2Bonus,
        p2Total,
        winner: p1Total > p2Total ? 'p1' : 'p2',
        tieRounds,
      };
    }
    tieRounds.push({
      p1Rolls: [p1a, p1b],
      p1Total,
      p2Rolls: [p2a, p2b],
      p2Total,
    });
  }
  // Safety fallback after 20 consecutive ties
  return {
    p1Rolls: [6, 5],
    p1Bonus,
    p1Total: 11 + p1Bonus,
    p2Rolls: [4, 3],
    p2Bonus,
    p2Total: 7 + p2Bonus,
    winner: 'p1',
    tieRounds,
  };
}

export interface ActiveDialPowerIds {
  speed?: string;
  attack?: string;
  defense?: string;
  damage?: string;
}

export function getActivePowerIds(
  clickData: DialClick | null,
  outwittedSlots: PowerSlot[] = []
): ActiveDialPowerIds {
  if (!clickData) return {};
  const result: ActiveDialPowerIds = {};
  for (const slot of ['speed', 'attack', 'defense', 'damage'] as const) {
    if (outwittedSlots.includes(slot)) continue;
    const cell = clickData[slot];
    if (cell.color === 'white') continue;
    const pac = getPacPower(slot, cell.color, cell.power_id);
    if (pac) {
      result[slot] = pac.id;
    }
  }
  return result;
}

const PAC_NAME_PATTERNS: Array<{ id: string; regex: RegExp }> = PAC_POWERS.map((p) => {
  const escaped = p.name_en.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return {
    id: p.id,
    regex: new RegExp(`(?<![a-z0-9])${escaped}(?![a-z0-9])`, 'i'),
  };
});

/**
 * Extracts standard PAC power IDs granted to the figure itself from white special power / trait / inherited text.
 * Carefully ignores negative/suppression clauses ("can't use X", "ignores X", "SAFEGUARD: X", "opposing characters...").
 */
export function extractGrantedStandardPowersFromText(textEn: string): string[] {
  if (!textEn) return [];
  const found = new Set<string>();
  const clauses = textEn.split(/\/\/|\.|;|\n/);
  for (const rawClause of clauses) {
    const clause = rawClause.trim();
    if (!clause) continue;
    // Skip clauses that negate, suppress, or describe enemy/other-only triggers
    if (
      /\b(can't use|cannot use|lose|ignores?|targeted by|when hit by|instead of using)\b|safeguard\s*:/i.test(
        clause
      )
    ) {
      continue;
    }
    if (/\bopposing characters?\b/i.test(clause) && !/\bthis character\b/i.test(clause)) {
      continue;
    }
    if (
      /\badjacent friendly characters?\b/i.test(clause) &&
      !/\band adjacent friendly\b/i.test(clause)
    ) {
      continue;
    }
    for (const { id, regex } of PAC_NAME_PATTERNS) {
      if (regex.test(clause)) {
        found.add(id);
      }
    }
  }
  return Array.from(found);
}

/**
 * Single Source of Truth for EVERY standard PAC power active on a unit right now:
 * 1) Colored dial slots (if not outwitted)
 * 2) Active white special powers on current click (if slot not outwitted) — structured sp.powers + text parser
 * 3) Permanent unit traits — structured trait.powers + text parser
 * 4) Active equipped items
 * 5) Inherited abilities (e.g. Fight for Gotham City Inherited Technique)
 */
export function getAllActiveStandardPowerIds(
  unit: Unit | null | undefined,
  matchUnit: MatchUnitState
): Set<string> {
  const result = new Set<string>();
  if (!unit || matchUnit.isKO) return result;

  const outwitted = new Set(matchUnit.outwittedSlots ?? []);
  const click = unit.dial.find((d) => d.click === matchUnit.currentClick) ?? null;

  // 1. Standard colored dial powers + 2. Active white special powers on current click
  if (click) {
    for (const slot of ['speed', 'attack', 'defense', 'damage'] as const) {
      if (outwitted.has(slot)) continue;
      const cell = click[slot];
      if (cell.color === 'white' && cell.special_power_id) {
        const sp = unit.special_powers.find((s) => s.id === cell.special_power_id);
        if (sp) {
          // Guard against "choose any standard power" lists (e.g. Zatanna with 48 powers in HCUnits!)
          if ((sp.powers?.length ?? 0) <= 10) {
            for (const pid of sp.powers ?? []) {
              const norm = pid.toLowerCase().replace(/-/g, '_');
              const pac = PAC_BY_ID[norm] ?? PAC_BY_ID[pid];
              if (pac) result.add(pac.id);
            }
          }
          for (const pid of extractGrantedStandardPowersFromText(sp.description_en)) {
            result.add(pid);
          }
        }
      } else {
        const pac = getPacPower(slot, cell.color, cell.power_id);
        if (pac) result.add(pac.id);
      }
    }
  }

  // 3. Permanent Traits
  for (const trait of unit.traits ?? []) {
    if ((trait.powers?.length ?? 0) <= 10) {
      for (const pid of trait.powers ?? []) {
        const norm = pid.toLowerCase().replace(/-/g, '_');
        const pac = PAC_BY_ID[norm] ?? PAC_BY_ID[pid];
        if (pac) result.add(pac.id);
      }
    }
    for (const pid of extractGrantedStandardPowersFromText(trait.description_en)) {
      result.add(pid);
    }
  }

  // 4. Active Equipped Items
  for (const pid of getActiveEquipmentBonuses(matchUnit.equippedItems).grantedPowerIds) {
    result.add(pid);
  }

  // 5. Inherited Abilities
  for (const inh of matchUnit.inheritedAbilities ?? []) {
    for (const pid of extractGrantedStandardPowersFromText(inh.description)) {
      result.add(pid);
    }
  }

  return result;
}

/**
 * Counts how many times a given FREE / once-per-turn power has been used by this unit this turn.
 */
export function countPowerUsesThisTurn(
  usedList: string[] | undefined,
  powerId: string
): number {
  if (!usedList || usedList.length === 0) return 0;
  let count = 0;
  for (const entry of usedList) {
    if (entry === powerId) count++;
  }
  return count;
}

/**
 * Official PAC 2026 default is 1 use per turn per character for Perplex / Outwit / Probability Control.
 * Automatically grants 2 uses per turn if an active white special power, trait, or equipment explicitly says "twice" / "two times"!
 */
export function getPowerMaxUsesPerTurn(
  unit: Unit | null | undefined,
  matchUnit: MatchUnitState,
  powerId: 'perplex' | 'outwit' | 'probability_control'
): number {
  if (!unit) return 1;
  const labelRegex =
    powerId === 'probability_control'
      ? /probability control/i
      : powerId === 'perplex'
      ? /perplex/i
      : /outwit/i;

  const activeTexts: string[] = [];
  const outwitted = new Set(matchUnit.outwittedSlots ?? []);
  const click = unit.dial.find((d) => d.click === matchUnit.currentClick) ?? null;
  if (click) {
    for (const slot of ['speed', 'attack', 'defense', 'damage'] as const) {
      if (outwitted.has(slot)) continue;
      const cell = click[slot];
      if (cell.color === 'white' && cell.special_power_id) {
        const sp = unit.special_powers.find((s) => s.id === cell.special_power_id);
        if (sp) activeTexts.push(sp.description_en);
      }
    }
  }
  for (const tr of unit.traits ?? []) activeTexts.push(tr.description_en);
  for (const eq of matchUnit.equippedItems ?? []) activeTexts.push(eq.effect);

  let maxUses = 1;
  for (const txt of activeTexts) {
    const sentences = txt.split(/\/\/|\.|;|\n/);
    for (const sentence of sentences) {
      if (!labelRegex.test(sentence) && !/\buse it\b/i.test(sentence)) continue;
      // e.g. Doctor Strange (wkm26MVOP26-004): "may use it an additional time each turn for each action token he has"
      if (
        /for each action token/i.test(sentence) &&
        /\b(additional time|extra time)\b/i.test(sentence) &&
        (labelRegex.test(txt) || labelRegex.test(sentence))
      ) {
        maxUses = Math.max(maxUses, 1 + (matchUnit.actionTokens ?? 0));
      } else if (
        labelRegex.test(sentence) &&
        /\b(twice per turn|twice during|two times per turn|use [^.]* twice|an additional time)\b/i.test(
          sentence
        )
      ) {
        maxUses = Math.max(maxUses, 2);
      }
    }
  }
  return maxUses;
}

export interface SpecialAbilityActionAnalysis {
  isFree: boolean;
  isCosted: boolean;
  isBeginningOnly: boolean;
  requiresTarget: 'none' | 'enemy' | 'ally' | 'any';
  attackKind?: 'close' | 'range';
  isPenetrating?: boolean;
  directDamage?: { amount: number; damageType: 'normal' | 'penetrating' | 'unavoidable' };
  givesActionToken?: boolean;
  healAllyAmount?: number;
}

/**
 * Analyzes white special powers, traits, and inherited abilities so FREE/POWER/RANGE/CLOSE
 * attacks, direct-damage abilities, and ally heals open real targeting & combat instead of a dead toast!
 */
export function analyzeSpecialAbilityAction(
  textEn: string,
  textEs: string | undefined,
  unitRange: number
): SpecialAbilityActionAnalysis {
  const combined = `${textEn} ${textEs ?? ''}`;
  const isFree = /\bFREE\s*:|as FREE\b/i.test(textEn);
  const hasExplicitCosted = /\b(POWER|CLOSE|RANGE|MOVE)\s*:/i.test(textEn);
  const isCosted = hasExplicitCosted && !isFree;
  const isBeginningOnly =
    /at the beginning of your turn|al inicio de tu turno/i.test(combined) &&
    !isFree &&
    !hasExplicitCosted;

  let attackKind: 'close' | 'range' | undefined;
  if (
    /\bmake a range attack\b|\bmake a ranged (?:combat )?attack\b|\bRANGE\s*:|\bataque a distancia\b/i.test(
      combined
    )
  ) {
    attackKind = 'range';
  } else if (
    /\bmake a close attack\b|\bmake a close combat attack\b|\bCLOSE\s*:|\bataque cuerpo a cuerpo\b/i.test(
      combined
    )
  ) {
    attackKind = 'close';
  } else if (
    /\bmake an attack\b|\bmake a (?:close or range|range or close) attack\b|\brealiza un ataque\b/i.test(
      combined
    )
  ) {
    attackKind = unitRange > 0 ? 'range' : 'close';
  }

  const isPenetrating = /penetrating damage|daño penetrante/i.test(combined);

  let directDamage: SpecialAbilityActionAnalysis['directDamage'];
  if (!attackKind) {
    const dmgMatch = textEn.match(
      /\b(?:deal|inflict)\s+(\d+)\s+(penetrating\s+|unavoidable\s+)?damage\s+to\s+(?:an?\s+|each\s+|all\s+|up to \d+\s+)?(?:target\s+)?(?:opposing|other)/i
    );
    if (dmgMatch) {
      const amt = Math.max(1, Number(dmgMatch[1]) || 1);
      const kindRaw = (dmgMatch[2] ?? '').toLowerCase();
      directDamage = {
        amount: amt,
        damageType: kindRaw.includes('unavoidable')
          ? 'unavoidable'
          : kindRaw.includes('penetrating')
          ? 'penetrating'
          : 'normal',
      };
    }
  }

  const givesActionToken =
    !attackKind &&
    !directDamage &&
    /\bgive\s+(?:an?\s+|each\s+|target\s+)?opposing character[^.]*action token\b/i.test(textEn);

  const healAllyMatch =
    !attackKind &&
    !directDamage &&
    textEn.match(
      /\bheal\s+(?:an?\s+|adjacent\s+|target\s+)?friendly character[^.]*?(\d+)\s+click/i
    );
  const healAllyAmount = healAllyMatch ? Math.max(1, Number(healAllyMatch[1]) || 1) : undefined;

  const requiresTarget: 'none' | 'enemy' | 'ally' | 'any' =
    attackKind || directDamage || givesActionToken
      ? 'enemy'
      : healAllyAmount
      ? 'ally'
      : 'none';

  return {
    isFree,
    isCosted,
    isBeginningOnly,
    requiresTarget,
    attackKind,
    isPenetrating,
    directDamage,
    givesActionToken,
    healAllyAmount,
  };
}

export interface EffectiveCombatStats {
  speed: number;
  attack: number;
  defense: number;
  damage: number;
  range: number;
  targets: number;
}

export function getEffectiveCombatStats(
  unit: Unit,
  matchUnit: MatchUnitState
): EffectiveCombatStats {
  const click = unit.dial.find((d) => d.click === matchUnit.currentClick) ?? unit.dial[0];
  const mods = matchUnit.modifiers ?? { speed: 0, attack: 0, defense: 0, damage: 0 };
  const eqBonuses = getActiveEquipmentBonuses(matchUnit.equippedItems);
  const inhBonus = (matchUnit.inheritedAbilities ?? []).reduce(
    (acc, inh) => ({
      speed: acc.speed + (inh.statBonus?.speed ?? 0),
      attack: acc.attack + (inh.statBonus?.attack ?? 0),
      defense: acc.defense + (inh.statBonus?.defense ?? 0),
      damage: acc.damage + (inh.statBonus?.damage ?? 0),
    }),
    { speed: 0, attack: 0, defense: 0, damage: 0 }
  );
  // Sum passive stat modifiers from Special Counter Tokens (e.g. bystander KO tokens, Vengeance/Power tokens!)
  const counterBonus = (matchUnit.counters ?? []).reduce(
    (acc, cnt) => {
      if (!cnt.passiveStatBonus || cnt.count <= 0) return acc;
      const mult = cnt.scalesWithCount ? cnt.count : 1;
      return {
        speed: acc.speed + (cnt.passiveStatBonus.speed ?? 0) * mult,
        attack: acc.attack + (cnt.passiveStatBonus.attack ?? 0) * mult,
        defense: acc.defense + (cnt.passiveStatBonus.defense ?? 0) * mult,
        damage: acc.damage + (cnt.passiveStatBonus.damage ?? 0) * mult,
      };
    },
    { speed: 0, attack: 0, defense: 0, damage: 0 }
  );
  const val = (
    raw: number | '★' | null | undefined,
    mod: number,
    eq: number,
    inh: number,
    cnt: number
  ) => (typeof raw === 'number' ? Math.max(0, raw + mod + eq + inh + cnt) : 0);

  return {
    speed: val(click?.speed.value, mods.speed, eqBonuses.modifiers.speed, inhBonus.speed, counterBonus.speed),
    attack: val(click?.attack.value, mods.attack, eqBonuses.modifiers.attack, inhBonus.attack, counterBonus.attack),
    defense: val(click?.defense.value, mods.defense, eqBonuses.modifiers.defense, inhBonus.defense, counterBonus.defense),
    damage: val(click?.damage.value, mods.damage, eqBonuses.modifiers.damage, inhBonus.damage, counterBonus.damage),
    range: Math.max(unit.range ?? 0, eqBonuses.minRange),
    targets: Math.max(1, unit.targets ?? 1),
  };
}

export function describeClickPowersSummary(
  unit: Unit,
  clickNumber: number,
  outwittedSlots: PowerSlot[] = []
): string[] {
  const click = unit.dial.find((d) => d.click === clickNumber);
  if (!click) return [];
  const list: string[] = [];
  for (const slot of ['speed', 'attack', 'defense', 'damage'] as const) {
    if (outwittedSlots.includes(slot)) continue;
    const cell = click[slot];
    if (cell.color === 'white' && cell.special_power_id) {
      const sp = unit.special_powers.find((s) => s.id === cell.special_power_id);
      if (sp) list.push(`✦ ${sp.name_es ?? sp.name_en}`);
    } else {
      const pac = getPacPower(slot, cell.color, cell.power_id);
      if (pac) list.push(pac.name_es.split(' (')[0]);
    }
  }
  return list;
}

export function calculateDefenderEffectiveDefense(
  defenderUnit: Unit,
  defenderState: MatchUnitState,
  attackKind: 'close' | 'range',
  opts?: {
    defendReplacePrintedDef?: number;
    ignoreHindering?: boolean;
    extraDefenseDelta?: number;
  }
): { defense: number; bonuses: string[] } {
  const stats = getEffectiveCombatStats(defenderUnit, defenderState);
  const click =
    defenderUnit.dial.find((d) => d.click === defenderState.currentClick) ?? null;
  const active = getActivePowerIds(click, defenderState.outwittedSlots);
  const allGranted = getAllActiveStandardPowerIds(defenderUnit, defenderState);
  const eqPowers = new Set(getActiveEquipmentBonuses(defenderState.equippedItems).grantedPowerIds);

  const printedDef = typeof click?.defense.value === 'number' ? click.defense.value : stats.defense;
  let defense = stats.defense;
  const bonuses: string[] = [];
  if (
    opts?.defendReplacePrintedDef !== undefined &&
    opts.defendReplacePrintedDef > printedDef
  ) {
    // Replace Then Modify rule: replace printed defense before modifiers!
    const deltaReplace = opts.defendReplacePrintedDef - printedDef;
    defense += deltaReplace;
    bonuses.push(`Defend (base ${printedDef}→${opts.defendReplacePrintedDef})`);
  }
  const defSizeProfile = getUnitSizeProfile(defenderUnit);

  if (attackKind === 'range' && defSizeProfile.rangeDefenseBonus > 0) {
    defense += defSizeProfile.rangeDefenseBonus;
    bonuses.push(`+${defSizeProfile.rangeDefenseBonus} Tamaño Diminuto (Tiny)`);
  }
  if (attackKind === 'range' && defenderState.inHindering && !opts?.ignoreHindering) {
    defense += 1;
    bonuses.push('+1 Terreno Difícil');
  }
  if (attackKind === 'range' && allGranted.has('energy_shield_deflection')) {
    defense += 2;
    bonuses.push(
      active.defense === 'energy_shield_deflection'
        ? '+2 Escudo de Energía'
        : eqPowers.has('energy_shield_deflection')
        ? '+2 Escudo de Energía (Equipo)'
        : '+2 Escudo de Energía (Especial/Trait)'
    );
  }
  if (attackKind === 'close' && allGranted.has('combat_reflexes')) {
    defense += 2;
    bonuses.push(
      active.defense === 'combat_reflexes'
        ? '+2 Reflejos de Combate'
        : eqPowers.has('combat_reflexes')
        ? '+2 Reflejos de Combate (Equipo)'
        : '+2 Reflejos de Combate (Especial/Trait)'
    );
  }
  if (opts?.extraDefenseDelta && opts.extraDefenseDelta !== 0) {
    defense = Math.max(0, defense + opts.extraDefenseDelta);
    bonuses.push(
      `${opts.extraDefenseDelta > 0 ? '+' : ''}${opts.extraDefenseDelta} Police/Hydra`
    );
  }

  return { defense, bonuses };
}

export function calculateDamageAfterReducers(
  rawDamage: number,
  isPenetrating: boolean,
  defenderClick: DialClick | null,
  defenderOutwittedSlots: PowerSlot[] = [],
  imperviousEvaded = false,
  extraPowerIds: string[] = [],
  hasPrecisionStrike = false
): { finalDamage: number; reducerNote: string | null } {
  const dmg = Math.max(0, rawDamage);
  if (dmg === 0) return { finalDamage: 0, reducerNote: null };

  const active = getActivePowerIds(defenderClick, defenderOutwittedSlots);
  const allDef = new Set<string>(extraPowerIds);
  if (active.defense) allDef.add(active.defense);

  const clampPrecision = (reduced: number, note: string) => {
    if (hasPrecisionStrike && dmg >= 1 && reduced < 1) {
      return {
        finalDamage: 1,
        reducerNote: `${note} · Precision Strike (mín. 1 daño)`,
      };
    }
    return { finalDamage: reduced, reducerNote: note };
  };

  if (allDef.has('invincible')) {
    const reduced = Math.max(0, Math.min(3, dmg) - 2);
    return clampPrecision(
      reduced,
      isPenetrating
        ? 'Invencible reduce daño penetrante en 2 (máx. 3 antes de reducir)'
        : 'Invencible reduce daño en 2 (máx. 3 antes de reducir)'
    );
  }

  if (isPenetrating) {
    return {
      finalDamage: dmg,
      reducerNote: allDef.size > 0 ? 'Daño penetrante ignora reductores normales' : null,
    };
  }

  if (allDef.has('impervious')) {
    if (imperviousEvaded) {
      return clampPrecision(0, 'Impenetrable (5-6): daño reducido a 0');
    }
    return clampPrecision(Math.max(0, dmg - 2), 'Impenetrable reduce el daño en 2');
  }

  if (allDef.has('invulnerability')) {
    return clampPrecision(Math.max(0, dmg - 2), 'Invulnerabilidad reduce el daño en 2');
  }

  if (allDef.has('toughness')) {
    return clampPrecision(Math.max(0, dmg - 1), 'Dureza reduce el daño en 1');
  }

  return { finalDamage: dmg, reducerNote: null };
}

export type ContextualActionKind = 'FREE' | 'MOVE' | 'CLOSE' | 'RANGE' | 'POWER' | 'TRAIT' | 'SPECIAL';

export type ActionRollHint = 'none' | 'd6' | '2d6' | 'coin' | 'break_away';

export interface ActionTurnContext {
  phase?: MatchPhase;
  turnNumber?: number;
  actionsUsed?: number;
  actionLimit?: number;
  hasLivingEnemies?: boolean;
  hasTargetableEnemies?: boolean;
  hasLivingAllies?: boolean;
}

export interface ContextualUnitAction {
  id: string;
  kind: ContextualActionKind;
  label: string;
  description: string;
  costsActionToken: boolean;
  canExecute: boolean;
  disabledReason?: string;
  ruleJustification?: string;
  requiresTarget: 'none' | 'enemy' | 'ally' | 'any';
  attackKind?: 'close' | 'range';
  isPenetrating?: boolean;
  directDamage?: { amount: number; damageType: 'normal' | 'penetrating' | 'unavoidable' };
  givesActionToken?: boolean;
  healAllyAmount?: number;
  powerId?: string;
  rollHint?: ActionRollHint;
  hasAutoBreakAway?: boolean;
  hasPlasticity?: boolean;
}

export function detectTextRollHint(text: string): ActionRollHint {
  const lower = text.toLowerCase();
  if (/\b(flip a coin|coin flip|moneda|cara o cruz|50%)\b/.test(lower)) {
    return 'coin';
  }
  if (/\b2d6\b/.test(lower)) {
    return '2d6';
  }
  if (/\b(roll a d6|roll d6|1d6|d6|on a [1-6]-[1-6]|con [45]-6|con 5 o 6|con 4, 5 o 6)\b/.test(lower)) {
    return 'd6';
  }
  return 'none';
}

export function getAvailableUnitActions(
  unit: Unit,
  matchUnit: MatchUnitState,
  turnCtx?: ActionTurnContext
): ContextualUnitAction[] {
  const actions: ContextualUnitAction[] = [];
  if (matchUnit.isKO) return actions;

  const click = unit.dial.find((d) => d.click === matchUnit.currentClick) ?? null;
  const active = getActivePowerIds(click, matchUnit.outwittedSlots);
  const allGranted = getAllActiveStandardPowerIds(unit, matchUnit);
  const eqBonuses = getActiveEquipmentBonuses(matchUnit.equippedItems);
  const eqPowers = new Set(eqBonuses.grantedPowerIds);
  const hasPower = (slot: PowerSlot, id: string) => active[slot] === id || allGranted.has(id);
  const stats = getEffectiveCombatStats(unit, matchUnit);
  const usedFree = new Set(matchUnit.usedFreePowersThisTurn ?? []);

  const currentPhase = turnCtx?.phase;
  const isBeginningPhase = currentPhase === 'beginning';
  const isClearingPhase = currentPhase === 'clearing';
  const isActionsPhase = !currentPhase || currentPhase === 'actions';

  const hasActionBudget =
    turnCtx?.actionLimit !== undefined && turnCtx?.actionsUsed !== undefined
      ? turnCtx.actionsUsed < turnCtx.actionLimit
      : true;
  const hasTokenCapacity = matchUnit.actionTokens < 2 || Boolean(matchUnit.colossalStaminaActive);
  const alreadyActed = Boolean(matchUnit.actedThisTurn);
  const canTakeCosted = isActionsPhase && hasTokenCapacity && !alreadyActed && hasActionBudget;

  const phaseBlockedReason = isBeginningPhase
    ? 'Fuera de momento (Regla 1.1 · Fase 1 Inicio): resolvé Liderazgo/Willpower/Sideline y pasá a Fase 2 (Acciones).'
    : isClearingPhase
    ? 'Fuera de momento (Regla 1.3 · Fase 3 Clearing): no se ejecutan acciones en Clearing; confirmá limpieza o volvé a Fase 2.'
    : undefined;

  const costedBlockedReason = phaseBlockedReason
    ? phaseBlockedReason
    : alreadyActed
    ? 'Bloqueada (Regla 1.1): esta figura ya realizó su única acción no-FREE en este turno (solo puede usar poderes FREE).'
    : !hasTokenCapacity
    ? 'Bloqueada (Regla 1.2): tiene 2 fichas de acción (agotada); solo puede usar acciones FREE.'
    : !hasActionBudget
    ? `Bloqueada (Regla 1.1): alcanzaste el límite de ${turnCtx?.actionLimit} acciones este turno (solo FREE o pasar a Clearing).`
    : undefined;

  const costedOkJustification =
    matchUnit.actionTokens === 0
      ? 'Habilitada (Regla 1.2): 0 fichas → recibirá su 1ra ficha de acción.'
      : 'Habilitada (Regla 1.2): tiene 1 ficha → recibirá su 2da ficha (sin Pushing Damage en reglas modernas).';

  const canTakeBeginning = !currentPhase || isBeginningPhase;
  const beginningBlockedReason =
    currentPhase && !isBeginningPhase
      ? 'Fuera de momento (PAC 2026): solo se activa en Fase 1 (Inicio de Turno).'
      : undefined;

  const hasBattleFury = hasPower('damage', 'battle_fury');
  const sizeProfile = getUnitSizeProfile(unit);
  const effectiveGiantReach = Math.max(sizeProfile.giantReach, eqBonuses.giantReach);
  const reachTag = effectiveGiantReach > 0 ? ` · Giant Reach ${effectiveGiantReach}` : '';
  const hasEnemies = turnCtx?.hasLivingEnemies ?? true;
  const isTurnOne = turnCtx?.turnNumber === 1;
  const isFirstTurnWindow = typeof turnCtx?.turnNumber === 'number' && turnCtx.turnNumber <= 2;
  const hasTargetableEnemies =
    turnCtx?.hasTargetableEnemies !== undefined
      ? turnCtx.hasTargetableEnemies
      : isTurnOne
      ? false
      : hasEnemies;

  const enemyBlockedReason = !hasEnemies
    ? 'No disponible: no hay figuras rivales vivas cargadas en mesa.'
    : !hasTargetableEnemies
    ? isTurnOne
      ? 'Bloqueada (Regla 14.1 · Inmunidad de Primer Turno): en el Turno 1 todas las figuras rivales están en su zona de inicio y son INMUNES a ataques y efectos rivales. Posicioná tus figuras con MOVE/Sidestep/TK.'
      : isFirstTurnWindow
      ? 'Bloqueada (Regla 14.1 · Inmunidad de Primer Turno): todas las figuras rivales siguen en su zona de inicio y son INMUNES (solo podés atacar a las que hayan salido de su zona de inicio).'
      : 'No disponible: no hay figuras rivales elegibles como objetivo.'
    : undefined;

  const halfSpeed = Math.ceil(stats.speed / 2);
  const hasMoveThrough =
    eqBonuses.hasMoveThroughCharacters ||
    Boolean(
      unit.improved_abilities?.some(
        (ia) =>
          ia.type === 'movement' &&
          ia.codes.some((c) => c.toLowerCase().includes('character') || c.toLowerCase().includes('move through'))
      )
    );
  const eqPrefix = (slot: 'speed' | 'attack' | 'defense' | 'damage', id: string) =>
    eqPowers.has(id) && active[slot] !== id ? '🎒 ' : '';
  const hasAutoBreakAway =
    hasPower('speed', 'leap_climb') ||
    hasPower('speed', 'phasing_teleport') ||
    hasPower('speed', 'hypersonic_speed') ||
    hasMoveThrough;
  const hasPlasticity = hasPower('speed', 'plasticity');

  // Surface any OUTWITTED powers explicitly as blocked with rule justification!
  if (click && matchUnit.outwittedSlots && matchUnit.outwittedSlots.length > 0) {
    for (const slot of matchUnit.outwittedSlots) {
      const cell = click[slot];
      const pac = getPacPower(slot, cell.color, cell.power_id);
      const sp =
        cell.color === 'white' && cell.special_power_id
          ? unit.special_powers.find((s) => s.id === cell.special_power_id)
          : undefined;
      const blockedName = sp ? sp.name_es ?? sp.name_en : pac ? pac.name_es.split(' (')[0] : null;
      if (blockedName) {
        actions.push({
          id: `outwitted:${slot}`,
          kind: 'POWER',
          label: `🚫 ${blockedName} (Anulado)`,
          description: `Slot de ${slot} anulado actualmente por Outwit.`,
          costsActionToken: false,
          canExecute: false,
          disabledReason: `Anulado por Outwit (PAC 2026): no puede usar ${blockedName} hasta el próximo turno del rival.`,
          ruleJustification: 'PAC 2026 · Outwit anula poderes estándar o especiales hasta el siguiente turno.',
          requiresTarget: 'none',
        });
      }
    }
  }

  // Beginning / FREE powers from current click OR active equipped items!
  if (hasPower('damage', 'leadership')) {
    const used = usedFree.has('leadership');
    // Allow rolling Leadership in Phase 1 (Inicio) OR in Phase 2 (Acciones) BEFORE spending the first costed action of the turn!
    const canRollLeadershipNow =
      !used && (canTakeBeginning || (isActionsPhase && (turnCtx?.actionsUsed ?? 0) === 0));
    actions.push({
      id: 'leadership',
      kind: 'FREE',
      label: eqPowers.has('leadership') && active.damage !== 'leadership'
        ? '🎒 Liderazgo (Equipo · 1d6)'
        : 'Ejecutar Liderazgo (1d6)',
      description: 'Inicio de turno: +1 acción total. Con 5-6 retira 1 ficha a un aliado adyacente de igual o menor puntaje.',
      costsActionToken: false,
      canExecute: canRollLeadershipNow,
      disabledReason: used
        ? 'Ya ejecutado este turno.'
        : isActionsPhase && (turnCtx?.actionsUsed ?? 0) > 0
        ? 'Fuera de momento (PAC 2026): Liderazgo se tira al inicio del turno (antes de ejecutar acciones con costo).'
        : beginningBlockedReason,
      ruleJustification: 'PAC 2026 · Inicio de turno (+1 acción total y 5-6 retira 1 ficha a aliado de igual o menor puntaje).',
      requiresTarget: 'ally',
      powerId: 'leadership',
    });
  }

  const hasCosmicWillpowerTa = (unit.team_abilities ?? []).some((ta) =>
    /power[-_\s]?cosmic|quintessence|cosmic[-_\s]?energy/i.test(ta)
  );
  if (hasPower('defense', 'willpower') || sizeProfile.hasGreatSize || hasCosmicWillpowerTa) {
    const used = usedFree.has('willpower');
    const hasTokens = matchUnit.actionTokens > 0;
    const isGreatSizeWp = sizeProfile.hasGreatSize;
    const hasRingBoost = eqBonuses.hasWillpowerBoost && active.defense === 'willpower';
    const targetRange = isGreatSizeWp ? '3-6' : hasRingBoost ? '4-6' : '5-6';
    actions.push({
      id: 'willpower',
      kind: 'FREE',
      label: isGreatSizeWp
        ? `Fuerza de Voluntad · Great Size (1d6 · ${targetRange})`
        : hasCosmicWillpowerTa && active.defense !== 'willpower'
        ? `🌌 Fuerza de Voluntad · Power Cosmic/Quintessence (1d6 · ${targetRange})`
        : eqPowers.has('willpower') && active.defense !== 'willpower'
        ? `🎒 Fuerza de Voluntad (Equipo · 1d6 · ${targetRange})`
        : `Fuerza de Voluntad (1d6 · ${targetRange})`,
      description: isGreatSizeWp
        ? `Inicio de turno (Great Size · ${sizeProfile.labelEs}): lanza 1d6; con 3, 4, 5 o 6 retira 1 ficha de acción de esta figura.`
        : hasCosmicWillpowerTa && active.defense !== 'willpower'
        ? 'Inicio de turno (Team Ability Power Cosmic / Quintessence): otorga Willpower (5-6 en 1d6 retira 1 ficha) y SAFEGUARD: Outwit.'
        : hasRingBoost
        ? 'Inicio de turno (Anillo +1 a Willpower): lanza 1d6; con 4-6 retira 1 ficha de acción.'
        : 'Inicio de turno: lanza 1d6; con 5-6 retira 1 ficha de acción de esta figura.',
      costsActionToken: false,
      canExecute: canTakeBeginning && !used && hasTokens,
      disabledReason: used
        ? 'Bloqueada (PAC 2026): ya lanzaste Willpower en este turno.'
        : !hasTokens
        ? 'No necesaria (Regla 1.2): esta figura tiene 0 fichas de acción.'
        : beginningBlockedReason,
      ruleJustification: isGreatSizeWp
        ? 'Reglamento 2026 · Great Size otorga Willpower integrada (3–6 en 1d6, Fase 1 Inicio).'
        : hasCosmicWillpowerTa
        ? 'Team Ability Power Cosmic / Quintessence · Otorga Willpower (5–6 en Fase 1) + SAFEGUARD: Outwit.'
        : 'PAC 2026 · Inicio de turno (Fase 1 · retira 1 ficha, sin costo de acción).',
      requiresTarget: 'none',
      powerId: 'willpower',
    });
  }

  if (hasPower('attack', 'poison')) {
    const used = usedFree.has('poison');
    const moved = Boolean(matchUnit.movedThisTurn);
    const poisonBlocked = phaseBlockedReason
      ? phaseBlockedReason
      : used
      ? 'Ya usado este turno.'
      : moved
      ? 'Bloqueada (PAC 27.2j): esta figura ya se movió o fue colocada este turno (Veneno solo puede usarse antes de moverse).'
      : enemyBlockedReason;
    actions.push({
      id: 'poison',
      kind: 'FREE',
      label: 'Veneno (Poison)',
      description: 'FREE: Si no te moviste ni fuiste colocado este turno, inflige 1 de daño normal a cada personaje rival adyacente.',
      costsActionToken: false,
      canExecute: !poisonBlocked,
      disabledReason: poisonBlocked,
      ruleJustification: 'PAC 27.2j · Acción FREE antes de moverte (1 daño normal a rivales adyacentes).',
      requiresTarget: 'enemy',
      powerId: 'poison',
    });
  }

  if (hasPower('speed', 'sidestep')) {
    const used = usedFree.has('sidestep');
    actions.push({
      id: 'sidestep',
      kind: 'FREE',
      label: `${eqPrefix('speed', 'sidestep')}Paso Lateral (Sidestep)`,
      description: 'FREE: Mueve hasta 2 casillas sin recibir ficha de acción.',
      costsActionToken: false,
      canExecute: isActionsPhase && !used,
      disabledReason: phaseBlockedReason ?? (used ? 'Ya usado este turno.' : undefined),
      ruleJustification: 'PAC 2026 · Acción FREE en Fase 2 (mueve hasta 2 casillas sin ficha).',
      requiresTarget: 'none',
      powerId: 'sidestep',
    });
  }

  if (hasPower('damage', 'outwit')) {
    const usedCount = countPowerUsesThisTurn(matchUnit.usedFreePowersThisTurn, 'outwit');
    const maxUses = getPowerMaxUsesPerTurn(unit, matchUnit, 'outwit');
    const used = usedCount >= maxUses;
    const outwitBlocked = phaseBlockedReason
      ? phaseBlockedReason
      : used
      ? `Bloqueada (PAC 2026): ya usaste Outwit ${usedCount}/${maxUses} en este turno (se recarga en tu próximo turno).`
      : enemyBlockedReason;
    actions.push({
      id: 'outwit',
      kind: 'FREE',
      label: `${eqPrefix('damage', 'outwit')}Anular (Outwit · Rango mín. 4${
        maxUses > 1 ? ` · ${maxUses - usedCount}/${maxUses}` : ''
      })`,
      description: 'FREE (Rango mínimo 4): Elige un rival en alcance y LOF para anular un poder estándar o especial hasta tu próximo turno.',
      costsActionToken: false,
      canExecute: !outwitBlocked,
      disabledReason: outwitBlocked,
      ruleJustification: `PAC 2026 · Acción FREE en Fase 2 (${usedCount}/${maxUses} uso en este turno · Rango mín. 4, dura hasta tu próximo turno).`,
      requiresTarget: 'enemy',
      powerId: 'outwit',
    });
  }

  if (hasPower('damage', 'perplex')) {
    const usedCount = countPowerUsesThisTurn(matchUnit.usedFreePowersThisTurn, 'perplex');
    const maxUses = getPowerMaxUsesPerTurn(unit, matchUnit, 'perplex');
    const used = usedCount >= maxUses;
    actions.push({
      id: 'perplex',
      kind: 'FREE',
      label: `${eqPrefix('damage', 'perplex')}Perplejidad (Perplex · Rango mín. 4${
        maxUses > 1 ? ` · ${maxUses - usedCount}/${maxUses}` : ''
      })`,
      description: 'FREE (Rango mínimo 4): Modifica +1 o -1 un valor de combate (Daño solo +1) en alcance y LOF hasta tu próximo turno.',
      costsActionToken: false,
      canExecute: isActionsPhase && !used,
      disabledReason:
        phaseBlockedReason ??
        (used
          ? `Bloqueada (PAC 2026): ya usaste Perplex ${usedCount}/${maxUses} en este turno (se recarga en tu próximo turno).`
          : undefined),
      ruleJustification: `PAC 2026 · Acción FREE en Fase 2 (${usedCount}/${maxUses} uso en este turno · Rango mín. 4, no consume ficha).`,
      requiresTarget: 'any',
      powerId: 'perplex',
    });
  }

  if (hasPower('damage', 'probability_control')) {
    const usedCount = countPowerUsesThisTurn(
      matchUnit.usedFreePowersThisTurn,
      'probability_control'
    );
    const maxUses = getPowerMaxUsesPerTurn(unit, matchUnit, 'probability_control');
    const remaining = Math.max(0, maxUses - usedCount);
    actions.push({
      id: 'probability_control_info',
      kind: 'FREE',
      label: `🔮 Probability Control (${remaining}/${maxUses} disp. este turno)`,
      description:
        'PAC 2026 (1 vez en TU turno y 1 vez en el turno RIVAL): Re-tira una tirada de ataque 2d6 o Break Away en Rango mín. 4 y LOF. Se activa automáticamente en el Paso 4 al atacar o en Break Away.',
      costsActionToken: false,
      canExecute: false,
      disabledReason:
        remaining > 0
          ? `Lista para usar (${remaining}/${maxUses} en este turno): se habilita automáticamente en el Paso 4 de cualquier ataque 2d6 o al tirar Break Away.`
          : `Ya usada (${usedCount}/${maxUses}) en este turno — se recarga automáticamente al pasar el turno (podés usarla también en el turno rival).`,
      ruleJustification: 'PAC 2026 · 1 uso por turno (propio y rival) sobre 2d6 de ataque o Break Away.',
      requiresTarget: 'none',
      powerId: 'probability_control',
    });
  }

  // Standard & Speed-Power Movement / Attack combos (Size-aware Break Away!)
  const breakAwayAutoBySize = sizeProfile.size === 'colossal';
  const breakAwayPlusBySize = sizeProfile.size === 'giant';
  actions.push({
    id: 'break_away',
    kind: 'FREE',
    label: hasAutoBreakAway
      ? 'Break Away (Automático)'
      : breakAwayAutoBySize
      ? 'Break Away (Auto vs Estándar/Tiny · +1 vs Gigantes)'
      : breakAwayPlusBySize
      ? 'Break Away (Gigante: 1d6 +1 vs Estándar · Auto vs Tiny)'
      : hasPlasticity
      ? 'Break Away (1d6 +2 Plasticity)'
      : 'Break Away (1d6 · 4-6)',
    description: hasAutoBreakAway
      ? 'Se separa automáticamente de rivales adyacentes gracias a su poder/movimiento mejorado.'
      : breakAwayAutoBySize
      ? 'Colosal (2+ tamaños mayor): se separa automáticamente de figuras Estándar y Diminutas (ignora Plasticity), y suma +1 vs Gigantes.'
      : breakAwayPlusBySize
      ? 'Gigante: suma +1 a la tirada contra figuras Estándar (se separa con 3-6) y se separa automáticamente de Diminutas.'
      : hasPlasticity
      ? 'Lanza 1d6 + 2 (éxito con 2-6) para separarse de un rival adyacente.'
      : 'Si está adyacente a un rival, lanza 1d6 (éxito con 4-6) antes de moverse.',
    costsActionToken: false,
    canExecute: isActionsPhase,
    disabledReason: phaseBlockedReason,
    ruleJustification: 'Regla 2.2 · Chequeo de separación antes de moverte en Fase 2 (Acciones).',
    requiresTarget: 'none',
    rollHint: 'break_away',
    hasAutoBreakAway: hasAutoBreakAway || breakAwayAutoBySize,
    hasPlasticity,
  });

  actions.push({
    id: 'move',
    kind: 'MOVE',
    label: `Mover (${stats.speed} cas.)`,
    description: `MOVE: Desplaza la figura hasta ${stats.speed} casillas y añade 1 ficha de acción.`,
    costsActionToken: true,
    canExecute: canTakeCosted,
    disabledReason: costedBlockedReason,
    ruleJustification: costedOkJustification,
    requiresTarget: 'none',
  });

  if (hasPower('speed', 'charge')) {
    actions.push({
      id: 'charge',
      kind: 'POWER',
      label: `${eqPrefix('speed', 'charge')}Carga (${halfSpeed} cas. + Ataque CLOSE${reachTag})`,
      description: `POWER: Mueve hasta ${halfSpeed} casillas (½ Vel) y realiza un ataque cuerpo a cuerpo${
        sizeProfile.giantReach > 0
          ? ` hasta a ${sizeProfile.giantReach} casillas (Giant Reach, ignora Stealth y elevación).`
          : '.'
      }`,
      costsActionToken: true,
      canExecute: canTakeCosted && hasTargetableEnemies,
      disabledReason: costedBlockedReason ?? enemyBlockedReason,
      ruleJustification: `PAC 2026 · POWER (${costedOkJustification})`,
      requiresTarget: 'enemy',
      attackKind: 'close',
      powerId: 'charge',
    });
  }

  if (hasPower('speed', 'running_shot')) {
    const rsBlocked =
      costedBlockedReason ??
      (hasBattleFury
        ? 'Bloqueada por Furia de Batalla (PAC 2026): no puede hacer ataques a distancia.'
        : stats.range <= 0
        ? 'No disponible: esta figura tiene Rango 0.'
        : enemyBlockedReason);
    actions.push({
      id: 'running_shot',
      kind: 'POWER',
      label: `${eqPrefix('speed', 'running_shot')}Disparo en Carrera (${halfSpeed} cas. + RANGE)`,
      description: `POWER: Mueve hasta ${halfSpeed} casillas (½ Vel) y realiza un ataque a distancia (Rango ${stats.range}).`,
      costsActionToken: true,
      canExecute: !rsBlocked,
      disabledReason: rsBlocked,
      ruleJustification: `PAC 2026 · POWER (${costedOkJustification})`,
      requiresTarget: 'enemy',
      attackKind: 'range',
      powerId: 'running_shot',
    });
  }

  if (hasPower('speed', 'hypersonic_speed')) {
    actions.push({
      id: 'hypersonic_speed',
      kind: 'POWER',
      label: `${eqPrefix('speed', 'hypersonic_speed')}Velocidad Hipersónica (${stats.speed} cas. + Ataque)`,
      description: `POWER: Mueve hasta ${stats.speed} casillas, ataca (cuerpo a cuerpo o distancia) y completa movimiento.`,
      costsActionToken: true,
      canExecute: canTakeCosted && hasTargetableEnemies,
      disabledReason: costedBlockedReason ?? enemyBlockedReason,
      ruleJustification: `PAC 2026 · POWER con Break Away automático (${costedOkJustification})`,
      requiresTarget: 'enemy',
      attackKind: stats.range > 0 && !hasBattleFury ? 'range' : 'close',
      powerId: 'hypersonic_speed',
    });
  }

  if (hasPower('speed', 'flurry')) {
    actions.push({
      id: 'flurry',
      kind: 'CLOSE',
      label: `${eqPrefix('speed', 'flurry')}Ráfaga (Flurry · 2 Ataques CLOSE)`,
      description: 'CLOSE: Realiza hasta dos ataques cuerpo a cuerpo consecutivos.',
      costsActionToken: true,
      canExecute: canTakeCosted && hasTargetableEnemies,
      disabledReason: costedBlockedReason ?? enemyBlockedReason,
      ruleJustification: `PAC 2026 · CLOSE (${costedOkJustification})`,
      requiresTarget: 'enemy',
      attackKind: 'close',
      powerId: 'flurry',
    });
  }

  if (hasPower('speed', 'phasing_teleport')) {
    actions.push({
      id: 'phasing_teleport',
      kind: 'MOVE',
      label: `${eqPrefix('speed', 'phasing_teleport')}Fase / Teletransporte (${stats.speed} cas.)`,
      description: `MOVE: Mueve hasta ${stats.speed} casillas ignorando terreno y personajes (Break Away auto).`,
      costsActionToken: true,
      canExecute: canTakeCosted,
      disabledReason: costedBlockedReason,
      ruleJustification: `PAC 2026 · MOVE ignorando terreno (${costedOkJustification})`,
      requiresTarget: 'none',
      powerId: 'phasing_teleport',
    });
  }

  // Standard CLOSE Attack (with Exploit Weakness / Close Combat Expert / Giant Reach awareness)
  const hasExploit = hasPower('damage', 'exploit_weakness');
  const hasCCE = hasPower('damage', 'close_combat_expert');
  actions.push({
    id: 'close_attack',
    kind: 'CLOSE',
    label: hasExploit
      ? `${eqPrefix('damage', 'exploit_weakness')}Ataque CLOSE + Explotar Debilidad (Penetrante${reachTag})`
      : hasCCE
      ? `${eqPrefix('damage', 'close_combat_expert')}Ataque CLOSE (+1 ATQ / +1 DAÑ CCE${reachTag})`
      : `Ataque Cuerpo a Cuerpo (ATQ ${stats.attack} · DAÑ ${stats.damage}${reachTag})`,
    description: hasExploit
      ? `CLOSE: El daño de este ataque es penetrante (ignora reductores estándar)${
          sizeProfile.giantReach > 0 ? `. Giant Reach ${sizeProfile.giantReach} casillas.` : '.'
        }`
      : sizeProfile.giantReach > 0
      ? `CLOSE (Giant Reach ${sizeProfile.giantReach} casillas): Lanza 2d6 + Ataque contra Defensa de un rival hasta a ${sizeProfile.giantReach} casillas (ignora Stealth y elevación).`
      : 'CLOSE: Lanza 2d6 + Ataque contra Defensa de un rival adyacente.',
    costsActionToken: true,
    canExecute: canTakeCosted && hasTargetableEnemies,
    disabledReason: costedBlockedReason ?? enemyBlockedReason,
    ruleJustification: costedOkJustification,
    requiresTarget: 'enemy',
    attackKind: 'close',
    isPenetrating: hasExploit,
    powerId: hasExploit ? 'exploit_weakness' : hasCCE ? 'close_combat_expert' : undefined,
  });

  // Standard RANGE Attack (always evaluated so player sees explicit justification if blocked by Range 0 or Battle Fury!)
  const hasPenBlast = hasPower('attack', 'penetrating_psychic_blast');
  const hasRCE = hasPower('damage', 'ranged_combat_expert');
  const rangeBlockedReason =
    stats.range <= 0
      ? 'No disponible (Regla 2.1): esta figura tiene Rango 0 (solo cuerpo a cuerpo).'
      : hasBattleFury
      ? 'Bloqueada por Furia de Batalla (PAC 2026): no puede hacer ataques a distancia mientras tenga Battle Fury.'
      : costedBlockedReason ?? enemyBlockedReason;

  actions.push({
    id: 'range_attack',
    kind: 'RANGE',
    label: hasPenBlast
      ? `${eqPrefix('attack', 'penetrating_psychic_blast')}Rayo Psíquico Penetrante (Rango ${stats.range})`
      : hasRCE
      ? `${eqPrefix('damage', 'ranged_combat_expert')}Ataque RANGE (+1 ATQ / +1 DAÑ RCE · Rango ${stats.range})`
      : `Ataque a Distancia (Rango ${stats.range} · ${stats.targets} obj.)`,
    description: hasPenBlast
      ? 'RANGE: Ataque a distancia con daño penetrante (ignora reductores estándar).'
      : `RANGE: Lanza 2d6 + Ataque (${stats.attack}) hasta ${stats.range} casillas.`,
    costsActionToken: true,
    canExecute: !rangeBlockedReason,
    disabledReason: rangeBlockedReason,
    ruleJustification: costedOkJustification,
    requiresTarget: 'enemy',
    attackKind: 'range',
    isPenetrating: hasPenBlast,
    powerId: hasPenBlast ? 'penetrating_psychic_blast' : hasRCE ? 'ranged_combat_expert' : undefined,
  });

  // Special Attack / Defense / Damage POWER actions
  if (hasPower('attack', 'energy_explosion')) {
    const eeBlocked =
      stats.range <= 0
        ? 'No disponible (Regla 2.1): esta figura tiene Rango 0.'
        : hasBattleFury
        ? 'Bloqueada por Furia de Batalla (PAC 2026): Energy Explosion es una acción RANGE.'
        : costedBlockedReason ?? enemyBlockedReason;
    actions.push({
      id: 'energy_explosion',
      kind: 'RANGE',
      label: `${eqPrefix('attack', 'energy_explosion')}Explosión de Energía (Rango ${stats.range} · 2 DAÑ área)`,
      description: `RANGE (Rango ${stats.range}): Ataca al objetivo y a todos los rivales adyacentes infligiendo 2 de daño a cada impactado.`,
      costsActionToken: true,
      canExecute: !eeBlocked,
      disabledReason: eeBlocked,
      ruleJustification: `PAC 2026 · RANGE área (${costedOkJustification})`,
      requiresTarget: 'enemy',
      attackKind: 'range',
      powerId: 'energy_explosion',
    });
  }

  if (hasPower('attack', 'pulse_wave')) {
    const pwBlocked = hasBattleFury
      ? 'Bloqueada por Furia de Batalla (PAC 2026): Pulse Wave es una acción RANGE.'
      : costedBlockedReason ?? enemyBlockedReason;
    actions.push({
      id: 'pulse_wave',
      kind: 'RANGE',
      label: `${eqPrefix('attack', 'pulse_wave')}Onda de Pulso (Pulse Wave · Rango fijo 4)`,
      description: 'RANGE (Rango fijo 4): Ignora poderes de los demás en alcance. Inflige 1 de daño a cada objetivo (o impreso si es 1 solo).',
      costsActionToken: true,
      canExecute: !pwBlocked,
      disabledReason: pwBlocked,
      ruleJustification: `PAC 2026 · Rango fijo 4 (${costedOkJustification})`,
      requiresTarget: 'enemy',
      attackKind: 'range',
      isPenetrating: true,
      powerId: 'pulse_wave',
    });
  }

  if (hasPower('attack', 'quake')) {
    actions.push({
      id: 'quake',
      kind: 'CLOSE',
      label: `${eqPrefix('attack', 'quake')}Terremoto (Quake)`,
      description: 'CLOSE: Ataca a todos los rivales adyacentes (2 daño + Knockback) y destruye todo el terreno destructible adyacente.',
      costsActionToken: true,
      canExecute: canTakeCosted && hasTargetableEnemies,
      disabledReason: costedBlockedReason ?? enemyBlockedReason,
      ruleJustification: `PAC 2026 · CLOSE + destruye terreno destructible (${costedOkJustification})`,
      requiresTarget: 'enemy',
      attackKind: 'close',
      powerId: 'quake',
    });
  }

  if (hasPower('attack', 'incapacitate')) {
    actions.push({
      id: 'incapacitate',
      kind: stats.range > 0 && !hasBattleFury ? 'RANGE' : 'CLOSE',
      label: `${eqPrefix('attack', 'incapacitate')}Incapacitar (Incapacitate)`,
      description: 'Coloca 1 ficha de acción al objetivo golpeado (o 1 daño penetrante si ya tiene 2 fichas).',
      costsActionToken: true,
      canExecute: canTakeCosted && hasTargetableEnemies,
      disabledReason: costedBlockedReason ?? enemyBlockedReason,
      ruleJustification: costedOkJustification,
      requiresTarget: 'enemy',
      attackKind: stats.range > 0 && !hasBattleFury ? 'range' : 'close',
      powerId: 'incapacitate',
    });
  }

  if (hasPower('attack', 'mind_control')) {
    actions.push({
      id: 'mind_control',
      kind: stats.range > 0 && !hasBattleFury ? 'RANGE' : 'CLOSE',
      label: `${eqPrefix('attack', 'mind_control')}Control Mental (Mind Control · Rango mín. 4)`,
      description: 'Si impacta, el objetivo se vuelve aliado temporal para mover o atacar.',
      costsActionToken: true,
      canExecute: canTakeCosted && hasTargetableEnemies,
      disabledReason: costedBlockedReason ?? enemyBlockedReason,
      ruleJustification: costedOkJustification,
      requiresTarget: 'enemy',
      attackKind: stats.range > 0 && !hasBattleFury ? 'range' : 'close',
      powerId: 'mind_control',
    });
  }

  if (hasPower('attack', 'telekinesis')) {
    actions.push({
      id: 'telekinesis',
      kind: 'POWER',
      label: `${eqPrefix('attack', 'telekinesis')}Telequinesis (TK · Rango mín. 4)`,
      description: 'POWER (Rango mínimo 4): Coloca un aliado u objeto en alcance y línea de visión en otra casilla en rango.',
      costsActionToken: true,
      canExecute: canTakeCosted,
      disabledReason: costedBlockedReason,
      ruleJustification: `PAC 2026 · POWER Rango mín. 4 (${costedOkJustification})`,
      requiresTarget: 'ally',
      powerId: 'telekinesis',
    });
  }

  if (hasPower('speed', 'force_blast')) {
    actions.push({
      id: 'force_blast',
      kind: 'POWER',
      label: `${eqPrefix('speed', 'force_blast')}Onda de Fuerza (Force Blast · Rango mín. 4)`,
      description: 'POWER (Rango mínimo 4): Empuja (Knockback) 1d6 casillas a un rival en alcance y LOF.',
      costsActionToken: true,
      canExecute: canTakeCosted && hasTargetableEnemies,
      disabledReason: costedBlockedReason ?? enemyBlockedReason,
      ruleJustification: `PAC 2026 · POWER Rango mín. 4 (${costedOkJustification})`,
      requiresTarget: 'enemy',
      powerId: 'force_blast',
    });
  }

  if (hasPower('defense', 'regeneration')) {
    actions.push({
      id: 'regeneration',
      kind: 'POWER',
      label: `${eqPrefix('defense', 'regeneration')}Regeneración (1d6 - 2 clics)`,
      description: 'POWER: Lanza 1d6, resta 2 (mín. 0) y cura automáticamente esa cantidad de clics.',
      costsActionToken: true,
      canExecute: canTakeCosted && matchUnit.currentClick > 1,
      disabledReason:
        costedBlockedReason ??
        (matchUnit.currentClick <= 1
          ? 'No disponible: la figura está sana en Clic 1 (sin daño para curar).'
          : undefined),
      ruleJustification: `PAC 2026 · POWER (${costedOkJustification})`,
      requiresTarget: 'none',
      powerId: 'regeneration',
    });
  }

  if (hasPower('damage', 'support')) {
    actions.push({
      id: 'support',
      kind: 'POWER',
      label: `${eqPrefix('damage', 'support')}Apoyo / Curar Aliado (1d6 - 2)`,
      description: 'POWER: Lanza 1d6 y cura a un aliado adyacente (resultado - 2, mín. 1 si nadie está trabado).',
      costsActionToken: true,
      canExecute: canTakeCosted,
      disabledReason: costedBlockedReason,
      ruleJustification: `PAC 2026 · POWER (${costedOkJustification})`,
      requiresTarget: 'ally',
      powerId: 'support',
    });
  }

  if (hasPower('defense', 'barrier')) {
    actions.push({
      id: 'barrier',
      kind: 'POWER',
      label: `${eqPrefix('defense', 'barrier')}Barrera (Barrier · Rango mín. 4)`,
      description: 'POWER (Rango mínimo 4): Coloca hasta 4 marcadores de terreno bloqueante hasta tu próximo turno.',
      costsActionToken: true,
      canExecute: canTakeCosted,
      disabledReason: costedBlockedReason,
      ruleJustification: `PAC 2026 · POWER Rango mín. 4 (${costedOkJustification})`,
      requiresTarget: 'none',
      powerId: 'barrier',
    });
  }

  if (hasPower('attack', 'smoke_cloud')) {
    const used = usedFree.has('smoke_cloud');
    actions.push({
      id: 'smoke_cloud',
      kind: 'FREE',
      label: `${eqPrefix('attack', 'smoke_cloud')}Nube de Humo (Smoke Cloud · Rango mín. 4)`,
      description: 'FREE (Rango mínimo 4): Coloca hasta 6 marcadores de terreno difícil (-1 ATQ a rivales dentro).',
      costsActionToken: false,
      canExecute: isActionsPhase && !used,
      disabledReason:
        phaseBlockedReason ??
        (used ? 'Bloqueada (PAC 2026): ya usada una vez en este turno.' : undefined),
      ruleJustification: 'PAC 2026 · Acción FREE en Fase 2 (no gasta ficha ni acción del turno).',
      requiresTarget: 'none',
      powerId: 'smoke_cloud',
    });
  }

  // Active Special Powers (white boxes on THIS current click, if not outwitted)
  if (click) {
    const outwitted = new Set(matchUnit.outwittedSlots ?? []);
    const seenSp = new Set<string>();
    for (const slot of ['speed', 'attack', 'defense', 'damage'] as const) {
      if (outwitted.has(slot)) continue;
      const cell = click[slot];
      if (cell.color === 'white' && cell.special_power_id && !seenSp.has(cell.special_power_id)) {
        seenSp.add(cell.special_power_id);
        const sp = unit.special_powers.find((s) => s.id === cell.special_power_id);
        if (sp) {
          const actionId = `special:${sp.id}`;
          const textForHint = `${sp.description_en} ${sp.description_es ?? ''}`;
          const parsed = analyzeSpecialAbilityAction(sp.description_en, sp.description_es, stats.range);
          const freeAlreadyUsed = parsed.isFree && usedFree.has(actionId);
          const needsEnemyBlock = parsed.requiresTarget === 'enemy' ? enemyBlockedReason : undefined;
          const canExec = parsed.isBeginningOnly
            ? canTakeBeginning && !usedFree.has(actionId)
            : parsed.isCosted
            ? canTakeCosted && !needsEnemyBlock
            : isActionsPhase && !freeAlreadyUsed && !needsEnemyBlock;
          const tagSuffix = parsed.attackKind
            ? parsed.isFree
              ? ` (FREE · Ataque ${parsed.attackKind === 'range' ? 'RANGE' : 'CLOSE'})`
              : ` (Ataque ${parsed.attackKind === 'range' ? 'RANGE' : 'CLOSE'})`
            : parsed.directDamage
            ? ` (${parsed.directDamage.amount} daño${
                parsed.directDamage.damageType === 'penetrating' ? ' pen.' : ''
              })`
            : parsed.isFree
            ? ' (FREE)'
            : '';
          actions.push({
            id: actionId,
            kind: parsed.isFree ? 'FREE' : parsed.attackKind === 'range' ? 'RANGE' : parsed.attackKind === 'close' ? 'CLOSE' : 'SPECIAL',
            label: `✦ ${sp.name_es ?? sp.name_en}${tagSuffix}`,
            description: getReadableSpanishText(sp.description_en, sp.description_es),
            costsActionToken: parsed.isCosted && !parsed.isBeginningOnly,
            canExecute: canExec,
            disabledReason: parsed.isBeginningOnly
              ? usedFree.has(actionId)
                ? 'Ya activado en este inicio de turno.'
                : beginningBlockedReason
              : freeAlreadyUsed
              ? 'Bloqueada (PAC 2026): esta acción FREE ya se usó una vez en este turno.'
              : parsed.isCosted
              ? costedBlockedReason ?? needsEnemyBlock
              : phaseBlockedReason ?? needsEnemyBlock,
            ruleJustification: parsed.isBeginningOnly
              ? 'Poder Especial de Inicio de Turno (Fase 1).'
              : parsed.isFree
              ? 'Poder Especial FREE activo en este clic (Fase 2 · no gasta ficha ni acción).'
              : parsed.isCosted
              ? costedOkJustification
              : 'Poder Especial activo en este clic (Fase 2).',
            requiresTarget: parsed.requiresTarget,
            attackKind: parsed.attackKind,
            isPenetrating: parsed.isPenetrating,
            directDamage: parsed.directDamage,
            givesActionToken: parsed.givesActionToken,
            healAllyAmount: parsed.healAllyAmount,
            rollHint: detectTextRollHint(textForHint),
          });
        }
      }
    }
  }

  // Unit Traits (always active across the dial)
  for (const trait of unit.traits) {
    const actionId = `trait:${trait.id}`;
    const textForHint = `${trait.description_en} ${trait.description_es ?? ''}`;
    const parsed = analyzeSpecialAbilityAction(trait.description_en, trait.description_es, stats.range);
    const freeAlreadyUsed = parsed.isFree && usedFree.has(actionId);
    const needsEnemyBlock = parsed.requiresTarget === 'enemy' ? enemyBlockedReason : undefined;
    const canExec = parsed.isBeginningOnly
      ? canTakeBeginning && !usedFree.has(actionId)
      : parsed.isCosted
      ? canTakeCosted && !needsEnemyBlock
      : isActionsPhase && !freeAlreadyUsed && !needsEnemyBlock;
    const tagSuffix = parsed.attackKind
      ? parsed.isFree
        ? ` (FREE · Ataque ${parsed.attackKind === 'range' ? 'RANGE' : 'CLOSE'})`
        : ` (Ataque ${parsed.attackKind === 'range' ? 'RANGE' : 'CLOSE'})`
      : parsed.directDamage
      ? ` (${parsed.directDamage.amount} daño${
          parsed.directDamage.damageType === 'penetrating' ? ' pen.' : ''
        })`
      : parsed.isFree
      ? ' (FREE)'
      : '';
    actions.push({
      id: actionId,
      kind: parsed.isFree ? 'FREE' : parsed.attackKind === 'range' ? 'RANGE' : parsed.attackKind === 'close' ? 'CLOSE' : 'TRAIT',
      label: `★ ${trait.name_es ?? trait.name_en}${tagSuffix}`,
      description: getReadableSpanishText(trait.description_en, trait.description_es),
      costsActionToken: parsed.isCosted && !parsed.isBeginningOnly,
      canExecute: canExec,
      disabledReason: parsed.isBeginningOnly
        ? usedFree.has(actionId)
          ? 'Ya activado en este inicio de turno.'
          : beginningBlockedReason
        : freeAlreadyUsed
        ? 'Bloqueada (PAC 2026): esta acción FREE ya se usó una vez en este turno.'
        : parsed.isCosted
        ? costedBlockedReason ?? needsEnemyBlock
        : phaseBlockedReason ?? needsEnemyBlock,
      ruleJustification: parsed.isBeginningOnly
        ? 'Trait de Inicio de Turno (se activa en Fase 1).'
        : parsed.isFree
        ? 'Trait con acción FREE (Fase 2 · no gasta ficha ni acción).'
        : parsed.isCosted
        ? costedOkJustification
        : 'Trait permanente activo en Fase 2 (Acciones).',
      requiresTarget: parsed.requiresTarget,
      attackKind: parsed.attackKind,
      isPenetrating: parsed.isPenetrating,
      directDamage: parsed.directDamage,
      givesActionToken: parsed.givesActionToken,
      healAllyAmount: parsed.healAllyAmount,
      rollHint: detectTextRollHint(textForHint),
    });
  }

  // 8. Inherited abilities from KO'd allies (e.g., Fight for Gotham City "Inherited Technique")
  for (const inh of matchUnit.inheritedAbilities ?? []) {
    const actionId = `inherited:${inh.id}`;
    const text = `${inh.powerName} ${inh.description}`;
    const parsed = analyzeSpecialAbilityAction(inh.description, undefined, stats.range);
    const freeAlreadyUsed = parsed.isFree && usedFree.has(actionId);
    const needsEnemyBlock = parsed.requiresTarget === 'enemy' ? enemyBlockedReason : undefined;
    const rollHint = detectTextRollHint(text);
    actions.push({
      id: actionId,
      label: `📜 ${inh.powerName} (Heredado de ${inh.sourceName})`,
      kind: parsed.isFree ? 'FREE' : parsed.isCosted ? 'POWER' : 'TRAIT',
      description: inh.description,
      canExecute: parsed.isCosted
        ? canTakeCosted && !needsEnemyBlock
        : isActionsPhase && !freeAlreadyUsed && !needsEnemyBlock,
      disabledReason: freeAlreadyUsed
        ? 'Ya usada en este turno.'
        : parsed.isCosted
        ? costedBlockedReason ?? needsEnemyBlock
        : phaseBlockedReason ?? needsEnemyBlock,
      ruleJustification: `Habilidad heredada de ${inh.sourceName} (activa en Fase 2 durante toda la partida).`,
      requiresTarget: parsed.requiresTarget,
      attackKind: parsed.attackKind,
      isPenetrating: parsed.isPenetrating,
      directDamage: parsed.directDamage,
      givesActionToken: parsed.givesActionToken,
      healAllyAmount: parsed.healAllyAmount,
      costsActionToken: parsed.isCosted,
      rollHint,
    });
  }

  // Equipped items triggers & active actions (Utility Belt wheel, Peacemaker d6, Batarang swap, Lantern Ring constructs, Yaka Arrow, One-Shots)
  for (const item of matchUnit.equippedItems ?? []) {
    if (item.swapEquipmentOptions && item.swapEquipmentOptions.length > 0) {
      const actionId = `eq-swap:${item.id}`;
      const used = usedFree.has(actionId);
      const isBeg = item.swapEquipmentTiming === 'beginning';
      actions.push({
        id: actionId,
        kind: 'FREE',
        label: `🔄 Cambiar ${item.name} (${item.swapEquipmentOptions.length} versiones)`,
        description:
          item.beginningTrigger ||
          `Reemplaza ${item.name} por otra versión oficial desde fuera de la partida (sin puntuar).`,
        costsActionToken: false,
        canExecute: (isBeg ? canTakeBeginning : isActionsPhase) && !used,
        disabledReason: used
          ? 'Ya cambiaste este equipamiento en este turno.'
          : isBeg
          ? beginningBlockedReason
          : phaseBlockedReason,
        ruleJustification: isBeg
          ? `Equipamiento (${item.name}) · Cambio en Fase 1 (Inicio de Turno).`
          : `Equipamiento (${item.name}) · Cambio FREE en Fase 2.`,
        requiresTarget: 'none',
      });
    } else if (item.beginningTrigger) {
      const actionId = `eq-beg:${item.id}`;
      const used = usedFree.has(actionId);
      actions.push({
        id: actionId,
        kind: 'FREE',
        label: `🎒 ${item.name} · Inicio de Turno`,
        description: item.beginningTrigger,
        costsActionToken: false,
        canExecute: canTakeBeginning && !used,
        disabledReason: used ? 'Ya activado en este inicio de turno.' : beginningBlockedReason,
        ruleJustification: `Equipamiento (${item.name}) · Disparo automático de Fase 1 (Inicio de Turno).`,
        requiresTarget: 'none',
      });
    }

    if (item.hasWheelRoll && item.modes && item.modes.length >= 2) {
      const actionId = `eq-wheel:${item.id}`;
      const used = usedFree.has(actionId);
      const currentMode =
        item.modes.find((m) => m.id === item.activeModeId) ?? item.modes[0];
      const isRandom = item.wheelType === 'd6_random';
      actions.push({
        id: actionId,
        kind: 'FREE',
        label: isRandom
          ? `🎲 Tirar ${item.name} (FREE · 1d6 · Actual: ${currentMode.name})`
          : `🎡 Girar ${item.name} (FREE · 1d6 · Actual: ${currentMode.name})`,
        description: isRandom
          ? `FREE: Tira 1d6 (1–5 activa ese efecto hasta tu próximo turno; con 6 elegís cualquiera).`
          : `FREE: Tira 1d6 y gira ${item.name} en sentido horario hasta esa cantidad de modos para cambiar los poderes otorgados.`,
        costsActionToken: false,
        canExecute: isActionsPhase && !used,
        disabledReason: phaseBlockedReason ?? (used ? 'Ya activaste este efecto en este turno.' : undefined),
        ruleJustification: `Equipamiento (${item.name}) · Acción FREE en Fase 2 (1 vez por turno).`,
        requiresTarget: 'none',
        rollHint: 'd6',
      });
    }

    if (item.constructPool && item.constructPool.length > 0) {
      const actionId = `eq-construct:${item.id}`;
      const used = usedFree.has(actionId);
      const remaining = item.constructPool.filter(
        (c) => !(item.generatedConstructIds ?? []).includes(c.id)
      ).length;
      const isFree = Boolean(item.constructFreeWithKeyword);
      actions.push({
        id: actionId,
        kind: isFree ? 'FREE' : 'POWER',
        label: `💍 Generar Construct · ${item.name} (${remaining} disp.)`,
        description: isFree
          ? `POWER (o FREE con keyword listada): Genera un Construct oficial que aún no haya sido generado por esta figura en la partida.`
          : `POWER: Genera un Construct oficial que aún no haya sido generado por esta figura en la partida.`,
        costsActionToken: !isFree,
        canExecute: (isFree ? isActionsPhase && !used : canTakeCosted) && remaining > 0,
        disabledReason:
          remaining === 0
            ? 'Ya generaste todos los Constructs disponibles de este anillo en esta partida.'
            : isFree
            ? phaseBlockedReason ?? (used ? 'Ya generaste un Construct este turno.' : undefined)
            : costedBlockedReason,
        ruleJustification: `Anillo (${item.name}) · Genera Construct Bystander (0 PV) sin repetir en la partida.`,
        requiresTarget: 'none',
      });
    }

    if (item.actionEffect) {
      const actionId = `eq-action:${item.id}`;
      const isFree = item.actionEffect.kind === 'FREE';
      const used = usedFree.has(actionId);
      const eqAtkKind = item.actionEffect.attackKind;
      const dealsDmg = Boolean(item.actionEffect.dealsDamage && item.actionEffect.dealsDamage > 0);
      const needsEnemy = Boolean(eqAtkKind || dealsDmg);
      const actBlocked = isFree
        ? phaseBlockedReason ?? (used ? 'Ya activado este turno.' : needsEnemy ? enemyBlockedReason : undefined)
        : costedBlockedReason ?? (needsEnemy ? enemyBlockedReason : undefined);
      actions.push({
        id: actionId,
        kind: isFree ? 'FREE' : eqAtkKind === 'range' ? 'RANGE' : eqAtkKind === 'close' ? 'CLOSE' : item.actionEffect.kind,
        label: `🎒 ${item.actionEffect.label}${
          eqAtkKind
            ? ` (Ataque ${eqAtkKind === 'range' ? 'RANGE' : 'CLOSE'})`
            : dealsDmg
            ? ` (${item.actionEffect.dealsDamage} daño${item.actionEffect.penetrating ? ' pen.' : ''})`
            : ''
        }`,
        description: item.actionEffect.description,
        costsActionToken: !isFree,
        canExecute: !actBlocked,
        disabledReason: actBlocked,
        ruleJustification: isFree
          ? `Equipamiento (${item.name}) · Acción FREE en Fase 2 (no consume ficha).`
          : `Equipamiento (${item.name}) · Acción POWER (${costedOkJustification})`,
        requiresTarget: needsEnemy ? 'enemy' : 'none',
        attackKind: eqAtkKind,
        isPenetrating: Boolean(item.actionEffect.penetrating),
        rollHint: detectTextRollHint(item.actionEffect.description),
      });
    }

    // Face-up Utility Belt One-Shots with active FREE powers (e.g. Shark Repellent -> Force Blast FREE, Lock-Pick Tools -> FREE d6!)
    if (item.cardDeck?.kind === 'one_shot') {
      for (const card of item.cardDeck.selected) {
        if (!card.faceUp) continue;
        const cardText = `${card.name} ${card.description}`;
        if (/force blast|onda de fuerza/i.test(cardText)) {
          const cardActionId = `eq-oneshot-fb:${item.id}:${card.id}`;
          const used = usedFree.has(cardActionId);
          const blocked = phaseBlockedReason ?? (used ? 'Ya usado este turno.' : enemyBlockedReason);
          actions.push({
            id: cardActionId,
            kind: 'FREE',
            label: `🎒 ${card.name} · Force Blast (FREE)`,
            description: card.description,
            costsActionToken: false,
            canExecute: !blocked,
            disabledReason: blocked,
            ruleJustification: `Utility Belt One-Shot (${card.name}) · Force Blast como acción FREE.`,
            requiresTarget: 'enemy',
            powerId: 'force_blast',
          });
        } else if (/\bFREE\s*:|lock-?pick/i.test(cardText)) {
          const cardActionId = `eq-oneshot-free:${item.id}:${card.id}`;
          const used = usedFree.has(cardActionId);
          const blocked = phaseBlockedReason ?? (used ? 'Ya usado este turno.' : undefined);
          actions.push({
            id: cardActionId,
            kind: 'FREE',
            label: `🎒 ${card.name} (FREE)`,
            description: card.description,
            costsActionToken: false,
            canExecute: !blocked,
            disabledReason: blocked,
            ruleJustification: `Utility Belt One-Shot (${card.name}) · Acción FREE en Fase 2.`,
            requiresTarget: 'none',
            rollHint: detectTextRollHint(card.description),
          });
        }
      }
    }
  }

  // Held Map Object / Terrain Marker Actions (Close Object Attack, Range Throw even at Range 0, or Consume!)
  if (matchUnit.heldObject) {
    const obj = matchUnit.heldObject;
    const destroyNote = obj.turnsIntoDebris
      ? 'Al resolverse se destruye y deja un marcador de Escombros (Debris).'
      : 'Al resolverse (impacte o falle) el objeto se destruye.';

    if (obj.closeDamageBonus > 0) {
      actions.push({
        id: 'obj-close',
        kind: 'CLOSE',
        label: `📦 Ataque CLOSE con ${obj.name} (+${obj.closeDamageBonus} DAÑ · Destruye)`,
        description: `CLOSE: Ataque cuerpo a cuerpo usando "${obj.name}" (+${obj.closeDamageBonus} daño → ${
          stats.damage + obj.closeDamageBonus
        } daño total${reachTag}). ${destroyNote}`,
        costsActionToken: true,
        canExecute: canTakeCosted && hasTargetableEnemies,
        disabledReason: costedBlockedReason ?? enemyBlockedReason,
        ruleJustification: `Regla de Objetos / Terreno 2026 · ${costedOkJustification}`,
        requiresTarget: 'enemy',
        attackKind: 'close',
      });
    }

    if (obj.throwRange > 0 && obj.throwDamage > 0) {
      const throwBlocked = hasBattleFury
        ? 'Bloqueada por Furia de Batalla (PAC 2026): no puede hacer ataques a distancia ni arrojar objetos.'
        : costedBlockedReason ?? enemyBlockedReason;
      actions.push({
        id: 'obj-throw',
        kind: 'RANGE',
        label: `🎯 Arrojar ${obj.name} (Rango ${obj.throwRange} · ${obj.throwDamage} DAÑ · Destruye)`,
        description: `RANGE (funciona incluso con Rango 0): Arroja "${obj.name}" hasta ${obj.throwRange} casillas infligiendo ${obj.throwDamage} de daño. ${destroyNote}`,
        costsActionToken: true,
        canExecute: !throwBlocked,
        disabledReason: throwBlocked,
        ruleJustification: `Regla de Objetos 2026 · Arrojar objeto (${costedOkJustification})`,
        requiresTarget: 'enemy',
        attackKind: 'range',
      });
    }

    if (obj.kind === 'consumable') {
      const canConsumeHeal = !obj.consumeHealClicks || matchUnit.currentClick > 1;
      const consumeBlocked = phaseBlockedReason
        ? phaseBlockedReason
        : !canConsumeHeal
        ? 'No necesario: la figura ya está sana en Clic 1.'
        : undefined;
      actions.push({
        id: 'obj-consume',
        kind: 'FREE',
        label: `🧪 Consumir ${obj.name} (FREE · Se destruye)`,
        description: obj.consumeHealClicks
          ? `FREE: Consume "${obj.name}", cura ${obj.consumeHealClicks} clic(s) y lo destruye.`
          : `FREE: Consume "${obj.name}" (${obj.consumeBuffNote ?? 'efecto temporal'}) y lo destruye.`,
        costsActionToken: false,
        canExecute: !consumeBlocked,
        disabledReason: consumeBlocked,
        ruleJustification: 'Objeto consumible del mapa · Acción FREE en Fase 2 (se destruye al usarlo).',
        requiresTarget: 'none',
      });
    }
  }

  // Colossal Retaliation (FREE counter-attack when printed on the Colossal's card!)
  if (sizeProfile.hasColossalRetaliation) {
    const usedRet = usedFree.has('colossal_retaliation');
    const retBlocked = phaseBlockedReason
      ? phaseBlockedReason
      : usedRet
      ? 'Ya activaste Colossal Retaliation en este turno.'
      : enemyBlockedReason;
    actions.push({
      id: 'colossal_retaliation',
      kind: 'FREE',
      label: `💥 Colossal Retaliation (FREE · Contraataque${reachTag})`,
      description:
        'FREE (1 Colossal Retaliation por turno): si un rival dañó a un aliado desde tu último turno, recolocá al Colosal y hacé un ataque cuerpo a cuerpo gratis contra ese rival.',
      costsActionToken: false,
      canExecute: !retBlocked,
      disabledReason: retBlocked,
      ruleJustification: 'Regla Colosal · Acción FREE (no consume ficha ni acción del turno).',
      requiresTarget: 'enemy',
      attackKind: 'close',
    });
  }

  return actions;
}
