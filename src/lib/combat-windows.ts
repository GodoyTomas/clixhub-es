import { getActiveEquipmentBonuses } from '@/lib/equipment-effects';
import {
  getAllActiveStandardPowerIds,
  getEffectiveCombatStats,
} from '@/lib/match-rules';
import { MatchUnitState, PowerSlot, Unit } from '@/types/heroclix';

export interface CombatAllySupportOption {
  unitInstanceId: string;
  unitName: string;
  kind: 'empower' | 'enhancement' | 'police_hydra' | 'defend' | 'atk_replace';
  label: string;
  attackDelta?: number;
  damageDelta?: number;
  defenseDelta?: number;
  replaceValue?: number;
  note?: string;
}

export interface PreAttackCombatContext {
  attackerHasBlades: boolean;
  attackerHasPrecisionStrike: boolean;
  attackerHasEnergyExplosion: boolean;
  attackerHasBattleFury: boolean;
  attackerIgnoresShapeChange: boolean;
  attackerIgnoresHindering: boolean;
  defenderHasShapeChange: boolean;
  defenderHasSafeguardOutwit: boolean;
  defenderHasSuperSenses: boolean;
  defenderHasImpervious: boolean;
  defenderHasMastermind: boolean;
  defenderHasMystics: boolean;
  attackerSafeguardMystics: boolean;
  attackerSafeguardOpposingProb: boolean;
  /** Living allies of attacker with Empower (CLOSE) or Enhancement (RANGE) */
  damageSupportAllies: CombatAllySupportOption[];
  /** Living allies of attacker with Police / Hydra TA (RANGE -> -1 DEF) */
  policeHydraAllies: CombatAllySupportOption[];
  /** Adjacent attack-replacement candidates for Batman Enemy / Sinister Syndicate TA */
  attackReplaceAllies: CombatAllySupportOption[];
  /** Living allies of DEFENDER with Defend power (replace defender's printed defense!) */
  defendAllies: CombatAllySupportOption[];
}

export function unitHasCombatPower(
  unit: Unit | null | undefined,
  mu: MatchUnitState,
  _slot: PowerSlot,
  powerId: string
): boolean {
  if (!unit || mu.isKO) return false;
  return getAllActiveStandardPowerIds(unit, mu).has(powerId);
}

export function unitHasTeamAbility(unit: Unit | null | undefined, taId: string): boolean {
  if (!unit) return false;
  const norm = taId.toLowerCase().replace(/_/g, '-');
  return (unit.team_abilities ?? []).some((t) => t.toLowerCase().replace(/_/g, '-') === norm);
}

const UNCOPYABLE_TEAM_ABILITIES = new Set([
  'mystics',
  'power-cosmic',
  'quintessence',
  'cosmic-energy',
]);

const WILDCARD_TEAM_ABILITIES = new Set([
  'spider-man',
  'team-player',
  'calculator',
  'avengers-initiative',
  'legion-of-super-heroes',
  'star-labs',
]);

function collectUnitActiveCardTexts(
  unit: Unit | null | undefined,
  mu: MatchUnitState | null | undefined
): string[] {
  if (!unit || mu?.isKO) return [];
  const outwitted = new Set(mu?.outwittedSlots ?? []);
  const click = mu ? unit.dial.find((d) => d.click === mu.currentClick) ?? null : null;
  const texts: string[] = [
    ...(unit.traits ?? []).map((t) => t.description_en),
    ...(mu?.equippedItems ?? []).map((e) => e.effect),
  ];
  if (click) {
    for (const slot of ['speed', 'attack', 'defense', 'damage'] as const) {
      if (outwitted.has(slot)) continue;
      const cell = click[slot];
      if (cell.color === 'white' && cell.special_power_id) {
        const sp = unit.special_powers.find((s) => s.id === cell.special_power_id);
        if (sp) texts.push(sp.description_en);
      }
    }
  }
  return texts;
}

/**
 * Checks if a character can use a Team Ability via:
 * 1) Printed Team Ability on the unit
 * 2) Own Trait / active non-outwitted white Special Power / Equipped Item
 * 3) Friendly team-wide passive aura / Team-Up trait on any living ally (e.g. "Friendly characters have [ta:defenders]" or "Friendly characters with [ta:mystics] have [ta:defenders]")
 * 4) Wild Card copying a copiable TA from a living friendly character (Mystics / Power Cosmic / Quintessence are UNCOPYABLE!)
 */
export function unitCanUseTeamAbility(
  unit: Unit | null | undefined,
  mu: MatchUnitState | null | undefined,
  taId: string,
  friendlyAllies: MatchUnitState[] = [],
  unitMap?: Map<string, Unit>
): boolean {
  if (!unit || mu?.isKO) return false;
  const norm = taId.toLowerCase().replace(/_/g, '-');
  const underscore = norm.replace(/-/g, '_');
  const spaces = norm.replace(/-/g, '[\\s-]');
  const taTagRe = new RegExp(`\\[ta:(?:${norm}|${underscore})\\]`, 'i');
  const taTextRe = new RegExp(`(?:can use|have|has|gain|gains)\\s+(?:the\\s+)?${spaces}(?:\\s+team ability)?`, 'i');

  if (unitHasTeamAbility(unit, norm)) return true;

  // 2. Own Traits, active (non-outwitted) white Special Powers & Equipment — evaluated PER CLAUSE so SAFEGUARD doesn't mask a sibling clause!
  const ownTexts = collectUnitActiveCardTexts(unit, mu);
  for (const txt of ownTexts) {
    for (const rawClause of txt.split(/\/\/|\.|;|\n/)) {
      const clause = rawClause.trim();
      if (!clause) continue;
      if (/safeguard\s*:|protected\s*:|can['’]?t use|cannot use|lose/i.test(clause)) continue;
      // Ignore clauses that only use the TA as an IF-condition ("if they have [ta:X], ..." or "with [ta:X] have [ta:Y]")
      const afterHave = clause.match(/\b(?:have|has|gain|gains|can use)\b(.*)$/i)?.[1] ?? '';
      if (taTagRe.test(afterHave) || taTextRe.test(clause)) {
        return true;
      }
      // Also allow standalone "[ta:defenders]" or "can use Defenders" clauses without condition prefix
      if (taTagRe.test(clause) && !/\b(?:with|if|when)\b[^,]*\[ta:/i.test(clause)) {
        return true;
      }
    }
  }

  // 3. Friendly team-wide passive auras & Team-Up traits granting this TA to friendly characters!
  //    e.g., "Friendly characters have [ta:defenders]" -> gives Defenders to every ally (so a Mystics unit now has BOTH Mystics + Defenders!)
  if (unitMap && friendlyAllies.length > 0) {
    const unitKws = new Set<string>([
      ...(unit.keywords ?? []).map((k) => k.toLowerCase()),
      ...(mu?.keywords ?? []).map((k) => k.toLowerCase()),
    ]);
    for (const ally of friendlyAllies) {
      if (ally.isKO) continue;
      const allyCat = unitMap.get(ally.unitId);
      if (!allyCat) continue;
      const allyTexts = collectUnitActiveCardTexts(allyCat, ally);
      for (const txt of allyTexts) {
        for (const rawClause of txt.split(/\/\/|\.|;|\n/)) {
          const clause = rawClause.trim();
          if (!clause) continue;
          if (/safeguard\s*:|protected\s*:|can['’]?t use|cannot use|opposing characters/i.test(clause)) {
            continue;
          }
          if (!/\b(?:friendly|allied)\s+characters?\b/i.test(clause)) continue;

          // Verify the TA is GRANTED (appears after have/has/gain/gains/can use), NOT merely a prerequisite!
          const grantPart = clause.match(/\b(?:have|has|gain|gains|can use)\b(.*)$/i)?.[1] ?? '';
          if (!taTagRe.test(grantPart) && !taTextRe.test(clause)) continue;

          // Check optional keyword filter: "friendly characters with the <Keyword> keyword"
          const kwReq = clause.match(/with the\s+([A-Za-z0-9\s'-]+?)\s+keyword/i)?.[1]?.trim();
          if (kwReq && !unitKws.has(kwReq.toLowerCase())) continue;

          // Check optional prerequisite TA filter: "friendly characters with [ta:<other>] have [ta:<taId>]"
          const preTaReq = clause.match(/with\s+\[ta:([a-z0-9_-]+)\]/i)?.[1];
          if (
            preTaReq &&
            preTaReq.toLowerCase().replace(/_/g, '-') !== norm &&
            !unitHasTeamAbility(unit, preTaReq)
          ) {
            continue;
          }

          return true;
        }
      }
    }
  }

  // 4. Wild Card check (ONLY for copiable TAs — Mystics, Power Cosmic & Quintessence are UNCOPYABLE!)
  if (!UNCOPYABLE_TEAM_ABILITIES.has(norm) && unitMap) {
    const isWildcard = (unit.team_abilities ?? []).some((t) =>
      WILDCARD_TEAM_ABILITIES.has(t.toLowerCase().replace(/_/g, '-'))
    );
    if (isWildcard) {
      return friendlyAllies.some((ally) => {
        if (ally.isKO || (mu && ally.instanceId === mu.instanceId)) return false;
        const aCat = unitMap.get(ally.unitId);
        return Boolean(aCat && unitHasTeamAbility(aCat, norm));
      });
    }
  }

  return false;
}

/**
 * Checks whether a character can use Probability Control on a given side's roll:
 * Handles restrictions like Scarlet Witch (av60018) "Probability Control, but only to target opposing characters"
 * or "only to target friendly characters"!
 */
export function canProbTargetSide(
  unit: Unit | null | undefined,
  mu: MatchUnitState | null | undefined,
  targetSide: 'friendly' | 'opposing'
): boolean {
  if (!unit || mu?.isKO) return true;
  const texts = collectUnitActiveCardTexts(unit, mu);
  const hasUnrestrictedDialProb = (() => {
    if (!mu) return false;
    const out = new Set(mu.outwittedSlots ?? []);
    if (out.has('damage')) return false;
    const clk = unit.dial.find((d) => d.click === mu.currentClick);
    return Boolean(clk && clk.damage.color !== 'white' && clk.damage.power_id === 'probability_control');
  })();
  if (hasUnrestrictedDialProb) return true;

  let sawProbClause = false;
  let allowsTargetSide = false;
  for (const txt of texts) {
    for (const rawClause of txt.split(/\/\/|\.|;|\n/)) {
      const clause = rawClause.trim();
      if (!/probability control/i.test(clause)) continue;
      sawProbClause = true;
      const onlyOpposing = /only\s+(?:to\s+)?(?:target\s+)?opposing/i.test(clause);
      const onlyFriendly = /only\s+(?:to\s+)?(?:target\s+)?friendly/i.test(clause);
      if (onlyOpposing && targetSide === 'friendly') continue;
      if (onlyFriendly && targetSide === 'opposing') continue;
      allowsTargetSide = true;
    }
  }
  return !sawProbClause || allowsTargetSide;
}

/**
 * Checks whether a character has Mystics TA (printed, trait, active special power, equipment, OR friendly team-wide aura!).
 * Uncopyable: Wild Cards cannot copy Mystics.
 */
export function unitHasMystics(
  unit: Unit | null | undefined,
  mu: MatchUnitState | null | undefined,
  friendlyAllies: MatchUnitState[] = [],
  unitMap?: Map<string, Unit>
): boolean {
  return unitCanUseTeamAbility(unit, mu, 'mystics', friendlyAllies, unitMap);
}

/**
 * Checks whether the attacker (or an adjacent friendly aura like Batman MOT #033 WITCHHUNTER)
 * has SAFEGUARD: Mystics.
 */
export function attackerHasSafeguardMystics(
  attacker: MatchUnitState,
  attackerUnit: Unit | null | undefined,
  attackerAllies: MatchUnitState[] = [],
  unitMap?: Map<string, Unit>
): boolean {
  const safeguardRe = /safeguard:\s*(?:\[ta:)?mystics/i;
  const collectOwnTexts = (u: Unit | null | undefined, mu: MatchUnitState): string[] => {
    if (!u || mu.isKO) return [];
    const texts: string[] = [
      ...(mu.equippedItems ?? []).map((eq) => eq.effect),
      ...(u.traits ?? []).map((t) => t.description_en),
    ];
    const outwitted = new Set(mu.outwittedSlots ?? []);
    const click = u.dial.find((d) => d.click === mu.currentClick) ?? null;
    if (click) {
      for (const slot of ['speed', 'attack', 'defense', 'damage'] as const) {
        if (outwitted.has(slot)) continue;
        const cell = click[slot];
        if (cell.color === 'white' && cell.special_power_id) {
          const sp = u.special_powers.find((s) => s.id === cell.special_power_id);
          if (sp) texts.push(sp.description_en);
        }
      }
    }
    return texts;
  };

  if (collectOwnTexts(attackerUnit, attacker).some((t) => safeguardRe.test(t))) {
    return true;
  }

  // Check friendly allies with aura "adjacent friendly characters have SAFEGUARD: [ta:mystics]"
  if (unitMap) {
    for (const ally of attackerAllies) {
      if (ally.isKO || ally.instanceId === attacker.instanceId) continue;
      const aCat = unitMap.get(ally.unitId);
      const texts = collectOwnTexts(aCat, ally);
      if (texts.some((t) => /adjacent friendly/i.test(t) && safeguardRe.test(t))) {
        return true;
      }
    }
  }
  return false;
}

/**
 * Computes ALL pre-attack & defensive triggers from PAC 2026, Team Abilities, and Equipment
 * for an attack from `attacker` against `defender`.
 */
export function buildPreAttackCombatContext(params: {
  attacker: MatchUnitState;
  attackerUnit: Unit | null;
  attackerAllies: MatchUnitState[];
  defender: MatchUnitState | null;
  defenderUnit: Unit | null;
  defenderAllies: MatchUnitState[];
  attackKind: 'close' | 'range';
  actionId: string;
  unitMap: Map<string, Unit>;
}): PreAttackCombatContext {
  const {
    attacker,
    attackerUnit,
    attackerAllies,
    defender,
    defenderUnit,
    defenderAllies,
    attackKind,
    actionId,
    unitMap,
  } = params;

  const isPulseWave = actionId === 'pulse_wave';

  const attackerHasBlades =
    attackKind === 'close' &&
    !isPulseWave &&
    unitHasCombatPower(attackerUnit, attacker, 'attack', 'blades_claws_fangs');

  const attackerHasPrecisionStrike =
    !isPulseWave && unitHasCombatPower(attackerUnit, attacker, 'attack', 'precision_strike');

  const attackerHasEnergyExplosion =
    attackKind === 'range' &&
    !isPulseWave &&
    unitHasCombatPower(attackerUnit, attacker, 'attack', 'energy_explosion');

  const attackerHasBattleFury = unitHasCombatPower(
    attackerUnit,
    attacker,
    'damage',
    'battle_fury'
  );

  const attackerIgnoresShapeChange = isPulseWave || attackerHasBattleFury;

  const attackerIgnoresHindering =
    unitHasTeamAbility(attackerUnit, 'superman-ally') ||
    unitHasTeamAbility(attackerUnit, 'guardians-of-the-galaxy') ||
    Boolean(
      attackerUnit?.improved_abilities?.some(
        (ia) =>
          ia.type === 'targeting' &&
          ia.codes.some((c) => c.toLowerCase().includes('hindering'))
      )
    );

  const attackerSafeguardMystics = attackerHasSafeguardMystics(
    attacker,
    attackerUnit,
    attackerAllies,
    unitMap
  );

  const attackerSafeguardOpposingProb = Boolean(
    attackerUnit &&
      [
        ...(attackerUnit.traits ?? []).map((t) => t.description_en),
        ...(attacker.equippedItems ?? []).map((e) => e.effect),
        ...(() => {
          const out = new Set(attacker.outwittedSlots ?? []);
          const clk = attackerUnit.dial.find((d) => d.click === attacker.currentClick);
          if (!clk) return [];
          const list: string[] = [];
          for (const sl of ['speed', 'attack', 'defense', 'damage'] as const) {
            if (out.has(sl)) continue;
            const spId = clk[sl].special_power_id;
            if (clk[sl].color === 'white' && spId) {
              const sp = attackerUnit.special_powers.find((s) => s.id === spId);
              if (sp) list.push(sp.description_en);
            }
          }
          return list;
        })(),
      ].some((txt) =>
        /safeguard:\s*(?:opposing\s+)?(?:[^./\n]*\band\s+)?(?:opposing\s+)?probability control|protected:\s*probability control|attack rolls? can['’]?t be rerolled/i.test(
          txt
        )
      )
  );

  const defenderHasShapeChange = Boolean(
    defender &&
      defenderUnit &&
      !attackerIgnoresShapeChange &&
      unitHasCombatPower(defenderUnit, defender, 'damage', 'shape_change')
  );

  const defenderHasSafeguardOutwit = Boolean(
    defenderUnit &&
      (unitHasTeamAbility(defenderUnit, 'power-cosmic') ||
        unitHasTeamAbility(defenderUnit, 'quintessence') ||
        unitHasTeamAbility(defenderUnit, 'cosmic-energy') ||
        (defender?.equippedItems ?? []).some((eq) =>
          /safeguard:\s*outwit|cosmic_energy/i.test(eq.effect)
        ))
  );

  const defenderHasSuperSenses = Boolean(
    defender &&
      defenderUnit &&
      !isPulseWave &&
      unitHasCombatPower(defenderUnit, defender, 'defense', 'super_senses')
  );

  const defenderHasImpervious = Boolean(
    defender &&
      defenderUnit &&
      !isPulseWave &&
      unitHasCombatPower(defenderUnit, defender, 'defense', 'impervious')
  );

  const defenderHasMastermind = Boolean(
    defender &&
      defenderUnit &&
      !isPulseWave &&
      unitHasCombatPower(defenderUnit, defender, 'defense', 'mastermind')
  );

  const defenderHasMystics = Boolean(
    defender &&
      defenderUnit &&
      !isPulseWave &&
      !attackerSafeguardMystics &&
      unitHasMystics(defenderUnit, defender, defenderAllies, unitMap)
  );

  // Ally damage support: Empower (CLOSE) or Enhancement (RANGE)
  const damageSupportAllies: CombatAllySupportOption[] = [];
  const policeHydraAllies: CombatAllySupportOption[] = [];
  const attackReplaceAllies: CombatAllySupportOption[] = [];

  const canBatmanEnemyReplace = unitHasTeamAbility(attackerUnit, 'batman-enemy');
  const canSinisterReplace = unitHasTeamAbility(attackerUnit, 'sinister-syndicate');
  const attackerPrintedAtk = (() => {
    const c = attackerUnit?.dial.find((d) => d.click === attacker.currentClick);
    return typeof c?.attack.value === 'number' ? c.attack.value : 0;
  })();

  if (!isPulseWave) {
    for (const ally of attackerAllies) {
      if (ally.isKO || ally.instanceId === attacker.instanceId) continue;
      const allyCat = unitMap.get(ally.unitId) ?? null;
      if (!allyCat) continue;

      if (attackKind === 'close' && unitHasCombatPower(allyCat, ally, 'damage', 'empower')) {
        const hasBlueRingBoost = (ally.equippedItems ?? []).some((eq) =>
          /empower.*modify.*attack \+1/i.test(eq.effect)
        );
        damageSupportAllies.push({
          unitInstanceId: ally.instanceId,
          unitName: ally.name,
          kind: 'empower',
          label: `💪 Empower (${ally.name}): +1 DAÑ${hasBlueRingBoost ? ' / +1 ATQ' : ''}`,
          damageDelta: 1,
          attackDelta: hasBlueRingBoost ? 1 : 0,
        });
      }

      if (attackKind === 'range' && unitHasCombatPower(allyCat, ally, 'damage', 'enhancement')) {
        damageSupportAllies.push({
          unitInstanceId: ally.instanceId,
          unitName: ally.name,
          kind: 'enhancement',
          label: `⚡ Enhancement (${ally.name}): +1 DAÑ`,
          damageDelta: 1,
        });
      }

      if (
        attackKind === 'range' &&
        (unitCanUseTeamAbility(allyCat, ally, 'police', attackerAllies, unitMap) ||
          unitCanUseTeamAbility(allyCat, ally, 'hydra', attackerAllies, unitMap))
      ) {
        const taLabel = unitCanUseTeamAbility(allyCat, ally, 'police', attackerAllies, unitMap)
          ? 'Police'
          : 'Hydra';
        policeHydraAllies.push({
          unitInstanceId: ally.instanceId,
          unitName: ally.name,
          kind: 'police_hydra',
          label: `🚔 ${taLabel} (${ally.name}): -1 DEF al objetivo`,
          defenseDelta: -1,
        });
      }

      // Batman Enemy / Sinister Syndicate attack replacement (only useful if ally's printed ATK > attacker's printed ATK!)
      if (
        canBatmanEnemyReplace ||
        (canSinisterReplace && unitHasTeamAbility(allyCat, 'sinister-syndicate'))
      ) {
        const allyClick = allyCat.dial.find((d) => d.click === ally.currentClick);
        const allyPrintedAtk =
          typeof allyClick?.attack.value === 'number' ? allyClick.attack.value : 0;
        if (allyPrintedAtk > attackerPrintedAtk) {
          attackReplaceAllies.push({
            unitInstanceId: ally.instanceId,
            unitName: ally.name,
            kind: 'atk_replace',
            label: `🦇 Reemplazar ATQ por ${ally.name} (ATQ impreso ${allyPrintedAtk})`,
            replaceValue: allyPrintedAtk,
          });
        }
      }
    }
  }

  // Defender's adjacent allies with Defend OR shared Defenders TA / Justice Society TA (Replace Then Modify!)
  const defendAllies: CombatAllySupportOption[] = [];
  if (defender && defenderUnit && !isPulseWave) {
    const defBaseStats = getEffectiveCombatStats(defenderUnit, defender);
    const defClick = defenderUnit.dial.find((d) => d.click === defender.currentClick);
    const defenderPrintedDef =
      typeof defClick?.defense.value === 'number' ? defClick.defense.value : defBaseStats.defense;

    const defenderCanDefendersTa = unitCanUseTeamAbility(
      defenderUnit,
      defender,
      'defenders',
      defenderAllies,
      unitMap
    );
    const defenderCanJsaTa = unitCanUseTeamAbility(
      defenderUnit,
      defender,
      'justice-society',
      defenderAllies,
      unitMap
    );

    for (const dAlly of defenderAllies) {
      if (dAlly.isKO || dAlly.instanceId === defender.instanceId) continue;
      const dAllyCat = unitMap.get(dAlly.unitId) ?? null;
      if (!dAllyCat) continue;
      const aClick = dAllyCat.dial.find((d) => d.click === dAlly.currentClick);
      const printedDef = typeof aClick?.defense.value === 'number' ? aClick.defense.value : 0;
      if (printedDef <= defenderPrintedDef) continue;

      const hasDefendPower = unitHasCombatPower(dAllyCat, dAlly, 'defense', 'defend');
      const sharesDefendersTa =
        defenderCanDefendersTa &&
        unitCanUseTeamAbility(dAllyCat, dAlly, 'defenders', defenderAllies, unitMap);
      const sharesJsaTa =
        defenderCanJsaTa &&
        unitCanUseTeamAbility(dAllyCat, dAlly, 'justice-society', defenderAllies, unitMap);

      if (hasDefendPower || sharesDefendersTa || sharesJsaTa) {
        const sourceTag = hasDefendPower
          ? 'Defend'
          : sharesDefendersTa
          ? 'TA Defenders'
          : 'TA Justice Society';
        defendAllies.push({
          unitInstanceId: dAlly.instanceId,
          unitName: dAlly.name,
          kind: 'defend',
          label: `🛡️ ${sourceTag} (${dAlly.name}): Defensa base → ${printedDef}`,
          replaceValue: printedDef,
          note: `Pasivo (${sourceTag}): reemplaza Defensa impresa (${defenderPrintedDef} → ${printedDef}) antes de modificadores`,
        });
      }
    }
  }

  return {
    attackerHasBlades,
    attackerHasPrecisionStrike,
    attackerHasEnergyExplosion,
    attackerHasBattleFury,
    attackerIgnoresShapeChange,
    attackerIgnoresHindering,
    defenderHasShapeChange,
    defenderHasSafeguardOutwit,
    defenderHasSuperSenses,
    defenderHasImpervious,
    defenderHasMastermind,
    defenderHasMystics,
    attackerSafeguardMystics,
    attackerSafeguardOpposingProb,
    damageSupportAllies,
    policeHydraAllies,
    attackReplaceAllies,
    defendAllies,
  };
}

export type AttackResolutionStepId =
  | 'prob_window'
  | 'super_senses'
  | 'mastermind'
  | 'blades'
  | 'impervious'
  | 'apply_damage'
  | 'post_resolution';

export interface CombatSequenceStepInfo {
  stepId: AttackResolutionStepId;
  stepNumber: 4 | 5 | 6 | 7 | 8;
  actorSide: 'attacker' | 'defender' | 'both' | 'system';
  actorLabel: string;
  title: string;
  ruleExplanation: string;
}

export const OFFICIAL_ATTACK_SEQUENCE_STEPS = [
  { num: 1, short: 'Prep FREE' },
  { num: 2, short: 'Shape Change' },
  { num: 3, short: 'Tirar 2d6' },
  { num: 4, short: 'Prob 2d6' },
  { num: 5, short: 'Evasión / MM' },
  { num: 6, short: 'Blades / Daño' },
  { num: 7, short: 'Impervious / Aplicar' },
  { num: 8, short: 'Post-Resolución' },
] as const;

/**
 * Pure official HeroClix 2026 Attack Sequence state machine (Comprehensive Rules §13 & PAC 2026).
 * Determines the EXACT legal step that must be resolved next, who acts (Atacante vs Defensor),
 * and automatically skips any step that does not apply to the current attack.
 */
export function resolveAttackResolutionStep(params: {
  applied: boolean;
  hit: boolean;
  evaded: boolean | null;
  probWindowClosed: boolean;
  /** Legacy combined flag kept for compatibility when attackerHasProb/defenderHasProb are not passed */
  hasAnyProbAvailable?: boolean;
  /** True when the ATTACKING player has >= 1 unused Probability Control figure this turn */
  attackerHasProb?: boolean;
  /** True when the DEFENDING player has >= 1 unused Probability Control figure this turn */
  defenderHasProb?: boolean;
  /** True when the attacker has SAFEGUARD: Opposing Probability Control (e.g. Poseidon mot056) */
  attackerProtectedFromOpposingProb?: boolean;
  /** True when user explicitly opened Step 4 for a custom/card Prob effect */
  manualProbOpen?: boolean;
  hasSuperSenses: boolean;
  hasMastermind: boolean;
  mastermindResolved: boolean;
  hasLivingMastermindAlly: boolean;
  canRollBladesNow: boolean;
  bladesResolved: boolean;
  damageType: 'normal' | 'penetrating' | 'unavoidable';
  recipientHasImpervious: boolean;
  imperviousSaved: boolean | null;
  attackerName: string;
  defenderName: string;
  recipientName: string;
  attackerPlayerName: string;
  defenderPlayerName: string;
}): CombatSequenceStepInfo {
  const {
    applied,
    hit,
    evaded,
    probWindowClosed,
    hasAnyProbAvailable,
    attackerHasProb,
    defenderHasProb,
    attackerProtectedFromOpposingProb = false,
    manualProbOpen = false,
    hasSuperSenses,
    hasMastermind,
    mastermindResolved,
    hasLivingMastermindAlly,
    canRollBladesNow,
    bladesResolved,
    damageType,
    recipientHasImpervious,
    imperviousSaved,
    attackerName,
    defenderName,
    recipientName,
    attackerPlayerName,
    defenderPlayerName,
  } = params;

  if (applied || evaded === true) {
    return {
      stepId: 'post_resolution',
      stepNumber: 8,
      actorSide: 'system',
      actorLabel: '📌 POST-RESOLUCIÓN',
      title: evaded ? 'Ataque evadido — Fin de la secuencia' : 'Post-resolución (Mystics, Knockback y efectos tras el daño)',
      ruleExplanation: evaded
        ? 'PAC 2026: Al evadir el ataque no se calcula daño, no se tira Blades ni Impervious y NO se dispara Mystics.'
        : 'Reglamento 2026: Tras aplicar el daño se resuelven Steal Energy, Mystics (1 daño penetrante al atacante solo si el receptor con Mystics recibió ≥ 1 daño) y colisiones de Knockback.',
    };
  }

  // Step 4: Probability Control window on the 2d6 attack roll (Official HeroClix §21.3b Multiple Rerolls & PAC 2026!):
  // - If the attack HIT: ONLY the DEFENDING player wants to force a reroll (unless attacker has SAFEGUARD: Opposing Prob).
  // - If the attack MISSED: ONLY the ATTACKING player wants to reroll their own missed roll.
  // - If a reroll flips HIT <-> MISS, the window automatically switches to the OTHER player if they have unused Prob!
  const usingSplitProb = attackerHasProb !== undefined || defenderHasProb !== undefined;
  const defenderCanProbHit = hit && Boolean(defenderHasProb) && !attackerProtectedFromOpposingProb;
  const attackerCanProbMiss = !hit && Boolean(attackerHasProb);
  const probWindowApplies = usingSplitProb
    ? defenderCanProbHit || attackerCanProbMiss || manualProbOpen
    : Boolean(hasAnyProbAvailable || manualProbOpen);

  if (!probWindowClosed && probWindowApplies) {
    if (hit && !manualProbOpen) {
      return {
        stepId: 'prob_window',
        stepNumber: 4,
        actorSide: 'defender',
        actorLabel: `🟠 DECIDE ${defenderPlayerName} (Defensor)`,
        title: `¿${defenderPlayerName} usa Probability Control para forzar re-tirada del IMPACTO de ${attackerName}?`,
        ruleExplanation:
          `PAC 2026 (§21.3b): ${attackerName} (${attackerPlayerName}) IMPACTÓ. Ahora ${defenderPlayerName} (Defensor) puede usar Probability Control (Rango mín. 4 y LOF, 1 vez por turno por figura) para OBLIGAR a ${attackerName} a re-tirar los 2d6 e intentar que falle. Si logra hacerlo fallar y ${attackerPlayerName} tiene Prob disponible, podrá re-tirar de nuevo.`,
      };
    }
    if (!hit && !manualProbOpen) {
      return {
        stepId: 'prob_window',
        stepNumber: 4,
        actorSide: 'attacker',
        actorLabel: `🟢 DECIDE ${attackerPlayerName} (Atacante)`,
        title: `¿${attackerPlayerName} usa Probability Control para re-tirar el FALLO de ${attackerName}?`,
        ruleExplanation:
          `PAC 2026 (§21.3b): ${attackerName} (${attackerPlayerName}) FALLÓ. ${attackerPlayerName} puede usar su Probability Control (Rango mín. 4 y LOF, 1 vez por turno por figura) para RE-TIRAR su propio 2d6 e intentar impactar. Si tras re-tirar impacta, ${defenderPlayerName} tendrá su ventana de Prob si cuenta con una figura disponible.`,
      };
    }
    return {
      stepId: 'prob_window',
      stepNumber: 4,
      actorSide: 'both',
      actorLabel: `⚖️ PROBABILITY CONTROL (${attackerPlayerName} / ${defenderPlayerName})`,
      title: 'Ventana de Probability Control (efecto especial / carta)',
      ruleExplanation:
        'PAC 2026: Probability Control (Rango mín. 4 y LOF) re-tira únicamente tiradas de ataque 2d6 o Break Away. Elegí quién fuerza la re-tirada o confirmá la tirada actual.',
    };
  }

  // If missed after Prob window -> confirm miss (or Critical Miss 1 unavoidable damage)
  if (!hit) {
    return {
      stepId: 'apply_damage',
      stepNumber: 7,
      actorSide: 'attacker',
      actorLabel: `🟢 CONFIRMAR (${attackerPlayerName})`,
      title: 'Confirmar fallo del ataque',
      ruleExplanation:
        'El ataque no igualó ni superó la Defensa rival (o fue Critical Miss doble 1). Confirmá para cerrar el ataque.',
    };
  }

  // Step 5a: "Would be hit" — Super Senses (BEFORE Mastermind, Blades, and Damage!)
  if (hasSuperSenses && evaded === null) {
    return {
      stepId: 'super_senses',
      stepNumber: 5,
      actorSide: 'defender',
      actorLabel: `🟠 DECIDE ${defenderPlayerName} (Defensor)`,
      title: `Super Senses de ${defenderName} ("Al ser impactado")`,
      ruleExplanation:
        'PAC 2026 ("Would be hit"): Super Senses se tira ANTES de Mastermind, ANTES de Blades/Claws/Fangs y ANTES de calcular daño. Si evade, cancela todo el ataque.',
    };
  }

  // Step 5b: "Would be hit" — Mastermind (BEFORE Blades and Damage; redirected ally CANNOT use Shape Change or Super Senses!)
  if (hasMastermind && !mastermindResolved && hasLivingMastermindAlly) {
    return {
      stepId: 'mastermind',
      stepNumber: 5,
      actorSide: 'defender',
      actorLabel: `🟠 DECIDE ${defenderPlayerName} (Defensor)`,
      title: `Mastermind de ${defenderName} (¿redirigir el impacto?)`,
      ruleExplanation:
        'PAC 2026 ("Would be hit"): Podés transferir este impacto a un aliado adyacente de menor o igual puntaje ANTES de calcular el daño. El aliado que recibe el golpe NO puede tirar Shape Change ni Super Senses, pero SÍ usa sus reductores (ej. Impervious).',
    };
  }

  // Step 6: Calculate Damage — Blades/Claws/Fangs (AFTER hit is confirmed & not evaded, BEFORE damage reducers!)
  if (canRollBladesNow && !bladesResolved) {
    return {
      stepId: 'blades',
      stepNumber: 6,
      actorSide: 'attacker',
      actorLabel: `🟢 DECIDE ${attackerPlayerName} (Atacante)`,
      title: `Blades/Claws/Fangs de ${attackerName} (Calcular daño)`,
      ruleExplanation:
        'PAC 2026 (Calcular daño): Blades/Claws/Fangs se decide DESPUÉS de impactar y superar Super Senses (NO antes de tirar 2d6). Elegí si tirás 1d6 para reemplazar el daño normal o si conservás tu daño normal.',
    };
  }

  // Step 7a: Damage Sequence — Impervious on the FINAL damage recipient!
  if (damageType === 'normal' && recipientHasImpervious && imperviousSaved === null) {
    return {
      stepId: 'impervious',
      stepNumber: 7,
      actorSide: 'defender',
      actorLabel: `🟠 DECIDE ${defenderPlayerName} (Defensor)`,
      title: `Impervious de ${recipientName} (Secuencia de daño)`,
      ruleExplanation:
        'PAC 2026 (Secuencia de daño): Al estar por recibir daño normal, el receptor final tira 1d6. Con 5–6 reduce el daño a 0 (o mínimo 1 si el atacante tiene Precision Strike); con 1–4 reduce el daño en -2.',
    };
  }

  // Step 7b: Final Damage Application
  return {
    stepId: 'apply_damage',
    stepNumber: 7,
    actorSide: 'attacker',
    actorLabel: `⚡ APLICAR DAÑO (${attackerPlayerName} → ${recipientName})`,
    title: `Aplicar daño final a ${recipientName}`,
    ruleExplanation:
      'Todos los pasos previos de la secuencia oficial 2026 están resueltos. Aplicá el daño final (respetando reductores, Precision Strike y STOP clicks).',
  };
}
