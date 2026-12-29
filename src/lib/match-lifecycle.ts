import {
  applyClearingPhase,
  expireEffectsForPlayerTurn,
} from '@/lib/match-rules';
import { expireTerrainMarkersForPlayerTurn } from '@/lib/combat-analytics';
import { detectSpecialMechanics } from '@/lib/special-mechanics';
import {
  EquippedItem,
  MapObject,
  MatchPlayerState,
  MatchStatModifiers,
  MatchUnitState,
  SpecialCounter,
  TeamEquipment,
  TeamMember,
  TerrainMarker,
  Unit,
} from '@/types/heroclix';

const EMPTY_MODIFIERS: MatchStatModifiers = { speed: 0, attack: 0, defense: 0, damage: 0 };

let seqCounter = 0;
function shortUniqueId(prefix: string): string {
  seqCounter = (seqCounter + 1) % 100000;
  return `${prefix}-${Date.now().toString(36)}-${seqCounter.toString(36)}-${Math.random()
    .toString(36)
    .slice(2, 6)}`;
}

function cloneEquipmentPayload<
  T extends Pick<
    EquippedItem,
    | 'modifiers'
    | 'grantedPowers'
    | 'modes'
    | 'actionEffect'
    | 'cardDeck'
    | 'swapEquipmentOptions'
    | 'constructPool'
    | 'generatedConstructIds'
    | 'powerBoostNotes'
  >
>(src: T) {
  return {
    modifiers: src.modifiers ? { ...src.modifiers } : undefined,
    grantedPowers: src.grantedPowers ? [...src.grantedPowers] : undefined,
    modes: src.modes
      ? src.modes.map((m) => ({
          ...m,
          grantedPowers: [...m.grantedPowers],
          modifiers: m.modifiers ? { ...m.modifiers } : undefined,
        }))
      : undefined,
    actionEffect: src.actionEffect ? { ...src.actionEffect } : undefined,
    cardDeck: src.cardDeck
      ? {
          ...src.cardDeck,
          pool: src.cardDeck.pool.map((c) => ({ ...c })),
          selected: src.cardDeck.selected.map((c) => ({ ...c })),
        }
      : undefined,
    swapEquipmentOptions: src.swapEquipmentOptions?.map((o) => ({ ...o })),
    constructPool: src.constructPool?.map((c) => ({ ...c })),
    generatedConstructIds: src.generatedConstructIds ? [...src.generatedConstructIds] : [],
    powerBoostNotes: src.powerBoostNotes ? [...src.powerBoostNotes] : undefined,
  };
}

/**
 * Converts an equipped item back into a map/reserve TeamEquipment entry with a clean,
 * bounded unique ID (never recursively nesting previous IDs!) and deep-cloned state.
 */
export function equippedToReserve(item: EquippedItem, prefix = 'drop'): TeamEquipment {
  const cloned = cloneEquipmentPayload(item);
  return {
    id: shortUniqueId(prefix),
    unitId: item.unitId,
    unitCode: item.unitCode,
    name: item.name,
    points: item.points ?? 0,
    freeCost: true,
    effect: item.effect,
    imageUrl: item.imageUrl,
    minRange: item.minRange,
    giantReach: item.giantReach,
    activeModeId: item.activeModeId,
    hasWheelRoll: item.hasWheelRoll,
    wheelType: item.wheelType,
    beginningTrigger: item.beginningTrigger,
    onHitEffect: item.onHitEffect,
    healsOnClear: item.healsOnClear,
    allowMultipleEquip: item.allowMultipleEquip,
    sidelineEquipMinRoll: item.sidelineEquipMinRoll,
    swapEquipmentTiming: item.swapEquipmentTiming,
    constructFreeWithKeyword: item.constructFreeWithKeyword,
    ...cloned,
  };
}

/**
 * Converts a map/reserve TeamEquipment entry into an active EquippedItem with a clean,
 * bounded unique ID and deep-cloned state (preserving activeModeId, One-Shot faceUp, Trick Arrows, Constructs!).
 */
export function reserveToEquipped(eq: TeamEquipment): EquippedItem {
  const cloned = cloneEquipmentPayload(eq);
  return {
    id: shortUniqueId('eq'),
    unitId: eq.unitId,
    unitCode: eq.unitCode,
    name: eq.name,
    effect: eq.effect,
    points: eq.freeCost ? 0 : eq.points,
    freeCost: eq.freeCost,
    imageUrl: eq.imageUrl,
    minRange: eq.minRange,
    giantReach: eq.giantReach,
    activeModeId: eq.activeModeId ?? eq.modes?.[0]?.id,
    hasWheelRoll: eq.hasWheelRoll,
    wheelType: eq.wheelType,
    beginningTrigger: eq.beginningTrigger,
    onHitEffect: eq.onHitEffect,
    healsOnClear: eq.healsOnClear,
    allowMultipleEquip: eq.allowMultipleEquip,
    sidelineEquipMinRoll: eq.sidelineEquipMinRoll,
    swapEquipmentTiming: eq.swapEquipmentTiming,
    constructFreeWithKeyword: eq.constructFreeWithKeyword,
    ...cloned,
  };
}

export interface SidelineSwapInput {
  ownerId: 'p1' | 'p2';
  outgoingInstanceId: string;
  incoming: {
    unitId: string;
    name: string;
    unitCode?: string;
    imageUrl?: string;
    points: number;
    startingClick: number;
    sidelineInstanceId?: string;
  };
  incomingFullUnit: Unit;
  outgoingCatalog?: Unit | null;
}

export interface SidelineSwapResult {
  applied: boolean;
  p1: MatchPlayerState;
  p2: MatchPlayerState;
  mapObjects: MapObject[];
  targetClick: number;
  outgoingName: string;
  outgoingCode: string;
  preservedTokens: 0 | 1 | 2;
  droppedEquipmentNames: string[];
  droppedHeldObjectName: string | null;
}

/**
 * Pure, atomic, idempotent Sideline Swap (HeroClix Rules 21.12 & 25.2d):
 * - Reads LIVE outgoing unit state directly from p1/p2 (eliminates stale React closures!).
 * - Refuses duplicate swaps if the unit is already replaced with incoming.unitId.
 * - Drops all equipped items onto the owner's map/reserve (preserving modes, One-Shots, decks)
 *   and drops any held map object back onto `on_map`.
 * - Preserves actionTokens, actedThisTurn, leftStartingArea, points, and startingClick.
 */
export function applySidelineSwapToPlayers(
  p1: MatchPlayerState,
  p2: MatchPlayerState,
  mapObjects: MapObject[],
  input: SidelineSwapInput
): SidelineSwapResult {
  const targetPlayer = input.ownerId === 'p1' ? p1 : p2;
  const liveOutgoing = targetPlayer.units.find(
    (u) => u.instanceId === input.outgoingInstanceId
  );

  if (!liveOutgoing || liveOutgoing.isKO || liveOutgoing.unitId === input.incoming.unitId) {
    return {
      applied: false,
      p1,
      p2,
      mapObjects,
      targetClick: liveOutgoing?.currentClick ?? 1,
      outgoingName: liveOutgoing?.name ?? '',
      outgoingCode: liveOutgoing?.unitCode ?? '',
      preservedTokens: liveOutgoing?.actionTokens ?? 0,
      droppedEquipmentNames: [],
      droppedHeldObjectName: null,
    };
  }

  const dial = input.incomingFullUnit.dial;
  const targetClick =
    dial.length > 0
      ? dial.some((d) => d.click === liveOutgoing.currentClick)
        ? liveOutgoing.currentClick
        : dial[dial.length - 1].click
      : liveOutgoing.currentClick;

  const droppedEq = liveOutgoing.equippedItems ?? [];
  const returnedReserve: TeamEquipment[] = droppedEq.map((item) =>
    equippedToReserve(item, 'swap')
  );
  const droppedHeldObj = liveOutgoing.heldObject ?? null;

  const outgoingAsSideline: TeamMember = {
    instanceId: shortUniqueId('sl'),
    unitId: liveOutgoing.unitId,
    unitCode: liveOutgoing.unitCode || input.outgoingCatalog?.unit_code || liveOutgoing.unitId,
    name: liveOutgoing.name,
    expansionCode: input.outgoingCatalog?.expansion_code || '',
    imageUrl: liveOutgoing.imageUrl || input.outgoingCatalog?.image_url || '',
    selectedPoints: liveOutgoing.points,
    startingClick: liveOutgoing.startingClick,
    keywords: input.outgoingCatalog?.keywords ?? [],
    teamAbilities: input.outgoingCatalog?.team_abilities ?? [],
  };

  const applyPlayer = (pl: MatchPlayerState): MatchPlayerState => {
    if (pl.id !== input.ownerId) return pl;
    const nextUnits = pl.units.map((u) =>
      u.instanceId === liveOutgoing.instanceId
        ? {
            ...u,
            unitId: input.incoming.unitId,
            unitCode: input.incoming.unitCode || input.incomingFullUnit.unit_code,
            imageUrl: input.incoming.imageUrl || input.incomingFullUnit.image_url,
            name: input.incoming.name,
            currentClick: targetClick,
            equippedItems: [],
            heldObject: null,
            modifiers: { ...EMPTY_MODIFIERS },
            outwittedSlots: [],
            timedEffects: [],
            usedFreePowersThisTurn: ['sideline_swap'],
          }
        : u
    );

    const filteredSideline = (pl.sideline ?? []).filter(
      (s) =>
        s.instanceId !== input.incoming.sidelineInstanceId &&
        s.unitId !== input.incoming.unitId
    );
    const alreadyHasOutgoing = filteredSideline.some(
      (s) => s.unitId === liveOutgoing.unitId
    );

    return {
      ...pl,
      units: nextUnits,
      teamEquipment:
        returnedReserve.length > 0
          ? [...(pl.teamEquipment ?? []), ...returnedReserve]
          : pl.teamEquipment,
      sideline: alreadyHasOutgoing
        ? filteredSideline
        : [outgoingAsSideline, ...filteredSideline],
    };
  };

  const nextObjs = droppedHeldObj
    ? mapObjects.map((o) =>
        o.id === droppedHeldObj.id
          ? { ...o, status: 'on_map' as const, heldByInstanceId: undefined }
          : o
      )
    : mapObjects;

  return {
    applied: true,
    p1: applyPlayer(p1),
    p2: applyPlayer(p2),
    mapObjects: nextObjs,
    targetClick,
    outgoingName: liveOutgoing.name,
    outgoingCode: liveOutgoing.unitCode ?? liveOutgoing.unitId,
    preservedTokens: liveOutgoing.actionTokens,
    droppedEquipmentNames: droppedEq.map((i) => i.name),
    droppedHeldObjectName: droppedHeldObj?.name ?? null,
  };
}

export interface EquipFromReserveResult {
  applied: boolean;
  p1: MatchPlayerState;
  p2: MatchPlayerState;
  equippedItem: EquippedItem | null;
  nextTokens: 0 | 1 | 2;
  unitName: string;
}

/**
 * Pure, atomic, idempotent Equip from Map/Team Reserve (Rule 25.2a):
 * - Verifies live reserve still contains `equipId` (prevents double-equip duplication on rapid clicks!).
 * - Reads live `u.actionTokens` directly from state (never stale closures!).
 */
export function applyEquipFromReserveToPlayers(
  p1: MatchPlayerState,
  p2: MatchPlayerState,
  targetInstanceId: string,
  equipId: string,
  costMode: 'power' | 'free'
): EquipFromReserveResult {
  const liveEq =
    (p1.teamEquipment ?? []).find((x) => x.id === equipId) ??
    (p2.teamEquipment ?? []).find((x) => x.id === equipId);
  const liveUnit =
    p1.units.find((u) => u.instanceId === targetInstanceId) ??
    p2.units.find((u) => u.instanceId === targetInstanceId);

  if (!liveEq || !liveUnit || liveUnit.isKO) {
    return {
      applied: false,
      p1,
      p2,
      equippedItem: null,
      nextTokens: liveUnit?.actionTokens ?? 0,
      unitName: liveUnit?.name ?? '',
    };
  }

  const isPower = costMode === 'power';
  const nextTokens = isPower
    ? (Math.min(2, liveUnit.actionTokens + 1) as 0 | 1 | 2)
    : liveUnit.actionTokens;
  const newItem = reserveToEquipped(liveEq);

  const apply = (pl: MatchPlayerState): MatchPlayerState => ({
    ...pl,
    teamEquipment: (pl.teamEquipment ?? []).filter((x) => x.id !== equipId),
    units: pl.units.map((u) =>
      u.instanceId === targetInstanceId
        ? {
            ...u,
            actionTokens: nextTokens,
            actedThisTurn: isPower ? true : u.actedThisTurn,
            colossalStaminaActive: isPower ? false : u.colossalStaminaActive,
            equippedItems: [...(u.equippedItems ?? []), newItem],
          }
        : u
    ),
  });

  return {
    applied: true,
    p1: apply(p1),
    p2: apply(p2),
    equippedItem: newItem,
    nextTokens,
    unitName: liveUnit.name,
  };
}

/**
 * Pure, atomic End-of-Turn Clearing + Per-Turn Reset + Timed Effect & Terrain Marker Expiration.
 * Always computes clearing from LIVE `c1`/`c2` (never stale render-time arrays!).
 */
export function applyEndTurnTransitionToPlayers(
  p1: MatchPlayerState,
  p2: MatchPlayerState,
  terrainMarkers: TerrainMarker[],
  endingPlayerId: 'p1' | 'p2'
): {
  p1: MatchPlayerState;
  p2: MatchPlayerState;
  terrainMarkers: TerrainMarker[];
  nextActivePlayerId: 'p1' | 'p2';
  clearedCount: number;
  clearedNames: string[];
  healedOnClear: Array<{ name: string; healedClicks: number; nextClick: number }>;
  expiredEffectsCount: number;
  expiredMarkers: TerrainMarker[];
} {
  const nextActivePlayerId: 'p1' | 'p2' = endingPlayerId === 'p1' ? 'p2' : 'p1';
  const resetTurnUses = (list: MatchUnitState[]) =>
    list.map((u) => ({
      ...u,
      usedFreePowersThisTurn: [],
    }));

  const clearResult = applyClearingPhase(
    endingPlayerId === 'p1' ? p1.units : p2.units
  );

  const afterClearP1 =
    endingPlayerId === 'p1' ? clearResult.units : resetTurnUses(p1.units);
  const afterClearP2 =
    endingPlayerId === 'p2' ? clearResult.units : resetTurnUses(p2.units);

  const exp1 = expireEffectsForPlayerTurn(afterClearP1, nextActivePlayerId);
  const exp2 = expireEffectsForPlayerTurn(afterClearP2, nextActivePlayerId);
  const expTerrain = expireTerrainMarkersForPlayerTurn(
    terrainMarkers,
    nextActivePlayerId
  );

  return {
    p1: { ...p1, units: exp1.units },
    p2: { ...p2, units: exp2.units },
    terrainMarkers: expTerrain.remaining,
    nextActivePlayerId,
    clearedCount: clearResult.clearedCount,
    clearedNames: clearResult.clearedNames,
    healedOnClear: clearResult.healedOnClear,
    expiredEffectsCount: exp1.expiredCount + exp2.expiredCount,
    expiredMarkers: expTerrain.expired,
  };
}

export interface PostKoCounterGrant {
  instanceId: string;
  unitName: string;
  counterName: string;
  passiveStatBonus?: Partial<MatchStatModifiers>;
  scalesWithCount?: boolean;
  spendablePlusAll?: boolean;
  preventsFirstKO?: boolean;
}

/**
 * Pure, live-state Post-KO Passive Token & Counter Trigger Engine:
 * - Resolves fallen unit/bystander keywords from catalog + MatchUnitState.keywords + generator fallback!
 * - Evaluates BOTH surviving allies' KO triggers (keyword / bystander / name) AND the fallen bystander's OWN KO trigger!
 * - Preserves & attaches passiveStatBonus / scalesWithCount / spendablePlusAll / preventsFirstKO on granted counters!
 */
export function applyPostKoCountersToPlayers(
  p1: MatchPlayerState,
  p2: MatchPlayerState,
  fallenInstanceId: string,
  unitMap: Map<string, Unit>
): {
  p1: MatchPlayerState;
  p2: MatchPlayerState;
  grants: PostKoCounterGrant[];
} {
  const ownerId: 'p1' | 'p2' | null = p1.units.some((u) => u.instanceId === fallenInstanceId)
    ? 'p1'
    : p2.units.some((u) => u.instanceId === fallenInstanceId)
    ? 'p2'
    : null;
  if (!ownerId) return { p1, p2, grants: [] };

  const owner = ownerId === 'p1' ? p1 : p2;
  const fallenUnit = owner.units.find((u) => u.instanceId === fallenInstanceId);
  if (!fallenUnit) return { p1, p2, grants: [] };

  const fallenCat = unitMap.get(fallenUnit.unitId) ?? null;
  const survivors = owner.units.filter(
    (u) => !u.isKO && u.instanceId !== fallenUnit.instanceId
  );
  if (survivors.length === 0) return { p1, p2, grants: [] };

  // Build complete fallen keyword set: catalog + stored MatchUnitState.keywords + generator's keywords fallback!
  const kwSet = new Set<string>();
  for (const k of fallenCat?.keywords ?? []) kwSet.add(k.toLowerCase());
  for (const k of fallenUnit.keywords ?? []) kwSet.add(k.toLowerCase());
  if (fallenUnit.generatedBy) {
    const genNameLower = fallenUnit.generatedBy.toLowerCase();
    const generatorUnit = owner.units.find(
      (u) =>
        u.name.toLowerCase() === genNameLower ||
        genNameLower.startsWith(u.name.toLowerCase())
    );
    if (generatorUnit) {
      for (const k of unitMap.get(generatorUnit.unitId)?.keywords ?? []) {
        kwSet.add(k.toLowerCase());
      }
      for (const k of generatorUnit.keywords ?? []) {
        kwSet.add(k.toLowerCase());
      }
    }
  }

  const isFallenBystander = Boolean(
    fallenUnit.isBystander || fallenUnit.isGenerated || fallenCat?.unit_type === 'bystander'
  );
  const fallenNameLower = fallenUnit.name.toLowerCase();
  const grants: PostKoCounterGrant[] = [];

  // 1. Check surviving allies' own KO counter triggers (e.g., Sgt. Rock / Easy Company Soldier / Bystander-KO trackers!)
  for (const ally of survivors) {
    const allyCat = unitMap.get(ally.unitId);
    if (!allyCat) continue;
    const triggers = detectSpecialMechanics(allyCat).koCounterTriggers;
    for (const trig of triggers) {
      if (trig.grantsToAlliesOnSelfKO) continue;
      const matchesKeyword =
        !trig.triggerKeyword || kwSet.has(trig.triggerKeyword.toLowerCase());
      const matchesBystander =
        !trig.appliesToBystanders || isFallenBystander || Boolean(trig.triggerKeyword && kwSet.has(trig.triggerKeyword.toLowerCase()));
      const matchesName =
        !trig.triggerName || fallenNameLower.includes(trig.triggerName.toLowerCase());

      if (matchesKeyword && matchesBystander && matchesName) {
        grants.push({
          instanceId: ally.instanceId,
          unitName: ally.name,
          counterName: trig.counterName,
          passiveStatBonus: trig.passiveStatBonus,
          scalesWithCount: trig.scalesWithCount,
          spendablePlusAll: trig.spendForAllStatsPlusOne,
          preventsFirstKO: trig.preventsFirstKO,
        });
      }
    }
  }

  // 2. Check the FALLEN unit/bystander's OWN KO trigger that buffs surviving allies!
  if (fallenCat) {
    const selfKoTriggers = detectSpecialMechanics(fallenCat).koCounterTriggers.filter(
      (t) => t.grantsToAlliesOnSelfKO
    );
    for (const trig of selfKoTriggers) {
      for (const ally of survivors) {
        const allyCat = unitMap.get(ally.unitId);
        const allyKws = new Set<string>([
          ...(allyCat?.keywords ?? []).map((k) => k.toLowerCase()),
          ...(ally.keywords ?? []).map((k) => k.toLowerCase()),
        ]);
        if (trig.triggerKeyword && !allyKws.has(trig.triggerKeyword.toLowerCase())) {
          continue;
        }
        grants.push({
          instanceId: ally.instanceId,
          unitName: ally.name,
          counterName: trig.counterName,
          passiveStatBonus: trig.passiveStatBonus,
          scalesWithCount: trig.scalesWithCount,
          spendablePlusAll: trig.spendForAllStatsPlusOne,
          preventsFirstKO: trig.preventsFirstKO,
        });
      }
    }
  }

  if (grants.length === 0) {
    return { p1, p2, grants: [] };
  }

  const applyCounter = (u: MatchUnitState): MatchUnitState => {
    const matches = grants.filter((g) => g.instanceId === u.instanceId);
    if (matches.length === 0) return u;
    const nextCounters: SpecialCounter[] = [...(u.counters ?? [])];
    for (const m of matches) {
      const idx = nextCounters.findIndex(
        (c) => c.name.toLowerCase() === m.counterName.toLowerCase()
      );
      if (idx >= 0) {
        nextCounters[idx] = {
          ...nextCounters[idx],
          count: nextCounters[idx].count + 1,
          passiveStatBonus: nextCounters[idx].passiveStatBonus ?? m.passiveStatBonus,
          scalesWithCount: nextCounters[idx].scalesWithCount ?? m.scalesWithCount,
          spendablePlusAll: nextCounters[idx].spendablePlusAll ?? m.spendablePlusAll,
          preventsFirstKO: nextCounters[idx].preventsFirstKO ?? m.preventsFirstKO,
        };
      } else {
        nextCounters.push({
          name: m.counterName,
          count: 1,
          passiveStatBonus: m.passiveStatBonus,
          scalesWithCount: m.scalesWithCount,
          spendablePlusAll: m.spendablePlusAll,
          preventsFirstKO: m.preventsFirstKO,
        });
      }
    }
    return { ...u, counters: nextCounters };
  };

  return {
    p1: ownerId === 'p1' ? { ...p1, units: p1.units.map(applyCounter) } : p1,
    p2: ownerId === 'p2' ? { ...p2, units: p2.units.map(applyCounter) } : p2,
    grants,
  };
}
