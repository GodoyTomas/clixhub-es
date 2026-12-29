'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import {
  AlertTriangle,
  Backpack,
  Ban,
  BookOpen,
  Bot,
  CheckCircle2,
  Coins,
  Compass,
  Crown,
  Dices,
  Flag,
  Flame,
  Heart,
  History,
  Loader2,
  Lock,
  MapPin,
  Package,
  RefreshCw,
  RotateCcw,
  ScrollText,
  Shield,
  SkipForward,
  Skull,
  Sliders,
  Sparkles,
  Star,
  Sun,
  Target,
  Trophy,
  UserPlus,
  Volume2,
  VolumeX,
  X,
  Zap,
} from 'lucide-react';
import { PAC_BY_ID, PAC_POWERS, POWER_COLOR_STYLES, SLOT_LABELS_ES } from '@/data/pac-powers';
import { useApp } from '@/context/AppContext';
import {
  clientFetchUnitDetail,
  clientFetchUnitsByExpansion,
  clientSearchEquipment,
  clientSearchGlobalUnits,
} from '@/lib/catalog-client';
import {
  getActiveEquipmentBonuses,
  parseEquipmentFromCustomText,
  parseEquipmentFromUnit,
} from '@/lib/equipment-effects';
import {
  canUnitPickUpMapObject,
  createDefaultMatchMapObjects,
  getMapObjectKindBadge,
  MAP_OBJECT_PRESETS,
  MapObjectPreset,
  shouldAutoDropHeldObjectOnClick,
  unitHasSuperStrength,
} from '@/lib/map-objects';
import {
  detectSpecialMechanics,
  GeneratorMechanic,
  KoInheritanceMechanic,
  SidelineSwapMechanic,
} from '@/lib/special-mechanics';
import { getSizeCombatNote, getUnitSizeProfile } from '@/lib/size-rules';
import { getReadableSpanishText } from '@/lib/translator';
import {
  applyClearingPhase,
  applyDamageWithStopRule,
  calculateDamageAfterReducers,
  calculateDefenderEffectiveDefense,
  ContextualUnitAction,
  describeClickPowersSummary,
  expireEffectsForPlayerTurn,
  flipCoin,
  getActivePowerIds,
  getAvailableUnitActions,
  getEffectiveCombatStats,
  getMaxClickNumber,
  getPreviousValidClick,
  isUnitFirstTurnImmune,
  rollDie,
} from '@/lib/match-rules';
import {
  EquippedItem,
  InheritedAbility,
  MapObject,
  MatchLogEntry,
  MatchPhase,
  MatchPlayerState,
  MatchStatModifiers,
  MatchUnitState,
  PowerSlot,
  TeamEquipment,
  TeamMember,
  Unit,
} from '@/types/heroclix';
import { InteractiveDial } from './InteractiveDial';
import { DiceRoller, HeroClixDieFace } from './DiceRoller';
import { MatchSetupMenu } from './MatchSetupMenu';
import { AiJudgeChat } from './AiJudgeChat';
import { MatchTimer } from './MatchTimer';
import { FigureThumbnail } from './FigureThumbnail';

interface MatchCompanionProps {
  units: Unit[];
}

const SLOTS: PowerSlot[] = ['speed', 'attack', 'defense', 'damage'];
const EMPTY_MODIFIERS: MatchStatModifiers = { speed: 0, attack: 0, defense: 0, damage: 0 };

const EQUIPMENT_PRESETS: Array<{
  name: string;
  effect: string;
  modifiers?: Partial<MatchStatModifiers>;
}> = [
  { name: 'Objeto Ligero', effect: '+1 daño cuerpo a cuerpo / arrojadizo', modifiers: { damage: 1 } },
  { name: 'Objeto Pesado', effect: '+2 daño (requiere Super Strength para levantar)', modifiers: { damage: 2 } },
  { name: 'Escudo / Armadura', effect: '+1 Defensa por equipamiento del mapa', modifiers: { defense: 1 } },
  { name: 'Arma de Energía', effect: '+1 Ataque por equipamiento del mapa', modifiers: { attack: 1 } },
  { name: 'Propulsor / Botas', effect: '+1 Velocidad por equipamiento del mapa', modifiers: { speed: 1 } },
  { name: 'Reliquia del Mapa', effect: 'Habilidad especial de objeto equipado', modifiers: {} },
];

function combineUnitModifiers(mu: MatchUnitState): MatchStatModifiers {
  const base = mu.modifiers ?? EMPTY_MODIFIERS;
  const eqMods = getActiveEquipmentBonuses(mu.equippedItems).modifiers;
  let speed = (base.speed ?? 0) + eqMods.speed;
  let attack = (base.attack ?? 0) + eqMods.attack;
  let defense = (base.defense ?? 0) + eqMods.defense;
  let damage = (base.damage ?? 0) + eqMods.damage;
  for (const inh of mu.inheritedAbilities ?? []) {
    speed += inh.statBonus?.speed ?? 0;
    attack += inh.statBonus?.attack ?? 0;
    defense += inh.statBonus?.defense ?? 0;
    damage += inh.statBonus?.damage ?? 0;
  }
  return { speed, attack, defense, damage };
}

function equippedToReserve(item: EquippedItem, prefix: string): TeamEquipment {
  return {
    id: `${prefix}-${Date.now()}-${item.id}`,
    unitId: item.unitId,
    unitCode: item.unitCode,
    name: item.name,
    points: item.points ?? 0,
    freeCost: true,
    effect: item.effect,
    imageUrl: item.imageUrl,
    modifiers: item.modifiers,
    grantedPowers: item.grantedPowers,
    minRange: item.minRange,
    giantReach: item.giantReach,
    modes: item.modes,
    activeModeId: item.activeModeId,
    hasWheelRoll: item.hasWheelRoll,
    wheelType: item.wheelType,
    beginningTrigger: item.beginningTrigger,
    actionEffect: item.actionEffect,
    onHitEffect: item.onHitEffect,
    healsOnClear: item.healsOnClear,
    allowMultipleEquip: item.allowMultipleEquip,
    sidelineEquipMinRoll: item.sidelineEquipMinRoll,
    cardDeck: item.cardDeck
      ? {
          ...item.cardDeck,
          pool: item.cardDeck.pool.map((c) => ({ ...c })),
          selected: item.cardDeck.selected.map((c) => ({ ...c })),
        }
      : undefined,
    swapEquipmentOptions: item.swapEquipmentOptions?.map((o) => ({ ...o })),
    swapEquipmentTiming: item.swapEquipmentTiming,
    constructPool: item.constructPool?.map((c) => ({ ...c })),
    generatedConstructIds: item.generatedConstructIds ? [...item.generatedConstructIds] : [],
    constructFreeWithKeyword: item.constructFreeWithKeyword,
    powerBoostNotes: item.powerBoostNotes ? [...item.powerBoostNotes] : undefined,
  };
}

function reserveToEquipped(eq: TeamEquipment): EquippedItem {
  return {
    id: `eq-res-${eq.id}-${Date.now()}`,
    unitId: eq.unitId,
    unitCode: eq.unitCode,
    name: eq.name,
    effect: eq.effect,
    points: eq.freeCost ? 0 : eq.points,
    freeCost: eq.freeCost,
    imageUrl: eq.imageUrl,
    modifiers: eq.modifiers,
    grantedPowers: eq.grantedPowers,
    minRange: eq.minRange,
    giantReach: eq.giantReach,
    modes: eq.modes,
    activeModeId: eq.activeModeId ?? eq.modes?.[0]?.id,
    hasWheelRoll: eq.hasWheelRoll,
    wheelType: eq.wheelType,
    beginningTrigger: eq.beginningTrigger,
    actionEffect: eq.actionEffect,
    onHitEffect: eq.onHitEffect,
    healsOnClear: eq.healsOnClear,
    allowMultipleEquip: eq.allowMultipleEquip,
    sidelineEquipMinRoll: eq.sidelineEquipMinRoll,
    cardDeck: eq.cardDeck
      ? {
          ...eq.cardDeck,
          pool: eq.cardDeck.pool.map((c) => ({ ...c })),
          selected: eq.cardDeck.selected.map((c) => ({ ...c })),
        }
      : undefined,
    swapEquipmentOptions: eq.swapEquipmentOptions?.map((o) => ({ ...o })),
    swapEquipmentTiming: eq.swapEquipmentTiming,
    constructPool: eq.constructPool?.map((c) => ({ ...c })),
    generatedConstructIds: eq.generatedConstructIds ? [...eq.generatedConstructIds] : [],
    constructFreeWithKeyword: eq.constructFreeWithKeyword,
    powerBoostNotes: eq.powerBoostNotes ? [...eq.powerBoostNotes] : undefined,
  };
}

function formatItemModifiers(mods?: Partial<MatchStatModifiers>): string {
  if (!mods) return '';
  const parts: string[] = [];
  if (mods.speed) parts.push(`${mods.speed > 0 ? '+' : ''}${mods.speed} VEL`);
  if (mods.attack) parts.push(`${mods.attack > 0 ? '+' : ''}${mods.attack} ATQ`);
  if (mods.defense) parts.push(`${mods.defense > 0 ? '+' : ''}${mods.defense} DEF`);
  if (mods.damage) parts.push(`${mods.damage > 0 ? '+' : ''}${mods.damage} DAÑ`);
  return parts.join(' · ');
}

function playAlertBeep(urgent = false) {
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = urgent ? 'square' : 'sine';
    osc.frequency.setValueAtTime(urgent ? 880 : 660, ctx.currentTime);
    gain.gain.setValueAtTime(0.15, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + (urgent ? 0.6 : 0.35));
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    const stopMs = urgent ? 680 : 420;
    osc.stop(ctx.currentTime + stopMs / 1000);
    setTimeout(() => {
      ctx.close().catch(() => {});
    }, stopMs + 100);
    if ('vibrate' in navigator) {
      navigator.vibrate(urgent ? [250, 100, 250, 100, 350] : [180, 80, 180]);
    }
  } catch {
    // ignore audio restrictions
  }
}

interface PendingAttackResolution {
  actionId: string;
  attackerId: string;
  attackerName: string;
  defenderId: string;
  defenderName: string;
  attackKind: 'close' | 'range';
  actionLabel: string;
  isPenetrating: boolean;
  damageType: 'normal' | 'penetrating' | 'unavoidable';
  manualDamageDelta: number;
  manualDamageNotes: string[];
  dice: [number, number];
  attackStat: number;
  totalAttack: number;
  defenderDefense: number;
  defenseBonuses: string[];
  hit: boolean;
  isCrit: boolean;
  isCritMiss: boolean;
  baseRawDamage: number;
  rawDamage: number;
  usedBlades: boolean;
  hasSuperSenses: boolean;
  hasShapeChange: boolean;
  hasImpervious: boolean;
  hasMastermind: boolean;
  mastermindTargetId: string | null;
  hasMystics: boolean;
  mysticsApplied: boolean;
  hasKnockback: boolean;
  knockbackCrashApplied: boolean;
  evaded: boolean | null;
  imperviousSaved: boolean | null;
  hasStealEnergy: boolean;
  applied: boolean;
}

export function MatchCompanion({ units }: MatchCompanionProps) {
  const {
    langMode,
    matchSession,
    updateMatchSession,
    clearMatchSession,
    customUnits,
    customPhotos,
    getLocalUnit,
    offlineUnitCache,
    cacheUnitOffline,
    showToast,
  } = useApp();

  const [soundEnabled, setSoundEnabled] = useState(true);
  const [wakeLockActive, setWakeLockActive] = useState(false);
  const wakeLockRef = useRef<{ release: () => Promise<void> } | null>(null);
  const sessionStartKeyRef = useRef<string | null>(null);

  const [selectedInstanceId, setSelectedInstanceId] = useState<string | null>(null);
  const [rosterTab, setRosterTab] = useState<'active' | 'opponent' | 'both'>('both');
  const [pacModalOpen, setPacModalOpen] = useState(false);
  const [aiModalOpen, setAiModalOpen] = useState(false);
  const [pacSearch, setPacSearch] = useState('');
  const [showDice, setShowDice] = useState(true);
  const [showModifiers, setShowModifiers] = useState(false);
  const [showMapPanel, setShowMapPanel] = useState(true);
  const [mapPanelTab, setMapPanelTab] = useState<'damage' | 'heal' | 'equip'>('damage');
  const [showBlockedActions, setShowBlockedActions] = useState(true);
  const [showLog, setShowLog] = useState(true);
  const [endMatchModalOpen, setEndMatchModalOpen] = useState(false);
  const autoEndedRef = useRef(false);

  // External / Map damage & custom equipment form states
  const [extDamageAmount, setExtDamageAmount] = useState<number>(1);
  const [extDamageType, setExtDamageType] = useState<'normal' | 'penetrating' | 'unavoidable'>('normal');
  const [extDamageReason, setExtDamageReason] = useState<string>('Terreno / Evento del mapa');
  const [customEquipName, setCustomEquipName] = useState<string>('');
  const [customEquipEffect, setCustomEquipEffect] = useState<string>('');
  const [customEquipSlot, setCustomEquipSlot] = useState<PowerSlot | 'none'>('damage');
  const [customEquipDelta, setCustomEquipDelta] = useState<number>(1);
  const [inMatchEqQuery, setInMatchEqQuery] = useState<string>('');
  const [inMatchEqResults, setInMatchEqResults] = useState<Unit[]>([]);
  const [inMatchEqLoading, setInMatchEqLoading] = useState<boolean>(false);
  const [equippingOfficialId, setEquippingOfficialId] = useState<string | null>(null);
  const [openDeckPickerId, setOpenDeckPickerId] = useState<string | null>(null);
  const [openConstructPickerId, setOpenConstructPickerId] = useState<string | null>(null);
  const [swappingEqId, setSwappingEqId] = useState<string | null>(null);
  const [spawningConstructId, setSpawningConstructId] = useState<string | null>(null);
  const [pickupPrompt, setPickupPrompt] = useState<{
    unitInstanceId: string;
    unitName: string;
    actionLabel: string;
  } | null>(null);

  // Special Mechanics UI states (Sideline Swap / Generators / KO Inheritance / Counters)
  const [swapModalState, setSwapModalState] = useState<{
    mu: MatchUnitState;
    ownerId: 'p1' | 'p2';
    mechanic: SidelineSwapMechanic;
  } | null>(null);
  const [swapExtraCandidates, setSwapExtraCandidates] = useState<Unit[]>([]);
  const [loadingSwapCandidates, setLoadingSwapCandidates] = useState(false);
  const [koInheritancePrompt, setKoInheritancePrompt] = useState<{
    fallenUnit: MatchUnitState;
    ownerId: 'p1' | 'p2';
    mechanic: KoInheritanceMechanic;
  } | null>(null);
  const [spawningGenId, setSpawningGenId] = useState<string | null>(null);
  const [customCounterName, setCustomCounterName] = useState('');
  const [customBystName, setCustomBystName] = useState('');
  const [customBystStats, setCustomBystStats] = useState({ speed: 6, attack: 10, defense: 17, damage: 2 });

  const [addUnitModalFor, setAddUnitModalFor] = useState<'p1' | 'p2' | null>(null);
  const [modalQuery, setModalQuery] = useState('');
  const [modalResults, setModalResults] = useState<Unit[]>([]);
  const [modalSearching, setModalSearching] = useState(false);

  // Action Flow UI states
  const [activeAction, setActiveAction] = useState<ContextualUnitAction | null>(null);
  const [selectedTargetId, setSelectedTargetId] = useState<string>('');
  const [perplexSlot, setPerplexSlot] = useState<PowerSlot>('attack');
  const [perplexDelta, setPerplexDelta] = useState<1 | -1>(1);
  const [outwitSlot, setOutwitSlot] = useState<PowerSlot>('defense');
  const [useBladesOpt, setUseBladesOpt] = useState<boolean>(false);
  const [pendingAttack, setPendingAttack] = useState<PendingAttackResolution | null>(null);
  const [leadershipSuccessUnitId, setLeadershipSuccessUnitId] = useState<string | null>(null);

  const [detailedUnits, setDetailedUnits] = useState<Record<string, Unit>>({});
  const attemptedFetchRef = useRef<Set<string>>(new Set());

  // Reset UI selections whenever a genuinely brand-new match session starts
  const firstLogId = matchSession?.log?.[matchSession.log.length - 1]?.id ?? 'init';
  const sessionIdentity = matchSession
    ? `${firstLogId}-${matchSession.teamName}-${matchSession.timerDurationSeconds}`
    : null;
  useEffect(() => {
    if (!matchSession) {
      sessionStartKeyRef.current = null;
      return;
    }
    if (sessionStartKeyRef.current !== sessionIdentity) {
      sessionStartKeyRef.current = sessionIdentity;
      setActiveAction(null);
      setPendingAttack(null);
      setLeadershipSuccessUnitId(null);
      setEndMatchModalOpen(false);
      autoEndedRef.current = false;
    }
  }, [matchSession, sessionIdentity]);

  // Auto-open Victory Summary once when an entire opposing force is KO'd
  const bothSidesHaveUnits = Boolean(
    matchSession?.players &&
      matchSession.players[0].units.length > 0 &&
      matchSession.players[1].units.length > 0
  );
  const anySideEliminated = Boolean(
    bothSidesHaveUnits &&
      matchSession?.players &&
      (matchSession.players[0].units.every((u) => u.isKO) ||
        matchSession.players[1].units.every((u) => u.isKO))
  );
  useEffect(() => {
    if (anySideEliminated && !autoEndedRef.current) {
      autoEndedRef.current = true;
      setEndMatchModalOpen(true);
      if (soundEnabled) playAlertBeep(true);
    } else if (!anySideEliminated) {
      autoEndedRef.current = false;
    }
  }, [anySideEliminated, soundEnabled]);

  // Official HCUnits equipment search inside in-match Equipment tab
  useEffect(() => {
    if (mapPanelTab !== 'equip') return;
    const trimmed = inMatchEqQuery.trim();
    if (trimmed.length < 2) {
      setInMatchEqResults([]);
      setInMatchEqLoading(false);
      return;
    }
    let cancelled = false;
    const controller = new AbortController();
    const timer = setTimeout(() => {
      setInMatchEqLoading(true);
      clientSearchEquipment(trimmed, undefined, controller.signal)
        .then((list) => {
          if (!cancelled) setInMatchEqResults(list.slice(0, 12));
        })
        .catch(() => {})
        .finally(() => {
          if (!cancelled) setInMatchEqLoading(false);
        });
    }, 260);
    return () => {
      cancelled = true;
      clearTimeout(timer);
      controller.abort();
    };
  }, [mapPanelTab, inMatchEqQuery]);

  // Unified unit catalog map (seed + offline cache + fetched details + emulated custom units)
  const unitMap = useMemo(() => {
    const map = new Map<string, Unit>();
    for (const u of units) map.set(u.id, u);
    for (const [id, cached] of Object.entries(offlineUnitCache)) map.set(id, cached);
    for (const [id, detail] of Object.entries(detailedUnits)) map.set(id, detail);
    for (const cu of customUnits) map.set(cu.id, cu);
    return map;
  }, [units, offlineUnitCache, detailedUnits, customUnits]);

  const players = matchSession?.players;
  const allMatchUnitIdsKey = useMemo(() => {
    if (!players) return '';
    const ids = new Set<string>();
    for (const p of players) {
      for (const u of p.units) ids.add(u.unitId);
    }
    return Array.from(ids).sort().join(',');
  }, [players]);

  // Guarded dial fetcher — ZERO infinite loops
  useEffect(() => {
    if (!allMatchUnitIdsKey) return;
    const ids = allMatchUnitIdsKey.split(',').filter(Boolean);
    const idsToFetch = ids.filter((id) => {
      if (attemptedFetchRef.current.has(id)) return false;
      const local = getLocalUnit(id);
      if (local?.dial?.length) return false;
      if (detailedUnits[id]?.dial?.length) return false;
      return true;
    });
    if (idsToFetch.length === 0) return;

    for (const id of idsToFetch) attemptedFetchRef.current.add(id);

    let cancelled = false;
    let completed = false;
    Promise.all(
      idsToFetch.map((id) =>
        clientFetchUnitDetail(id)
          .then((u) => (u ? ([id, u] as const) : null))
          .catch(() => null)
      )
    ).then((results) => {
      if (cancelled) return;
      completed = true;
      const updates: Record<string, Unit> = {};
      for (const item of results) {
        if (item) {
          updates[item[0]] = item[1];
          cacheUnitOffline(item[1]);
        }
      }
      if (Object.keys(updates).length > 0) {
        setDetailedUnits((prev) => ({ ...prev, ...updates }));
      }
    });

    return () => {
      cancelled = true;
      if (!completed) {
        for (const id of idsToFetch) attemptedFetchRef.current.delete(id);
      }
    };
  }, [allMatchUnitIdsKey, detailedUnits, getLocalUnit, cacheUnitOffline]);

  const handleTimerSync = useCallback(
    (seconds: number) => {
      updateMatchSession((p) => ({ ...p, timerSecondsRemaining: seconds }));
    },
    [updateMatchSession]
  );

  const handleTimerAlert = useCallback(
    (urgent: boolean, message: string) => {
      if (soundEnabled) playAlertBeep(urgent);
      showToast(message);
    },
    [soundEnabled, showToast]
  );

  // Search modal for adding figures mid-match
  useEffect(() => {
    if (!addUnitModalFor) return;
    const trimmed = modalQuery.trim();
    if (trimmed.length < 2) {
      setModalResults([...customUnits, ...units].slice(0, 18));
      return;
    }
    let cancelled = false;
    const controller = new AbortController();
    const t = setTimeout(() => {
      setModalSearching(true);
      clientSearchGlobalUnits({ q: trimmed }, controller.signal)
        .then((res) => {
          if (!cancelled) {
            const qL = trimmed.toLowerCase();
            const customMatches = customUnits.filter(
              (u) => u.name.toLowerCase().includes(qL) || u.unit_code.toLowerCase().includes(qL)
            );
            setModalResults([...customMatches, ...res.units].slice(0, 20));
          }
        })
        .catch(() => {})
        .finally(() => {
          if (!cancelled) setModalSearching(false);
        });
    }, 260);
    return () => {
      cancelled = true;
      clearTimeout(t);
      controller.abort();
    };
  }, [addUnitModalFor, modalQuery, customUnits, units]);

  // Wake Lock API
  const toggleWakeLock = useCallback(async () => {
    if (wakeLockActive && wakeLockRef.current) {
      try {
        await wakeLockRef.current.release();
      } catch {}
      wakeLockRef.current = null;
      setWakeLockActive(false);
      showToast('Modo pantalla encendida desactivado');
      return;
    }
    const nav = navigator as Navigator & {
      wakeLock?: { request: (type: 'screen') => Promise<{ release: () => Promise<void> }> };
    };
    if (!nav.wakeLock) {
      showToast('Tu navegador no soporta mantener pantalla encendida');
      return;
    }
    try {
      const sentinel = await nav.wakeLock.request('screen');
      wakeLockRef.current = sentinel;
      setWakeLockActive(true);
      showToast('☀️ Pantalla Fija activa: no se apagará');
    } catch {
      showToast('No se pudo activar pantalla encendida');
    }
  }, [wakeLockActive, showToast]);

  useEffect(() => {
    return () => {
      wakeLockRef.current?.release().catch(() => {});
    };
  }, []);

  const filteredPac = useMemo(() => {
    const q = pacSearch.trim().toLowerCase();
    if (!q) return PAC_POWERS;
    return PAC_POWERS.filter(
      (p) =>
        p.name_es.toLowerCase().includes(q) ||
        p.name_en.toLowerCase().includes(q) ||
        p.description_es.toLowerCase().includes(q)
    );
  }, [pacSearch]);

  // If no match active, render the 2-Player Setup Menu!
  if (!matchSession || !matchSession.players) {
    return <MatchSetupMenu seedUnits={units} />;
  }

  const [p1, p2] = matchSession.players;
  const activePlayerId = matchSession.activePlayerId ?? 'p1';
  const activePlayer: MatchPlayerState = activePlayerId === 'p1' ? p1 : p2;
  const opponentPlayer: MatchPlayerState = activePlayerId === 'p1' ? p2 : p1;
  const currentPhase: MatchPhase = matchSession.phase ?? 'beginning';
  const matchLog = matchSession.log ?? [];
  const mapObjects: MapObject[] = matchSession.mapObjects ?? createDefaultMatchMapObjects();
  const availableOnMapObjects = mapObjects.filter((o) => o.status === 'on_map');

  // Helper to update a specific player + mapObjects + append a log entry
  const mutateMatch = (
    mutator: (
      p1Cur: MatchPlayerState,
      p2Cur: MatchPlayerState,
      curMapObjects: MapObject[]
    ) => {
      p1?: MatchPlayerState;
      p2?: MatchPlayerState;
      mapObjects?: MapObject[];
      actionsUsedDelta?: number;
      nextPhase?: MatchPhase;
      nextActivePlayerId?: 'p1' | 'p2';
      incrementTurn?: boolean;
      resetActionsUsed?: boolean;
    },
    logEntry?: { category: MatchLogEntry['category']; message: string; playerName?: string }
  ) => {
    updateMatchSession((prev) => {
      if (!prev.players) return prev;
      const [cur1, cur2] = prev.players;
      const curObjs = prev.mapObjects ?? createDefaultMatchMapObjects();
      const patch = mutator(cur1, cur2, curObjs);
      const next1 = patch.p1 ?? cur1;
      const next2 = patch.p2 ?? cur2;
      const nextObjs = patch.mapObjects ?? curObjs;
      const nextTurn = patch.incrementTurn ? prev.turnNumber + 1 : prev.turnNumber;
      const nextActive = patch.nextActivePlayerId ?? prev.activePlayerId ?? 'p1';
      const nextActions = patch.resetActionsUsed
        ? 0
        : Math.max(0, (prev.actionsUsedThisTurn ?? 0) + (patch.actionsUsedDelta ?? 0));

      const nextLog = logEntry
        ? [
            {
              id: `log-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
              timestamp: new Date().toLocaleTimeString('es-AR', {
                hour: '2-digit',
                minute: '2-digit',
                second: '2-digit',
              }),
              turn: nextTurn,
              playerName:
                logEntry.playerName ??
                (nextActive === 'p1' ? next1.name : next2.name),
              category: logEntry.category,
              message: logEntry.message,
            },
            ...(prev.log ?? []),
          ].slice(0, 80)
        : prev.log ?? [];

      return {
        ...prev,
        turnNumber: nextTurn,
        activePlayerId: nextActive,
        phase: patch.nextPhase ?? prev.phase ?? 'beginning',
        actionsUsedThisTurn: nextActions,
        players: [next1, next2],
        mapObjects: nextObjs,
        units: next1.units,
        log: nextLog,
      };
    });
  };

  const updateUnitInAnyPlayer = (
    instanceId: string,
    updater: (u: MatchUnitState) => MatchUnitState,
    extra?: { actionsUsedDelta?: number; log?: { category: MatchLogEntry['category']; message: string } }
  ) => {
    mutateMatch(
      (c1, c2) => ({
        p1: { ...c1, units: c1.units.map((u) => (u.instanceId === instanceId ? updater(u) : u)) },
        p2: { ...c2, units: c2.units.map((u) => (u.instanceId === instanceId ? updater(u) : u)) },
        actionsUsedDelta: extra?.actionsUsedDelta,
      }),
      extra?.log
    );
  };

  // Detect Leadership, Willpower & Equipment Beginning Triggers for active player (Beginning of Turn)
  const leadershipUnits = activePlayer.units.filter((mu) => {
    if (mu.isKO) return false;
    const cat = unitMap.get(mu.unitId);
    const click = cat?.dial.find((d) => d.click === mu.currentClick) ?? null;
    const activeP = getActivePowerIds(click, mu.outwittedSlots);
    const eqPowers = getActiveEquipmentBonuses(mu.equippedItems).grantedPowerIds;
    return activeP.damage === 'leadership' || eqPowers.includes('leadership');
  });

  const willpowerUnits = activePlayer.units.filter((mu) => {
    if (mu.isKO || mu.actionTokens === 0) return false;
    const cat = unitMap.get(mu.unitId);
    if (!cat) return false;
    const click = cat.dial.find((d) => d.click === mu.currentClick) ?? null;
    const activeP = getActivePowerIds(click, mu.outwittedSlots);
    const eqPowers = getActiveEquipmentBonuses(mu.equippedItems).grantedPowerIds;
    const sizeProf = getUnitSizeProfile(cat);
    return activeP.defense === 'willpower' || eqPowers.includes('willpower') || sizeProf.hasGreatSize;
  });

  const beginningEquipmentTriggers = activePlayer.units.flatMap((mu) =>
    mu.isKO
      ? []
      : (mu.equippedItems ?? [])
          .filter((item) => Boolean(item.beginningTrigger))
          .map((item) => ({ mu, item }))
  );

  const hasLeadershipActive = leadershipUnits.length > 0;
  const baseActions = Math.max(1, Math.floor((activePlayer.pointLimit ?? 300) / 100));
  const actionLimit = baseActions + (hasLeadershipActive ? 1 : 0);
  const actionsUsed = matchSession.actionsUsedThisTurn ?? 0;

  // Victory points: KO'd units of P2 count for P1, and KO'd units of P1 count for P2 (generated/bystanders = 0 PV)!
  const p1VP =
    p1.manualVictoryPoints +
    p2.units.filter((u) => u.isKO && !u.isGenerated).reduce((s, u) => s + u.points, 0);
  const p2VP =
    p2.manualVictoryPoints +
    p1.units.filter((u) => u.isKO && !u.isGenerated).reduce((s, u) => s + u.points, 0);

  // Resolve currently inspected/selected unit (guaranteed to exist in either player!)
  const allUnitsFlat = [...activePlayer.units, ...opponentPlayer.units];
  const validSelectedUnit =
    allUnitsFlat.find((u) => u.instanceId === selectedInstanceId) ??
    activePlayer.units.find((u) => !u.isKO) ??
    activePlayer.units[0] ??
    opponentPlayer.units[0] ??
    null;

  const selectedOwner: 'p1' | 'p2' = validSelectedUnit
    ? p1.units.some((u) => u.instanceId === validSelectedUnit.instanceId)
      ? 'p1'
      : 'p2'
    : activePlayerId;
  const isSelectedOwnedByActivePlayer = selectedOwner === activePlayerId;

  const activeUnitCatalog = validSelectedUnit ? unitMap.get(validSelectedUnit.unitId) ?? null : null;
  const activeClickData =
    activeUnitCatalog && validSelectedUnit
      ? activeUnitCatalog.dial.find((d) => d.click === validSelectedUnit.currentClick) ?? null
      : null;

  const activePowers = getActivePowerIds(activeClickData, validSelectedUnit?.outwittedSlots);
  const activeStats =
    activeUnitCatalog && validSelectedUnit
      ? getEffectiveCombatStats(activeUnitCatalog, validSelectedUnit)
      : null;

  const targetableEnemies = opponentPlayer.units.filter(
    (u) => !u.isKO && !isUnitFirstTurnImmune(u, matchSession.turnNumber)
  );

  const contextualActions =
    activeUnitCatalog && validSelectedUnit && isSelectedOwnedByActivePlayer
      ? getAvailableUnitActions(activeUnitCatalog, validSelectedUnit, {
          phase: currentPhase,
          turnNumber: matchSession.turnNumber,
          actionsUsed,
          actionLimit,
          hasLivingEnemies: opponentPlayer.units.some((u) => !u.isKO),
          hasTargetableEnemies: targetableEnemies.length > 0,
          hasLivingAllies: activePlayer.units.some(
            (u) => !u.isKO && u.instanceId !== validSelectedUnit.instanceId
          ),
        })
      : [];

  const availableActions = contextualActions.filter((a) => a.canExecute);
  const blockedActions = contextualActions.filter((a) => !a.canExecute);

  const getMatchUnitPhoto = (mu: MatchUnitState): string | undefined =>
    customPhotos[mu.unitId] || mu.imageUrl || unitMap.get(mu.unitId)?.image_url;

  const getMatchUnitCode = (mu: MatchUnitState): string =>
    mu.unitCode || unitMap.get(mu.unitId)?.unit_code || '';

  // Detect special mechanics & size profile on selected unit + beginning-of-turn sideline swap units
  const selectedMechanics = activeUnitCatalog ? detectSpecialMechanics(activeUnitCatalog) : null;
  const selectedSizeProfile = activeUnitCatalog ? getUnitSizeProfile(activeUnitCatalog) : null;
  const beginningSwapUnits = activePlayer.units
    .filter((mu) => !mu.isKO)
    .map((mu) => {
      const cat = unitMap.get(mu.unitId);
      const mech = cat ? detectSpecialMechanics(cat).sidelineSwap : null;
      return mech && mech.timing === 'beginning' ? { mu, mechanic: mech } : null;
    })
    .filter((x): x is { mu: MatchUnitState; mechanic: SidelineSwapMechanic } => Boolean(x));

  // Trigger KO Inheritance (Fight for Gotham City) & Ally KO Counters (Sgt. Rock Formidable Resolve)
  const triggerPostKoEffects = (fallenUnit: MatchUnitState) => {
    const ownerId: 'p1' | 'p2' = p1.units.some((u) => u.instanceId === fallenUnit.instanceId)
      ? 'p1'
      : 'p2';
    const owner = ownerId === 'p1' ? p1 : p2;
    const fallenCat = unitMap.get(fallenUnit.unitId);
    const survivors = owner.units.filter((u) => !u.isKO && u.instanceId !== fallenUnit.instanceId);

    // 1. Check Formidable Resolve / KO-prevention reminder on the fallen unit itself
    const fallenCounters = fallenUnit.counters ?? [];
    const formidableToken = fallenCounters.find(
      (c) => /formidable resolve/i.test(c.name) && c.count > 0
    );
    if (formidableToken && fallenCat && detectSpecialMechanics(fallenCat).koCounterTriggers.some((t) => t.preventsFirstKO)) {
      showToast(
        `🛡️ ¡Ojo! ${fallenUnit.name} tiene ${formidableToken.count} token(s) Formidable Resolve: puede evitar su 1er KO curando ${formidableToken.count} clic(s)!`
      );
    }

    // 2. Check Inherited Technique / KO Inheritance
    if (fallenCat && survivors.length > 0) {
      const inh = detectSpecialMechanics(fallenCat).koInheritance;
      if (inh) {
        setKoInheritancePrompt({ fallenUnit, ownerId, mechanic: inh });
        showToast(`📜 ¡Herencia al KO! Elegí quién hereda ${inh.traitName} de ${fallenUnit.name}`);
      }
    }

    // 3. Auto-grant Ally KO Counters (e.g., Formidable Resolve to Sgt. Rock / Easy Company Soldiers when a Soldier falls!)
    const fallenKws = (fallenCat?.keywords ?? []).map((k) => k.toLowerCase());
    const counterRecipients: Array<{ instanceId: string; name: string; counterName: string }> = [];
    for (const ally of survivors) {
      const allyCat = unitMap.get(ally.unitId);
      if (!allyCat) continue;
      const triggers = detectSpecialMechanics(allyCat).koCounterTriggers;
      for (const trig of triggers) {
        if (!trig.triggerKeyword || fallenKws.includes(trig.triggerKeyword.toLowerCase())) {
          counterRecipients.push({
            instanceId: ally.instanceId,
            name: ally.name,
            counterName: trig.counterName,
          });
        }
      }
    }
    if (counterRecipients.length > 0) {
      mutateMatch(
        (c1, c2) => {
          const applyCounter = (u: MatchUnitState) => {
            const matches = counterRecipients.filter((r) => r.instanceId === u.instanceId);
            if (matches.length === 0) return u;
            const nextCounters = [...(u.counters ?? [])];
            for (const m of matches) {
              const idx = nextCounters.findIndex((c) => c.name === m.counterName);
              if (idx >= 0) nextCounters[idx] = { ...nextCounters[idx], count: nextCounters[idx].count + 1 };
              else nextCounters.push({ name: m.counterName, count: 1 });
            }
            return { ...u, counters: nextCounters };
          };
          return {
            p1: { ...c1, units: c1.units.map(applyCounter) },
            p2: { ...c2, units: c2.units.map(applyCounter) },
          };
        },
        {
          category: 'power',
          message: `🎖️ Trigger por aliado KO (${fallenUnit.name}): ${counterRecipients
            .map((r) => `${r.name} ganó +1 ${r.counterName}`)
            .join(', ')}.`,
        }
      );
    }
  };

  // Update a named counter (+/-) on any unit
  const adjustSpecialCounter = (mu: MatchUnitState, counterName: string, delta: number) => {
    const clean = counterName.trim();
    if (!clean) return;
    updateUnitInAnyPlayer(
      mu.instanceId,
      (u) => {
        const cur = [...(u.counters ?? [])];
        const idx = cur.findIndex((c) => c.name.toLowerCase() === clean.toLowerCase());
        if (idx >= 0) {
          const nextCount = Math.max(0, cur[idx].count + delta);
          if (nextCount === 0) cur.splice(idx, 1);
          else cur[idx] = { ...cur[idx], count: nextCount };
        } else if (delta > 0) {
          cur.push({ name: clean, count: delta });
        }
        return { ...u, counters: cur };
      },
      {
        log: {
          category: 'token',
          message: `🎖️ ${mu.name}: ${delta > 0 ? `+${delta}` : delta} token "${clean}".`,
        },
      }
    );
  };

  // Apply Inherited Ability onto chosen surviving ally (e.g. Fight for Gotham City Inherited Technique)
  const handleApplyInheritance = (
    targetAlly: MatchUnitState,
    fallenUnit: MatchUnitState,
    powers: Array<{ powerName: string; description: string; slot?: PowerSlot }>
  ) => {
    const additions: InheritedAbility[] = powers.map((p, idx) => ({
      id: `inh-${Date.now()}-${idx}`,
      sourceName: fallenUnit.name,
      sourceUnitId: fallenUnit.unitId,
      powerName: p.powerName,
      description: p.description,
      slot: p.slot,
    }));
    updateUnitInAnyPlayer(
      targetAlly.instanceId,
      (u) => ({
        ...u,
        inheritedAbilities: [...(u.inheritedAbilities ?? []), ...additions],
      }),
      {
        log: {
          category: 'power',
          message: `📜 Herencia al KO: ${targetAlly.name} heredó de ${fallenUnit.name}: ${powers
            .map((p) => p.powerName)
            .join(', ')}.`,
        },
      }
    );
    setKoInheritancePrompt(null);
    showToast(`📜 ${targetAlly.name} heredó ${powers.map((p) => p.powerName).join(', ')}`);
  };

  // Open Sideline Swap modal (Return of Bruce Wayne / Shifting Focus / Alter Ego)
  const openSidelineSwapModal = (mu: MatchUnitState, mechanic: SidelineSwapMechanic) => {
    const ownerId: 'p1' | 'p2' = p1.units.some((u) => u.instanceId === mu.instanceId) ? 'p1' : 'p2';
    setSwapExtraCandidates([]);
    setSwapModalState({ mu, ownerId, mechanic });
  };

  const handleFetchSwapCandidatesFromSet = async (mechanic: SidelineSwapMechanic) => {
    setLoadingSwapCandidates(true);
    try {
      const setId = mechanic.suggestedSetId || 'mot';
      const setUnits = await clientFetchUnitsByExpansion(setId);
      const q = (mechanic.suggestedNameQuery || '').toLowerCase();
      const filtered = q
        ? setUnits.filter((u) => u.name.toLowerCase().includes(q))
        : setUnits;
      setSwapExtraCandidates(filtered);
      showToast(`Cargados ${filtered.length} candidatos de ${setId.toUpperCase()}`);
    } catch {
      showToast('No se pudieron cargar los candidatos del set');
    } finally {
      setLoadingSwapCandidates(false);
    }
  };

  // Execute Sideline Swap (Rules 21.12 & 25.2d: same click, preserves tokens & acted/carried ONLY; drops equipped items & held map objects onto the map square!)
  const handleExecuteSidelineSwap = async (
    outgoingMu: MatchUnitState,
    ownerId: 'p1' | 'p2',
    incoming: { unitId: string; name: string; unitCode?: string; imageUrl?: string; points: number; startingClick: number; sidelineInstanceId?: string }
  ) => {
    let fullUnit = unitMap.get(incoming.unitId) ?? null;
    if (!fullUnit || fullUnit.dial.length === 0) {
      fullUnit = await clientFetchUnitDetail(incoming.unitId).catch(() => null);
      if (fullUnit) {
        setDetailedUnits((prev) => ({ ...prev, [fullUnit!.id]: fullUnit! }));
        cacheUnitOffline(fullUnit);
      }
    }

    const targetClick =
      fullUnit && fullUnit.dial.length > 0
        ? fullUnit.dial.some((d) => d.click === outgoingMu.currentClick)
          ? outgoingMu.currentClick
          : fullUnit.dial[fullUnit.dial.length - 1].click
        : outgoingMu.currentClick;

    const outgoingCat = unitMap.get(outgoingMu.unitId);
    const outgoingAsSideline: TeamMember = {
      instanceId: `sl-back-${Date.now()}-${outgoingMu.unitId}`,
      unitId: outgoingMu.unitId,
      unitCode: outgoingMu.unitCode || outgoingCat?.unit_code || outgoingMu.unitId,
      name: outgoingMu.name,
      expansionCode: outgoingCat?.expansion_code || '',
      imageUrl: outgoingMu.imageUrl || outgoingCat?.image_url || '',
      selectedPoints: outgoingMu.points,
      startingClick: outgoingMu.startingClick,
      keywords: outgoingCat?.keywords ?? [],
      teamAbilities: outgoingCat?.team_abilities ?? [],
    };

    const powersNote = fullUnit
      ? describeClickPowersSummary(fullUnit, targetClick, outgoingMu.outwittedSlots).join(', ')
      : '';

    // Rule 25.2d (2025/2026): replacing a character unequips all equipment (dropped in square) and drops held map objects!
    const droppedEq = outgoingMu.equippedItems ?? [];
    const returnedReserve: TeamEquipment[] = droppedEq.map((i) =>
      equippedToReserve(i, 'swap-drop')
    );
    const droppedHeldObj = outgoingMu.heldObject ?? null;
    const dropNotes: string[] = [];
    if (droppedEq.length > 0) {
      dropNotes.push(
        `🎒 Regla 25.2d: ${droppedEq.map((i) => i.name).join(', ')} cayó en su casilla (re-equipar con POWER +1 ficha)`
      );
    }
    if (droppedHeldObj) {
      dropNotes.push(`📦 "${droppedHeldObj.name}" cayó en su casilla del mapa`);
    }

    mutateMatch(
      (c1, c2, curObjs) => {
        const swapInPlayer = (pl: MatchPlayerState): MatchPlayerState => {
          if (pl.id !== ownerId) return pl;
          const nextUnits = pl.units.map((u) =>
            u.instanceId === outgoingMu.instanceId
              ? {
                  ...u,
                  unitId: incoming.unitId,
                  unitCode: incoming.unitCode || fullUnit?.unit_code,
                  imageUrl: incoming.imageUrl || fullUnit?.image_url,
                  name: incoming.name,
                  currentClick: targetClick,
                  equippedItems: [],
                  heldObject: null,
                  usedFreePowersThisTurn: Array.from(
                    new Set([...(u.usedFreePowersThisTurn ?? []), 'sideline_swap'])
                  ),
                }
              : u
          );
          const filteredSideline = (pl.sideline ?? []).filter(
            (s) =>
              s.instanceId !== incoming.sidelineInstanceId &&
              s.unitId !== incoming.unitId
          );
          const alreadyHasOutgoing = filteredSideline.some((s) => s.unitId === outgoingMu.unitId);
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
          ? curObjs.map((o) =>
              o.id === droppedHeldObj.id
                ? { ...o, status: 'on_map' as const, heldByInstanceId: undefined }
                : o
            )
          : curObjs;
        return { p1: swapInPlayer(c1), p2: swapInPlayer(c2), mapObjects: nextObjs };
      },
      {
        category: 'power',
        message: `🔄 Cambio de Sideline (Regla 21.12): ${outgoingMu.name} (${outgoingMu.unitCode ?? outgoingMu.unitId}) → ${incoming.name} (${incoming.unitCode ?? incoming.unitId}) en Clic #${targetClick} (conserva ${outgoingMu.actionTokens} ficha/s)${
          powersNote ? ` · Poderes: ${powersNote}` : ''
        }${dropNotes.length > 0 ? ` · ${dropNotes.join(' · ')}` : ''}.`,
      }
    );

    setSwapModalState(null);
    showToast(
      droppedEq.length > 0
        ? `🔄 ${incoming.name} entró en C${targetClick} · ${droppedEq.map((i) => i.name).join(', ')} cayó en la casilla (equipalo con POWER)`
        : `🔄 Reemplazado por ${incoming.name} en Clic #${targetClick}`
    );
  };

  // Spawn Generated Character or Bystander (Sgt. Rock -> Easy Company Soldier C5, Morlun -> Bora & Brix / Daemos / Solus!)
  const handleSpawnGeneratedUnit = async (
    sourceMu: MatchUnitState,
    gen: GeneratorMechanic,
    opts?: { spendTwoCountersName?: string; freeOverride?: boolean }
  ) => {
    const ownerId: 'p1' | 'p2' = p1.units.some((u) => u.instanceId === sourceMu.instanceId)
      ? 'p1'
      : 'p2';
    const owner = ownerId === 'p1' ? p1 : p2;

    if (ownerId !== activePlayerId) {
      showToast(`Solo podés generar unidades durante el turno de ${owner.name}`);
      return;
    }

    const usesPowerCost = gen.actionKind === 'POWER' && !opts?.freeOverride && !opts?.spendTwoCountersName;
    if (usesPowerCost) {
      if (currentPhase !== 'actions') {
        showToast('Fuera de momento: este generador es acción POWER (solo en Fase 2 · Acciones)');
        return;
      }
      if (sourceMu.actedThisTurn) {
        showToast(`${sourceMu.name} ya realizó su única acción no-FREE en este turno`);
        return;
      }
      if (sourceMu.actionTokens >= 2) {
        showToast(`${sourceMu.name} tiene 2 fichas (agotada) y no puede ejecutar POWER`);
        return;
      }
      if (actionsUsed >= actionLimit) {
        showToast(`Alcanzaste el límite de ${actionLimit} acciones en este turno`);
        return;
      }
    } else if (currentPhase === 'clearing') {
      showToast('No se generan unidades durante la Fase 3 (Clearing)');
      return;
    }

    if (gen.oncePerTurn && !opts?.spendTwoCountersName && sourceMu.usedFreePowersThisTurn?.includes(`gen:${gen.sourcePowerName}`)) {
      showToast(`Regla "una vez por turno": ${sourceMu.name} ya generó un bystander este turno.`);
      return;
    }

    // Respect [MAX 1] if applicable
    if (gen.maxOnMap) {
      const existingAlive = owner.units.filter(
        (u) =>
          !u.isKO &&
          ((gen.targetUnitId && u.unitId === gen.targetUnitId) ||
            u.name.toLowerCase() === gen.name.toLowerCase())
      ).length;
      if (existingAlive >= gen.maxOnMap) {
        showToast(`⚠️ Regla MAX ${gen.maxOnMap}: ya tenés ${gen.name} vivo en el mapa.`);
        return;
      }
    }

    setSpawningGenId(gen.id);
    try {
      let spawnedUnit: Unit | null = gen.bystanderUnit ?? null;
      if (!spawnedUnit && gen.targetUnitId) {
        spawnedUnit = unitMap.get(gen.targetUnitId) ?? null;
        if (!spawnedUnit || spawnedUnit.dial.length === 0) {
          spawnedUnit = await clientFetchUnitDetail(gen.targetUnitId).catch(() => null);
        }
      }

      const sourceCat = unitMap.get(sourceMu.unitId);

      if (!spawnedUnit) {
        // Fallback synthetic 1-click bystander unit so it is always immediately playable!
        const synthId = `byst-${gen.id}-${Date.now()}`;
        spawnedUnit = {
          id: synthId,
          unit_code: 'BYST',
          unit_type: 'bystander',
          expansion_id: 'custom',
          expansion_code: 'BYST',
          expansion_name: `Generado por ${sourceMu.name}`,
          collector_number: 'BT',
          name: gen.name,
          universe: 'Other',
          rarity: 'Common',
          point_values: [0],
          starting_lines: [1],
          range: 0,
          targets: 1,
          base_size: 'single',
          combat_symbols: { speed: 'boot', attack: 'fist', defense: 'indomitable', damage: 'starburst' },
          keywords: sourceCat?.keywords ?? [],
          team_abilities: [],
          traits: [],
          special_powers: [],
          dial: [
            {
              click: 1,
              speed: { value: 6, color: 'none' },
              attack: { value: 10, color: 'none' },
              defense: { value: 17, color: 'none' },
              damage: { value: 2, color: 'none' },
            },
          ],
          formats: ['Modern', 'Silver', 'Golden', 'Pulp'],
          image_url: '',
          is_custom: true,
          updated_at: '2026-01-01',
        };
      } else if (
        gen.kind !== 'unit_reference' &&
        spawnedUnit.keywords.length === 0 &&
        (sourceCat?.keywords?.length ?? 0) > 0
      ) {
        // 2026 Comprehensive Rule: generated bystanders inherit the generator's keywords!
        spawnedUnit = { ...spawnedUnit, keywords: [...(sourceCat?.keywords ?? [])] };
      }

      // Store in local detailedUnits map so dial/stats/powers/photo render right away!
      setDetailedUnits((prev) => ({ ...prev, [spawnedUnit!.id]: spawnedUnit! }));
      if (!spawnedUnit.is_custom) {
        cacheUnitOffline(spawnedUnit);
      }

      const existingCopies = owner.units.filter((u) => u.unitId === spawnedUnit!.id).length;
      const displayName =
        existingCopies > 0 && !gen.maxOnMap
          ? `${spawnedUnit.name} #${existingCopies + 1}`
          : spawnedUnit.name;

      const startClick =
        spawnedUnit.dial.some((d) => d.click === gen.startingClick)
          ? gen.startingClick
          : spawnedUnit.dial[0]?.click ?? 1;

      const newMatchUnit: MatchUnitState = {
        instanceId: `gen-${ownerId}-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
        unitId: spawnedUnit.id,
        unitCode: spawnedUnit.unit_code,
        imageUrl: spawnedUnit.image_url,
        name: displayName,
        points: gen.scoresVP ? spawnedUnit.point_values[0] ?? 0 : 0,
        startingClick: startClick,
        currentClick: startClick,
        actionTokens: 0,
        actedThisTurn: false,
        usedFreePowersThisTurn: [],
        isKO: false,
        isGenerated: !gen.scoresVP,
        isBystander: gen.kind !== 'unit_reference',
        generatedBy: sourceMu.name,
        modifiers: { ...EMPTY_MODIFIERS },
        outwittedSlots: [],
        inHindering: false,
      };

      mutateMatch(
        (c1, c2) => {
          const updateSourceAndAdd = (pl: MatchPlayerState): MatchPlayerState => {
            if (pl.id !== ownerId) return pl;
            const nextUnits = pl.units.map((u) => {
              if (u.instanceId !== sourceMu.instanceId) return u;
              const nextTokens = usesPowerCost
                ? (Math.min(2, u.actionTokens + 1) as 0 | 1 | 2)
                : u.actionTokens;
              let nextCounters = u.counters;
              if (opts?.spendTwoCountersName) {
                nextCounters = (u.counters ?? [])
                  .map((c) =>
                    c.name.toLowerCase() === opts.spendTwoCountersName!.toLowerCase()
                      ? { ...c, count: Math.max(0, c.count - 2) }
                      : c
                  )
                  .filter((c) => c.count > 0);
              }
              return {
                ...u,
                actionTokens: nextTokens,
                actedThisTurn: usesPowerCost ? true : u.actedThisTurn,
                counters: nextCounters,
                usedFreePowersThisTurn: gen.oncePerTurn
                  ? Array.from(
                      new Set([...(u.usedFreePowersThisTurn ?? []), `gen:${gen.sourcePowerName}`])
                    )
                  : u.usedFreePowersThisTurn,
              };
            });
            return { ...pl, units: [...nextUnits, newMatchUnit] };
          };
          return {
            p1: updateSourceAndAdd(c1),
            p2: updateSourceAndAdd(c2),
            actionsUsedDelta: usesPowerCost ? 1 : 0,
          };
        },
        {
          category: 'power',
          message: `✨ ${sourceMu.name} generó a ${displayName} en Clic #${startClick} (${
            gen.scoresVP ? `${newMatchUnit.points} pts` : '0 PV al quedar KO'
          }${usesPowerCost ? ' · POWER +1 ficha' : opts?.spendTwoCountersName ? ` · gastó 2 ${opts.spendTwoCountersName}` : ''}).`,
        }
      );
      showToast(
        `✨ Generado: ${displayName} (Clic #${startClick} · 0 PV${
          usesPowerCost ? ' · +1 ficha' : ''
        })`
      );
    } finally {
      setSpawningGenId(null);
    }
  };

  // Spawn a completely custom bystander token on demand
  const handleSpawnCustomBystander = (ownerId: 'p1' | 'p2') => {
    const cleanName = customBystName.trim();
    if (!cleanName) return;
    const synthId = `custom-byst-${Date.now()}`;
    const synthUnit: Unit = {
      id: synthId,
      unit_code: 'BYST',
      unit_type: 'bystander',
      expansion_id: 'custom',
      expansion_code: 'BYST',
      expansion_name: 'Bystander de Partida',
      collector_number: 'BT',
      name: cleanName,
      universe: 'Other',
      rarity: 'Common',
      point_values: [0],
      starting_lines: [1],
      range: 0,
      targets: 1,
      base_size: 'single',
      combat_symbols: { speed: 'boot', attack: 'fist', defense: 'indomitable', damage: 'starburst' },
      keywords: [],
      team_abilities: [],
      traits: [],
      special_powers: [],
      dial: [
        {
          click: 1,
          speed: { value: customBystStats.speed, color: 'none' },
          attack: { value: customBystStats.attack, color: 'none' },
          defense: { value: customBystStats.defense, color: 'none' },
          damage: { value: customBystStats.damage, color: 'none' },
        },
      ],
      formats: ['Modern', 'Silver', 'Golden', 'Pulp'],
      image_url: '',
      is_custom: true,
      updated_at: '2026-01-01',
    };
    setDetailedUnits((prev) => ({ ...prev, [synthId]: synthUnit }));
    const newMatchUnit: MatchUnitState = {
      instanceId: `cb-${ownerId}-${Date.now()}`,
      unitId: synthId,
      unitCode: 'BYST',
      name: cleanName,
      points: 0,
      startingClick: 1,
      currentClick: 1,
      actionTokens: 0,
      actedThisTurn: false,
      usedFreePowersThisTurn: [],
      isKO: false,
      isGenerated: true,
      isBystander: true,
      modifiers: { ...EMPTY_MODIFIERS },
      outwittedSlots: [],
      inHindering: false,
    };
    mutateMatch(
      (c1, c2) => ({
        p1: ownerId === 'p1' ? { ...c1, units: [...c1.units, newMatchUnit] } : c1,
        p2: ownerId === 'p2' ? { ...c2, units: [...c2.units, newMatchUnit] } : c2,
      }),
      {
        category: 'power',
        message: `✨ Bystander generado: ${cleanName} (${customBystStats.speed}/${customBystStats.attack}/${customBystStats.defense}/${customBystStats.damage} · 0 PV).`,
      }
    );
    setCustomBystName('');
    showToast(`✨ Bystander "${cleanName}" agregado al tablero`);
  };

  // Equip an unassigned / dropped equipment item onto a figure in-match (Rule 25.2a: POWER +1 token by default, or FREE via special effect!)
  const handleEquipFromTeamReserve = (
    mu: MatchUnitState,
    eq: TeamEquipment,
    costMode: 'power' | 'free' = 'power'
  ) => {
    const ownerId: 'p1' | 'p2' = p1.units.some((u) => u.instanceId === mu.instanceId) ? 'p1' : 'p2';
    const isPower = costMode === 'power';
    if (isPower) {
      if (ownerId !== activePlayerId) {
        showToast('Solo podés usar POWER: Equipar durante el turno de este jugador');
        return;
      }
      if (currentPhase !== 'actions') {
        showToast('Fuera de momento (Regla 25.2a): POWER: Equipar solo se ejecuta en Fase 2 (Acciones)');
        return;
      }
      if (mu.actedThisTurn) {
        showToast(`${mu.name} ya realizó su acción con costo este turno (no puede usar POWER: Equipar)`);
        return;
      }
      if (mu.actionTokens >= 2 && !mu.colossalStaminaActive) {
        showToast(`${mu.name} tiene 2 fichas de acción (agotada) y no puede usar POWER: Equipar`);
        return;
      }
      if (actionsUsed >= actionLimit) {
        showToast(`Alcanzaste el límite de ${actionLimit} acciones este turno`);
        return;
      }
    }

    const newItem = reserveToEquipped(eq);
    const nextTokens = isPower
      ? (Math.min(2, mu.actionTokens + 1) as 0 | 1 | 2)
      : mu.actionTokens;
    mutateMatch(
      (c1, c2) => {
        const apply = (pl: MatchPlayerState): MatchPlayerState => {
          const removeFromReserve = (pl.teamEquipment ?? []).filter((x) => x.id !== eq.id);
          return {
            ...pl,
            teamEquipment: removeFromReserve,
            units: pl.units.map((u) =>
              u.instanceId === mu.instanceId
                ? {
                    ...u,
                    actionTokens: nextTokens,
                    actedThisTurn: isPower ? true : u.actedThisTurn,
                    colossalStaminaActive: isPower ? false : u.colossalStaminaActive,
                    equippedItems: [...(u.equippedItems ?? []), newItem],
                  }
                : u
            ),
          };
        };
        return {
          p1: apply(c1),
          p2: apply(c2),
          actionsUsedDelta: isPower ? 1 : 0,
        };
      },
      {
        category: 'power',
        message: isPower
          ? `🎒 ${mu.name} equipó "${eq.name}" desde la casilla/mapa (Regla 25.2a · POWER · +1 ficha → ${nextTokens}).`
          : `🎒 ${mu.name} equipó "${eq.name}" (FREE / Efecto especial · sin ficha).`,
      }
    );
    showToast(
      isPower
        ? `🎒 ${mu.name} equipó ${eq.name} (POWER · +1 ficha)`
        : `🎒 ${mu.name} equipó ${eq.name} (FREE)`
    );
  };

  // Equip an official HCUnits equipment card directly mid-match (parses modes, PAC powers & triggers!)
  const handleEquipOfficialUnit = async (mu: MatchUnitState, eqUnit: Unit) => {
    if (mu.isKO) return;
    setEquippingOfficialId(eqUnit.id);
    try {
      const detail = await clientFetchUnitDetail(eqUnit.id).catch(() => null);
      const parsed = detail ? parseEquipmentFromUnit(detail) : null;
      handleEquipItem(mu, {
        unitId: eqUnit.id,
        unitCode: eqUnit.unit_code,
        name: `${eqUnit.name} [${eqUnit.expansion_code.toUpperCase()}]`,
        points: eqUnit.point_values[0] ?? 0,
        freeCost: true,
        imageUrl: eqUnit.image_url,
        effect: parsed?.effect ?? `Equipamiento oficial (${eqUnit.expansion_name})`,
        modifiers: parsed?.modifiers,
        grantedPowers: parsed?.grantedPowers,
        minRange: parsed?.minRange,
        giantReach: parsed?.giantReach,
        modes: parsed?.modes,
        activeModeId: parsed?.activeModeId,
        hasWheelRoll: parsed?.hasWheelRoll,
        wheelType: parsed?.wheelType,
        beginningTrigger: parsed?.beginningTrigger,
        actionEffect: parsed?.actionEffect,
        onHitEffect: parsed?.onHitEffect,
        healsOnClear: parsed?.healsOnClear,
        allowMultipleEquip: parsed?.allowMultipleEquip,
        sidelineEquipMinRoll: parsed?.sidelineEquipMinRoll,
        cardDeck: parsed?.cardDeck,
        swapEquipmentOptions: parsed?.swapEquipmentOptions,
        swapEquipmentTiming: parsed?.swapEquipmentTiming,
        constructPool: parsed?.constructPool,
        generatedConstructIds: [],
        constructFreeWithKeyword: parsed?.constructFreeWithKeyword,
        powerBoostNotes: parsed?.powerBoostNotes,
      });
      setInMatchEqQuery('');
      setInMatchEqResults([]);
    } finally {
      setEquippingOfficialId(null);
    }
  };

  // Switch active mode on multi-mode equipment (e.g., Utility Belt BTU 6-mode wheel!)
  const handleSetEquipmentMode = (
    mu: MatchUnitState,
    itemId: string,
    modeId: string,
    rolledD6?: number
  ) => {
    const item = (mu.equippedItems ?? []).find((i) => i.id === itemId);
    const mode = item?.modes?.find((m) => m.id === modeId);
    if (!item || !mode) return;
    const powersText = mode.grantedPowers
      .map((pid) => PAC_BY_ID[pid]?.name_es.split(' (')[0] ?? pid)
      .join(', ');
    updateUnitInAnyPlayer(
      mu.instanceId,
      (u) => ({
        ...u,
        equippedItems: (u.equippedItems ?? []).map((eq) =>
          eq.id === itemId ? { ...eq, activeModeId: modeId } : eq
        ),
        usedFreePowersThisTurn:
          rolledD6 !== undefined
            ? Array.from(new Set([...(u.usedFreePowersThisTurn ?? []), `eq-wheel:${itemId}`]))
            : u.usedFreePowersThisTurn,
      }),
      {
        log: {
          category: rolledD6 !== undefined ? 'dice' : 'power',
          message: `🎡 ${mu.name} (${item.name}): ${
            rolledD6 !== undefined ? `tiró 1d6 → [${rolledD6}] · ` : ''
          }modo activo → "${mode.name}"${powersText ? ` (Otorga: ${powersText})` : ''}${
            mode.minRange ? ` · Rango mín. ${mode.minRange}` : ''
          }.`,
        },
      }
    );
    showToast(
      rolledD6 !== undefined
        ? `🎡 [${rolledD6}] ${item.name} → ${mode.name}${powersText ? ` (${powersText})` : ''} · Con keyword podés elegir cualquier modo ≤ ${rolledD6}`
        : `🎡 ${item.name} → ${mode.name}${powersText ? ` (${powersText})` : ''}`
    );
  };

  // Roll 1d6 to spin a multi-mode wheel (Utility Belt BTU) OR random d6 mode (Peacemaker's Helmet)
  const handleRollEquipmentWheel = (mu: MatchUnitState, itemId: string) => {
    const item = (mu.equippedItems ?? []).find((i) => i.id === itemId);
    if (!item?.modes || item.modes.length < 2) return;
    const d6 = rollDie(6);

    if (item.wheelType === 'd6_random') {
      const matched = item.modes.find((m) => m.dieNumber === d6);
      if (!matched) {
        // Rolled 6 ("Choose any other result")!
        updateUnitInAnyPlayer(
          mu.instanceId,
          (u) => ({
            ...u,
            usedFreePowersThisTurn: Array.from(
              new Set([...(u.usedFreePowersThisTurn ?? []), `eq-wheel:${itemId}`])
            ),
          }),
          {
            log: {
              category: 'dice',
              message: `🎲 ${mu.name} (${item.name}): tiró 1d6 → [6] ¡Elegí cualquiera de los modos disponibles hasta tu próximo turno!`,
            },
          }
        );
        showToast(`🎲 ¡Sacaste 6 en ${item.name}! Elegí cualquier modo abajo.`);
        return;
      }
      handleSetEquipmentMode(mu, itemId, matched.id, d6);
      return;
    }

    const curIdx = Math.max(
      0,
      item.modes.findIndex((m) => m.id === item.activeModeId)
    );
    const nextIdx = (curIdx + d6) % item.modes.length;
    handleSetEquipmentMode(mu, itemId, item.modes[nextIdx].id, d6);
  };

  // Flip / Reveal a Trick Arrow card (ON REVEAL) or flip a Utility Belt One-Shot face-up / face-down!
  const handleFlipEquipmentCard = (
    mu: MatchUnitState,
    itemId: string,
    cardId: string,
    forceFaceUp?: boolean
  ) => {
    const item = (mu.equippedItems ?? []).find((i) => i.id === itemId);
    const deck = item?.cardDeck;
    const card = deck?.selected.find((c) => c.id === cardId);
    if (!item || !deck || !card) return;

    const nextFaceUp = forceFaceUp !== undefined ? forceFaceUp : !card.faceUp;
    const isTrickArrowReveal = deck.kind === 'trick_arrow' && nextFaceUp && !card.faceUp;
    const arrowKey = `eq-arrow:${itemId}`;

    if (isTrickArrowReveal && mu.usedFreePowersThisTurn?.includes(arrowKey)) {
      showToast('Regla Trick Arrow: solo podés revelar 1 Trick Arrow card por turno al impactar.');
      return;
    }

    updateUnitInAnyPlayer(
      mu.instanceId,
      (u) => ({
        ...u,
        equippedItems: (u.equippedItems ?? []).map((eq) =>
          eq.id !== itemId || !eq.cardDeck
            ? eq
            : {
                ...eq,
                cardDeck: {
                  ...eq.cardDeck,
                  selected: eq.cardDeck.selected.map((c) =>
                    c.id === cardId ? { ...c, faceUp: nextFaceUp, used: nextFaceUp && deck.kind === 'trick_arrow' } : c
                  ),
                },
              }
        ),
        usedFreePowersThisTurn: isTrickArrowReveal
          ? Array.from(new Set([...(u.usedFreePowersThisTurn ?? []), arrowKey]))
          : deck.kind === 'one_shot' && nextFaceUp && currentPhase === 'beginning'
          ? Array.from(new Set([...(u.usedFreePowersThisTurn ?? []), `eq-beg:${itemId}`]))
          : u.usedFreePowersThisTurn,
      }),
      {
        log: {
          category: 'power',
          message: isTrickArrowReveal
            ? `🏹 ON REVEAL · ${mu.name} reveló "${card.name}" (${item.name}): ${card.description}`
            : deck.kind === 'one_shot'
            ? nextFaceUp
              ? `🌅 ${mu.name} volteó boca arriba "${card.name}" (${item.name}): lista para usar.`
              : `📜 ${mu.name} usó "${card.name}" (${item.name}) y la volteó boca abajo: ${card.description}`
            : `🎴 ${mu.name} colocó "${card.name}" (${item.name}) ${nextFaceUp ? 'boca arriba' : 'boca abajo'}.`,
        },
      }
    );
    showToast(
      isTrickArrowReveal
        ? `🏹 ON REVEAL: ${card.name} activada`
        : deck.kind === 'one_shot'
        ? nextFaceUp
          ? `🌅 One-Shot "${card.name}" boca arriba`
          : `📜 One-Shot "${card.name}" usada (boca abajo)`
        : `🎴 ${card.name} → ${nextFaceUp ? 'boca arriba' : 'boca abajo'}`
    );
  };

  // Pick / Swap which Trick Arrow cards (up to 3) or Utility Belt One-Shot are loaded in the deck!
  const handleToggleDeckCard = (mu: MatchUnitState, itemId: string, poolCardId: string) => {
    const item = (mu.equippedItems ?? []).find((i) => i.id === itemId);
    const deck = item?.cardDeck;
    if (!item || !deck) return;
    const poolCard = deck.pool.find((c) => c.id === poolCardId);
    if (!poolCard) return;

    const already = deck.selected.some((c) => c.id === poolCardId);
    let nextSelected = deck.selected;
    if (deck.maxCards === 1) {
      nextSelected = [{ ...poolCard, faceUp: deck.kind === 'one_shot', used: false }];
    } else if (already) {
      nextSelected = deck.selected.filter((c) => c.id !== poolCardId);
    } else if (deck.selected.length < deck.maxCards) {
      nextSelected = [...deck.selected, { ...poolCard, faceUp: false, used: false }];
    } else {
      showToast(`Máximo ${deck.maxCards} cartas: quitá una primero para cambiarla.`);
      return;
    }

    updateUnitInAnyPlayer(
      mu.instanceId,
      (u) => ({
        ...u,
        equippedItems: (u.equippedItems ?? []).map((eq) =>
          eq.id !== itemId || !eq.cardDeck
            ? eq
            : { ...eq, cardDeck: { ...eq.cardDeck, selected: nextSelected } }
        ),
      }),
      {
        log: {
          category: 'power',
          message: `🏹 ${mu.name} actualizó las cartas de ${item.name}: ${
            nextSelected.map((c) => c.name).join(', ') || 'ninguna'
          }.`,
        },
      }
    );
  };

  // Swap swappable equipment from outside the game (e.g., Batarang ffgc026 <-> ffgc536 <-> ffgc538!)
  const handleSwapEquippedCard = async (
    mu: MatchUnitState,
    itemId: string,
    targetUnitId: string
  ) => {
    const oldItem = (mu.equippedItems ?? []).find((i) => i.id === itemId);
    if (!oldItem || mu.isKO) return;
    setSwappingEqId(targetUnitId);
    try {
      const detail = await clientFetchUnitDetail(targetUnitId).catch(() => null);
      if (!detail) {
        showToast('No se pudo cargar la versión alternativa del equipamiento');
        return;
      }
      const parsed = parseEquipmentFromUnit(detail);
      const swapped: EquippedItem = {
        id: itemId,
        unitId: detail.id,
        unitCode: detail.unit_code,
        name: `${detail.name} [${detail.unit_code}]`,
        effect: parsed.effect,
        points: oldItem.points,
        freeCost: oldItem.freeCost,
        imageUrl: detail.image_url,
        modifiers: parsed.modifiers,
        grantedPowers: parsed.grantedPowers,
        minRange: parsed.minRange,
        giantReach: parsed.giantReach,
        modes: parsed.modes,
        activeModeId: parsed.activeModeId,
        hasWheelRoll: parsed.hasWheelRoll,
        wheelType: parsed.wheelType,
        beginningTrigger: parsed.beginningTrigger,
        actionEffect: parsed.actionEffect,
        onHitEffect: parsed.onHitEffect,
        healsOnClear: parsed.healsOnClear,
        allowMultipleEquip: parsed.allowMultipleEquip,
        sidelineEquipMinRoll: parsed.sidelineEquipMinRoll,
        cardDeck: parsed.cardDeck,
        swapEquipmentOptions: parsed.swapEquipmentOptions,
        swapEquipmentTiming: parsed.swapEquipmentTiming,
        constructPool: parsed.constructPool,
        generatedConstructIds: [],
        constructFreeWithKeyword: parsed.constructFreeWithKeyword,
        powerBoostNotes: parsed.powerBoostNotes,
      };
      updateUnitInAnyPlayer(
        mu.instanceId,
        (u) => ({
          ...u,
          equippedItems: (u.equippedItems ?? []).map((eq) => (eq.id === itemId ? swapped : eq)),
          usedFreePowersThisTurn: Array.from(
            new Set([...(u.usedFreePowersThisTurn ?? []), `eq-swap:${itemId}`, `eq-beg:${itemId}`])
          ),
        }),
        {
          log: {
            category: 'power',
            message: `🔄 ${mu.name} cambió equipamiento: ${oldItem.name} → ${swapped.name} (sin puntuar el anterior).`,
          },
        }
      );
      showToast(`🔄 Equipamiento cambiado a ${swapped.name}`);
    } finally {
      setSwappingEqId(null);
    }
  };

  // Spawn an official Lantern Ring Construct bystander (tracks no-repeat per game, POWER or FREE!)
  const handleSpawnEquipmentConstruct = async (
    mu: MatchUnitState,
    itemId: string,
    constructId: string,
    asFree: boolean
  ) => {
    const ownerId: 'p1' | 'p2' = p1.units.some((u) => u.instanceId === mu.instanceId) ? 'p1' : 'p2';
    const item = (mu.equippedItems ?? []).find((i) => i.id === itemId);
    if (!item || ownerId !== activePlayerId) {
      showToast('Solo podés generar Constructs en el turno de este jugador');
      return;
    }
    if (currentPhase !== 'actions') {
      showToast('Fuera de momento: los Constructs se generan en Fase 2 (Acciones)');
      return;
    }
    if ((item.generatedConstructIds ?? []).includes(constructId)) {
      showToast('Este Construct ya fue generado por esta figura en esta partida.');
      return;
    }
    if (!asFree) {
      if (mu.actedThisTurn) {
        showToast(`${mu.name} ya realizó su acción no-FREE este turno`);
        return;
      }
      if (mu.actionTokens >= 2) {
        showToast(`${mu.name} tiene 2 fichas (agotada)`);
        return;
      }
      if (actionsUsed >= actionLimit) {
        showToast(`Alcanzaste el límite de ${actionLimit} acciones este turno`);
        return;
      }
    } else if (mu.usedFreePowersThisTurn?.includes(`eq-construct:${itemId}`)) {
      showToast('Ya generaste un Construct este turno.');
      return;
    }

    setSpawningConstructId(constructId);
    try {
      let constructUnit = unitMap.get(constructId) ?? null;
      if (!constructUnit || constructUnit.dial.length === 0) {
        constructUnit = await clientFetchUnitDetail(constructId).catch(() => null);
      }
      if (!constructUnit) {
        showToast('No se pudo cargar el dial del Construct desde HCUnits');
        return;
      }
      setDetailedUnits((prev) => ({ ...prev, [constructUnit!.id]: constructUnit! }));
      cacheUnitOffline(constructUnit);

      const newMatchUnit: MatchUnitState = {
        instanceId: `const-${ownerId}-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
        unitId: constructUnit.id,
        unitCode: constructUnit.unit_code,
        imageUrl: constructUnit.image_url,
        name: constructUnit.name,
        points: 0,
        startingClick: constructUnit.dial[0]?.click ?? 1,
        currentClick: constructUnit.dial[0]?.click ?? 1,
        actionTokens: 0,
        actedThisTurn: false,
        usedFreePowersThisTurn: [],
        isKO: false,
        isGenerated: true,
        isBystander: true,
        generatedBy: `${mu.name} (${item.name})`,
        modifiers: { ...EMPTY_MODIFIERS },
        outwittedSlots: [],
        inHindering: false,
      };

      mutateMatch(
        (c1, c2) => {
          const apply = (pl: MatchPlayerState): MatchPlayerState => {
            if (pl.id !== ownerId) return pl;
            return {
              ...pl,
              units: [
                ...pl.units.map((u) =>
                  u.instanceId !== mu.instanceId
                    ? u
                    : {
                        ...u,
                        actionTokens: !asFree
                          ? (Math.min(2, u.actionTokens + 1) as 0 | 1 | 2)
                          : u.actionTokens,
                        actedThisTurn: !asFree ? true : u.actedThisTurn,
                        usedFreePowersThisTurn: Array.from(
                          new Set([...(u.usedFreePowersThisTurn ?? []), `eq-construct:${itemId}`])
                        ),
                        equippedItems: (u.equippedItems ?? []).map((eq) =>
                          eq.id !== itemId
                            ? eq
                            : {
                                ...eq,
                                generatedConstructIds: Array.from(
                                  new Set([...(eq.generatedConstructIds ?? []), constructId])
                                ),
                              }
                        ),
                      }
                ),
                newMatchUnit,
              ],
            };
          };
          return {
            p1: apply(c1),
            p2: apply(c2),
            actionsUsedDelta: !asFree ? 1 : 0,
          };
        },
        {
          category: 'power',
          message: `💍 ${mu.name} (${item.name}) generó Construct "${constructUnit.name}" (0 PV · ${
            asFree ? 'FREE por keyword' : 'POWER +1 ficha'
          }).`,
        }
      );
      setOpenConstructPickerId(null);
      showToast(`💍 Construct generado: ${constructUnit.name} (0 PV)`);
    } finally {
      setSpawningConstructId(null);
    }
  };

  // Determine match winner & summary for End-of-Match modal
  const p1AllKO = p1.units.length > 0 && p1.units.every((u) => u.isKO);
  const p2AllKO = p2.units.length > 0 && p2.units.every((u) => u.isKO);
  const matchWinnerInfo = (() => {
    if (bothSidesHaveUnits && p1AllKO && !p2AllKO) {
      return {
        winnerName: p2.name,
        reason: `Eliminación total de la fuerza de ${p1.name}`,
        isTie: false,
      };
    }
    if (bothSidesHaveUnits && p2AllKO && !p1AllKO) {
      return {
        winnerName: p1.name,
        reason: `Eliminación total de la fuerza de ${p2.name}`,
        isTie: false,
      };
    }
    if (p1VP > p2VP) {
      return {
        winnerName: p1.name,
        reason: `Mayor puntaje de victoria (${p1VP} PV vs ${p2VP} PV)`,
        isTie: false,
      };
    }
    if (p2VP > p1VP) {
      return {
        winnerName: p2.name,
        reason: `Mayor puntaje de victoria (${p2VP} PV vs ${p1VP} PV)`,
        isTie: false,
      };
    }
    return {
      winnerName: 'Empate',
      reason: `Igualados en ${p1VP} PV`,
      isTie: true,
    };
  })();

  const handleFinishMatch = () => {
    const summary = matchWinnerInfo.isTie
      ? `Partida finalizada en EMPATE (${p1VP} - ${p2VP} PV) en Turno #${matchSession.turnNumber}.`
      : `🏆 Partida finalizada · Ganador: ${matchWinnerInfo.winnerName} (${matchWinnerInfo.reason}).`;
    updateMatchSession((prev) => ({
      ...prev,
      finished: true,
      winnerSummary: summary,
      log: [
        {
          id: `log-end-${Date.now()}`,
          timestamp: new Date().toLocaleTimeString('es-AR', {
            hour: '2-digit',
            minute: '2-digit',
            second: '2-digit',
          }),
          turn: prev.turnNumber,
          playerName: 'Partida',
          category: 'system' as const,
          message: summary,
        },
        ...(prev.log ?? []),
      ].slice(0, 80),
    }));
    setEndMatchModalOpen(true);
    showToast(summary);
  };

  // Phase 1: Execute Leadership (rolls 1d6, on 5-6 opens ally token removal!)
  const handleRunLeadership = (leader: MatchUnitState) => {
    const roll = rollDie(6);
    const success = roll >= 5;
    updateUnitInAnyPlayer(
      leader.instanceId,
      (u) => ({
        ...u,
        usedFreePowersThisTurn: Array.from(new Set([...(u.usedFreePowersThisTurn ?? []), 'leadership'])),
      }),
      {
        log: {
          category: 'power',
          message: `Liderazgo (${leader.name}): lanzó 1d6 → [${roll}]. ${
            success
              ? '¡ÉXITO (5-6)! Elegí un aliado de menor costo para retirar 1 ficha de acción.'
              : 'Falló el retiro de ficha, pero mantiene +1 acción total este turno.'
          }`,
        },
      }
    );
    if (success) {
      setLeadershipSuccessUnitId(leader.instanceId);
      showToast(`👑 ¡Liderazgo ${roll}! Retirá 1 ficha a un aliado.`);
    } else {
      showToast(`Liderazgo sacó ${roll} (mantiene +1 acción este turno)`);
    }
  };

  const handleLeadershipRemoveToken = (ally: MatchUnitState) => {
    updateUnitInAnyPlayer(
      ally.instanceId,
      (u) => ({
        ...u,
        actionTokens: Math.max(0, u.actionTokens - 1) as 0 | 1 | 2,
      }),
      {
        log: {
          category: 'token',
          message: `Liderazgo retiró 1 ficha de acción de ${ally.name} (ahora ${Math.max(
            0,
            ally.actionTokens - 1
          )} ficha/s).`,
        },
      }
    );
    setLeadershipSuccessUnitId(null);
    showToast(`Ficha retirada de ${ally.name}`);
  };

  // Phase 1: Execute Willpower (rolls 1d6; 3-6 for Great Size, 4-6 with Lantern Ring +1 boost, 5-6 standard!)
  const handleRunWillpower = (unitState: MatchUnitState) => {
    const cat = unitMap.get(unitState.unitId);
    const sizeProf = cat ? getUnitSizeProfile(cat) : null;
    const click = cat?.dial.find((d) => d.click === unitState.currentClick) ?? null;
    const activeP = getActivePowerIds(click, unitState.outwittedSlots);
    const eqBonuses = getActiveEquipmentBonuses(unitState.equippedItems);
    const hasRingBoost = eqBonuses.hasWillpowerBoost && activeP.defense === 'willpower';
    const threshold = sizeProf?.hasGreatSize ? 3 : hasRingBoost ? 4 : 5;
    const rangeLabel =
      threshold === 3 ? '3-6 · Great Size' : threshold === 4 ? '4-6 · Anillo +1' : '5-6';
    const roll = rollDie(6);
    const success = roll >= threshold;
    updateUnitInAnyPlayer(
      unitState.instanceId,
      (u) => ({
        ...u,
        actionTokens: success ? (Math.max(0, u.actionTokens - 1) as 0 | 1 | 2) : u.actionTokens,
        usedFreePowersThisTurn: Array.from(new Set([...(u.usedFreePowersThisTurn ?? []), 'willpower'])),
      }),
      {
        log: {
          category: 'power',
          message: `Fuerza de Voluntad (${unitState.name}${
            threshold === 3 ? ' · Great Size' : threshold === 4 ? ' · Anillo +1' : ''
          }): lanzó 1d6 → [${roll}]. ${
            success
              ? `¡ÉXITO (${rangeLabel})! Retiró 1 ficha de acción.`
              : `Falló (necesitaba ${rangeLabel}).`
          }`,
        },
      }
    );
    showToast(
      success
        ? `✨ ¡Willpower ${roll} (${rangeLabel})! Se retiró 1 ficha de ${unitState.name}`
        : `Willpower sacó ${roll} (necesitaba ${rangeLabel})`
    );
  };

  // Legacy / Trait Colossal Stamina: take 1 unavoidable damage to unlock 1 costed action even with 2 tokens (won't clear this turn)
  const handleActivateColossalStamina = (mu: MatchUnitState) => {
    const cat = unitMap.get(mu.unitId);
    if (!cat || mu.isKO || mu.actionTokens < 2 || mu.actedThisTurn) return;
    const { nextClick, hitStopClick, isKO } = applyDamageWithStopRule(cat.dial, mu.currentClick, 1);
    updateUnitInAnyPlayer(
      mu.instanceId,
      (u) => ({
        ...u,
        currentClick: nextClick,
        isKO,
        colossalStaminaActive: !isKO,
      }),
      {
        log: {
          category: isKO ? 'ko' : 'power',
          message: isKO
            ? `💀 Colossal Stamina (${mu.name}): el 1 de daño inevitable lo dejó KO.`
            : `⚡ Colossal Stamina (${mu.name}): recibió 1 daño inevitable (→ Clic ${nextClick}${
                hitStopClick ? ' · STOP' : ''
              }) y habilitó 1 acción con costo teniendo 2 fichas (no limpiará fichas este turno).`,
        },
      }
    );
    if (isKO) {
      triggerPostKoEffects(mu);
      showToast(`💀 ${mu.name} quedó KO por el daño de Colossal Stamina`);
    } else {
      showToast(`⚡ Colossal Stamina lista: elegí la acción de ${mu.name} (1 daño inevitable aplicado)`);
    }
  };

  // Manual token change with clean action tracking
  const setTokens = (mu: MatchUnitState, nextTokens: 0 | 1 | 2) => {
    const increased = nextTokens > mu.actionTokens;
    const decreased = nextTokens < mu.actionTokens;
    updateUnitInAnyPlayer(
      mu.instanceId,
      (u) => ({
        ...u,
        actionTokens: nextTokens,
        actedThisTurn: nextTokens === 0 ? false : increased ? true : u.actedThisTurn,
      }),
      {
        actionsUsedDelta:
          isSelectedOwnedByActivePlayer || activePlayer.units.some((x) => x.instanceId === mu.instanceId)
            ? increased
              ? 1
              : decreased && mu.actedThisTurn
              ? -1
              : 0
            : 0,
        log: {
          category: 'token',
          message: `${mu.name}: fichas de acción cambiadas a ${nextTokens}.`,
        },
      }
    );
  };

  // Direct click / damage controls with STOP protection, power announcements, KO equipment/object drop, Super Strength check & KO triggers
  const setUnitClick = (mu: MatchUnitState, nextClick: number, maxClicks: number) => {
    const cat = unitMap.get(mu.unitId);
    const isKO =
      cat && cat.dial.length > 0
        ? !cat.dial.some((d) => d.click === nextClick)
        : nextClick > maxClicks;
    const becameKO = !mu.isKO && isKO;
    const powersNote =
      !isKO && cat ? describeClickPowersSummary(cat, nextClick, mu.outwittedSlots).join(', ') : '';
    const droppedItems = isKO ? mu.equippedItems ?? [] : [];
    const dropCheck = shouldAutoDropHeldObjectOnClick(cat, mu, nextClick, isKO);
    const droppedHeldObj = dropCheck.mustDrop ? mu.heldObject ?? null : null;
    const heldDropMsg = droppedHeldObj
      ? dropCheck.reason === 'lost_super_strength'
        ? ` ⚠️ Perdió Super Fuerza → soltó "${droppedHeldObj.name}" en el mapa.`
        : ` 📦 Soltó "${droppedHeldObj.name}" en el mapa (disponible para recoger).`
      : '';
    const dropMsg =
      droppedItems.length > 0
        ? ` 🎒 Soltó equipo en el mapa: ${droppedItems.map((i) => i.name).join(', ')} (Regla 2026 · disponible para equipar).`
        : '';
    const vpLabel = mu.isGenerated || mu.points === 0 ? '0 PV · generado' : `${mu.points} PV para el rival`;
    const returnedReserve: TeamEquipment[] = droppedItems.map((i) =>
      equippedToReserve(i, 'ko-drop')
    );

    mutateMatch(
      (c1, c2, curObjs) => {
        const ownerIsP1 = c1.units.some((u) => u.instanceId === mu.instanceId);
        const patchUnit = (u: MatchUnitState) =>
          u.instanceId === mu.instanceId
            ? {
                ...u,
                currentClick: nextClick,
                isKO,
                equippedItems: isKO ? [] : u.equippedItems,
                heldObject: droppedHeldObj ? null : u.heldObject,
              }
            : u;
        const nextObjs = droppedHeldObj
          ? curObjs.map((o) =>
              o.id === droppedHeldObj.id
                ? { ...o, status: 'on_map' as const, heldByInstanceId: undefined }
                : o
            )
          : curObjs;
        return {
          p1: {
            ...c1,
            units: c1.units.map(patchUnit),
            teamEquipment:
              ownerIsP1 && returnedReserve.length > 0
                ? [...(c1.teamEquipment ?? []), ...returnedReserve]
                : c1.teamEquipment,
          },
          p2: {
            ...c2,
            units: c2.units.map(patchUnit),
            teamEquipment:
              !ownerIsP1 && returnedReserve.length > 0
                ? [...(c2.teamEquipment ?? []), ...returnedReserve]
                : c2.teamEquipment,
          },
          mapObjects: nextObjs,
        };
      },
      {
        category: isKO ? 'ko' : 'damage',
        message: isKO
          ? `💀 ${mu.name} quedó en KO (${vpLabel}).${dropMsg}${heldDropMsg}`
          : `${mu.name} pasó al clic ${nextClick}${
              powersNote ? ` · Poderes activos: ${powersNote}` : ''
            }.${heldDropMsg}`,
      }
    );
    if (becameKO) {
      triggerPostKoEffects(mu);
    }
    if (droppedHeldObj && dropCheck.reason === 'lost_super_strength') {
      showToast(`⚠️ ${mu.name} perdió Super Fuerza y soltó ${droppedHeldObj.name} en el mapa`);
    } else if (!isKO && powersNote && nextClick !== mu.currentClick) {
      showToast(`${mu.name} C${nextClick}: ${powersNote}`);
    } else if (isKO && (dropMsg || heldDropMsg)) {
      showToast(`💀 ${mu.name} KO · Soltó objeto(s) en el mapa`);
    }
  };

  const applyDamageWithStop = (mu: MatchUnitState, amount: number, reason?: string) => {
    const cat = unitMap.get(mu.unitId);
    if (mu.isKO || amount <= 0) return;
    if (!cat || !cat.dial || cat.dial.length === 0) {
      showToast('Esperá a que termine de cargar el dial completo de esta figura');
      return;
    }
    const { nextClick, hitStopClick, isKO } = applyDamageWithStopRule(
      cat.dial,
      mu.currentClick,
      amount
    );
    const powersNote = !isKO
      ? describeClickPowersSummary(cat, nextClick, mu.outwittedSlots).join(', ')
      : '';
    const droppedItems = isKO ? mu.equippedItems ?? [] : [];
    const dropCheck = shouldAutoDropHeldObjectOnClick(cat, mu, nextClick, isKO);
    const droppedHeldObj = dropCheck.mustDrop ? mu.heldObject ?? null : null;
    const heldDropMsg = droppedHeldObj
      ? dropCheck.reason === 'lost_super_strength'
        ? ` ⚠️ Perdió Super Fuerza → soltó "${droppedHeldObj.name}" en el mapa.`
        : ` 📦 Soltó "${droppedHeldObj.name}" en el mapa (disponible para recoger).`
      : '';
    const dropMsg =
      droppedItems.length > 0
        ? ` 🎒 Soltó equipo en el mapa: ${droppedItems.map((i) => i.name).join(', ')} (Regla 2026 · disponible para equipar).`
        : '';
    const vpText = mu.isGenerated || mu.points === 0 ? '0 PV' : `+${mu.points} PV`;
    const returnedReserve: TeamEquipment[] = droppedItems.map((i) =>
      equippedToReserve(i, 'ko-drop')
    );

    mutateMatch(
      (c1, c2, curObjs) => {
        const ownerIsP1 = c1.units.some((u) => u.instanceId === mu.instanceId);
        const patchUnit = (u: MatchUnitState) =>
          u.instanceId === mu.instanceId
            ? {
                ...u,
                currentClick: nextClick,
                isKO,
                equippedItems: isKO ? [] : u.equippedItems,
                heldObject: droppedHeldObj ? null : u.heldObject,
              }
            : u;
        const nextObjs = droppedHeldObj
          ? curObjs.map((o) =>
              o.id === droppedHeldObj.id
                ? { ...o, status: 'on_map' as const, heldByInstanceId: undefined }
                : o
            )
          : curObjs;
        return {
          p1: {
            ...c1,
            units: c1.units.map(patchUnit),
            teamEquipment:
              ownerIsP1 && returnedReserve.length > 0
                ? [...(c1.teamEquipment ?? []), ...returnedReserve]
                : c1.teamEquipment,
          },
          p2: {
            ...c2,
            units: c2.units.map(patchUnit),
            teamEquipment:
              !ownerIsP1 && returnedReserve.length > 0
                ? [...(c2.teamEquipment ?? []), ...returnedReserve]
                : c2.teamEquipment,
          },
          mapObjects: nextObjs,
        };
      },
      {
        category: isKO ? 'ko' : 'damage',
        message: isKO
          ? `💀 ${mu.name} recibió ${amount} daño${reason ? ` (${reason})` : ''} → ¡KO! (${vpText}).${dropMsg}${heldDropMsg}`
          : hitStopClick !== null
          ? `🛑 ${mu.name} recibió ${amount} daño${reason ? ` (${reason})` : ''} → ¡FRENO EN STOP (Clic ${hitStopClick})! Poderes: ${powersNote}${heldDropMsg}`
          : `${mu.name} recibió ${amount} daño${reason ? ` (${reason})` : ''} → Clic ${nextClick} · Poderes: ${powersNote}${heldDropMsg}`,
      }
    );
    if (isKO) {
      triggerPostKoEffects(mu);
    }
    if (droppedHeldObj && dropCheck.reason === 'lost_super_strength') {
      showToast(`⚠️ ${mu.name} perdió Super Fuerza y soltó ${droppedHeldObj.name} en el mapa`);
    } else if (hitStopClick !== null) {
      showToast(`🛑 ¡STOP clic ${hitStopClick} en ${mu.name}! (${powersNote})`);
    } else if (isKO) {
      showToast(`💀 ¡${mu.name} KO! (${vpText})${droppedItems.length || droppedHeldObj ? ' · soltó objeto(s)' : ''}`);
    } else if (powersNote) {
      showToast(`${mu.name} → C${nextClick}: ${powersNote}`);
    }
  };

  // Map Objects Handlers: Pick up (during Move/Sidestep), Drop/Disarm, Destroy, Consume, Add to Map, Destroy Equipment (KO)
  const handlePickUpMapObject = (mu: MatchUnitState, objId: string) => {
    const obj = mapObjects.find((o) => o.id === objId);
    if (!obj) return;
    const cat = unitMap.get(mu.unitId);
    const check = canUnitPickUpMapObject(cat, mu, obj);
    if (!check.allowed) {
      showToast(check.reason ?? 'No puede levantar este objeto');
      return;
    }
    const heldCopy: MapObject = { ...obj, status: 'held', heldByInstanceId: mu.instanceId };
    mutateMatch(
      (c1, c2, curObjs) => {
        const patchUnit = (u: MatchUnitState) =>
          u.instanceId === mu.instanceId ? { ...u, heldObject: heldCopy } : u;
        return {
          p1: { ...c1, units: c1.units.map(patchUnit) },
          p2: { ...c2, units: c2.units.map(patchUnit) },
          mapObjects: curObjs.map((o) => (o.id === objId ? heldCopy : o)),
        };
      },
      {
        category: 'action',
        message: `📦 ${mu.name} agarró "${obj.name}" del mapa (${
          obj.kind === 'consumable'
            ? obj.consumeHealClicks
              ? `Consumible · cura ${obj.consumeHealClicks} clic`
              : `Consumible · ${obj.consumeBuffNote ?? 'efecto'}`
            : `+${obj.closeDamageBonus} CLOSE · Arrojar Rango ${obj.throwRange} (${obj.throwDamage} daño)`
        }).`,
      }
    );
    setPickupPrompt(null);
    showToast(`📦 ${mu.name} agarró ${obj.name}`);
  };

  const handleDropOrDestroyHeldObject = (
    mu: MatchUnitState,
    mode: 'drop' | 'disarm_drop' | 'destroy' | 'disarm_destroy'
  ) => {
    const obj = mu.heldObject;
    if (!obj) return;
    const isDestroy = mode === 'destroy' || mode === 'disarm_destroy';
    if (isDestroy && obj.indestructible && mode === 'destroy') {
      showToast(
        `🛡️ "${obj.name}" es INDESTRUCTIBLE (Regla 2026): no se destruye por acciones normales de Destruir (solo usándolo en ataque o por habilidad que lo indique).`
      );
      return;
    }
    const nextStatus: MapObject['status'] = isDestroy
      ? obj.turnsIntoDebris
        ? 'debris'
        : 'destroyed'
      : 'on_map';

    mutateMatch(
      (c1, c2, curObjs) => {
        const patchUnit = (u: MatchUnitState) =>
          u.instanceId === mu.instanceId ? { ...u, heldObject: null } : u;
        return {
          p1: { ...c1, units: c1.units.map(patchUnit) },
          p2: { ...c2, units: c2.units.map(patchUnit) },
          mapObjects: curObjs.map((o) =>
            o.id === obj.id ? { ...o, status: nextStatus, heldByInstanceId: undefined } : o
          ),
        };
      },
      {
        category: 'action',
        message:
          mode === 'disarm_destroy'
            ? `💥 Desarme / Destrucción: "${obj.name}" de ${mu.name} fue DESTRUIDO${
                obj.turnsIntoDebris ? ' (dejó Escombros / Debris)' : ''
              }.`
            : mode === 'destroy'
            ? `💥 "${obj.name}" que sostenía ${mu.name} fue destruido${
                obj.turnsIntoDebris ? ' (convertido en Escombros / Debris)' : ''
              }.`
            : mode === 'disarm_drop'
            ? `🫳 Desarme rival: ${mu.name} soltó "${obj.name}" en el mapa (disponible para recoger).`
            : `📦 ${mu.name} soltó "${obj.name}" en el mapa (disponible para recoger).`,
      }
    );
    showToast(
      isDestroy
        ? `💥 ${obj.name} destruido${obj.turnsIntoDebris ? ' → Debris' : ''}`
        : `📦 ${obj.name} soltado en el mapa`
    );
  };

  const handleConsumeHeldObject = (mu: MatchUnitState) => {
    const obj = mu.heldObject;
    if (!obj || obj.kind !== 'consumable') return;
    const cat = unitMap.get(mu.unitId);
    const nextClick =
      obj.consumeHealClicks && cat && cat.dial.length > 0
        ? getPreviousValidClick(cat.dial, mu.currentClick, obj.consumeHealClicks)
        : mu.currentClick;
    const appliesBuff = !obj.consumeHealClicks && Boolean(obj.consumeBuffNote);
    const effectIdBase = `ef-cons-${Date.now()}`;

    mutateMatch(
      (c1, c2, curObjs) => {
        const patchUnit = (u: MatchUnitState) => {
          if (u.instanceId !== mu.instanceId) return u;
          const curMods = u.modifiers ?? { ...EMPTY_MODIFIERS };
          const nextMods = appliesBuff
            ? {
                ...curMods,
                attack: Math.min(3, (curMods.attack ?? 0) + 1),
                damage: Math.min(3, (curMods.damage ?? 0) + 1),
              }
            : curMods;
          const nextTimed = appliesBuff
            ? [
                ...(u.timedEffects ?? []),
                {
                  id: `${effectIdBase}-a`,
                  kind: 'perplex' as const,
                  slot: 'attack' as const,
                  delta: 1,
                  expiresOnPlayerId: activePlayerId,
                },
                {
                  id: `${effectIdBase}-d`,
                  kind: 'perplex' as const,
                  slot: 'damage' as const,
                  delta: 1,
                  expiresOnPlayerId: activePlayerId,
                },
              ]
            : u.timedEffects;
          return {
            ...u,
            currentClick: nextClick,
            heldObject: null,
            modifiers: nextMods,
            timedEffects: nextTimed,
          };
        };
        return {
          p1: { ...c1, units: c1.units.map(patchUnit) },
          p2: { ...c2, units: c2.units.map(patchUnit) },
          mapObjects: curObjs.map((o) =>
            o.id === obj.id
              ? { ...o, status: 'destroyed' as const, heldByInstanceId: undefined }
              : o
          ),
        };
      },
      {
        category: 'power',
        message: `🧪 ${mu.name} consumió "${obj.name}" (${
          obj.consumeHealClicks
            ? `curó ${obj.consumeHealClicks} clic → C${nextClick}`
            : obj.consumeBuffNote ?? 'efecto aplicado'
        }) y el objeto se destruyó.`,
      }
    );
    showToast(`🧪 ${mu.name} consumió ${obj.name} (destruido)`);
  };

  const handleAddMapObjectToTable = (preset: MapObjectPreset) => {
    const newObj: MapObject = {
      id: `mapobj-${preset.kind}-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
      kind: preset.kind,
      name: preset.name,
      description: preset.description,
      requiresSuperStrength: preset.requiresSuperStrength,
      closeDamageBonus: preset.closeDamageBonus,
      throwRange: preset.throwRange,
      throwDamage: preset.throwDamage,
      destroyOnUse: preset.destroyOnUse,
      turnsIntoDebris: preset.turnsIntoDebris,
      indestructible: preset.indestructible,
      consumeHealClicks: preset.consumeHealClicks,
      consumeBuffNote: preset.consumeBuffNote,
      status: 'on_map',
    };
    mutateMatch(
      (_c1, _c2, curObjs) => ({ mapObjects: [...curObjs, newObj] }),
      {
        category: 'system',
        message: `🗺️ Se colocó "${newObj.name}" en el mapa.`,
      }
    );
    showToast(`🗺️ ${newObj.name} agregado al mapa`);
  };

  const handleDestroyMapObjectOnMap = (objId: string) => {
    const obj = mapObjects.find((o) => o.id === objId);
    if (!obj) return;
    if (obj.indestructible) {
      showToast(`🛡️ "${obj.name}" es INDESTRUCTIBLE (no puede destruirse en el mapa).`);
      return;
    }
    const nextStatus: MapObject['status'] = obj.turnsIntoDebris ? 'debris' : 'destroyed';
    mutateMatch(
      (_c1, _c2, curObjs) => ({
        mapObjects: curObjs.map((o) => (o.id === objId ? { ...o, status: nextStatus } : o)),
      }),
      {
        category: 'action',
        message: `💥 "${obj.name}" fue destruido en el mapa${
          obj.turnsIntoDebris ? ' (convertido en Escombros / Debris)' : ''
        }.`,
      }
    );
    showToast(`💥 ${obj.name} destruido${obj.turnsIntoDebris ? ' → Debris' : ''}`);
  };

  // Enemy Disarm / Destroy Equipment (Unequip · KO — removes equipment from game permanently!)
  const handleDestroyEquippedItem = (mu: MatchUnitState, itemId: string) => {
    const target = (mu.equippedItems ?? []).find((i) => i.id === itemId);
    if (!target) return;
    updateUnitInAnyPlayer(
      mu.instanceId,
      (u) => ({
        ...u,
        equippedItems: (u.equippedItems ?? []).filter((i) => i.id !== itemId),
      }),
      {
        log: {
          category: 'power',
          message: `💥 Desarme / Destrucción (Unequip · KO): "${target.name}" equipado en ${mu.name} fue destruido y retirado de la partida.`,
        },
      }
    );
    showToast(`💥 Equipo "${target.name}" destruido (Unequip · KO)`);
  };

  // External / Map damage (knockback crash, destroyed terrain, map hazard) with reducer awareness!
  const handleApplyExternalDamage = (
    mu: MatchUnitState,
    rawAmount: number,
    damageType: 'normal' | 'penetrating' | 'unavoidable',
    reason: string
  ) => {
    const cat = unitMap.get(mu.unitId);
    if (!cat || !cat.dial.length) {
      showToast('Esperá a que cargue el dial de la figura');
      return;
    }
    if (mu.isKO) {
      showToast(`${mu.name} ya está en KO`);
      return;
    }
    const clickObj = cat.dial.find((d) => d.click === mu.currentClick) ?? null;
    if (damageType === 'unavoidable') {
      applyDamageWithStop(mu, rawAmount, `${reason} · inevitable`);
      return;
    }
    const { finalDamage, reducerNote } = calculateDamageAfterReducers(
      rawAmount,
      damageType === 'penetrating',
      clickObj,
      mu.outwittedSlots,
      false,
      getActiveEquipmentBonuses(mu.equippedItems).grantedPowerIds
    );
    if (finalDamage <= 0) {
      mutateMatch(
        () => ({}),
        {
          category: 'damage',
          message: `🛡️ ${mu.name} redujo a 0 el daño externo de ${rawAmount} (${reason}${
            reducerNote ? ` · ${reducerNote}` : ''
          }).`,
        }
      );
      showToast(`🛡️ ${mu.name} redujo el daño (${reason}) a 0`);
      return;
    }
    applyDamageWithStop(
      mu,
      finalDamage,
      `${reason}${damageType === 'penetrating' ? ' · penetrante' : ''}${
        reducerNote ? ` · ${reducerNote}` : ''
      }`
    );
  };

  // External / Map healing (works even on sparse dials like mot012 and revives from KO safely!)
  const handleExternalHeal = (mu: MatchUnitState, healClicks: number, reason: string) => {
    const cat = unitMap.get(mu.unitId);
    if (!cat || !cat.dial.length) return;
    const maxClickNum = getMaxClickNumber(cat.dial);
    const baseClick = mu.isKO ? maxClickNum + 1 : mu.currentClick;
    const nextClick = getPreviousValidClick(cat.dial, baseClick, healClicks);
    const powersNote = describeClickPowersSummary(cat, nextClick, mu.outwittedSlots).join(', ');
    updateUnitInAnyPlayer(
      mu.instanceId,
      (u) => ({ ...u, currentClick: nextClick, isKO: false }),
      {
        log: {
          category: 'power',
          message: `💚 Curación (${reason}): ${mu.name} curó ${healClicks} clic(s) → Clic ${nextClick}/${maxClickNum} · Poderes: ${powersNote}`,
        },
      }
    );
    showToast(`💚 ${mu.name} curó a C${nextClick}: ${powersNote}`);
  };

  // Equip / Unequip Map Objects (2026 Rules: warns if equipping >1, drops unequipped back onto map reserve!)
  const handleEquipItem = (
    mu: MatchUnitState,
    item: Omit<EquippedItem, 'id'>
  ) => {
    const alreadyEquippedCount = mu.equippedItems?.length ?? 0;
    const newItem: EquippedItem = {
      id: `eq-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
      ...item,
    };
    const modTxt = formatItemModifiers(item.modifiers);
    updateUnitInAnyPlayer(
      mu.instanceId,
      (u) => ({
        ...u,
        equippedItems: [...(u.equippedItems ?? []), newItem],
      }),
      {
        log: {
          category: 'power',
          message: `🎒 ${mu.name} equipó "${item.name}"${modTxt ? ` (${modTxt})` : ''}${
            item.effect ? ` — ${item.effect}` : ''
          } [Regla 2026].`,
        },
      }
    );
    showToast(
      alreadyEquippedCount >= 1 && !item.allowMultipleEquip
        ? `⚠️ ${mu.name} equipó ${item.name} (Regla 2026: normalmente 1 equipo a la vez; soltá el anterior si reemplaza)`
        : `🎒 ${mu.name} equipó ${item.name}`
    );
  };

  const handleUnequipItem = (mu: MatchUnitState, itemId: string) => {
    const target = (mu.equippedItems ?? []).find((i) => i.id === itemId);
    if (!target) return;
    const ownerId: 'p1' | 'p2' = p1.units.some((u) => u.instanceId === mu.instanceId) ? 'p1' : 'p2';
    const returnedToMap: TeamEquipment = equippedToReserve(target, 'drop');
    mutateMatch(
      (c1, c2) => {
        const drop = (pl: MatchPlayerState): MatchPlayerState => {
          if (pl.id !== ownerId) return pl;
          return {
            ...pl,
            teamEquipment: [...(pl.teamEquipment ?? []), returnedToMap],
            units: pl.units.map((u) =>
              u.instanceId === mu.instanceId
                ? { ...u, equippedItems: (u.equippedItems ?? []).filter((i) => i.id !== itemId) }
                : u
            ),
          };
        };
        return { p1: drop(c1), p2: drop(c2) };
      },
      {
        category: 'power',
        message: `📦 ${mu.name} soltó "${target.name}" en el mapa (Regla 2026: quedó en la reserva del mapa para que otra figura lo levante).`,
      }
    );
    showToast(`📦 ${target.name} soltado en el mapa (disponible para equipar)`);
  };

  // Execute Contextual Action from Dial!
  const handleSelectAction = (action: ContextualUnitAction) => {
    if (!validSelectedUnit || !activeUnitCatalog || !action.canExecute) return;
    if (pendingAttack && !pendingAttack.applied) {
      showToast('Resolvé primero el ataque en curso antes de iniciar otra acción');
      return;
    }
    setPendingAttack(null);

    if (action.id === 'leadership') {
      handleRunLeadership(validSelectedUnit);
      return;
    }
    if (action.id === 'willpower') {
      handleRunWillpower(validSelectedUnit);
      return;
    }
    if (action.id === 'obj-consume') {
      handleConsumeHeldObject(validSelectedUnit);
      return;
    }
    if (action.id.startsWith('eq-wheel:')) {
      handleRollEquipmentWheel(validSelectedUnit, action.id.slice('eq-wheel:'.length));
      return;
    }
    if (action.id.startsWith('eq-swap:')) {
      const itemId = action.id.slice('eq-swap:'.length);
      const item = (validSelectedUnit.equippedItems ?? []).find((i) => i.id === itemId);
      const firstSwap = item?.swapEquipmentOptions?.[0];
      if (firstSwap) {
        handleSwapEquippedCard(validSelectedUnit, itemId, firstSwap.id);
      }
      return;
    }
    if (action.id.startsWith('eq-construct:')) {
      const itemId = action.id.slice('eq-construct:'.length);
      setOpenConstructPickerId((cur) => (cur === itemId ? null : itemId));
      showToast('💍 Elegí qué Construct generar en el panel de Equipamiento Activo arriba');
      return;
    }
    if (action.id.startsWith('eq-beg:')) {
      updateUnitInAnyPlayer(
        validSelectedUnit.instanceId,
        (u) => ({
          ...u,
          usedFreePowersThisTurn: Array.from(
            new Set([...(u.usedFreePowersThisTurn ?? []), action.id])
          ),
        }),
        {
          log: {
            category: 'power',
            message: `🌅 ${validSelectedUnit.name} activó ${action.label}: ${action.description}`,
          },
        }
      );
      showToast(`🌅 ${action.label} activado`);
      return;
    }
    if (action.id.startsWith('eq-action:') && action.requiresTarget === 'none') {
      let rollSummary = '';
      if (action.rollHint === 'coin') {
        const c = flipCoin();
        rollSummary = ` → 🪙 Moneda: ${c.side.toUpperCase()}`;
      } else if (action.rollHint === 'd6') {
        rollSummary = ` → 🎲 1d6: [${rollDie(6)}]`;
      } else if (action.rollHint === '2d6') {
        const d1 = rollDie(6);
        const d2 = rollDie(6);
        rollSummary = ` → 🎲 2d6: [${d1}, ${d2}] = ${d1 + d2}`;
      }
      const nextTokens = action.costsActionToken
        ? (Math.min(2, validSelectedUnit.actionTokens + 1) as 0 | 1 | 2)
        : validSelectedUnit.actionTokens;
      updateUnitInAnyPlayer(
        validSelectedUnit.instanceId,
        (u) => ({
          ...u,
          actionTokens: nextTokens,
          actedThisTurn: action.costsActionToken ? true : u.actedThisTurn,
          colossalStaminaActive: action.costsActionToken ? false : u.colossalStaminaActive,
          usedFreePowersThisTurn: !action.costsActionToken
            ? Array.from(new Set([...(u.usedFreePowersThisTurn ?? []), action.id]))
            : u.usedFreePowersThisTurn,
        }),
        {
          actionsUsedDelta: action.costsActionToken ? 1 : 0,
          log: {
            category: rollSummary ? 'dice' : 'power',
            message: `${validSelectedUnit.name} activó ${action.label}${rollSummary}.${
              action.costsActionToken ? ` (+1 ficha → ${nextTokens})` : ' (Acción FREE)'
            }`,
          },
        }
      );
      showToast(`${validSelectedUnit.name}: ${action.label}${rollSummary}`);
      return;
    }

    // Immediate non-targeted actions
    if (action.requiresTarget === 'none') {
      if (action.id === 'break_away') {
        if (action.hasAutoBreakAway) {
          mutateMatch(
            () => ({}),
            {
              category: 'action',
              message: `🏃 Break Away (${validSelectedUnit.name}): separación AUTOMÁTICA por poder de movimiento.`,
            }
          );
          showToast(`${validSelectedUnit.name}: Break Away automático`);
          return;
        }
        const d = rollDie(6);
        const bonus = action.hasPlasticity ? 2 : 0;
        const total = d + bonus;
        const ok = total >= 4;
        mutateMatch(
          () => ({}),
          {
            category: 'dice',
            message: `🏃 Break Away (${validSelectedUnit.name}): 1d6 [${d}]${
              bonus ? ' + 2 Plasticity' : ''
            } = ${total} → ${ok ? '¡SE SEPARA! (≥ 4)' : 'Atrapado (< 4)'}.`,
          }
        );
        showToast(ok ? `Break Away [${d}]: ¡Se separa!` : `Break Away [${d}]: Atrapado`);
        return;
      }

      if (
        action.id.startsWith('special:') ||
        action.id.startsWith('trait:') ||
        action.id.startsWith('inherited:')
      ) {
        let rollSummary = '';
        if (action.rollHint === 'coin') {
          const c = flipCoin();
          rollSummary = ` → 🪙 Moneda: ${c.side.toUpperCase()}`;
          showToast(`${action.label}: 🪙 ¡${c.side}!`);
        } else if (action.rollHint === 'd6') {
          const d = rollDie(6);
          rollSummary = ` → 🎲 1d6: [${d}]`;
          showToast(`${action.label}: 🎲 sacó ${d}`);
        } else if (action.rollHint === '2d6') {
          const d1 = rollDie(6);
          const d2 = rollDie(6);
          rollSummary = ` → 🎲 2d6: [${d1}, ${d2}] = ${d1 + d2}`;
          showToast(`${action.label}: 🎲 sacó ${d1 + d2}`);
        } else {
          showToast(`${validSelectedUnit.name}: ${action.label}`);
        }

        const nextTokens = action.costsActionToken
          ? (Math.min(2, validSelectedUnit.actionTokens + 1) as 0 | 1 | 2)
          : validSelectedUnit.actionTokens;

        updateUnitInAnyPlayer(
          validSelectedUnit.instanceId,
          (u) => ({
            ...u,
            actionTokens: nextTokens,
            actedThisTurn: action.costsActionToken ? true : u.actedThisTurn,
          }),
          {
            actionsUsedDelta: action.costsActionToken ? 1 : 0,
            log: {
              category: rollSummary ? 'dice' : 'power',
              message: `${validSelectedUnit.name} usó ${action.label}${rollSummary}.${
                action.costsActionToken ? ` (+1 ficha → ${nextTokens})` : ''
              }`,
            },
          }
        );
        return;
      }

      if (action.id === 'regeneration') {
        const d = rollDie(6);
        const healed = Math.max(0, d - 2);
        const nextClick = Math.max(1, validSelectedUnit.currentClick - healed);
        const nextTokens = Math.min(2, validSelectedUnit.actionTokens + 1) as 0 | 1 | 2;
        const powersNote = describeClickPowersSummary(
          activeUnitCatalog,
          nextClick,
          validSelectedUnit.outwittedSlots
        ).join(', ');
        updateUnitInAnyPlayer(
          validSelectedUnit.instanceId,
          (u) => ({
            ...u,
            currentClick: nextClick,
            actionTokens: nextTokens,
            actedThisTurn: true,
          }),
          {
            actionsUsedDelta: 1,
            log: {
              category: 'power',
              message: `Regeneración (${validSelectedUnit.name}): lanzó 1d6 → [${d}]. Curó ${healed} clic(s) → Clic ${nextClick} · Poderes: ${powersNote}. (+1 ficha)`,
            },
          }
        );
        showToast(
          healed > 0
            ? `💚 Regeneración [${d}]: curó ${healed} clic(s) → C${nextClick}`
            : `Regeneración [${d}]: sin curación`
        );
        return;
      }

      const nextTokens = action.costsActionToken
        ? (Math.min(2, validSelectedUnit.actionTokens + 1) as 0 | 1 | 2)
        : validSelectedUnit.actionTokens;
      const isMovementAction =
        action.kind === 'MOVE' ||
        action.id === 'move' ||
        action.id === 'sidestep' ||
        action.id === 'phasing_teleport';
      const leavingStartingArea =
        isMovementAction && matchSession.turnNumber <= 2 && !validSelectedUnit.leftStartingArea;

      updateUnitInAnyPlayer(
        validSelectedUnit.instanceId,
        (u) => ({
          ...u,
          actionTokens: nextTokens,
          actedThisTurn: action.costsActionToken ? true : u.actedThisTurn,
          colossalStaminaActive: action.costsActionToken ? false : u.colossalStaminaActive,
          movedThisTurn: isMovementAction ? true : u.movedThisTurn,
          leftStartingArea: isMovementAction ? true : u.leftStartingArea,
          usedFreePowersThisTurn: !action.costsActionToken
            ? Array.from(new Set([...(u.usedFreePowersThisTurn ?? []), action.id]))
            : u.usedFreePowersThisTurn,
        }),
        {
          actionsUsedDelta: action.costsActionToken ? 1 : 0,
          log: {
            category: 'action',
            message: `${validSelectedUnit.name} ejecutó ${action.label}.${
              action.costsActionToken ? ` (+1 ficha → ${nextTokens})` : ' (Acción FREE)'
            }${leavingStartingArea ? ' · Salió de zona de inicio (pierde Inmunidad T1).' : ''}`,
          },
        }
      );
      if (isMovementAction && !validSelectedUnit.heldObject && availableOnMapObjects.length > 0) {
        setPickupPrompt({
          unitInstanceId: validSelectedUnit.instanceId,
          unitName: validSelectedUnit.name,
          actionLabel: action.label,
        });
      }
      showToast(
        leavingStartingArea
          ? `${validSelectedUnit.name}: ${action.label} (salió de zona de inicio)`
          : `${validSelectedUnit.name}: ${action.label}`
      );
      return;
    }

    // Actions requiring target selection (Enemy / Ally / Any)
    setActiveAction(action);
    setUseBladesOpt(false);
    const enemyEligible = opponentPlayer.units.filter(
      (u) => !u.isKO && !isUnitFirstTurnImmune(u, matchSession.turnNumber)
    );
    const allyLiving = activePlayer.units.filter(
      (u) => !u.isKO && u.instanceId !== validSelectedUnit.instanceId
    );
    if (action.requiresTarget === 'enemy') {
      setSelectedTargetId(enemyEligible[0]?.instanceId ?? '');
    } else if (action.requiresTarget === 'ally') {
      setSelectedTargetId(allyLiving[0]?.instanceId ?? validSelectedUnit.instanceId);
    } else {
      setSelectedTargetId(validSelectedUnit.instanceId);
    }
  };

  // Resolve targeted action (Attack / Outwit / Perplex / Support / Poison / Force Blast / TK)
  const handleConfirmTargetedAction = () => {
    if (!activeAction || !validSelectedUnit || !activeUnitCatalog || !activeStats) return;

    const targetUnitState = allUnitsFlat.find((u) => u.instanceId === selectedTargetId);
    if (!targetUnitState) {
      showToast('Seleccioná una figura objetivo válida');
      return;
    }

    const isTargetEnemy = opponentPlayer.units.some(
      (u) => u.instanceId === targetUnitState.instanceId
    );
    if (isTargetEnemy && isUnitFirstTurnImmune(targetUnitState, matchSession.turnNumber)) {
      showToast(
        `🛡️ ${targetUnitState.name} tiene Inmunidad de Primer Turno (Regla 14.1): sigue en su zona de inicio y no puede ser objetivo.`
      );
      return;
    }

    // 1. Outwit (FREE — lasts until activePlayerId's next turn!)
    if (activeAction.id === 'outwit') {
      const effectId = `ef-ow-${Date.now()}`;
      mutateMatch(
        (c1, c2) => {
          const markUser = (u: MatchUnitState) =>
            u.instanceId === validSelectedUnit.instanceId
              ? {
                  ...u,
                  usedFreePowersThisTurn: Array.from(
                    new Set([...(u.usedFreePowersThisTurn ?? []), 'outwit'])
                  ),
                }
              : u;
          const applyOutwit = (u: MatchUnitState) =>
            u.instanceId === targetUnitState.instanceId
              ? {
                  ...u,
                  outwittedSlots: Array.from(new Set([...(u.outwittedSlots ?? []), outwitSlot])),
                  timedEffects: [
                    ...(u.timedEffects ?? []),
                    {
                      id: effectId,
                      kind: 'outwit' as const,
                      slot: outwitSlot,
                      expiresOnPlayerId: activePlayerId,
                    },
                  ],
                }
              : u;
          return {
            p1: { ...c1, units: c1.units.map((u) => applyOutwit(markUser(u))) },
            p2: { ...c2, units: c2.units.map((u) => applyOutwit(markUser(u))) },
          };
        },
        {
          category: 'power',
          message: `🚫 Outwit (${validSelectedUnit.name}): anuló ${SLOT_LABELS_ES[outwitSlot]} de ${targetUnitState.name} (vence al iniciar tu próximo turno).`,
        }
      );
      showToast(`Outwit aplicado a ${SLOT_LABELS_ES[outwitSlot]} de ${targetUnitState.name}`);
      setActiveAction(null);
      return;
    }

    // 2. Perplex (FREE — lasts until activePlayerId's next turn!)
    if (activeAction.id === 'perplex') {
      const effectId = `ef-px-${Date.now()}`;
      mutateMatch(
        (c1, c2) => {
          const markUser = (u: MatchUnitState) =>
            u.instanceId === validSelectedUnit.instanceId
              ? {
                  ...u,
                  usedFreePowersThisTurn: Array.from(
                    new Set([...(u.usedFreePowersThisTurn ?? []), 'perplex'])
                  ),
                }
              : u;
          const applyPerplex = (u: MatchUnitState) => {
            if (u.instanceId !== targetUnitState.instanceId) return u;
            const cur = u.modifiers ?? { ...EMPTY_MODIFIERS };
            const nextV = Math.max(-3, Math.min(3, (cur[perplexSlot] ?? 0) + perplexDelta));
            return {
              ...u,
              modifiers: { ...cur, [perplexSlot]: nextV },
              timedEffects: [
                ...(u.timedEffects ?? []),
                {
                  id: effectId,
                  kind: 'perplex' as const,
                  slot: perplexSlot,
                  delta: perplexDelta,
                  expiresOnPlayerId: activePlayerId,
                },
              ],
            };
          };
          return {
            p1: { ...c1, units: c1.units.map((u) => applyPerplex(markUser(u))) },
            p2: { ...c2, units: c2.units.map((u) => applyPerplex(markUser(u))) },
          };
        },
        {
          category: 'power',
          message: `🎛️ Perplex (${validSelectedUnit.name}): ${
            perplexDelta > 0 ? '+1' : '-1'
          } ${SLOT_LABELS_ES[perplexSlot]} a ${targetUnitState.name} (vence al iniciar tu próximo turno).`,
        }
      );
      showToast(
        `Perplex ${perplexDelta > 0 ? '+1' : '-1'} ${SLOT_LABELS_ES[perplexSlot]} en ${targetUnitState.name}`
      );
      setActiveAction(null);
      return;
    }

    // 3. Poison (FREE -> 1 NORMAL damage to adjacent enemy, reduced by Toughness/Invuln!)
    if (activeAction.id === 'poison') {
      updateUnitInAnyPlayer(validSelectedUnit.instanceId, (u) => ({
        ...u,
        usedFreePowersThisTurn: Array.from(new Set([...(u.usedFreePowersThisTurn ?? []), 'poison'])),
      }));
      handleApplyExternalDamage(
        targetUnitState,
        1,
        'normal',
        `Veneno de ${validSelectedUnit.name}`
      );
      setActiveAction(null);
      return;
    }

    // 4. Support (POWER -> 1d6 - 2 heal ally)
    if (activeAction.id === 'support') {
      const d = rollDie(6);
      const healed = Math.max(1, d - 2);
      const nextClick = Math.max(1, targetUnitState.currentClick - healed);
      mutateMatch(
        (c1, c2) => {
          const markUser = (u: MatchUnitState) =>
            u.instanceId === validSelectedUnit.instanceId
              ? {
                  ...u,
                  actionTokens: Math.min(2, u.actionTokens + 1) as 0 | 1 | 2,
                  actedThisTurn: true,
                }
              : u;
          const healTarget = (u: MatchUnitState) =>
            u.instanceId === targetUnitState.instanceId ? { ...u, currentClick: nextClick } : u;
          return {
            p1: { ...c1, units: c1.units.map((u) => healTarget(markUser(u))) },
            p2: { ...c2, units: c2.units.map((u) => healTarget(markUser(u))) },
            actionsUsedDelta: 1,
          };
        },
        {
          category: 'power',
          message: `💚 Apoyo (${validSelectedUnit.name}): lanzó 1d6 → [${d}], curó ${healed} clic(s) a ${targetUnitState.name} (Clic ${nextClick}).`,
        }
      );
      showToast(`Apoyo [${d}]: curó ${healed} clic(s) a ${targetUnitState.name}`);
      setActiveAction(null);
      return;
    }

    // 5. Force Blast (POWER -> 1d6 knockback)
    if (activeAction.id === 'force_blast') {
      const kb = rollDie(6);
      updateUnitInAnyPlayer(
        validSelectedUnit.instanceId,
        (u) => ({
          ...u,
          actionTokens: Math.min(2, u.actionTokens + 1) as 0 | 1 | 2,
          actedThisTurn: true,
        }),
        {
          actionsUsedDelta: 1,
          log: {
            category: 'dice',
            message: `💨 Force Blast (${validSelectedUnit.name} → ${targetUnitState.name}): lanzó 1d6 → empuja ${kb} casillas.`,
          },
        }
      );
      showToast(`Force Blast: empujó ${kb} casillas a ${targetUnitState.name}`);
      setActiveAction(null);
      return;
    }

    // 6. Telekinesis (POWER — marks target as placed/moved & outside starting area!)
    if (activeAction.id === 'telekinesis') {
      mutateMatch(
        (c1, c2) => {
          const applyTk = (u: MatchUnitState) => {
            let next = u;
            if (u.instanceId === validSelectedUnit.instanceId) {
              next = {
                ...next,
                actionTokens: Math.min(2, next.actionTokens + 1) as 0 | 1 | 2,
                actedThisTurn: true,
              };
            }
            if (u.instanceId === targetUnitState.instanceId) {
              next = { ...next, movedThisTurn: true, leftStartingArea: true };
            }
            return next;
          };
          return {
            p1: { ...c1, units: c1.units.map(applyTk) },
            p2: { ...c2, units: c2.units.map(applyTk) },
            actionsUsedDelta: 1,
          };
        },
        {
          category: 'power',
          message: `🌀 Telequinesis (${validSelectedUnit.name}): colocó a ${targetUnitState.name} en rango mínimo 4 (cuenta como colocada este turno).`,
        }
      );
      showToast(`Telequinesis aplicada sobre ${targetUnitState.name}`);
      setActiveAction(null);
      return;
    }

    // 6b. Targeted Equipment Action (e.g., Yaka Arrow FREE 1 penetrating damage along a 4-square line!)
    if (activeAction.id.startsWith('eq-action:')) {
      const itemId = activeAction.id.slice('eq-action:'.length);
      const item = (validSelectedUnit.equippedItems ?? []).find((i) => i.id === itemId);
      const dmg = item?.actionEffect?.dealsDamage ?? 1;
      const isPen = Boolean(item?.actionEffect?.penetrating);
      const isFree = item?.actionEffect?.kind === 'FREE';
      const nextTokens = !isFree
        ? (Math.min(2, validSelectedUnit.actionTokens + 1) as 0 | 1 | 2)
        : validSelectedUnit.actionTokens;
      updateUnitInAnyPlayer(
        validSelectedUnit.instanceId,
        (u) => ({
          ...u,
          actionTokens: nextTokens,
          actedThisTurn: !isFree ? true : u.actedThisTurn,
          usedFreePowersThisTurn: isFree
            ? Array.from(new Set([...(u.usedFreePowersThisTurn ?? []), activeAction.id]))
            : u.usedFreePowersThisTurn,
        }),
        { actionsUsedDelta: !isFree ? 1 : 0 }
      );
      handleApplyExternalDamage(
        targetUnitState,
        dmg,
        isPen ? 'penetrating' : 'normal',
        `${item?.name ?? 'Equipamiento'} de ${validSelectedUnit.name}`
      );
      setActiveAction(null);
      return;
    }

    // 7. Attack Actions (CLOSE / RANGE / Charge / Running Shot / Flurry / Hypersonic / Pulse Wave / Quake / Incapacitate / Mind Control)
    const attackKind = activeAction.attackKind ?? 'close';
    const defenderCatalog = unitMap.get(targetUnitState.unitId) ?? null;
    const defenderClick = defenderCatalog
      ? defenderCatalog.dial.find((d) => d.click === targetUnitState.currentClick) ?? null
      : null;
    const defenderActivePowers = getActivePowerIds(defenderClick, targetUnitState.outwittedSlots);
    const attackerEqSet = new Set(getActiveEquipmentBonuses(validSelectedUnit.equippedItems).grantedPowerIds);
    const defenderEqSet = new Set(getActiveEquipmentBonuses(targetUnitState.equippedItems).grantedPowerIds);

    const defCalc = defenderCatalog
      ? calculateDefenderEffectiveDefense(defenderCatalog, targetUnitState, attackKind)
      : { defense: 17, bonuses: [] };

    const d1 = rollDie(6);
    const d2 = rollDie(6);
    const sum = d1 + d2;
    const isCrit = d1 === 6 && d2 === 6;
    const isCritMiss = d1 === 1 && d2 === 1;

    const cceBonus =
      attackKind === 'close' &&
      (activePowers.damage === 'close_combat_expert' || attackerEqSet.has('close_combat_expert'))
        ? 1
        : 0;
    const rceBonus =
      attackKind === 'range' &&
      (activePowers.damage === 'ranged_combat_expert' || attackerEqSet.has('ranged_combat_expert'))
        ? 1
        : 0;
    const effectiveAtk = activeStats.attack + cceBonus + rceBonus;
    const totalAttack = effectiveAtk + sum;
    const hit = !isCritMiss && (isCrit || totalAttack >= defCalc.defense);

    const usedHeldObj =
      (activeAction.id === 'obj-close' || activeAction.id === 'obj-throw') &&
      validSelectedUnit.heldObject
        ? validSelectedUnit.heldObject
        : null;

    let baseRawDamage = activeStats.damage + cceBonus + rceBonus;
    let usedBlades = false;
    if (activeAction.id === 'obj-close' && usedHeldObj) {
      baseRawDamage = activeStats.damage + cceBonus + usedHeldObj.closeDamageBonus;
    } else if (activeAction.id === 'obj-throw' && usedHeldObj) {
      baseRawDamage = usedHeldObj.throwDamage;
    } else if (activeAction.id === 'quake') {
      baseRawDamage = 2;
    } else if (activeAction.id === 'pulse_wave') {
      baseRawDamage = 1;
    } else if (activeAction.id === 'incapacitate') {
      baseRawDamage = targetUnitState.actionTokens >= 2 ? 1 : 0;
    } else if (
      hit &&
      attackKind === 'close' &&
      useBladesOpt &&
      (activePowers.attack === 'blades_claws_fangs' || attackerEqSet.has('blades_claws_fangs'))
    ) {
      baseRawDamage = rollDie(6);
      usedBlades = true;
    }
    const rawDamage = baseRawDamage + (isCrit ? 1 : 0);

    // Assign action token to attacker (unless FREE like Colossal Retaliation!), track move/starting area, AND destroy held object if used!
    const attackCostsToken = activeAction.costsActionToken;
    const nextTokens = attackCostsToken
      ? (Math.min(2, validSelectedUnit.actionTokens + 1) as 0 | 1 | 2)
      : validSelectedUnit.actionTokens;
    const attackIncludedMove =
      activeAction.id === 'charge' ||
      activeAction.id === 'running_shot' ||
      activeAction.id === 'hypersonic_speed' ||
      activeAction.id === 'colossal_retaliation';
    const objDestroyedTag = usedHeldObj
      ? ` · 💥 "${usedHeldObj.name}" destruido tras el ataque${
          usedHeldObj.turnsIntoDebris ? ' (dejó Escombros / Debris)' : ''
        }`
      : '';

    mutateMatch(
      (c1, c2, curObjs) => {
        const patchAtk = (u: MatchUnitState) =>
          u.instanceId !== validSelectedUnit.instanceId
            ? u
            : {
                ...u,
                actionTokens: nextTokens,
                actedThisTurn: attackCostsToken ? true : u.actedThisTurn,
                colossalStaminaActive: attackCostsToken ? false : u.colossalStaminaActive,
                movedThisTurn: attackIncludedMove ? true : u.movedThisTurn,
                leftStartingArea: attackIncludedMove ? true : u.leftStartingArea,
                heldObject: usedHeldObj ? null : u.heldObject,
                usedFreePowersThisTurn: !attackCostsToken
                  ? Array.from(new Set([...(u.usedFreePowersThisTurn ?? []), activeAction.id]))
                  : u.usedFreePowersThisTurn,
              };
        const nextObjs = usedHeldObj
          ? curObjs.map((o) =>
              o.id === usedHeldObj.id
                ? {
                    ...o,
                    status: (usedHeldObj.turnsIntoDebris ? 'debris' : 'destroyed') as MapObject['status'],
                    heldByInstanceId: undefined,
                  }
                : o
            )
          : curObjs;
        return {
          p1: { ...c1, units: c1.units.map(patchAtk) },
          p2: { ...c2, units: c2.units.map(patchAtk) },
          mapObjects: nextObjs,
          actionsUsedDelta: attackCostsToken ? 1 : 0,
        };
      },
      {
        category: 'dice',
        message: `🎲 ${validSelectedUnit.name} (${activeAction.label}) → ${targetUnitState.name}: 2d6 [${d1},${d2}] + ${effectiveAtk} = ${totalAttack} vs Def ${defCalc.defense} → ${
          isCrit
            ? `🔥 ¡CRITICAL HIT! (Doble 6 · Impacto automático · ${rawDamage} daño)`
            : isCritMiss
            ? '💀 ¡CRITICAL MISS! (Doble 1 · Fallo automático · 1 daño inevitable al atacante)'
            : hit
            ? `¡IMPACTO!${d1 === d2 ? ` (Dobles ${d1}-${d2})` : ''} (${rawDamage} daño bruto${usedBlades ? ' vía Blades' : ''})`
            : `Falló${d1 === d2 ? ` (Dobles ${d1}-${d2})` : ''}`
        }${objDestroyedTag}`,
      }
    );

    if (
      attackIncludedMove &&
      !validSelectedUnit.heldObject &&
      !usedHeldObj &&
      availableOnMapObjects.length > 0
    ) {
      setPickupPrompt({
        unitInstanceId: validSelectedUnit.instanceId,
        unitName: validSelectedUnit.name,
        actionLabel: activeAction.label,
      });
    }

    if (isCrit) {
      if (soundEnabled) playAlertBeep(false);
      showToast(`🔥 ¡CRITICAL HIT! Doble 6 en ${validSelectedUnit.name} (+1 daño automático)`);
    } else if (isCritMiss) {
      if (soundEnabled) playAlertBeep(true);
      showToast(`💀 ¡CRITICAL MISS! Doble 1 en ${validSelectedUnit.name} (1 daño inevitable)`);
      applyDamageWithStop(validSelectedUnit, 1, 'Critical Miss (Doble 1)');
    }

    const hasMastermind =
      activeAction.id !== 'pulse_wave' &&
      (defenderActivePowers.defense === 'mastermind' || defenderEqSet.has('mastermind'));
    const hasMystics =
      activeAction.id !== 'pulse_wave' &&
      Boolean(defenderCatalog?.team_abilities?.includes('mystics'));
    const hasKnockback =
      activeAction.id === 'quake' ||
      activePowers.speed === 'force_blast' ||
      attackerEqSet.has('force_blast') ||
      (attackKind === 'close' &&
        (activePowers.attack === 'super_strength' || attackerEqSet.has('super_strength')));

    setPendingAttack({
      actionId: activeAction.id,
      attackerId: validSelectedUnit.instanceId,
      attackerName: validSelectedUnit.name,
      defenderId: targetUnitState.instanceId,
      defenderName: targetUnitState.name,
      attackKind,
      actionLabel: activeAction.label,
      isPenetrating: Boolean(activeAction.isPenetrating),
      damageType: activeAction.isPenetrating ? 'penetrating' : 'normal',
      manualDamageDelta: 0,
      manualDamageNotes: [],
      dice: [d1, d2],
      attackStat: effectiveAtk,
      totalAttack,
      defenderDefense: defCalc.defense,
      defenseBonuses: defCalc.bonuses,
      hit,
      isCrit,
      isCritMiss,
      baseRawDamage,
      rawDamage,
      usedBlades,
      hasSuperSenses:
        activeAction.id !== 'pulse_wave' &&
        (defenderActivePowers.defense === 'super_senses' || defenderEqSet.has('super_senses')),
      hasShapeChange:
        activeAction.id !== 'pulse_wave' &&
        (defenderActivePowers.damage === 'shape_change' || defenderEqSet.has('shape_change')),
      hasImpervious:
        activeAction.id !== 'pulse_wave' &&
        (defenderActivePowers.defense === 'impervious' || defenderEqSet.has('impervious')),
      hasMastermind,
      mastermindTargetId: null,
      hasMystics,
      mysticsApplied: false,
      hasKnockback,
      knockbackCrashApplied: false,
      evaded: null,
      imperviousSaved: null,
      hasStealEnergy:
        attackKind === 'close' &&
        (activePowers.attack === 'steal_energy' || attackerEqSet.has('steal_energy')),
      applied: !hit,
    });
    setActiveAction(null);
  };

  // Apply final damage from pendingAttack (Incapacitate + Mastermind + Reducers + STOP + Steal Energy + Mystics!)
  const handleApplyPendingAttack = () => {
    if (!pendingAttack || pendingAttack.applied || pendingAttack.evaded) return;
    const targetId = pendingAttack.mastermindTargetId ?? pendingAttack.defenderId;
    const defenderState = allUnitsFlat.find((u) => u.instanceId === targetId);
    const attackerState = allUnitsFlat.find((u) => u.instanceId === pendingAttack.attackerId);
    if (!defenderState) return;

    // Special resolution for Incapacitate!
    if (pendingAttack.actionId === 'incapacitate') {
      if (defenderState.actionTokens < 2) {
        const nextTokens = Math.min(2, defenderState.actionTokens + 1) as 0 | 1 | 2;
        updateUnitInAnyPlayer(
          defenderState.instanceId,
          (u) => ({ ...u, actionTokens: nextTokens }),
          {
            log: {
              category: 'token',
              message: `⚡ Incapacitate (${pendingAttack.attackerName} → ${defenderState.name}): colocó +1 ficha de acción (ahora ${nextTokens} fichas).`,
            },
          }
        );
        showToast(`Incapacitate: +1 ficha a ${defenderState.name}`);
      } else {
        applyDamageWithStop(
          defenderState,
          1,
          `Incapacitate de ${pendingAttack.attackerName} (ya tenía 2 fichas → 1 penetrante)`
        );
      }
      setPendingAttack((prev) => (prev ? { ...prev, applied: true } : null));
      return;
    }

    const defenderCatalog = unitMap.get(defenderState.unitId) ?? null;
    const defenderClick = defenderCatalog
      ? defenderCatalog.dial.find((d) => d.click === defenderState.currentClick) ?? null
      : null;

    const effectiveRawDamage = Math.max(
      0,
      pendingAttack.rawDamage + pendingAttack.manualDamageDelta
    );
    const manualModTag =
      pendingAttack.manualDamageDelta !== 0 || pendingAttack.manualDamageNotes.length > 0
        ? ` [Ajuste mesa: ${pendingAttack.manualDamageDelta >= 0 ? '+' : ''}${
            pendingAttack.manualDamageDelta
          }${
            pendingAttack.manualDamageNotes.length > 0
              ? ` · ${pendingAttack.manualDamageNotes.join(', ')}`
              : ''
          }]`
        : '';

    const { finalDamage, reducerNote } =
      pendingAttack.damageType === 'unavoidable'
        ? {
            finalDamage: effectiveRawDamage,
            reducerNote: 'Daño inevitable (ignora reductores)',
          }
        : calculateDamageAfterReducers(
            effectiveRawDamage,
            pendingAttack.damageType === 'penetrating',
            defenderClick,
            defenderState.outwittedSlots,
            Boolean(pendingAttack.imperviousSaved),
            getActiveEquipmentBonuses(defenderState.equippedItems).grantedPowerIds
          );

    const redirectPrefix = pendingAttack.mastermindTargetId ? 'vía Mastermind · ' : '';

    if (finalDamage > 0) {
      applyDamageWithStop(
        defenderState,
        finalDamage,
        `${redirectPrefix}${pendingAttack.attackerName}${manualModTag}${
          reducerNote ? ` · ${reducerNote}` : ''
        }`
      );
    } else {
      mutateMatch(
        () => ({}),
        {
          category: 'damage',
          message: `🛡️ ${defenderState.name} redujo todo el daño a 0 (${reducerNote ?? 'Defensa'}${manualModTag}).`,
        }
      );
      showToast(`${defenderState.name} redujo el daño a 0`);
    }

    // Auto Steal Energy healing (+1 click) if close attack dealt damage!
    if (pendingAttack.hasStealEnergy && finalDamage > 0 && attackerState && attackerState.currentClick > 1) {
      const healedClick = Math.max(1, attackerState.currentClick - 1);
      updateUnitInAnyPlayer(
        attackerState.instanceId,
        (u) => ({ ...u, currentClick: healedClick }),
        {
          log: {
            category: 'power',
            message: `🩸 Robar Energía (${attackerState.name}): curó 1 clic → Clic ${healedClick}.`,
          },
        }
      );
    }

    setPendingAttack((prev) => (prev ? { ...prev, applied: true } : null));
  };

  // Probability Control / TTPC reroll on pendingAttack!
  const handleProbReroll = (useTtpc = false) => {
    if (!pendingAttack || pendingAttack.applied) return;
    const d1 = rollDie(6);
    const d2 = rollDie(6);
    const sum = d1 + d2;
    const isCrit = d1 === 6 && d2 === 6;
    const isCritMiss = d1 === 1 && d2 === 1;
    const totalAttack = pendingAttack.attackStat + sum;
    const hit = !isCritMiss && (isCrit || totalAttack >= pendingAttack.defenderDefense);
    const nextRawDamage = pendingAttack.baseRawDamage + (isCrit ? 1 : 0);

    mutateMatch(
      (c1, c2) => {
        if (!useTtpc) return {};
        return {
          p1:
            activePlayerId === 'p1'
              ? { ...c1, ttpcUsed: Math.min(c1.ttpcTotal, c1.ttpcUsed + 1) }
              : c1,
          p2:
            activePlayerId === 'p2'
              ? { ...c2, ttpcUsed: Math.min(c2.ttpcTotal, c2.ttpcUsed + 1) }
              : c2,
        };
      },
      {
        category: 'dice',
        message: `🔮 ${useTtpc ? 'TTPC (Theme Team Prob)' : 'Probability Control'}: re-tirada 2d6 → [${d1},${d2}] + ${pendingAttack.attackStat} = ${totalAttack} vs Def ${pendingAttack.defenderDefense} → ${
          isCrit
            ? `🔥 ¡CRITICAL HIT! (Doble 6 · ${nextRawDamage} daño)`
            : isCritMiss
            ? '💀 ¡CRITICAL MISS! (Doble 1 · 1 daño inevitable al atacante)'
            : hit
            ? '¡IMPACTO!'
            : 'Falló'
        }.`,
      }
    );

    if (isCrit) {
      if (soundEnabled) playAlertBeep(false);
      showToast(`🔥 ¡CRITICAL HIT tras re-tirada! Doble 6 (+1 daño)`);
    } else if (isCritMiss) {
      if (soundEnabled) playAlertBeep(true);
      showToast(`💀 ¡CRITICAL MISS tras re-tirada! Doble 1 (1 daño inevitable)`);
      const atk = allUnitsFlat.find((u) => u.instanceId === pendingAttack.attackerId);
      if (atk) applyDamageWithStop(atk, 1, 'Critical Miss tras Prob (Doble 1)');
    }

    setPendingAttack((prev) =>
      prev
        ? {
            ...prev,
            dice: [d1, d2],
            totalAttack,
            hit,
            isCrit,
            isCritMiss,
            rawDamage: nextRawDamage,
            evaded: null,
            imperviousSaved: null,
            applied: !hit,
          }
        : null
    );
  };

  // Phase 3: Real Clearing + Automatic Expiration of "Until Your Next Turn" Effects + Smart Phase Auto-Flow!
  const handleEndTurnAndClear = () => {
    const clearResult = applyClearingPhase(activePlayer.units);
    const nextPlayerId: 'p1' | 'p2' = activePlayerId === 'p1' ? 'p2' : 'p1';
    const nextPlayerName = nextPlayerId === 'p1' ? p1.name : p2.name;
    const nextTurnNum = matchSession.turnNumber + 1;

    // Check whether the incoming player has ANY Beginning-of-Turn triggers (Leadership, Willpower with tokens, Sideline Swap, or Equipment beginning triggers!)
    const nextHasBeginningTriggers = opponentPlayer.units.some((mu) => {
      if (mu.isKO) return false;
      const cat = unitMap.get(mu.unitId);
      if (!cat) return false;
      const click = cat.dial.find((d) => d.click === mu.currentClick) ?? null;
      const activeP = getActivePowerIds(click, mu.outwittedSlots);
      const eqPowers = getActiveEquipmentBonuses(mu.equippedItems).grantedPowerIds;
      if (activeP.damage === 'leadership' || eqPowers.includes('leadership')) return true;
      if (
        (activeP.defense === 'willpower' ||
          eqPowers.includes('willpower') ||
          getUnitSizeProfile(cat).hasGreatSize) &&
        mu.actionTokens > 0
      ) {
        return true;
      }
      if ((mu.equippedItems ?? []).some((item) => Boolean(item.beginningTrigger))) return true;
      const swap = detectSpecialMechanics(cat).sidelineSwap;
      if (swap && swap.timing === 'beginning') return true;
      return false;
    });
    const nextPhase: MatchPhase = nextHasBeginningTriggers ? 'beginning' : 'actions';

    let expiredTotal = 0;
    mutateMatch(
      (c1, c2) => {
        const afterClearP1 = activePlayerId === 'p1' ? clearResult.units : c1.units;
        const afterClearP2 = activePlayerId === 'p2' ? clearResult.units : c2.units;
        const exp1 = expireEffectsForPlayerTurn(afterClearP1, nextPlayerId);
        const exp2 = expireEffectsForPlayerTurn(afterClearP2, nextPlayerId);
        expiredTotal = exp1.expiredCount + exp2.expiredCount;
        return {
          p1: { ...c1, units: exp1.units },
          p2: { ...c2, units: exp2.units },
          nextActivePlayerId: nextPlayerId,
          nextPhase,
          incrementTurn: true,
          resetActionsUsed: true,
        };
      },
      {
        category: 'turn',
        playerName: nextPlayerName,
        message: `Clearing de ${activePlayer.name}: ${
          clearResult.clearedCount > 0
            ? `${clearResult.clearedCount} figura(s) limpiada(s) (${clearResult.clearedNames.join(', ')})`
            : 'ninguna figura limpiada'
        }.${
          clearResult.healedOnClear.length > 0
            ? ` 💎 Curación al limpiar: ${clearResult.healedOnClear
                .map((h) => `${h.name} +${h.healedClicks} clic(s) → C${h.nextClick}`)
                .join(', ')}.`
            : ''
        }${
          expiredTotal > 0 ? ` ⏱️ Expiraron ${expiredTotal} efecto(s) Outwit/Perplex de ${nextPlayerName}.` : ''
        }${
          nextTurnNum === 3
            ? ' ⚔️ ¡Fin de Inmunidad de Primer Turno! Todas las figuras ya son atacables.'
            : ''
        } → Turno #${nextTurnNum} de ${nextPlayerName} (${
          nextPhase === 'beginning' ? 'Fase 1: Inicio' : 'Directo a Fase 2: Acciones'
        }).`,
      }
    );

    setActiveAction(null);
    setPendingAttack(null);
    setLeadershipSuccessUnitId(null);
    const nextFirstLiving = opponentPlayer.units.find((u) => !u.isKO) ?? opponentPlayer.units[0];
    if (nextFirstLiving) setSelectedInstanceId(nextFirstLiving.instanceId);

    showToast(
      nextTurnNum === 3
        ? `⚔️ Turno #3 (${nextPlayerName}): ¡Fin de Inmunidad de Primer Turno!`
        : `Turno #${nextTurnNum}: ${nextPlayerName} (${
            nextPhase === 'beginning' ? 'revisá Inicio de Turno' : 'listo para Acciones'
          })`
    );
  };

  // Add figure mid-match to P1 or P2
  const handleAddFigureMidMatch = (playerId: 'p1' | 'p2', unit: Unit, pointIdx = 0) => {
    const safeIdx = Math.min(Math.max(0, pointIdx), Math.max(0, unit.point_values.length - 1));
    const startClick = unit.starting_lines[safeIdx] ?? 1;
    const pts = unit.point_values[safeIdx] ?? unit.point_values[0] ?? 50;
    const newUnit: MatchUnitState = {
      instanceId: `${playerId}-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
      unitId: unit.id,
      unitCode: unit.unit_code,
      imageUrl: unit.image_url,
      name: unit.name,
      points: pts,
      startingClick: startClick,
      currentClick: startClick,
      actionTokens: 0,
      actedThisTurn: false,
      usedFreePowersThisTurn: [],
      isKO: false,
      modifiers: { ...EMPTY_MODIFIERS },
      outwittedSlots: [],
      inHindering: false,
    };
    const targetName = playerId === 'p1' ? p1.name : p2.name;
    mutateMatch(
      (c1, c2) => ({
        p1: playerId === 'p1' ? { ...c1, units: [...c1.units, newUnit] } : c1,
        p2: playerId === 'p2' ? { ...c2, units: [...c2.units, newUnit] } : c2,
      }),
      {
        category: 'system',
        message: `Se incorporó ${unit.name} (${pts} pts) a la fuerza de ${targetName}.`,
      }
    );
    if (unit.dial.length > 0 && !unit.is_custom) {
      cacheUnitOffline(unit);
    }
    showToast(`${unit.name} agregada a ${targetName}`);
  };

  const updateModifier = (instanceId: string, slot: PowerSlot, delta: number) => {
    updateUnitInAnyPlayer(instanceId, (u) => {
      const current = u.modifiers ?? { ...EMPTY_MODIFIERS };
      const nextVal = Math.max(-3, Math.min(3, (current[slot] ?? 0) + delta));
      return { ...u, modifiers: { ...current, [slot]: nextVal } };
    });
  };

  const toggleOutwitSlot = (instanceId: string, slot: PowerSlot) => {
    updateUnitInAnyPlayer(instanceId, (u) => {
      const list = u.outwittedSlots ?? [];
      const next = list.includes(slot) ? list.filter((s) => s !== slot) : [...list, slot];
      return { ...u, outwittedSlots: next };
    });
  };

  const toggleHindering = (instanceId: string) => {
    updateUnitInAnyPlayer(instanceId, (u) => ({ ...u, inHindering: !u.inHindering }));
  };

  const clearUnitEffects = (instanceId: string) => {
    updateUnitInAnyPlayer(instanceId, (u) => ({
      ...u,
      modifiers: { ...EMPTY_MODIFIERS },
      outwittedSlots: [],
      inHindering: false,
    }));
    showToast('Buffs y Outwit limpiados');
  };

  const activeModsCount = validSelectedUnit
    ? Object.values(validSelectedUnit.modifiers ?? EMPTY_MODIFIERS).filter((v) => v !== 0).length +
      (validSelectedUnit.outwittedSlots?.length ?? 0) +
      (validSelectedUnit.inHindering ? 1 : 0)
    : 0;

  const handleQuickCoin = () => {
    const c = flipCoin();
    mutateMatch(
      () => ({}),
      {
        category: 'dice',
        message: `🪙 Moneda (Cara / Cruz): salió ${c.side.toUpperCase()}.`,
      }
    );
    showToast(`🪙 Moneda: ¡${c.side}!`);
  };

  const pendingBeginningCount =
    leadershipUnits.filter((u) => !u.usedFreePowersThisTurn?.includes('leadership')).length +
    willpowerUnits.filter((u) => !u.usedFreePowersThisTurn?.includes('willpower')).length +
    beginningSwapUnits.filter(({ mu }) => !mu.usedFreePowersThisTurn?.includes('sideline_swap'))
      .length +
    beginningEquipmentTriggers.filter(
      ({ mu, item }) => !mu.usedFreePowersThisTurn?.includes(`eq-beg:${item.id}`)
    ).length;
  const readyActiveUnits = activePlayer.units.filter(
    (u) => !u.isKO && !u.actedThisTurn && u.actionTokens < 2
  );
  const actionsRemaining = Math.max(0, actionLimit - actionsUsed);
  const clearingReadyUnits = activePlayer.units.filter(
    (u) => !u.isKO && !u.actedThisTurn && u.actionTokens > 0
  );
  const isFirstTurnWindow = matchSession.turnNumber <= 2;

  const guideMessage = pendingAttack && !pendingAttack.applied
    ? `Resolvé el ataque de ${pendingAttack.attackerName} sobre ${pendingAttack.defenderName} (Super Senses / Impervious / Mastermind / Aplicar Daño).`
    : currentPhase === 'beginning'
    ? pendingBeginningCount > 0
      ? `Tenés ${pendingBeginningCount} poder(es) de Inicio de Turno (Liderazgo / Willpower / Sideline). Tiralos ahora o pasá a Fase de Acciones.`
      : `Sin poderes de Inicio pendientes. Avanzá a la Fase de Acciones (${actionsRemaining} acciones disponibles).`
    : currentPhase === 'actions'
    ? matchSession.turnNumber === 1 && actionsRemaining > 0 && readyActiveUnits.length > 0
      ? `Turno 1 (Regla 14.1 · Posicionamiento): los rivales en zona de inicio son INMUNES a ataques y efectos. Mové o reposicioná hasta ${actionsRemaining} figura(s) y luego pasá a Clearing.`
      : actionsRemaining > 0 && readyActiveUnits.length > 0
      ? `Te quedan ${actionsRemaining} acción(es) y ${readyActiveUnits.length} figura(s) que todavía no actuaron este turno. Cada figura puede hacer 1 acción no-FREE + poderes FREE.`
      : `Sin acciones o figuras pendientes este turno. Pasá a Fase 3 (Clearing) para limpiar ${clearingReadyUnits.length} figura(s) y ceder el turno a ${opponentPlayer.name}.`
    : `Confirmá el Clearing (${clearingReadyUnits.length} figura(s) limpiada(s)) y pasá el turno a ${opponentPlayer.name}.`;

  const rosterPlayersToDisplay: MatchPlayerState[] =
    rosterTab === 'both'
      ? [activePlayer, opponentPlayer]
      : rosterTab === 'active'
      ? [activePlayer]
      : [opponentPlayer];
  const activeBorderColor = activePlayerId === 'p1' ? 'border-sky-500/50' : 'border-rose-500/50';

  return (
    <div className="space-y-5">
      {/* Top 2-Player Turn HUD */}
      <section className={`rounded-2xl bg-surface-900 border ${activeBorderColor} p-4 space-y-4`}>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <span
                className={`text-[11px] font-black uppercase px-2.5 py-0.5 rounded-full border ${
                  activePlayerId === 'p1'
                    ? 'bg-sky-500/20 border-sky-400 text-sky-200'
                    : 'bg-rose-500/20 border-rose-400 text-rose-200'
                }`}
              >
                Turno #{matchSession.turnNumber} · {activePlayer.name}
              </span>
              <span className="text-xs font-mono text-slate-400">
                Acciones:{' '}
                <strong className={actionsUsed > actionLimit ? 'text-rose-400' : 'text-white'}>
                  {actionsUsed}/{actionLimit}
                </strong>
                {hasLeadershipActive && (
                  <span className="ml-1.5 px-1.5 py-0.5 rounded bg-emerald-500/20 text-emerald-300 text-[10px] font-bold">
                    +1 Liderazgo
                  </span>
                )}
              </span>
            </div>
            <h1 className="text-lg sm:text-xl font-black text-white mt-1">
              {p1.name} ({p1VP} PV) <span className="text-slate-500 font-normal">vs</span> {p2.name} ({p2VP} PV)
            </h1>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => setAddUnitModalFor(activePlayerId === 'p1' ? 'p2' : 'p1')}
              className="inline-flex items-center gap-1.5 px-2.5 py-2 rounded-xl bg-surface-800 hover:bg-surface-700 border border-surface-700 text-slate-200 text-xs font-bold"
              title="Cargar más figuras a cualquier jugador"
            >
              <UserPlus className="w-3.5 h-3.5 text-sky-400" /> + Figuras
            </button>
            <button
              type="button"
              onClick={toggleWakeLock}
              className={`inline-flex items-center gap-1 px-2.5 py-2 rounded-xl border text-xs font-bold transition ${
                wakeLockActive
                  ? 'bg-amber-500/20 border-amber-400 text-amber-200'
                  : 'bg-surface-800 border-surface-700 text-slate-300'
              }`}
              title="Pantalla fija"
            >
              <Sun className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => setSoundEnabled((s) => !s)}
              className="p-2 rounded-xl bg-surface-800 border border-surface-700 text-slate-300"
              title={soundEnabled ? 'Silenciar reloj' : 'Activar sonido'}
            >
              {soundEnabled ? <Volume2 className="w-4 h-4 text-sky-400" /> : <VolumeX className="w-4 h-4" />}
            </button>
            <button
              type="button"
              onClick={handleQuickCoin}
              className="inline-flex items-center gap-1 px-2.5 py-2 rounded-xl bg-amber-500/15 hover:bg-amber-500/30 border border-amber-400/50 text-amber-200 text-xs font-bold transition"
              title="Lanzar Moneda (Cara / Cruz)"
            >
              <Coins className="w-3.5 h-3.5" /> Moneda
            </button>
            <button
              type="button"
              onClick={() => setShowDice((v) => !v)}
              className={`inline-flex items-center gap-1 px-2.5 py-2 rounded-xl border text-xs font-bold transition ${
                showDice
                  ? 'bg-amber-500/20 border-amber-400 text-amber-200'
                  : 'bg-surface-800 border-surface-700 text-slate-300'
              }`}
            >
              <Dices className="w-4 h-4" /> Dados
            </button>
            <button
              type="button"
              onClick={() => setAiModalOpen(true)}
              className="inline-flex items-center gap-1 px-2.5 py-2 rounded-xl bg-purple-500/20 hover:bg-purple-500/35 border border-purple-400/50 text-purple-200 text-xs font-bold"
              title="Preguntar al Juez IA sobre la partida actual o reglas"
            >
              <Bot className="w-4 h-4" /> Juez IA
            </button>
            <button
              type="button"
              onClick={() => setPacModalOpen(true)}
              className="inline-flex items-center gap-1 px-2.5 py-2 rounded-xl bg-sky-500/15 hover:bg-sky-500/25 border border-sky-500/40 text-sky-300 text-xs font-bold"
            >
              <BookOpen className="w-4 h-4" /> PAC
            </button>
            <button
              type="button"
              onClick={handleFinishMatch}
              className="inline-flex items-center gap-1 px-2.5 py-2 rounded-xl bg-emerald-500/15 hover:bg-emerald-500/30 border border-emerald-500/40 text-emerald-200 text-xs font-bold"
              title="Finalizar partida y ver resumen de victoria"
            >
              <Flag className="w-3.5 h-3.5" /> Finalizar
            </button>
            <button
              type="button"
              onClick={clearMatchSession}
              className="inline-flex items-center gap-1 px-2.5 py-2 rounded-xl bg-surface-800 hover:bg-rose-950 border border-surface-700 text-slate-300 hover:text-rose-300 text-xs font-bold"
              title="Salir y volver al menú de jugadores"
            >
              <RotateCcw className="w-3.5 h-3.5" /> Nueva
            </button>
          </div>
        </div>

        {/* Phase Stepper + Compact Timer + Next Turn Button */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-3 items-center">
          <div className="lg:col-span-6 grid grid-cols-3 gap-1.5 bg-surface-950 p-1 rounded-xl border border-surface-800">
            {(
              [
                ['beginning', '1. Inicio / Liderazgo'],
                ['actions', '2. Acciones'],
                ['clearing', '3. Clearing'],
              ] as const
            ).map(([phaseId, label]) => (
              <button
                key={phaseId}
                type="button"
                onClick={() => mutateMatch(() => ({ nextPhase: phaseId }))}
                className={`py-2 px-2 rounded-lg text-[11px] font-black transition ${
                  currentPhase === phaseId
                    ? 'bg-sky-500 text-slate-950 shadow'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          <MatchTimer
            sessionKey={sessionIdentity ?? 'match'}
            initialSeconds={matchSession.timerSecondsRemaining}
            durationSeconds={matchSession.timerDurationSeconds}
            soundEnabled={soundEnabled}
            onSyncSeconds={handleTimerSync}
            onAlert={handleTimerAlert}
          />

          <button
            type="button"
            onClick={handleEndTurnAndClear}
            className="lg:col-span-3 py-2.5 px-3 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-black text-xs flex items-center justify-center gap-1.5 transition shadow-lg shadow-emerald-500/20"
          >
            <SkipForward className="w-4 h-4" /> Clearing y Pasar a {opponentPlayer.name}
          </button>
        </div>

          {/* Live Moment-by-Moment Turn Guide Banner */}
        {matchSession.finished && matchSession.winnerSummary && (
          <div className="p-3 rounded-xl bg-emerald-500/15 border border-emerald-400/60 flex flex-wrap items-center justify-between gap-2 text-xs">
            <span className="font-black text-emerald-200 flex items-center gap-1.5">
              <Trophy className="w-4 h-4 text-amber-300" /> {matchSession.winnerSummary}
            </span>
            <button
              type="button"
              onClick={() => setEndMatchModalOpen(true)}
              className="px-3 py-1 rounded-lg bg-emerald-500 text-slate-950 font-black"
            >
              Ver Resumen Final
            </button>
          </div>
        )}

        {/* Friendly Interactive Turn-by-Turn Assistant */}
        <div className="p-3.5 sm:p-4 rounded-2xl bg-gradient-to-br from-sky-950/60 via-surface-950 to-indigo-950/50 border border-sky-500/40 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-start gap-2.5 min-w-0 flex-1">
              <div className="w-8 h-8 rounded-xl bg-sky-500/20 border border-sky-400/50 flex items-center justify-center shrink-0 mt-0.5">
                <Compass className="w-4 h-4 text-sky-300" />
              </div>
              <div className="space-y-0.5">
                <p className="font-black text-sky-200 uppercase text-[10px] tracking-wider">
                  Asistente de Turno · {activePlayer.name} ·{' '}
                  {currentPhase === 'beginning'
                    ? 'Paso 1 de 3: Inicio de Turno'
                    : currentPhase === 'actions'
                    ? `Paso 2 de 3: Acciones (${actionsRemaining} restante${actionsRemaining === 1 ? '' : 's'})`
                    : 'Paso 3 de 3: Clearing y Cambio de Turno'}
                </p>
                <p className="text-xs sm:text-sm text-white font-semibold leading-snug">
                  {guideMessage}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
              {activePlayer.ttpcTotal > 0 && (
                <span className="px-2.5 py-1 rounded-lg bg-purple-500/15 border border-purple-400/40 text-purple-200 font-mono font-bold text-[11px]">
                  TTPC: {Math.max(0, activePlayer.ttpcTotal - activePlayer.ttpcUsed)}/{activePlayer.ttpcTotal}
                </span>
              )}
              {currentPhase === 'beginning' && (
                <button
                  type="button"
                  onClick={() => mutateMatch(() => ({ nextPhase: 'actions' }))}
                  className="px-3 py-1.5 rounded-xl bg-sky-500 hover:bg-sky-400 text-slate-950 text-xs font-black transition"
                >
                  Ir a Acciones →
                </button>
              )}
              {currentPhase === 'actions' && (
                <button
                  type="button"
                  onClick={() => mutateMatch(() => ({ nextPhase: 'clearing' }))}
                  className={`px-3 py-1.5 rounded-xl text-xs font-black transition ${
                    actionsRemaining === 0 || readyActiveUnits.length === 0
                      ? 'bg-emerald-500 hover:bg-emerald-400 text-slate-950 shadow-lg shadow-emerald-500/20'
                      : 'bg-surface-800 hover:bg-surface-700 text-slate-200 border border-surface-700'
                  }`}
                >
                  Ir a Clearing →
                </button>
              )}
            </div>
          </div>

          {/* First Turn Immunity (Rule 14.1) Live Status Banner during Turns 1 & 2 */}
          {isFirstTurnWindow && (
            <div className="p-2.5 rounded-xl bg-indigo-500/15 border border-indigo-400/50 flex flex-wrap items-center justify-between gap-2 text-xs">
              <span className="text-indigo-100 leading-snug">
                <strong className="text-indigo-200">
                  🛡️ Regla 14.1 · Inmunidad de Primer Turno (Turno {matchSession.turnNumber}/2):
                </strong>{' '}
                {matchSession.turnNumber === 1
                  ? 'En el Turno 1 todas las figuras rivales siguen en su zona de inicio y son INMUNES a ataques y efectos. Mové tus figuras para tomar posición (las que salgan de zona de inicio perderán su inmunidad en Turno 2).'
                  : targetableEnemies.length > 0
                  ? `Solo podés atacar a las ${targetableEnemies.length} figura(s) rival(es) que salieron de su zona de inicio; las demás siguen inmunes hasta el Turno 3.`
                  : 'Todas las figuras rivales siguen en su zona de inicio y son INMUNES este turno. Posicionate; desde el Turno 3 podrán ser atacadas normalmente.'}
              </span>
            </div>
          )}

          {/* Phase 1 Interactive Cards with Figure Photos (Leadership, Willpower, Sideline Swap & Equipment Beginning Triggers!) */}
          {currentPhase === 'beginning' && (
            <div className="pt-2 border-t border-surface-800/80 space-y-2.5">
              {leadershipUnits.length === 0 &&
              willpowerUnits.length === 0 &&
              beginningSwapUnits.length === 0 &&
              beginningEquipmentTriggers.length === 0 ? (
                <div className="flex flex-wrap items-center justify-between gap-2 p-2.5 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-xs text-emerald-200">
                  <span>
                    ✅ Ninguna figura de <strong>{activePlayer.name}</strong> tiene Liderazgo, Willpower, equipo ni cambio de Sideline pendientes en su clic actual. ¡Ya podés jugar tus acciones!
                  </span>
                  <button
                    type="button"
                    onClick={() => mutateMatch(() => ({ nextPhase: 'actions' }))}
                    className="px-3.5 py-1.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-black shrink-0"
                  >
                    Empezar Acciones ({actionLimit}) →
                  </button>
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {beginningEquipmentTriggers.map(({ mu, item }) => {
                    const key = `eq-beg:${item.id}`;
                    const swapKey = `eq-swap:${item.id}`;
                    const used =
                      mu.usedFreePowersThisTurn?.includes(key) ||
                      mu.usedFreePowersThisTurn?.includes(swapKey);
                    const faceDownOneShot =
                      item.cardDeck?.kind === 'one_shot'
                        ? item.cardDeck.selected.find((c) => !c.faceUp)
                        : null;
                    return (
                      <div
                        key={`eqbeg-${mu.instanceId}-${item.id}`}
                        className="p-2.5 rounded-xl bg-surface-900/90 border border-amber-400/50 flex flex-wrap items-center justify-between gap-2.5"
                      >
                        <div className="flex items-center gap-2 min-w-0 flex-1">
                          <FigureThumbnail
                            src={item.imageUrl || getMatchUnitPhoto(mu)}
                            name={item.name}
                            code={item.unitCode || getMatchUnitCode(mu)}
                            size="sm"
                          />
                          <div className="min-w-0">
                            <p className="font-black text-xs text-amber-200 truncate">
                              🎒 {item.name} ({mu.name})
                            </p>
                            <p className="text-[11px] text-slate-300 line-clamp-2 leading-snug">
                              {item.beginningTrigger}
                            </p>
                          </div>
                        </div>
                        {item.swapEquipmentOptions && item.swapEquipmentOptions.length > 0 ? (
                          <div className="flex flex-wrap gap-1 shrink-0">
                            {item.swapEquipmentOptions.map((opt) => (
                              <button
                                key={`p1-swap-${opt.id}`}
                                type="button"
                                disabled={used || swappingEqId === opt.id}
                                onClick={() => handleSwapEquippedCard(mu, item.id, opt.id)}
                                className="px-2.5 py-1.5 rounded-xl bg-cyan-500/20 hover:bg-cyan-500 hover:text-slate-950 disabled:opacity-45 border border-cyan-400/60 text-cyan-200 text-[11px] font-black"
                              >
                                {swappingEqId === opt.id
                                  ? '...'
                                  : `🔄 ${opt.unitCode || opt.name}`}
                              </button>
                            ))}
                          </div>
                        ) : faceDownOneShot ? (
                          <button
                            type="button"
                            disabled={used}
                            onClick={() =>
                              handleFlipEquipmentCard(mu, item.id, faceDownOneShot.id, true)
                            }
                            className="px-3 py-1.5 rounded-xl bg-amber-500 hover:bg-amber-400 disabled:opacity-45 text-slate-950 text-xs font-black shrink-0"
                          >
                            {used ? 'Listo ✓' : `🌅 Voltear ${faceDownOneShot.name}`}
                          </button>
                        ) : (
                          <button
                            type="button"
                            disabled={used}
                            onClick={() => {
                              updateUnitInAnyPlayer(
                                mu.instanceId,
                                (u) => ({
                                  ...u,
                                  usedFreePowersThisTurn: Array.from(
                                    new Set([...(u.usedFreePowersThisTurn ?? []), key])
                                  ),
                                }),
                                {
                                  log: {
                                    category: 'power',
                                    message: `🌅 Inicio de turno · ${mu.name} (${item.name}): ${item.beginningTrigger}`,
                                  },
                                }
                              );
                              showToast(`🌅 ${item.name} activado en Inicio de Turno`);
                            }}
                            className="px-3 py-1.5 rounded-xl bg-amber-500 hover:bg-amber-400 disabled:opacity-45 text-slate-950 text-xs font-black shrink-0"
                          >
                            {used ? 'Listo ✓' : 'Activar'}
                          </button>
                        )}
                      </div>
                    );
                  })}
                  {beginningSwapUnits.map(({ mu, mechanic }) => {
                    const used = mu.usedFreePowersThisTurn?.includes('sideline_swap');
                    return (
                      <div
                        key={`swap-${mu.instanceId}`}
                        className="p-2.5 rounded-xl bg-surface-900/90 border border-indigo-400/50 flex flex-wrap items-center justify-between gap-2"
                      >
                        <div className="flex items-center gap-2 min-w-0">
                          <FigureThumbnail
                            src={getMatchUnitPhoto(mu)}
                            name={mu.name}
                            code={getMatchUnitCode(mu)}
                            size="sm"
                          />
                          <div className="min-w-0">
                            <p className="font-black text-xs text-white truncate">{mu.name} (C{mu.currentClick})</p>
                            <p className="text-[11px] text-indigo-300 truncate">
                              🔄 {mechanic.traitName}
                            </p>
                          </div>
                        </div>
                        <div className="flex items-center gap-1.5 shrink-0">
                          <button
                            type="button"
                            disabled={used}
                            onClick={() => openSidelineSwapModal(mu, mechanic)}
                            className="px-2.5 py-1.5 rounded-xl bg-indigo-500 hover:bg-indigo-400 disabled:opacity-45 text-white text-xs font-black"
                          >
                            {used ? 'Usado ✓' : '🔄 Cambiar'}
                          </button>
                          {mechanic.canHealAlternative && (
                            <button
                              type="button"
                              disabled={used || mu.currentClick <= 1}
                              onClick={() => {
                                updateUnitInAnyPlayer(mu.instanceId, (u) => ({
                                  ...u,
                                  usedFreePowersThisTurn: Array.from(
                                    new Set([...(u.usedFreePowersThisTurn ?? []), 'sideline_swap'])
                                  ),
                                }));
                                handleExternalHeal(mu, 1, mechanic.traitName);
                              }}
                              className="px-2.5 py-1.5 rounded-xl bg-emerald-500/20 hover:bg-emerald-500/35 disabled:opacity-40 border border-emerald-400/50 text-emerald-200 text-xs font-black"
                            >
                              💚 Curar 1
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                  {leadershipUnits.map((lu) => {
                    const used = lu.usedFreePowersThisTurn?.includes('leadership');
                    return (
                      <div
                        key={`lead-${lu.instanceId}`}
                        className="p-2.5 rounded-xl bg-surface-900/90 border border-emerald-500/40 flex items-center justify-between gap-2.5"
                      >
                        <div className="flex items-center gap-2 min-w-0">
                          <FigureThumbnail
                            src={getMatchUnitPhoto(lu)}
                            name={lu.name}
                            code={getMatchUnitCode(lu)}
                            size="sm"
                          />
                          <div className="min-w-0">
                            <p className="font-black text-xs text-white truncate">{lu.name}</p>
                            <p className="text-[11px] text-emerald-300 flex items-center gap-1">
                              <Crown className="w-3 h-3 shrink-0" /> Liderazgo (+1 acción · 5-6 quita ficha)
                            </p>
                          </div>
                        </div>
                        <button
                          type="button"
                          disabled={used}
                          onClick={() => handleRunLeadership(lu)}
                          className="px-3 py-1.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 disabled:opacity-45 text-slate-950 text-xs font-black shrink-0"
                        >
                          {used ? 'Listo ✓' : 'Tirar 1d6'}
                        </button>
                      </div>
                    );
                  })}
                  {willpowerUnits.map((wu) => {
                    const used = wu.usedFreePowersThisTurn?.includes('willpower');
                    const wuCat = unitMap.get(wu.unitId);
                    const wuClick = wuCat?.dial.find((d) => d.click === wu.currentClick) ?? null;
                    const wuActiveP = getActivePowerIds(wuClick, wu.outwittedSlots);
                    const wuEq = getActiveEquipmentBonuses(wu.equippedItems);
                    const isGreatSizeWp = wuCat ? getUnitSizeProfile(wuCat).hasGreatSize : false;
                    const isRingBoost = !isGreatSizeWp && wuEq.hasWillpowerBoost && wuActiveP.defense === 'willpower';
                    return (
                      <div
                        key={`wp-${wu.instanceId}`}
                        className="p-2.5 rounded-xl bg-surface-900/90 border border-amber-500/40 flex items-center justify-between gap-2.5"
                      >
                        <div className="flex items-center gap-2 min-w-0">
                          <FigureThumbnail
                            src={getMatchUnitPhoto(wu)}
                            name={wu.name}
                            code={getMatchUnitCode(wu)}
                            size="sm"
                          />
                          <div className="min-w-0">
                            <p className="font-black text-xs text-white truncate">{wu.name}</p>
                            <p className="text-[11px] text-amber-300">
                              ✨ Willpower
                              {isGreatSizeWp ? ' · Great Size' : isRingBoost ? ' · Anillo +1' : ''} (
                              {wu.actionTokens} ficha/s ·{' '}
                              {isGreatSizeWp ? '3-6' : isRingBoost ? '4-6' : '5-6'} limpia 1)
                            </p>
                          </div>
                        </div>
                        <button
                          type="button"
                          disabled={used}
                          onClick={() => handleRunWillpower(wu)}
                          className="px-3 py-1.5 rounded-xl bg-amber-500 hover:bg-amber-400 disabled:opacity-45 text-slate-950 text-xs font-black shrink-0"
                        >
                          {used ? 'Listo ✓' : 'Tirar 1d6'}
                        </button>
                      </div>
                    );
                  })}
                </div>
              )}

              {/* Leadership 5-6 Ally Token Removal Picker */}
              {leadershipSuccessUnitId && (
                <div className="p-2.5 rounded-xl bg-emerald-950/60 border border-emerald-400/60 space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-emerald-200">
                      👑 ¡Liderazgo exitoso (5-6)! Tocá un aliado con fichas para limpiarle 1 token:
                    </span>
                    <button
                      type="button"
                      onClick={() => setLeadershipSuccessUnitId(null)}
                      className="text-slate-400 hover:text-white"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {activePlayer.units
                      .filter(
                        (a) =>
                          !a.isKO &&
                          a.actionTokens > 0 &&
                          a.instanceId !== leadershipSuccessUnitId
                      )
                      .map((ally) => {
                        const leaderUnit = activePlayer.units.find(
                          (u) => u.instanceId === leadershipSuccessUnitId
                        );
                        const isLowerCost = leaderUnit ? ally.points < leaderUnit.points : true;
                        return (
                          <button
                            key={ally.instanceId}
                            type="button"
                            onClick={() => handleLeadershipRemoveToken(ally)}
                            className={`px-2.5 py-1.5 rounded-xl text-xs font-black flex items-center gap-1.5 ${
                              isLowerCost
                                ? 'bg-emerald-500 text-slate-950'
                                : 'bg-surface-900 border border-amber-400/60 text-amber-200'
                            }`}
                            title={
                              isLowerCost
                                ? 'Elegible por PAC 2026 (menor puntaje que el líder)'
                                : 'Igual o mayor puntaje que el líder — verificar regla antes de retirar'
                            }
                          >
                            <FigureThumbnail
                              src={getMatchUnitPhoto(ally)}
                              name={ally.name}
                              code={getMatchUnitCode(ally)}
                              size="xs"
                            />
                            -1 ficha a {ally.name} ({ally.points} pts · {ally.actionTokens}T
                            {isLowerCost ? ' ✓' : ' ⚠️'})
                          </button>
                        );
                      })}
                    {activePlayer.units.filter(
                      (a) => !a.isKO && a.actionTokens > 0 && a.instanceId !== leadershipSuccessUnitId
                    ).length === 0 && (
                      <span className="text-xs text-slate-300">
                        Ningún aliado tiene fichas de acción ahora mismo.
                      </span>
                    )}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Phase 2 Friendly Visual Figure Strip + Instant Action Shortcuts */}
          {currentPhase === 'actions' && (
            <div className="pt-2 border-t border-surface-800/80 space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                <span className="font-bold text-slate-300">
                  1. Tocá la figura de <strong className="text-white">{activePlayer.name}</strong> que querés activar:
                </span>
                <span className="text-slate-400">
                  {readyActiveUnits.length} lista(s) · {actionsRemaining} acción(es) disponible(s)
                </span>
              </div>

              <div className="flex gap-2 overflow-x-auto pb-1">
                {activePlayer.units.map((mu) => {
                  const isSel = validSelectedUnit?.instanceId === mu.instanceId;
                  const statusLabel = mu.isKO
                    ? '💀 KO'
                    : mu.actedThisTurn
                    ? '✅ Ya actuó (FREE)'
                    : mu.actionTokens === 0
                    ? '🟢 Lista'
                    : mu.actionTokens === 1
                    ? '🔵 1 ficha'
                    : '🟠 Solo FREE';
                  const statusColor = mu.isKO
                    ? 'text-rose-400'
                    : mu.actedThisTurn
                    ? 'text-indigo-300'
                    : mu.actionTokens === 0
                    ? 'text-emerald-300'
                    : mu.actionTokens === 1
                    ? 'text-sky-300'
                    : 'text-amber-300';
                  return (
                    <button
                      key={`strip-${mu.instanceId}`}
                      type="button"
                      onClick={() => {
                        setSelectedInstanceId(mu.instanceId);
                        setActiveAction(null);
                      }}
                      className={`shrink-0 flex items-center gap-2 px-2.5 py-2 rounded-xl border text-left transition ${
                        isSel
                          ? 'bg-sky-500/20 border-sky-400 ring-2 ring-sky-400/30'
                          : mu.isKO
                          ? 'bg-surface-900/50 border-surface-800 opacity-55'
                          : 'bg-surface-900/90 border-surface-700 hover:border-sky-500/60'
                      }`}
                    >
                      <FigureThumbnail
                        src={getMatchUnitPhoto(mu)}
                        name={mu.name}
                        code={getMatchUnitCode(mu)}
                        size="sm"
                        isKO={mu.isKO}
                      />
                      <div className="min-w-0 max-w-[125px]">
                        <p className="font-bold text-xs text-white truncate">{mu.name}</p>
                        <p className={`text-[10px] font-bold ${statusColor}`}>
                          {statusLabel} · {mu.isKO ? 'KO' : `C${mu.currentClick}`}
                        </p>
                      </div>
                    </button>
                  );
                })}
              </div>

              {/* Instant Quick-Launch Buttons for the Selected Active Figure */}
              {isSelectedOwnedByActivePlayer &&
                validSelectedUnit &&
                !validSelectedUnit.isKO &&
                availableActions.length > 0 && (
                  <div className="p-2.5 rounded-xl bg-surface-900/80 border border-surface-800 space-y-1.5">
                    <p className="text-[11px] font-bold text-emerald-300">
                      2. Acciones rápidas disponibles ahora para{' '}
                      <span className="text-white">{validSelectedUnit.name}</span> (Clic{' '}
                      {validSelectedUnit.currentClick}):
                    </p>
                    <div className="flex flex-wrap gap-1.5">
                      {availableActions.slice(0, 6).map((act) => (
                        <button
                          key={`quick-${act.id}`}
                          type="button"
                          onClick={() => handleSelectAction(act)}
                          className={`px-2.5 py-1.5 rounded-xl border text-xs font-bold transition flex items-center gap-1.5 ${
                            act.kind === 'FREE'
                              ? 'bg-emerald-500/15 hover:bg-emerald-500/30 border-emerald-400/50 text-emerald-200'
                              : act.kind === 'CLOSE'
                              ? 'bg-rose-500/15 hover:bg-rose-500/30 border-rose-400/50 text-rose-200'
                              : act.kind === 'RANGE'
                              ? 'bg-amber-500/15 hover:bg-amber-500/30 border-amber-400/50 text-amber-200'
                              : 'bg-sky-500/15 hover:bg-sky-500/30 border-sky-400/50 text-sky-200'
                          }`}
                        >
                          <span>{act.label}</span>
                          <span className="text-[9px] font-black opacity-80">[{act.kind}]</span>
                        </button>
                      ))}
                    </div>
                  </div>
                )}

              {(actionsRemaining === 0 || readyActiveUnits.length === 0) && (
                <div className="p-2.5 rounded-xl bg-emerald-500/15 border border-emerald-400/50 flex flex-wrap items-center justify-between gap-2 text-xs">
                  <span className="text-emerald-100 font-semibold">
                    🎯{' '}
                    {actionsRemaining === 0
                      ? 'Ya usaste todas tus acciones del turno (podés usar poderes FREE si te queda alguno).'
                      : 'Todas tus figuras tienen 2 fichas (solo pueden usar poderes FREE).'}
                  </span>
                  <button
                    type="button"
                    onClick={() => mutateMatch(() => ({ nextPhase: 'clearing' }))}
                    className="px-3.5 py-1.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-black shrink-0"
                  >
                    Pasar a Clearing ({clearingReadyUnits.length} a limpiar) →
                  </button>
                </div>
              )}
            </div>
          )}

          {/* Phase 3 Visual Clearing Preview with Figure Photos */}
          {currentPhase === 'clearing' && (
            <div className="pt-2 border-t border-surface-800/80 space-y-3">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
                <div className="p-2.5 rounded-xl bg-emerald-950/30 border border-emerald-500/40 space-y-2">
                  <p className="font-black text-emerald-300 uppercase text-[10px]">
                    🟢 Se limpian (descansaron este turno · {clearingReadyUnits.length})
                  </p>
                  {clearingReadyUnits.length === 0 ? (
                    <p className="text-slate-400">Ninguna figura necesita limpiarse.</p>
                  ) : (
                    <div className="flex flex-wrap gap-1.5">
                      {clearingReadyUnits.map((u) => (
                        <div
                          key={`clr-${u.instanceId}`}
                          className="flex items-center gap-1.5 px-2 py-1 rounded-lg bg-surface-950 border border-emerald-500/30"
                        >
                          <FigureThumbnail
                            src={getMatchUnitPhoto(u)}
                            name={u.name}
                            code={getMatchUnitCode(u)}
                            size="xs"
                          />
                          <span className="font-bold text-white">{u.name}</span>
                          <span className="font-mono text-[10px] text-emerald-300">
                            {u.actionTokens}T→0
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                <div className="p-2.5 rounded-xl bg-surface-900/80 border border-surface-800 space-y-2">
                  <p className="font-black text-amber-300 uppercase text-[10px]">
                    🔵 Conservan fichas (actuaron este turno)
                  </p>
                  {activePlayer.units.filter((u) => !u.isKO && u.actedThisTurn && u.actionTokens > 0)
                    .length === 0 ? (
                    <p className="text-slate-400">Ninguna figura actuó con fichas este turno.</p>
                  ) : (
                    <div className="flex flex-wrap gap-1.5">
                      {activePlayer.units
                        .filter((u) => !u.isKO && u.actedThisTurn && u.actionTokens > 0)
                        .map((u) => (
                          <div
                            key={`keep-${u.instanceId}`}
                            className="flex items-center gap-1.5 px-2 py-1 rounded-lg bg-surface-950 border border-surface-700"
                          >
                            <FigureThumbnail
                              src={getMatchUnitPhoto(u)}
                              name={u.name}
                              code={getMatchUnitCode(u)}
                              size="xs"
                            />
                            <span className="font-bold text-slate-200">{u.name}</span>
                            <span className="font-mono text-[10px] text-amber-300">
                              {u.actionTokens}T
                            </span>
                          </div>
                        ))}
                    </div>
                  )}
                </div>
              </div>

              <button
                type="button"
                onClick={handleEndTurnAndClear}
                className="w-full py-2.5 px-4 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-xs sm:text-sm font-black shadow-lg shadow-emerald-500/20"
              >
                🧹 Confirmar Clearing y Dar el Turno a {opponentPlayer.name} →
              </button>
            </div>
          )}
        </div>
      </section>

      {/* Main Split Workspace */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Left Column: Both Players Rosters + Play-by-Play Log */}
        <section className="lg:col-span-5 space-y-4">
          {/* Roster Switcher (Both Players / Active / Opponent) */}
          <div className="grid grid-cols-3 gap-1 bg-surface-900 p-1 rounded-xl border border-surface-700/80">
            <button
              type="button"
              onClick={() => setRosterTab('both')}
              className={`py-2 px-2 rounded-lg text-[11px] font-black transition ${
                rosterTab === 'both'
                  ? 'bg-indigo-500 text-white'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              Ambos Diales
            </button>
            <button
              type="button"
              onClick={() => setRosterTab('active')}
              className={`py-2 px-2 rounded-lg text-[11px] font-black transition ${
                rosterTab === 'active'
                  ? activePlayerId === 'p1'
                    ? 'bg-sky-500 text-slate-950'
                    : 'bg-rose-500 text-white'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              {activePlayer.name} ({activePlayer.units.filter((u) => !u.isKO).length}/{activePlayer.units.length})
            </button>
            <button
              type="button"
              onClick={() => setRosterTab('opponent')}
              className={`py-2 px-2 rounded-lg text-[11px] font-black transition ${
                rosterTab === 'opponent'
                  ? opponentPlayer.id === 'p1'
                    ? 'bg-sky-500 text-slate-950'
                    : 'bg-rose-500 text-white'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              {opponentPlayer.name} ({opponentPlayer.units.filter((u) => !u.isKO).length}/{opponentPlayer.units.length})
            </button>
          </div>

          {/* Roster Cards with Live 4-Stat Colored Mini-Dial Position */}
          <div className="space-y-4">
            {rosterPlayersToDisplay.map((playerBlock) => {
              const isBlockActive = playerBlock.id === activePlayerId;
              return (
                <div key={playerBlock.id} className="space-y-2">
                  <div className="flex items-center justify-between px-1">
                    <span
                      className={`text-[11px] font-black uppercase tracking-wider ${
                        playerBlock.id === 'p1' ? 'text-sky-400' : 'text-rose-400'
                      }`}
                    >
                      {playerBlock.name} · {playerBlock.teamName}{' '}
                      {isBlockActive ? '(En Turno)' : '(Rival)'}
                    </span>
                    <button
                      type="button"
                      onClick={() => setAddUnitModalFor(playerBlock.id)}
                      className="text-[10px] font-bold text-slate-400 hover:text-white"
                    >
                      + Añadir
                    </button>
                  </div>

                  {playerBlock.units.length === 0 ? (
                    <div className="p-5 rounded-2xl bg-surface-900 border border-dashed border-surface-700 text-center space-y-2">
                      <p className="text-xs font-bold text-slate-300">
                        {playerBlock.name} todavía no tiene figuras cargadas
                      </p>
                      <button
                        type="button"
                        onClick={() => setAddUnitModalFor(playerBlock.id)}
                        className="px-3.5 py-1.5 rounded-xl bg-sky-500 text-slate-950 font-black text-xs inline-flex items-center gap-1.5"
                      >
                        <UserPlus className="w-3.5 h-3.5" /> Cargar Figuras
                      </button>
                    </div>
                  ) : (
                    playerBlock.units.map((mu) => {
                      const cat = unitMap.get(mu.unitId);
                      const maxClicks = cat?.dial.length || 0;
                      const maxClickNum = cat ? getMaxClickNumber(cat.dial) : 0;
                      const selected = validSelectedUnit?.instanceId === mu.instanceId;
                      const clickObj = cat?.dial.find((d) => d.click === mu.currentClick);

                      return (
                        <div
                          key={mu.instanceId}
                          onClick={() => {
                            setSelectedInstanceId(mu.instanceId);
                            setActiveAction(null);
                          }}
                          className={`p-3 rounded-2xl border cursor-pointer transition space-y-2 ${
                            mu.isKO
                              ? 'bg-red-950/20 border-red-900/50 opacity-70'
                              : selected
                              ? playerBlock.id === 'p1'
                                ? 'bg-surface-900 border-sky-400 ring-2 ring-sky-500/30'
                                : 'bg-surface-900 border-rose-400 ring-2 ring-rose-500/30'
                              : 'bg-surface-900 border-surface-700/80 hover:border-slate-500'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2.5">
                            <div className="flex items-center gap-2.5 min-w-0">
                              <FigureThumbnail
                                src={getMatchUnitPhoto(mu)}
                                name={mu.name}
                                code={getMatchUnitCode(mu)}
                                size="md"
                                isKO={mu.isKO}
                              />
                              <div className="min-w-0">
                                <p className="font-black text-sm text-white flex items-center gap-1.5 truncate">
                                  {mu.isKO && <Skull className="w-4 h-4 text-rose-400 shrink-0" />}
                                  <span className="truncate">{mu.name}</span>
                                  {clickObj?.is_stop_click && (
                                    <span className="text-[9px] font-black px-1.5 py-0.5 rounded bg-red-600/30 border border-red-500 text-red-200">
                                      STOP
                                    </span>
                                  )}
                                  {cat && getUnitSizeProfile(cat).shortBadge && (
                                    <span className="text-[9px] font-black px-1.5 py-0.5 rounded bg-purple-500/20 border border-purple-400/50 text-purple-200 shrink-0">
                                      {getUnitSizeProfile(cat).shortBadge}
                                    </span>
                                  )}
                                </p>
                                <p className="text-[11px] text-slate-400 font-mono flex items-center gap-2">
                                  <span>
                                    {mu.isGenerated ? '0 PV' : `${mu.points} pts`} ·{' '}
                                    {mu.isKO
                                      ? 'KO'
                                      : maxClickNum > 0
                                      ? `Clic ${mu.currentClick}/${maxClickNum}`
                                      : 'Cargando...'}
                                  </span>
                                  {mu.actedThisTurn && (
                                    <span className="text-[10px] font-sans font-bold text-amber-300">
                                      · Actuó
                                    </span>
                                  )}
                                  {mu.heldObject && (
                                    <span className="text-[10px] font-sans font-bold text-sky-300">
                                      · 📦 {mu.heldObject.name}
                                    </span>
                                  )}
                                </p>
                              </div>
                            </div>

                            <div
                              className="flex items-center gap-1 shrink-0"
                              onClick={(e) => e.stopPropagation()}
                            >
                              <button
                                type="button"
                                disabled={maxClicks === 0}
                                onClick={() =>
                                  setUnitClick(
                                    mu,
                                    cat
                                      ? getPreviousValidClick(cat.dial, mu.currentClick, 1)
                                      : Math.max(1, mu.currentClick - 1),
                                    maxClicks
                                  )
                                }
                                className="px-2 py-1 rounded-lg bg-emerald-600/20 border border-emerald-500/40 text-emerald-300 text-xs font-bold disabled:opacity-40"
                              >
                                -1
                              </button>
                              {[1, 2, 3].map((dmg) => (
                                <button
                                  key={dmg}
                                  type="button"
                                  disabled={maxClicks === 0 || mu.isKO}
                                  onClick={() => applyDamageWithStop(mu, dmg)}
                                  className="px-2 py-1 rounded-lg bg-rose-600/20 hover:bg-rose-600/35 border border-rose-500/40 text-rose-300 text-xs font-mono font-bold disabled:opacity-40"
                                >
                                  +{dmg}
                                </button>
                              ))}
                            </div>
                          </div>

                          {/* Live 4-Stat Colored Mini-Dial Position (includes Perplex + Equipment) */}
                          {!mu.isKO && clickObj && (
                            <div className="grid grid-cols-4 gap-1 text-center font-mono">
                              {(
                                [
                                  ['speed', 'VEL'],
                                  ['attack', 'ATQ'],
                                  ['defense', 'DEF'],
                                  ['damage', 'DAÑ'],
                                ] as const
                              ).map(([slot, shortLbl]) => {
                                const cell = clickObj[slot];
                                const st = POWER_COLOR_STYLES[cell.color];
                                const totalMod = combineUnitModifiers(mu)[slot];
                                const outwitted = mu.outwittedSlots?.includes(slot);
                                const val =
                                  typeof cell.value === 'number'
                                    ? Math.max(0, cell.value + totalMod)
                                    : cell.value ?? '-';
                                return (
                                  <div
                                    key={slot}
                                    className={`rounded-lg py-0.5 px-1 border ${st.bg} ${st.text} ${st.border} ${
                                      outwitted ? 'opacity-50 line-through' : ''
                                    }`}
                                    title={`${SLOT_LABELS_ES[slot]}: ${val}${totalMod ? ` (${totalMod > 0 ? `+${totalMod}` : totalMod})` : ''}`}
                                  >
                                    <span className="block text-[8px] font-sans font-bold opacity-80 leading-none">
                                      {shortLbl}
                                    </span>
                                    <span className="text-xs font-black leading-tight">{val}</span>
                                  </div>
                                );
                              })}
                            </div>
                          )}

                          {/* Equipped Items, Generated, Inherited & Counter Badges on Roster Card */}
                          {!mu.isKO &&
                            ((mu.equippedItems?.length ?? 0) > 0 ||
                              mu.isGenerated ||
                              (mu.inheritedAbilities?.length ?? 0) > 0 ||
                              (mu.counters?.length ?? 0) > 0) && (
                              <div className="flex flex-wrap gap-1">
                                {mu.isGenerated && (
                                  <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md bg-purple-500/20 border border-purple-400/40 text-purple-200 text-[10px] font-black">
                                    ✨ {mu.isBystander ? 'BYST' : 'GEN'} (0 PV)
                                  </span>
                                )}
                                {(mu.equippedItems ?? []).map((eq) => (
                                  <span
                                    key={eq.id}
                                    className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md bg-amber-500/15 border border-amber-400/40 text-amber-200 text-[10px] font-bold"
                                    title={eq.effect}
                                  >
                                    <Backpack className="w-2.5 h-2.5" /> {eq.name}
                                    {formatItemModifiers(eq.modifiers)
                                      ? ` (${formatItemModifiers(eq.modifiers)})`
                                      : ''}
                                  </span>
                                ))}
                                {(mu.inheritedAbilities ?? []).map((inh) => (
                                  <span
                                    key={inh.id}
                                    className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md bg-emerald-500/15 border border-emerald-400/40 text-emerald-200 text-[10px] font-bold"
                                    title={`${inh.powerName}: ${inh.description}`}
                                  >
                                    <ScrollText className="w-2.5 h-2.5" /> {inh.powerName}
                                  </span>
                                ))}
                                {(mu.counters ?? []).map((cnt) => (
                                  <span
                                    key={cnt.name}
                                    className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md bg-indigo-500/20 border border-indigo-400/50 text-indigo-200 text-[10px] font-mono font-black"
                                  >
                                    🎖️ {cnt.name} ×{cnt.count}
                                  </span>
                                ))}
                              </div>
                            )}

                          {/* Action Tokens Strip + First Turn Immunity Starting Area Toggle (Turns 1-2) */}
                          <div
                            className="flex flex-wrap items-center justify-between gap-1.5 pt-1.5 border-t border-surface-800"
                            onClick={(e) => e.stopPropagation()}
                          >
                            <div className="flex items-center gap-1.5">
                              <span className="text-[10px] font-semibold text-slate-400">Fichas:</span>
                              {isFirstTurnWindow && !mu.isKO && !mu.isGenerated && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    updateUnitInAnyPlayer(mu.instanceId, (u) => ({
                                      ...u,
                                      leftStartingArea: !u.leftStartingArea,
                                    }))
                                  }
                                  className={`px-1.5 py-0.5 rounded-md border text-[9px] font-black transition ${
                                    mu.leftStartingArea
                                      ? 'bg-rose-500/15 border-rose-400/50 text-rose-200'
                                      : 'bg-indigo-500/20 border-indigo-400/50 text-indigo-200'
                                  }`}
                                  title="Regla 14.1: tocá para indicar si salió o sigue en su zona de inicio"
                                >
                                  {mu.leftStartingArea ? '🎯 Fuera Zona' : '🛡️ Inmune T1'}
                                </button>
                              )}
                            </div>
                            <div className="flex items-center gap-1">
                              {([0, 1, 2] as const).map((t) => (
                                <button
                                  key={t}
                                  type="button"
                                  onClick={() => setTokens(mu, t)}
                                  className={`px-2 py-0.5 rounded-lg text-[11px] font-mono font-bold border transition ${
                                    mu.actionTokens === t
                                      ? t === 2
                                        ? 'bg-amber-500 text-slate-950 border-amber-300'
                                        : t === 1
                                        ? 'bg-sky-500 text-slate-950 border-sky-300'
                                        : 'bg-emerald-500/25 text-emerald-200 border-emerald-500/50'
                                      : 'bg-surface-950 text-slate-400 border-surface-700'
                                  }`}
                                >
                                  {t === 0 ? '0' : t === 1 ? '1T' : '2T'}
                                </button>
                              ))}
                            </div>
                          </div>
                        </div>
                      );
                    })
                  )}
                </div>
              );
            })}
          </div>

          {/* Live Play-by-Play Log */}
          <div className="bg-surface-900 border border-surface-700/80 rounded-2xl p-4 space-y-2.5">
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-black uppercase tracking-wider text-sky-400 flex items-center gap-1.5">
                <History className="w-4 h-4" /> Registro Momento a Momento ({matchLog.length})
              </h3>
              <button
                type="button"
                onClick={() => setShowLog((v) => !v)}
                className="text-[11px] text-slate-400 hover:text-white font-bold"
              >
                {showLog ? 'Ocultar' : 'Mostrar'}
              </button>
            </div>
            {showLog && (
              <div className="space-y-1.5 max-h-64 overflow-y-auto pr-1">
                {matchLog.map((entry) => (
                  <div
                    key={entry.id}
                    className={`p-2 rounded-xl border text-xs ${
                      entry.category === 'ko'
                        ? 'bg-rose-950/40 border-rose-700/50 text-rose-200'
                        : entry.category === 'turn'
                        ? 'bg-sky-950/40 border-sky-700/50 text-sky-200'
                        : entry.category === 'power'
                        ? 'bg-emerald-950/30 border-emerald-700/40 text-emerald-200'
                        : 'bg-surface-950 border-surface-800 text-slate-300'
                    }`}
                  >
                    <div className="flex items-center justify-between text-[10px] opacity-75 font-mono mb-0.5">
                      <span>
                        T{entry.turn} · {entry.playerName}
                      </span>
                      <span>{entry.timestamp}</span>
                    </div>
                    <p className="leading-snug">{entry.message}</p>
                  </div>
                ))}
              </div>
            )}
          </div>
        </section>

        {/* Right Column: Contextual Action Engine + Live Dial + Dice + Traits */}
        <section className="lg:col-span-7 space-y-4">
          {validSelectedUnit && activeUnitCatalog ? (
            <>
              {/* Pending Attack Resolution Panel (Super Senses / Impervious / Prob / Apply Damage!) */}
              {pendingAttack && (
                <div
                  className={`rounded-2xl border p-4 space-y-3 ${
                    pendingAttack.hit && !pendingAttack.evaded
                      ? 'bg-emerald-950/30 border-emerald-500/60'
                      : 'bg-surface-900 border-rose-500/50'
                  }`}
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-center gap-3">
                      <div className="flex items-center gap-1.5 shrink-0">
                        <HeroClixDieFace
                          value={pendingAttack.dice[0]}
                          size="md"
                          highlight={
                            pendingAttack.isCrit
                              ? 'crit'
                              : pendingAttack.isCritMiss
                              ? 'miss'
                              : pendingAttack.dice[0] === pendingAttack.dice[1]
                              ? 'doubles'
                              : 'normal'
                          }
                        />
                        <HeroClixDieFace
                          value={pendingAttack.dice[1]}
                          size="md"
                          highlight={
                            pendingAttack.isCrit
                              ? 'crit'
                              : pendingAttack.isCritMiss
                              ? 'miss'
                              : pendingAttack.dice[0] === pendingAttack.dice[1]
                              ? 'doubles'
                              : 'normal'
                          }
                        />
                      </div>
                      <div>
                        <p className="text-[11px] font-bold uppercase text-sky-300">
                          Resolución de Ataque 2d6 · {pendingAttack.actionLabel}
                        </p>
                        <div className="flex items-center gap-2 mt-0.5">
                          {(() => {
                            const atkMu = allUnitsFlat.find((u) => u.instanceId === pendingAttack.attackerId);
                            const defMu = allUnitsFlat.find((u) => u.instanceId === pendingAttack.defenderId);
                            return (
                              <>
                                {atkMu && (
                                  <FigureThumbnail
                                    src={getMatchUnitPhoto(atkMu)}
                                    name={atkMu.name}
                                    code={getMatchUnitCode(atkMu)}
                                    size="xs"
                                  />
                                )}
                                <h3 className="font-black text-sm sm:text-base text-white">
                                  {pendingAttack.attackerName} → {pendingAttack.defenderName}
                                </h3>
                                {defMu && (
                                  <FigureThumbnail
                                    src={getMatchUnitPhoto(defMu)}
                                    name={defMu.name}
                                    code={getMatchUnitCode(defMu)}
                                    size="xs"
                                  />
                                )}
                              </>
                            );
                          })()}
                        </div>
                        <p className="text-xs text-slate-300 font-mono">
                          2d6 ({pendingAttack.dice[0]} + {pendingAttack.dice[1]} ={' '}
                          {pendingAttack.dice[0] + pendingAttack.dice[1]}) +{' '}
                          {pendingAttack.attackStat} ={' '}
                          <strong>{pendingAttack.totalAttack}</strong> vs Def{' '}
                          <strong>{pendingAttack.defenderDefense}</strong>
                          {pendingAttack.defenseBonuses.length > 0 &&
                            ` (${pendingAttack.defenseBonuses.join(', ')})`}
                        </p>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => setPendingAttack(null)}
                      className="p-1 rounded-lg bg-surface-800 text-slate-400 hover:text-white"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>

                  {pendingAttack.isCrit && (
                    <div className="p-2.5 rounded-xl bg-amber-400/20 border border-amber-400 text-amber-100 text-xs font-black flex items-center gap-2">
                      <Flame className="w-4 h-4 text-amber-300 shrink-0" />
                      ¡CRITICAL HIT! (Doble 6) — Impacto automático e inflige +1 de daño adicional ({pendingAttack.rawDamage} daño bruto).
                    </div>
                  )}

                  {pendingAttack.isCritMiss && (
                    <div className="p-2.5 rounded-xl bg-rose-600/25 border border-rose-500 text-rose-100 text-xs font-black flex items-center gap-2">
                      <Skull className="w-4 h-4 text-rose-300 shrink-0" />
                      ¡CRITICAL MISS! (Doble 1) — Fallo automático y {pendingAttack.attackerName} recibe 1 de daño inevitable.
                    </div>
                  )}

                  {!pendingAttack.isCrit &&
                    !pendingAttack.isCritMiss &&
                    pendingAttack.dice[0] === pendingAttack.dice[1] && (
                      <div className="px-2.5 py-1.5 rounded-lg bg-sky-500/15 border border-sky-400/40 text-sky-200 text-[11px] font-bold">
                        DOBLES ({pendingAttack.dice[0]}-{pendingAttack.dice[1]}) — En reglas modernas 2026 NO genera retroceso (Knockback) automático; solo activa habilidades que pidan dobles (sobre el resultado final tras re-tiradas).
                      </div>
                    )}

                  {(() => {
                    const atkCat = unitMap.get(
                      allUnitsFlat.find((u) => u.instanceId === pendingAttack.attackerId)?.unitId ?? ''
                    );
                    const defCat = unitMap.get(
                      allUnitsFlat.find((u) => u.instanceId === pendingAttack.defenderId)?.unitId ?? ''
                    );
                    const sizeNote =
                      atkCat && defCat
                        ? getSizeCombatNote(atkCat, defCat, pendingAttack.attackKind)
                        : null;
                    if (!sizeNote) return null;
                    return (
                      <div className="px-2.5 py-1.5 rounded-lg bg-purple-500/15 border border-purple-400/40 text-purple-100 text-[11px] font-semibold">
                        {sizeNote}
                      </div>
                    );
                  })()}

                  {pendingAttack.hit && !pendingAttack.evaded && pendingAttack.hasKnockback && (
                    <div className="px-2.5 py-2 rounded-xl bg-indigo-500/15 border border-indigo-400/50 text-indigo-100 text-xs flex flex-wrap items-center justify-between gap-2">
                      <span className="font-bold">
                        💨 KNOCKBACK activo: empuja a {pendingAttack.defenderName} (+1 daño si choca con muro/bloqueante o cae de elevado).
                      </span>
                      {!pendingAttack.knockbackCrashApplied && (
                        <button
                          type="button"
                          onClick={() => {
                            const targetId =
                              pendingAttack.mastermindTargetId ?? pendingAttack.defenderId;
                            const target = allUnitsFlat.find((u) => u.instanceId === targetId);
                            if (target) {
                              applyDamageWithStop(target, 1, 'Daño por choque/caída de Knockback');
                            }
                            setPendingAttack((p) =>
                              p ? { ...p, knockbackCrashApplied: true } : null
                            );
                          }}
                          className="px-2.5 py-1 rounded-lg bg-indigo-500 hover:bg-indigo-400 text-white text-[11px] font-black shrink-0"
                        >
                          +1 daño choque/caída
                        </button>
                      )}
                    </div>
                  )}

                  <div className="flex flex-wrap items-center gap-2">
                    {!pendingAttack.applied && (
                      <>
                        <button
                          type="button"
                          onClick={() => handleProbReroll(false)}
                          className="px-3 py-1.5 rounded-xl bg-purple-500/20 hover:bg-purple-500/35 border border-purple-400/60 text-purple-200 text-xs font-bold"
                        >
                          🔮 Re-tirar (Prob)
                        </button>
                        {activePlayer.ttpcTotal - activePlayer.ttpcUsed > 0 && (
                          <button
                            type="button"
                            onClick={() => handleProbReroll(true)}
                            className="px-3 py-1.5 rounded-xl bg-indigo-500/20 hover:bg-indigo-500/35 border border-indigo-400/60 text-indigo-200 text-xs font-bold"
                          >
                            ✨ Re-tirar TTPC ({activePlayer.ttpcTotal - activePlayer.ttpcUsed})
                          </button>
                        )}
                      </>
                    )}

                    {pendingAttack.hit &&
                      !pendingAttack.applied &&
                      (pendingAttack.hasSuperSenses || pendingAttack.hasShapeChange) &&
                      pendingAttack.evaded === null && (
                        <button
                          type="button"
                          onClick={() => {
                            const r = rollDie(6);
                            const ok = r >= 5;
                            setPendingAttack((p) => (p ? { ...p, evaded: ok, applied: ok } : null));
                            mutateMatch(
                              () => ({}),
                              {
                                category: 'dice',
                                message: `👁️ ${
                                  pendingAttack.hasSuperSenses ? 'Super Senses' : 'Shape Change'
                                } (${pendingAttack.defenderName}): lanzó 1d6 → [${r}] → ${
                                  ok ? '¡EVADIÓ EL ATAQUE!' : 'Falló.'
                                }`,
                              }
                            );
                            showToast(ok ? `¡Evadido con ${r}!` : `No evadió (${r})`);
                          }}
                          className="px-3 py-1.5 rounded-xl bg-amber-500/20 hover:bg-amber-500/35 border border-amber-400/60 text-amber-200 text-xs font-bold"
                        >
                          👁️ Tirar {pendingAttack.hasSuperSenses ? 'Super Senses' : 'Shape Change'} (5-6)
                        </button>
                      )}

                    {pendingAttack.hit &&
                      !pendingAttack.applied &&
                      !pendingAttack.evaded &&
                      !pendingAttack.isPenetrating &&
                      pendingAttack.hasImpervious &&
                      pendingAttack.imperviousSaved === null && (
                        <button
                          type="button"
                          onClick={() => {
                            const r = rollDie(6);
                            const ok = r >= 5;
                            setPendingAttack((p) => (p ? { ...p, imperviousSaved: ok } : null));
                            mutateMatch(
                              () => ({}),
                              {
                                category: 'dice',
                                message: `🛡️ Impervious (${pendingAttack.defenderName}): lanzó 1d6 → [${r}] → ${
                                  ok ? '¡Daño reducido a 0!' : 'Reduce 2 de daño.'
                                }`,
                              }
                            );
                          }}
                          className="px-3 py-1.5 rounded-xl bg-indigo-500/20 hover:bg-indigo-500/35 border border-indigo-400/60 text-indigo-200 text-xs font-bold"
                        >
                          🛡️ Tirar Impervious (5-6)
                        </button>
                      )}

                    {pendingAttack.hit &&
                      !pendingAttack.applied &&
                      !pendingAttack.evaded &&
                      pendingAttack.hasMastermind &&
                      opponentPlayer.units.some(
                        (a) => !a.isKO && a.instanceId !== pendingAttack.defenderId
                      ) && (
                        <select
                          value={pendingAttack.mastermindTargetId ?? ''}
                          onChange={(e) =>
                            setPendingAttack((p) =>
                              p ? { ...p, mastermindTargetId: e.target.value || null } : null
                            )
                          }
                          className="bg-surface-950 border border-purple-400/60 rounded-xl px-2.5 py-1.5 text-xs text-purple-200 font-bold"
                        >
                          <option value="">🧠 Mastermind: recibir daño ({pendingAttack.defenderName})</option>
                          {opponentPlayer.units
                            .filter((a) => !a.isKO && a.instanceId !== pendingAttack.defenderId)
                            .map((ally) => (
                              <option key={ally.instanceId} value={ally.instanceId}>
                                🧠 Redirigir daño a {ally.name} (C{ally.currentClick})
                              </option>
                            ))}
                        </select>
                      )}

                    {pendingAttack.hit &&
                      !pendingAttack.applied &&
                      !pendingAttack.evaded &&
                      pendingAttack.actionId !== 'incapacitate' && (
                        <div className="w-full p-2.5 rounded-xl bg-surface-950/90 border border-amber-500/40 space-y-2">
                          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                            <span className="font-bold text-amber-200">
                              ✏️ Modificar daño antes de aplicar (objetos, Empower, mapa):
                            </span>
                            <div className="flex items-center gap-1.5 font-mono">
                              <button
                                type="button"
                                onClick={() =>
                                  setPendingAttack((p) =>
                                    p
                                      ? { ...p, manualDamageDelta: p.manualDamageDelta - 1 }
                                      : null
                                  )
                                }
                                className="w-7 h-7 rounded-lg bg-surface-800 hover:bg-surface-700 text-rose-300 font-black"
                              >
                                -1
                              </button>
                              <span className="px-2 py-1 rounded-lg bg-surface-900 border border-surface-700 text-white font-black">
                                {Math.max(0, pendingAttack.rawDamage + pendingAttack.manualDamageDelta)} daño
                              </span>
                              <button
                                type="button"
                                onClick={() =>
                                  setPendingAttack((p) =>
                                    p
                                      ? { ...p, manualDamageDelta: p.manualDamageDelta + 1 }
                                      : null
                                  )
                                }
                                className="w-7 h-7 rounded-lg bg-surface-800 hover:bg-surface-700 text-emerald-300 font-black"
                              >
                                +1
                              </button>
                            </div>
                          </div>

                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div className="flex flex-wrap gap-1">
                              {(
                                [
                                  ['+1 Obj. Ligero', 1],
                                  ['+2 Obj. Pesado', 2],
                                  ['+1 Empower/Enh.', 1],
                                ] as const
                              ).map(([lbl, delta]) => (
                                <button
                                  key={lbl}
                                  type="button"
                                  onClick={() =>
                                    setPendingAttack((p) =>
                                      p
                                        ? {
                                            ...p,
                                            manualDamageDelta: p.manualDamageDelta + delta,
                                            manualDamageNotes: [...p.manualDamageNotes, lbl],
                                          }
                                        : null
                                    )
                                  }
                                  className="px-2 py-0.5 rounded-lg bg-amber-500/15 hover:bg-amber-500/30 border border-amber-400/40 text-amber-200 text-[10px] font-bold"
                                >
                                  {lbl}
                                </button>
                              ))}
                              {pendingAttack.manualDamageDelta !== 0 && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    setPendingAttack((p) =>
                                      p
                                        ? { ...p, manualDamageDelta: 0, manualDamageNotes: [] }
                                        : null
                                    )
                                  }
                                  className="px-2 py-0.5 rounded-lg bg-surface-800 text-slate-300 text-[10px] font-bold"
                                >
                                  Reset
                                </button>
                              )}
                            </div>

                            <div className="flex items-center gap-1">
                              {(
                                [
                                  ['normal', 'Normal'],
                                  ['penetrating', 'Penetrante'],
                                  ['unavoidable', 'Inevitable'],
                                ] as const
                              ).map(([dtype, label]) => (
                                <button
                                  key={dtype}
                                  type="button"
                                  onClick={() =>
                                    setPendingAttack((p) =>
                                      p
                                        ? {
                                            ...p,
                                            damageType: dtype,
                                            isPenetrating: dtype === 'penetrating',
                                          }
                                        : null
                                    )
                                  }
                                  className={`px-2 py-0.5 rounded-lg text-[10px] font-black border ${
                                    pendingAttack.damageType === dtype
                                      ? dtype === 'unavoidable'
                                        ? 'bg-rose-500 text-white border-rose-300'
                                        : dtype === 'penetrating'
                                        ? 'bg-amber-500 text-slate-950 border-amber-300'
                                        : 'bg-sky-500 text-slate-950 border-sky-300'
                                      : 'bg-surface-900 border-surface-700 text-slate-400'
                                  }`}
                                >
                                  {label}
                                </button>
                              ))}
                            </div>
                          </div>
                        </div>
                      )}

                    {pendingAttack.hit && !pendingAttack.applied && !pendingAttack.evaded && (
                      <button
                        type="button"
                        onClick={handleApplyPendingAttack}
                        className="px-4 py-2 rounded-xl bg-rose-500 hover:bg-rose-400 text-white text-xs font-black flex items-center gap-1.5 shadow-lg"
                      >
                        <Flame className="w-4 h-4" />
                        {pendingAttack.actionId === 'incapacitate'
                          ? 'Aplicar Incapacitate (+1 ficha / 1 pen.)'
                          : `Aplicar Daño (${Math.max(
                              0,
                              pendingAttack.rawDamage + pendingAttack.manualDamageDelta
                            )} ${
                              pendingAttack.damageType === 'unavoidable'
                                ? 'inevitable'
                                : pendingAttack.damageType === 'penetrating'
                                ? 'penetrante'
                                : 'bruto'
                            })`}
                      </button>
                    )}

                    {pendingAttack.applied &&
                      pendingAttack.hit &&
                      !pendingAttack.evaded &&
                      pendingAttack.hasMystics &&
                      !pendingAttack.mysticsApplied && (
                        <button
                          type="button"
                          onClick={() => {
                            const atk = allUnitsFlat.find(
                              (u) => u.instanceId === pendingAttack.attackerId
                            );
                            if (atk) {
                              applyDamageWithStop(
                                atk,
                                1,
                                `Mystics de ${pendingAttack.defenderName} (inevitable)`
                              );
                            }
                            setPendingAttack((p) => (p ? { ...p, mysticsApplied: true } : null));
                          }}
                          className="px-3 py-1.5 rounded-xl bg-purple-600/30 hover:bg-purple-600/50 border border-purple-400 text-purple-100 text-xs font-black"
                        >
                          ✨ Aplicar Mystics (1 daño inevitable a {pendingAttack.attackerName})
                        </button>
                      )}

                    {pendingAttack.hit && !pendingAttack.evaded && (() => {
                      const atkUnit = allUnitsFlat.find((u) => u.instanceId === pendingAttack.attackerId);
                      const defUnit = allUnitsFlat.find((u) => u.instanceId === pendingAttack.defenderId);
                      const onHitItems = (atkUnit?.equippedItems ?? []).filter(
                        (eq) =>
                          Boolean(eq.onHitEffect) || eq.cardDeck?.kind === 'trick_arrow'
                      );
                      const rollSum = pendingAttack.dice[0] + pendingAttack.dice[1];
                      const atkOwnerPlayer = p1.units.some((u) => u.instanceId === pendingAttack.attackerId)
                        ? p1
                        : p2;
                      const sidelineGems = (atkOwnerPlayer.teamEquipment ?? []).filter(
                        (teq) => teq.sidelineEquipMinRoll && rollSum >= teq.sidelineEquipMinRoll
                      );
                      if (onHitItems.length === 0 && sidelineGems.length === 0) return null;
                      return (
                        <div className="w-full p-2.5 rounded-xl bg-amber-950/35 border border-amber-400/50 space-y-2 text-xs">
                          {onHitItems.length > 0 && (
                            <div className="space-y-1.5">
                              <p className="font-black text-amber-200 text-[11px] uppercase">
                                🎒 Efecto al Impactar de Equipamiento ({pendingAttack.attackerName}):
                              </p>
                              {onHitItems.map((eq) => {
                                const givesToken = /action token|ficha de acci[oó]n/i.test(
                                  eq.onHitEffect ?? ''
                                );
                                const faceDownArrows =
                                  eq.cardDeck?.kind === 'trick_arrow'
                                    ? eq.cardDeck.selected.filter((c) => !c.faceUp)
                                    : [];
                                const arrowUsedThisTurn = Boolean(
                                  atkUnit?.usedFreePowersThisTurn?.includes(`eq-arrow:${eq.id}`)
                                );
                                return (
                                  <div key={`onhit-${eq.id}`} className="space-y-1.5">
                                    <div className="flex flex-wrap items-center justify-between gap-2">
                                      <span className="text-[11px] text-amber-100 leading-snug flex-1">
                                        <strong>{eq.name}:</strong> {eq.onHitEffect}
                                      </span>
                                      {givesToken && defUnit && !defUnit.isKO && defUnit.actionTokens < 2 && (
                                        <button
                                          type="button"
                                          onClick={() => {
                                            const nextT = Math.min(2, defUnit.actionTokens + 1) as 0 | 1 | 2;
                                            updateUnitInAnyPlayer(
                                              defUnit.instanceId,
                                              (u) => ({ ...u, actionTokens: nextT }),
                                              {
                                                log: {
                                                  category: 'token',
                                                  message: `🎒 ${eq.name} (${pendingAttack.attackerName} → ${defUnit.name}): colocó +1 ficha de acción al impactar (ahora ${nextT}).`,
                                                },
                                              }
                                            );
                                            showToast(`🎒 ${eq.name}: +1 ficha a ${defUnit.name}`);
                                          }}
                                          className="px-2.5 py-1 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 font-black text-[11px] shrink-0"
                                        >
                                          +1 ficha a {defUnit.name}
                                        </button>
                                      )}
                                    </div>
                                    {/* Trick Arrow ON REVEAL 1-click flip right on hit! */}
                                    {faceDownArrows.length > 0 && atkUnit && (
                                      <div className="flex flex-wrap gap-1.5">
                                        {faceDownArrows.map((arrow) => (
                                          <button
                                            key={`hit-arrow-${arrow.id}`}
                                            type="button"
                                            disabled={arrowUsedThisTurn}
                                            onClick={() =>
                                              handleFlipEquipmentCard(atkUnit, eq.id, arrow.id, true)
                                            }
                                            title={arrow.description}
                                            className="px-2.5 py-1 rounded-lg bg-amber-500 hover:bg-amber-400 disabled:opacity-45 text-slate-950 font-black text-[11px]"
                                          >
                                            {arrowUsedThisTurn
                                              ? '🏹 Ya revelaste 1 flecha este turno'
                                              : `🏹 Revelar: ${arrow.name}`}
                                          </button>
                                        ))}
                                      </div>
                                    )}
                                  </div>
                                );
                              })}
                            </div>
                          )}

                          {/* Infinity Quest (SIDELINE ACTIVE): attack roll >= 10 -> equip Infinity Gem from Sideline! */}
                          {sidelineGems.length > 0 && atkUnit && !atkUnit.isKO && (
                            <div className="pt-1.5 border-t border-purple-400/30 space-y-1.5">
                              <p className="font-black text-purple-200 text-[11px] uppercase">
                                💎 Infinity Quest (SIDELINE ACTIVE · Tirada {rollSum} ≥ 10):
                              </p>
                              <div className="flex flex-wrap gap-1.5">
                                {sidelineGems.map((gem) => (
                                  <button
                                    key={`iq-${gem.id}`}
                                    type="button"
                                    onClick={() => handleEquipFromTeamReserve(atkUnit, gem, 'free')}
                                    className="px-2.5 py-1 rounded-lg bg-purple-500 hover:bg-purple-400 text-white font-black text-[11px]"
                                  >
                                    💎 Equipar {gem.name} a {atkUnit.name} (Sin ficha)
                                  </button>
                                ))}
                              </div>
                            </div>
                          )}
                        </div>
                      );
                    })()}

                    {pendingAttack.applied && (
                      <span className="text-xs font-bold text-emerald-300 flex items-center gap-1">
                        <CheckCircle2 className="w-4 h-4" />
                        {pendingAttack.evaded
                          ? 'Ataque evadido'
                          : pendingAttack.hit
                          ? 'Resolución aplicada en el dial'
                          : 'Ataque fallado'}
                      </span>
                    )}
                  </div>
                </div>
              )}

              {/* Post-Movement Map Object Pickup Prompt (after MOVE / Sidestep / Phasing / Charge / Hypersonic!) */}
              {pickupPrompt && (() => {
                const movedUnit = allUnitsFlat.find(
                  (u) => u.instanceId === pickupPrompt.unitInstanceId
                );
                if (!movedUnit || movedUnit.isKO || movedUnit.heldObject || availableOnMapObjects.length === 0) {
                  return null;
                }
                const movedCat = unitMap.get(movedUnit.unitId);
                const hasSS = unitHasSuperStrength(movedCat, movedUnit);
                return (
                  <div className="bg-sky-950/50 border border-sky-400/60 rounded-2xl p-3.5 space-y-2.5 text-xs">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <p className="font-black text-sky-200">
                          🏃 {movedUnit.name} se movió ({pickupPrompt.actionLabel}) — ¿Pasó por encima o adyacente a un objeto del mapa?
                        </p>
                        <p className="text-[11px] text-slate-300">
                          Regla 2026: 1 vez por movimiento podés recoger 1 objeto del mapa{hasSS ? ' (tiene Super Fuerza: puede levantar Objetos Pesados y Terreno)' : ' (sin Super Fuerza: solo Objetos Ligeros y Consumibles)'}.
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => setPickupPrompt(null)}
                        className="px-2 py-1 rounded-lg bg-surface-900 border border-surface-700 text-slate-300 hover:text-white text-[11px] font-bold shrink-0"
                      >
                        Omitir
                      </button>
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {availableOnMapObjects.map((obj) => {
                        const check = canUnitPickUpMapObject(movedCat, movedUnit, obj);
                        const badge = getMapObjectKindBadge(obj.kind);
                        return (
                          <button
                            key={`pick-${obj.id}`}
                            type="button"
                            disabled={!check.allowed}
                            onClick={() => handlePickUpMapObject(movedUnit, obj.id)}
                            title={check.reason ?? obj.description}
                            className={`px-2.5 py-1.5 rounded-xl border text-[11px] font-black transition ${
                              check.allowed
                                ? 'bg-sky-500/20 hover:bg-sky-500 hover:text-slate-950 border-sky-400/60 text-sky-100'
                                : 'bg-surface-900/60 border-surface-800 text-slate-500 cursor-not-allowed'
                            }`}
                          >
                            {badge.icon} Agarrar {obj.name}
                            {!check.allowed && obj.requiresSuperStrength ? ' 🔒 (Super Fuerza)' : ''}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                );
              })()}

              {/* Held Map Object Card (visible for active figure AND opponent figures so Disarm/Destroy is 1 click!) */}
              {validSelectedUnit.heldObject && (() => {
                const held = validSelectedUnit.heldObject!;
                const badge = getMapObjectKindBadge(held.kind);
                return (
                  <div className="bg-surface-900 border border-sky-500/50 rounded-2xl p-4 space-y-2.5 text-xs">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <h3 className="text-xs font-black uppercase tracking-wider text-sky-300 flex items-center gap-1.5">
                          <Package className="w-4 h-4" /> Objeto del Mapa en Mano: {held.name}
                        </h3>
                        <span className={`px-1.5 py-0.5 rounded border text-[10px] font-bold ${badge.colorClass}`}>
                          {badge.icon} {badge.label}
                        </span>
                        {held.indestructible && (
                          <span className="px-1.5 py-0.5 rounded bg-indigo-500/20 border border-indigo-400/50 text-indigo-200 text-[10px] font-bold">
                            🛡️ Indestructible
                          </span>
                        )}
                      </div>
                      <div className="flex flex-wrap gap-1.5">
                        {held.kind === 'consumable' && isSelectedOwnedByActivePlayer && currentPhase === 'actions' && !validSelectedUnit.isKO && (
                          <button
                            type="button"
                            onClick={() => handleConsumeHeldObject(validSelectedUnit)}
                            className="px-2.5 py-1 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-black text-[11px]"
                          >
                            🧪 Consumir (FREE)
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() =>
                            handleDropOrDestroyHeldObject(
                              validSelectedUnit,
                              isSelectedOwnedByActivePlayer ? 'drop' : 'disarm_drop'
                            )
                          }
                          className="px-2.5 py-1 rounded-lg bg-amber-500/20 hover:bg-amber-500 hover:text-slate-950 border border-amber-400/50 text-amber-200 font-black text-[11px]"
                          title="El objeto vuelve a quedar disponible en el mapa"
                        >
                          {isSelectedOwnedByActivePlayer ? '📦 Soltar al mapa' : '🫳 Desarmar (al mapa)'}
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            handleDropOrDestroyHeldObject(
                              validSelectedUnit,
                              isSelectedOwnedByActivePlayer ? 'destroy' : 'disarm_destroy'
                            )
                          }
                          className="px-2.5 py-1 rounded-lg bg-rose-500/20 hover:bg-rose-500 hover:text-white border border-rose-400/50 text-rose-200 font-black text-[11px]"
                          title={
                            held.turnsIntoDebris
                              ? 'Destruye el marcador y deja Escombros (Debris)'
                              : 'Destruye el objeto y lo retira de la partida'
                          }
                        >
                          💥 Destruir{held.turnsIntoDebris ? ' (→ Debris)' : ''}
                        </button>
                      </div>
                    </div>
                    <p className="text-[11px] text-slate-300 leading-snug">{held.description}</p>
                    <div className="flex flex-wrap gap-1.5 text-[10px] font-mono">
                      {held.closeDamageBonus > 0 && (
                        <span className="px-2 py-0.5 rounded bg-surface-950 border border-sky-500/35 text-sky-200 font-bold">
                          ⚔️ CLOSE: +{held.closeDamageBonus} DAÑ (se destruye al usar)
                        </span>
                      )}
                      {held.throwRange > 0 && (
                        <span className="px-2 py-0.5 rounded bg-surface-950 border border-sky-500/35 text-sky-200 font-bold">
                          🎯 ARROJAR: Rango {held.throwRange} · {held.throwDamage} DAÑ (se destruye)
                        </span>
                      )}
                      {held.requiresSuperStrength && (
                        <span className="px-2 py-0.5 rounded bg-surface-950 border border-orange-500/35 text-orange-200 font-bold">
                          ⚠️ Si pierde Super Fuerza o cae KO → cae al mapa automáticamente
                        </span>
                      )}
                    </div>
                  </div>
                );
              })()}

              {/* Size Rules Card for Giant / Colossal / Tiny Figures (Great Size, Giant Reach, Willpower 3-6, Colossal Stamina!) */}
              {selectedSizeProfile && selectedSizeProfile.size !== 'standard' && (
                <div className="bg-surface-900 border border-amber-500/45 rounded-2xl p-4 space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h3 className="text-xs font-black uppercase tracking-wider text-amber-300 flex items-center gap-1.5">
                      {selectedSizeProfile.shortBadge} · Reglas Especiales de Tamaño
                    </h3>
                    {selectedSizeProfile.size === 'colossal' &&
                      isSelectedOwnedByActivePlayer &&
                      currentPhase === 'actions' &&
                      !validSelectedUnit.isKO &&
                      validSelectedUnit.actionTokens >= 2 &&
                      !validSelectedUnit.actedThisTurn &&
                      !validSelectedUnit.colossalStaminaActive &&
                      actionsUsed < actionLimit && (
                        <button
                          type="button"
                          onClick={() => handleActivateColossalStamina(validSelectedUnit)}
                          className="px-2.5 py-1 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 text-[11px] font-black transition"
                          title={
                            selectedSizeProfile.hasColossalStaminaTrait
                              ? 'Trait en carta: habilita 1 acción con 2 fichas recibiendo 1 daño inevitable (no limpia fichas este turno)'
                              : 'Regla Legacy / Golden: habilita 1 acción con 2 fichas recibiendo 1 daño inevitable (en Modern fue reemplazada por Willpower 3–6)'
                          }
                        >
                          ⚡ Colossal Stamina{selectedSizeProfile.hasColossalStaminaTrait ? '' : ' (Legacy)'} · +1 acción (1 daño inevitable)
                        </button>
                      )}
                  </div>
                  {validSelectedUnit.colossalStaminaActive && (
                    <div className="px-2.5 py-1.5 rounded-lg bg-amber-500/20 border border-amber-400 text-amber-100 text-xs font-black">
                      ⚡ Colossal Stamina ACTIVA: elegí la acción de {activeUnitCatalog.name} abajo (no recibe 3ra ficha y no limpiará fichas este turno).
                    </div>
                  )}
                  <ul className="space-y-1 text-[11px] text-slate-200 leading-relaxed">
                    {selectedSizeProfile.rulesSummaryEs.map((line, i) => (
                      <li key={i}>{line}</li>
                    ))}
                  </ul>
                </div>
              )}

              {/* Active Equipped Items & Multi-Mode Wheel Controls (Utility Belt BTU, Lantern Rings, Batarangs, etc.) */}
              {(validSelectedUnit.equippedItems?.length ?? 0) > 0 && (
                <div className="bg-surface-900 border border-amber-500/50 rounded-2xl p-4 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h3 className="text-xs font-black uppercase tracking-wider text-amber-300 flex items-center gap-1.5">
                      <Backpack className="w-4 h-4" /> Equipamiento Activo de {activeUnitCatalog.name} (
                      {validSelectedUnit.equippedItems!.length})
                    </h3>
                    <button
                      type="button"
                      onClick={() => {
                        setShowMapPanel(true);
                        setMapPanelTab('equip');
                      }}
                      className="text-[11px] font-bold text-amber-200 hover:text-white underline"
                    >
                      Administrar / Soltar
                    </button>
                  </div>

                  <div className="space-y-2.5">
                    {validSelectedUnit.equippedItems!.map((eq) => {
                      const activeMode =
                        eq.modes && eq.modes.length > 0
                          ? eq.modes.find((m) => m.id === eq.activeModeId) ?? eq.modes[0]
                          : null;
                      const wheelActionId = `eq-wheel:${eq.id}`;
                      const wheelUsed = validSelectedUnit.usedFreePowersThisTurn?.includes(wheelActionId);
                      const canRollWheel =
                        isSelectedOwnedByActivePlayer &&
                        currentPhase === 'actions' &&
                        !validSelectedUnit.isKO &&
                        !wheelUsed;
                      const displayedPowers = activeMode
                        ? activeMode.grantedPowers
                        : eq.grantedPowers ?? [];
                      const displayedMinRange = activeMode?.minRange ?? eq.minRange;

                      return (
                        <div
                          key={`active-eq-${eq.id}`}
                          className="p-3 rounded-xl bg-amber-950/20 border border-amber-400/35 space-y-2 text-xs"
                        >
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div className="flex items-center gap-2 min-w-0">
                              {eq.imageUrl && (
                                <FigureThumbnail
                                  src={eq.imageUrl}
                                  name={eq.name}
                                  code={eq.unitCode}
                                  size="xs"
                                />
                              )}
                              <div className="min-w-0">
                                <p className="font-black text-amber-200">{eq.name}</p>
                                <div className="flex flex-wrap gap-1 mt-0.5">
                                  {formatItemModifiers(eq.modifiers) && (
                                    <span className="px-1.5 py-0.5 rounded bg-emerald-500/20 border border-emerald-400/40 text-emerald-200 font-mono text-[10px] font-bold">
                                      {formatItemModifiers(eq.modifiers)}
                                    </span>
                                  )}
                                  {displayedMinRange && (
                                    <span className="px-1.5 py-0.5 rounded bg-sky-500/20 border border-sky-400/40 text-sky-200 font-mono text-[10px] font-bold">
                                      🎯 Rango mín. {displayedMinRange}
                                    </span>
                                  )}
                                  {displayedPowers.map((pid) => (
                                    <span
                                      key={`${eq.id}-${pid}`}
                                      className="px-1.5 py-0.5 rounded bg-sky-500/20 border border-sky-400/50 text-sky-100 text-[10px] font-bold"
                                    >
                                      ⚡ {PAC_BY_ID[pid]?.name_es.split(' (')[0] ?? pid}
                                    </span>
                                  ))}
                                </div>
                              </div>
                            </div>

                            <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                              {eq.hasWheelRoll && eq.modes && eq.modes.length >= 2 && (
                                <button
                                  type="button"
                                  disabled={!canRollWheel}
                                  onClick={() => handleRollEquipmentWheel(validSelectedUnit, eq.id)}
                                  className="px-3 py-1.5 rounded-xl bg-amber-500 hover:bg-amber-400 disabled:opacity-40 text-slate-950 font-black text-[11px]"
                                  title={
                                    !isSelectedOwnedByActivePlayer
                                      ? 'Solo en el turno de este jugador'
                                      : currentPhase !== 'actions'
                                      ? 'Solo en Fase 2 (Acciones)'
                                      : wheelUsed
                                      ? 'Ya activaste este efecto este turno'
                                      : eq.wheelType === 'd6_random'
                                      ? 'Acción FREE: tirar 1d6 (1–5 activa efecto; 6 elegís cualquiera)'
                                      : 'Acción FREE: tirar 1d6 y girar la rueda en sentido horario'
                                  }
                                >
                                  {wheelUsed
                                    ? eq.wheelType === 'd6_random'
                                      ? '🎲 Tirado ✓'
                                      : '🎡 Girado ✓'
                                    : eq.wheelType === 'd6_random'
                                    ? '🎲 Tirar (FREE · 1d6)'
                                    : '🎡 Girar (FREE · 1d6)'}
                                </button>
                              )}
                              <button
                                type="button"
                                onClick={() => handleUnequipItem(validSelectedUnit, eq.id)}
                                className="px-2 py-1 rounded-lg bg-surface-950 hover:bg-amber-500/25 border border-amber-500/40 text-amber-200 text-[10px] font-bold"
                                title="Unequip (Drop): desarma/suelta este equipo y lo deja en el mapa para que cualquiera lo levante"
                              >
                                {isSelectedOwnedByActivePlayer ? '📦 Soltar' : '🫳 Desarmar (Drop)'}
                              </button>
                              <button
                                type="button"
                                onClick={() => handleDestroyEquippedItem(validSelectedUnit, eq.id)}
                                className="px-2 py-1 rounded-lg bg-surface-950 hover:bg-rose-600/35 border border-rose-500/40 text-rose-300 text-[10px] font-bold"
                                title="Unequip (KO): destruye este equipamiento y lo retira de la partida"
                              >
                                💥 Destruir
                              </button>
                            </div>
                          </div>

                          {/* Multi-Mode Selector: Utility Belt BTU (wheel), Peacemaker's Helmet (d6), Batcycle/Motorcycle/Pegasus (dial clicks!) */}
                          {eq.modes && eq.modes.length >= 2 && (
                            <div className="space-y-1.5 pt-1 border-t border-amber-500/20">
                              <p className="text-[10px] font-bold text-amber-200/90 uppercase">
                                {eq.wheelType === 'dial'
                                  ? '🎛️ Dial del equipamiento (elegí el clic activo al equipar):'
                                  : eq.wheelType === 'd6_random'
                                  ? '🎲 Efecto activo hasta tu próximo turno (tocá cualquiera si sacaste 6):'
                                  : '🎡 Modo seleccionado (tocá cualquier opción según tu tirada/keyword):'}
                              </p>
                              <div className="grid grid-cols-2 sm:grid-cols-3 gap-1.5">
                                {eq.modes.map((mode, idx) => {
                                  const isSel = activeMode?.id === mode.id;
                                  return (
                                    <button
                                      key={mode.id}
                                      type="button"
                                      disabled={validSelectedUnit.isKO}
                                      onClick={() =>
                                        handleSetEquipmentMode(validSelectedUnit, eq.id, mode.id)
                                      }
                                      className={`px-2 py-1.5 rounded-lg border text-left transition ${
                                        isSel
                                          ? 'bg-amber-500/25 border-amber-300 text-white shadow-sm'
                                          : 'bg-surface-950/80 border-surface-700 text-slate-300 hover:border-amber-400/50'
                                      }`}
                                    >
                                      <p className="text-[11px] font-black truncate">
                                        {eq.wheelType === 'd6_random' || eq.wheelType === 'dial'
                                          ? mode.name
                                          : `${idx + 1}. ${mode.name}`}{' '}
                                        {isSel ? '✓' : ''}
                                      </p>
                                      <p className="text-[9px] text-slate-400 truncate">
                                        {formatItemModifiers(mode.modifiers)
                                          ? `${formatItemModifiers(mode.modifiers)}${
                                              mode.grantedPowers.length > 0
                                                ? ` · ${mode.grantedPowers
                                                    .map((pid) => PAC_BY_ID[pid]?.name_es.split(' (')[0] ?? pid)
                                                    .join(' + ')}`
                                                : ''
                                            }`
                                          : mode.grantedPowers.length > 0
                                          ? mode.grantedPowers
                                              .map((pid) => PAC_BY_ID[pid]?.name_es.split(' (')[0] ?? pid)
                                              .join(' + ')
                                          : mode.minRange
                                          ? `Rango mín. ${mode.minRange}`
                                          : 'Efecto especial'}
                                      </p>
                                    </button>
                                  );
                                })}
                              </div>
                              {activeMode && (
                                <p className="text-[11px] text-slate-200 bg-surface-950/70 rounded-lg px-2.5 py-1.5 leading-snug">
                                  <strong className="text-amber-300">{activeMode.name}:</strong>{' '}
                                  {activeMode.description}
                                </p>
                              )}
                            </div>
                          )}

                          {/* Trick Arrow Deck (mot007/msnp015/mvx: 3 face-down cards -> flip ON REVEAL!) & Utility Belt FFGC One-Shot Deck! */}
                          {eq.cardDeck && (
                            <div className="space-y-2 pt-1.5 border-t border-amber-500/20">
                              <div className="flex flex-wrap items-center justify-between gap-2">
                                <p className="text-[10px] font-black text-amber-200 uppercase">
                                  {eq.cardDeck.kind === 'trick_arrow'
                                    ? `🏹 Mazo Trick Arrow (${eq.cardDeck.selected.length}/${eq.cardDeck.maxCards} cargadas · 1 revelación por turno al impactar):`
                                    : `📜 Utility Belt One-Shot (${eq.cardDeck.selected[0]?.faceUp ? 'Boca arriba · Lista' : 'Boca abajo · Voltear en Fase 1'}):`}
                                </p>
                                <button
                                  type="button"
                                  onClick={() =>
                                    setOpenDeckPickerId((cur) => (cur === eq.id ? null : eq.id))
                                  }
                                  className="px-2 py-0.5 rounded-lg bg-surface-950 hover:bg-amber-500/20 border border-amber-400/50 text-amber-200 text-[10px] font-black"
                                >
                                  {openDeckPickerId === eq.id
                                    ? 'Cerrar catálogo ▲'
                                    : `🔄 Cambiar cartas (${eq.cardDeck.pool.length} disp.)`}
                                </button>
                              </div>

                              <div className="space-y-1.5">
                                {eq.cardDeck.selected.map((card) => {
                                  const arrowUsed =
                                    eq.cardDeck!.kind === 'trick_arrow' &&
                                    Boolean(
                                      validSelectedUnit.usedFreePowersThisTurn?.includes(
                                        `eq-arrow:${eq.id}`
                                      )
                                    );
                                  return (
                                    <div
                                      key={`sel-card-${card.id}`}
                                      className={`p-2 rounded-lg border flex flex-wrap items-start justify-between gap-2 ${
                                        card.faceUp
                                          ? 'bg-emerald-950/30 border-emerald-400/50'
                                          : 'bg-surface-950/85 border-amber-500/35'
                                      }`}
                                    >
                                      <div className="min-w-0 flex-1 space-y-0.5">
                                        <p className="font-black text-[11px] text-white flex items-center gap-1.5">
                                          <span>
                                            {eq.cardDeck!.kind === 'trick_arrow'
                                              ? card.faceUp
                                                ? '🏹'
                                                : '🎴'
                                              : card.faceUp
                                              ? '📜'
                                              : '🔒'}
                                          </span>
                                          <span>{card.name}</span>
                                          <span
                                            className={`px-1.5 py-0.5 rounded text-[9px] font-mono ${
                                              card.faceUp
                                                ? 'bg-emerald-500/20 text-emerald-200'
                                                : 'bg-amber-500/20 text-amber-200'
                                            }`}
                                          >
                                            {eq.cardDeck!.kind === 'trick_arrow'
                                              ? card.faceUp
                                                ? 'REVELADA'
                                                : 'BOCA ABAJO'
                                              : card.faceUp
                                              ? 'BOCA ARRIBA'
                                              : 'BOCA ABAJO'}
                                          </span>
                                        </p>
                                        <p className="text-[11px] text-slate-300 leading-snug">
                                          {card.description}
                                        </p>
                                      </div>
                                      <button
                                        type="button"
                                        disabled={
                                          validSelectedUnit.isKO ||
                                          (eq.cardDeck!.kind === 'trick_arrow' &&
                                            !card.faceUp &&
                                            arrowUsed)
                                        }
                                        onClick={() =>
                                          handleFlipEquipmentCard(
                                            validSelectedUnit,
                                            eq.id,
                                            card.id
                                          )
                                        }
                                        className={`px-2.5 py-1 rounded-lg font-black text-[10px] shrink-0 disabled:opacity-40 ${
                                          eq.cardDeck!.kind === 'trick_arrow'
                                            ? card.faceUp
                                              ? 'bg-surface-800 text-slate-300 hover:bg-surface-700'
                                              : 'bg-amber-500 hover:bg-amber-400 text-slate-950'
                                            : card.faceUp
                                            ? 'bg-amber-500 hover:bg-amber-400 text-slate-950'
                                            : 'bg-emerald-500 hover:bg-emerald-400 text-slate-950'
                                        }`}
                                      >
                                        {eq.cardDeck!.kind === 'trick_arrow'
                                          ? card.faceUp
                                            ? 'Volver boca abajo'
                                            : '🏹 Revelar (ON REVEAL)'
                                          : card.faceUp
                                          ? 'Usar (Voltear abajo)'
                                          : '🌅 Voltear arriba'}
                                      </button>
                                    </div>
                                  );
                                })}
                              </div>

                              {/* Full Official Pool Switcher (all 16 Trick Arrows or 6 Utility Belt One-Shots!) */}
                              {openDeckPickerId === eq.id && (
                                <div className="p-2 rounded-lg bg-surface-950 border border-amber-400/50 space-y-1.5">
                                  <p className="text-[10px] font-bold text-amber-300">
                                    Tocá para agregar o quitar cartas (máximo {eq.cardDeck.maxCards}):
                                  </p>
                                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 max-h-56 overflow-y-auto pr-1">
                                    {eq.cardDeck.pool.map((pCard) => {
                                      const isSelected = eq.cardDeck!.selected.some(
                                        (s) => s.id === pCard.id
                                      );
                                      return (
                                        <button
                                          key={`pool-${pCard.id}`}
                                          type="button"
                                          onClick={() =>
                                            handleToggleDeckCard(
                                              validSelectedUnit,
                                              eq.id,
                                              pCard.id
                                            )
                                          }
                                          className={`p-1.5 rounded-lg border text-left transition ${
                                            isSelected
                                              ? 'bg-amber-500/20 border-amber-400 text-white'
                                              : 'bg-surface-900 border-surface-800 text-slate-300 hover:border-amber-400/40'
                                          }`}
                                        >
                                          <p className="text-[10px] font-black truncate">
                                            {isSelected ? '✓ ' : '+ '}
                                            {pCard.name}
                                          </p>
                                          <p className="text-[9px] text-slate-400 line-clamp-2 leading-tight">
                                            {pCard.description}
                                          </p>
                                        </button>
                                      );
                                    })}
                                  </div>
                                </div>
                              )}
                            </div>
                          )}

                          {/* Swappable Equipment (Batarang ffgc026 <-> ffgc536 <-> ffgc538) */}
                          {eq.swapEquipmentOptions && eq.swapEquipmentOptions.length > 0 && (
                            <div className="space-y-1.5 pt-1.5 border-t border-cyan-500/25">
                              <p className="text-[10px] font-black text-cyan-200 uppercase">
                                🔄 Cambiar versión desde fuera de la partida (
                                {eq.swapEquipmentTiming === 'beginning'
                                  ? 'Inicio de turno · Fase 1'
                                  : 'FREE · Fase 2'}
                                ):
                              </p>
                              <div className="flex flex-wrap gap-1.5">
                                {eq.swapEquipmentOptions.map((opt) => (
                                  <button
                                    key={`eq-sw-${opt.id}`}
                                    type="button"
                                    disabled={
                                      validSelectedUnit.isKO ||
                                      swappingEqId === opt.id ||
                                      !isSelectedOwnedByActivePlayer
                                    }
                                    onClick={() =>
                                      handleSwapEquippedCard(validSelectedUnit, eq.id, opt.id)
                                    }
                                    title={opt.summary}
                                    className="px-2.5 py-1.5 rounded-lg bg-cyan-500/15 hover:bg-cyan-500 hover:text-slate-950 disabled:opacity-40 border border-cyan-400/50 text-cyan-100 text-[11px] font-black"
                                  >
                                    {swappingEqId === opt.id ? 'Cargando...' : `🔄 ${opt.name}`}
                                  </button>
                                ))}
                              </div>
                            </div>
                          )}

                          {/* Lantern Ring Construct Generator (no repeats per game, POWER or FREE!) */}
                          {eq.constructPool && eq.constructPool.length > 0 && (
                            <div className="space-y-1.5 pt-1.5 border-t border-emerald-500/25">
                              <div className="flex flex-wrap items-center justify-between gap-2">
                                <p className="text-[10px] font-black text-emerald-200 uppercase">
                                  💍 Constructs del Anillo (
                                  {eq.constructPool.length - (eq.generatedConstructIds?.length ?? 0)}/
                                  {eq.constructPool.length} disponibles sin repetir):
                                </p>
                                <button
                                  type="button"
                                  onClick={() =>
                                    setOpenConstructPickerId((cur) =>
                                      cur === eq.id ? null : eq.id
                                    )
                                  }
                                  className="px-2.5 py-1 rounded-lg bg-emerald-500/20 hover:bg-emerald-500 hover:text-slate-950 border border-emerald-400/60 text-emerald-100 text-[10px] font-black"
                                >
                                  {openConstructPickerId === eq.id
                                    ? 'Ocultar Constructs ▲'
                                    : '✨ Elegir Construct'}
                                </button>
                              </div>
                              {openConstructPickerId === eq.id && (
                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 max-h-56 overflow-y-auto pr-1 p-2 rounded-lg bg-surface-950 border border-emerald-500/40">
                                  {eq.constructPool.map((cons) => {
                                    const alreadyGen = (eq.generatedConstructIds ?? []).includes(
                                      cons.id
                                    );
                                    return (
                                      <div
                                        key={`cons-${cons.id}`}
                                        className={`p-1.5 rounded-lg border flex items-center justify-between gap-2 ${
                                          alreadyGen
                                            ? 'bg-surface-900/40 border-surface-800 opacity-50'
                                            : 'bg-surface-900 border-emerald-500/30'
                                        }`}
                                      >
                                        <div className="flex items-center gap-1.5 min-w-0">
                                          {cons.imageUrl && (
                                            <FigureThumbnail
                                              src={cons.imageUrl}
                                              name={cons.name}
                                              code={cons.unitCode}
                                              size="xs"
                                            />
                                          )}
                                          <span className="text-[10px] font-bold text-white truncate">
                                            {cons.name}
                                          </span>
                                        </div>
                                        {alreadyGen ? (
                                          <span className="text-[9px] font-mono text-slate-400 shrink-0">
                                            Usado ✓
                                          </span>
                                        ) : (
                                          <div className="flex gap-1 shrink-0">
                                            <button
                                              type="button"
                                              disabled={spawningConstructId === cons.id}
                                              onClick={() =>
                                                handleSpawnEquipmentConstruct(
                                                  validSelectedUnit,
                                                  eq.id,
                                                  cons.id,
                                                  false
                                                )
                                              }
                                              className="px-2 py-0.5 rounded bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-black text-[9px]"
                                            >
                                              {spawningConstructId === cons.id ? '...' : 'POWER'}
                                            </button>
                                            {eq.constructFreeWithKeyword && (
                                              <button
                                                type="button"
                                                disabled={spawningConstructId === cons.id}
                                                onClick={() =>
                                                  handleSpawnEquipmentConstruct(
                                                    validSelectedUnit,
                                                    eq.id,
                                                    cons.id,
                                                    true
                                                  )
                                                }
                                                title="Si la figura tiene la keyword listada del anillo, se activa como FREE"
                                                className="px-2 py-0.5 rounded bg-sky-500 hover:bg-sky-400 text-slate-950 font-black text-[9px]"
                                              >
                                                FREE
                                              </button>
                                            )}
                                          </div>
                                        )}
                                      </div>
                                    );
                                  })}
                                </div>
                              )}
                            </div>
                          )}

                          {/* Conditional Power Boost Reminders (Red Ring penetrating Poison, Sinestro -2 Perplex, Symbiote Black +2 heal, etc.) */}
                          {eq.powerBoostNotes && eq.powerBoostNotes.length > 0 && (
                            <div className="space-y-0.5 pt-1 border-t border-amber-500/15">
                              {eq.powerBoostNotes.map((note, ni) => (
                                <p
                                  key={`pbn-${ni}`}
                                  className="text-[10px] text-amber-200/90 leading-snug"
                                >
                                  ✨ {note}
                                </p>
                              ))}
                            </div>
                          )}

                          {!eq.modes && !eq.cardDeck && eq.effect && (
                            <p className="text-[11px] text-slate-300 whitespace-pre-line break-words leading-snug">
                              {getReadableSpanishText(eq.effect, eq.effect)}
                            </p>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Special Mechanics Panel: Sideline Swap / Generators (Sgt. Rock, Morlun) / Inherited Powers / Counters */}
              {selectedMechanics &&
                (selectedMechanics.sidelineSwap ||
                  selectedMechanics.generators.length > 0 ||
                  selectedMechanics.koInheritance ||
                  selectedMechanics.namedCounters.length > 0 ||
                  (validSelectedUnit.inheritedAbilities?.length ?? 0) > 0 ||
                  (validSelectedUnit.counters?.length ?? 0) > 0) && (
                  <div className="bg-surface-900 border border-purple-500/45 rounded-2xl p-4 space-y-3">
                    <h3 className="text-xs font-black uppercase tracking-wider text-purple-300 flex items-center gap-1.5">
                      <Sparkles className="w-4 h-4" /> Habilidades Especiales de {activeUnitCatalog.name}
                    </h3>

                    {/* 1. Sideline Swap (Return of Bruce Wayne / Shifting Focus / Alter Ego — strict turn/phase guard!) */}
                    {selectedMechanics.sidelineSwap && !validSelectedUnit.isKO && (() => {
                      const swapUsed = Boolean(
                        validSelectedUnit.usedFreePowersThisTurn?.includes('sideline_swap')
                      );
                      const wrongTurn = !isSelectedOwnedByActivePlayer;
                      const wrongPhase =
                        selectedMechanics.sidelineSwap!.timing === 'beginning'
                          ? currentPhase !== 'beginning'
                          : currentPhase !== 'actions';
                      const swapBlockedMsg = wrongTurn
                        ? `Solo en turno de ${selectedOwner === 'p1' ? p1.name : p2.name}.`
                        : swapUsed
                        ? 'Ya usado este turno.'
                        : wrongPhase
                        ? selectedMechanics.sidelineSwap!.timing === 'beginning'
                          ? 'Fuera de momento: solo en Fase 1 (Inicio de Turno).'
                          : 'Fuera de momento: solo en Fase 2 (Acciones).'
                        : null;
                      return (
                        <div className="p-3 rounded-xl bg-indigo-950/35 border border-indigo-400/50 flex flex-wrap items-center justify-between gap-2 text-xs">
                          <div className="space-y-0.5 min-w-0 flex-1">
                            <p className="font-black text-indigo-200 flex items-center gap-1.5">
                              <RefreshCw className="w-3.5 h-3.5" /> {selectedMechanics.sidelineSwap!.traitName}
                            </p>
                            <p className="text-[11px] text-slate-300">
                              {selectedMechanics.sidelineSwap!.summaryEs}
                            </p>
                            {swapBlockedMsg && (
                              <p className="text-[10px] font-bold text-amber-300">
                                🔒 {swapBlockedMsg}
                              </p>
                            )}
                          </div>
                          <div className="flex flex-wrap gap-1.5 shrink-0">
                            <button
                              type="button"
                              disabled={Boolean(swapBlockedMsg)}
                              onClick={() =>
                                openSidelineSwapModal(
                                  validSelectedUnit,
                                  selectedMechanics.sidelineSwap!
                                )
                              }
                              className="px-3 py-1.5 rounded-xl bg-indigo-500 hover:bg-indigo-400 disabled:opacity-40 text-white font-black text-xs"
                            >
                              🔄 Cambiar por Sideline (C{validSelectedUnit.currentClick})
                            </button>
                            {selectedMechanics.sidelineSwap!.canHealAlternative && (
                              <button
                                type="button"
                                disabled={Boolean(swapBlockedMsg) || validSelectedUnit.currentClick <= 1}
                                onClick={() => {
                                  updateUnitInAnyPlayer(validSelectedUnit.instanceId, (u) => ({
                                    ...u,
                                    usedFreePowersThisTurn: Array.from(
                                      new Set([...(u.usedFreePowersThisTurn ?? []), 'sideline_swap'])
                                    ),
                                  }));
                                  handleExternalHeal(
                                    validSelectedUnit,
                                    1,
                                    selectedMechanics.sidelineSwap!.traitName
                                  );
                                }}
                                className="px-3 py-1.5 rounded-xl bg-emerald-500/20 hover:bg-emerald-500/35 disabled:opacity-40 border border-emerald-400/50 text-emerald-200 font-black text-xs"
                              >
                                💚 Curar 1 clic
                              </button>
                            )}
                          </div>
                        </div>
                      );
                    })()}

                    {/* 2. Generators (Sgt. Rock -> Easy Company Soldier POWER + 2-counter bonus, Morlun -> Bora & Brix / Daemos / Solus!) */}
                    {selectedMechanics.generators.length > 0 && !validSelectedUnit.isKO && (
                      <div className="space-y-2">
                        <p className="text-[11px] font-black uppercase text-sky-300">
                          ✨ Generar Personajes / Bystanders en Partida (0 PV):
                        </p>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                          {selectedMechanics.generators.map((gen) => {
                            const bt = gen.bystanderUnit;
                            const c1 = bt?.dial[0];
                            const ownerPl = selectedOwner === 'p1' ? p1 : p2;
                            const aliveCount = gen.maxOnMap
                              ? ownerPl.units.filter(
                                  (u) =>
                                    !u.isKO &&
                                    ((gen.targetUnitId && u.unitId === gen.targetUnitId) ||
                                      u.name.toLowerCase() === gen.name.toLowerCase())
                                ).length
                              : 0;
                            const atMax = Boolean(gen.maxOnMap && aliveCount >= gen.maxOnMap);
                            const usedOnce = Boolean(
                              gen.oncePerTurn &&
                                validSelectedUnit.usedFreePowersThisTurn?.includes(
                                  `gen:${gen.sourcePowerName}`
                                )
                            );
                            const powerBlocked =
                              !isSelectedOwnedByActivePlayer
                                ? `Solo en turno de ${ownerPl.name}`
                                : currentPhase === 'clearing'
                                ? 'Bloqueado en Clearing'
                                : gen.actionKind === 'POWER' && currentPhase !== 'actions'
                                ? 'POWER: solo en Fase 2 (Acciones)'
                                : gen.actionKind === 'POWER' && validSelectedUnit.actedThisTurn
                                ? 'Ya realizó su única acción no-FREE este turno'
                                : gen.actionKind === 'POWER' && validSelectedUnit.actionTokens >= 2
                                ? 'Agotada (2 fichas)'
                                : gen.actionKind === 'POWER' && actionsUsed >= actionLimit
                                ? `Límite de ${actionLimit} acciones alcanzado`
                                : atMax
                                ? `Ya está en el mapa (MAX ${gen.maxOnMap})`
                                : usedOnce
                                ? 'Ya generaste 1 vez este turno'
                                : null;
                            const bonusCounterCount = gen.bonusPerTwoCounters
                              ? (validSelectedUnit.counters ?? []).find(
                                  (c) =>
                                    c.name.toLowerCase() ===
                                    gen.bonusPerTwoCounters!.toLowerCase()
                                )?.count ?? 0
                              : 0;
                            return (
                              <div
                                key={gen.id}
                                className="p-2.5 rounded-xl bg-surface-950 border border-sky-500/35 space-y-1.5 text-xs"
                              >
                                <div className="flex items-center justify-between gap-2">
                                  <div className="flex items-center gap-2 min-w-0">
                                    {bt && (
                                      <FigureThumbnail
                                        src={bt.image_url}
                                        name={bt.name}
                                        code={bt.unit_code}
                                        size="sm"
                                      />
                                    )}
                                    <div className="min-w-0">
                                      <p className="font-black text-white truncate">{gen.name}</p>
                                      <p className="text-[10px] text-slate-400">
                                        {c1
                                          ? `VEL ${c1.speed.value ?? '-'} · ATQ ${c1.attack.value ?? '-'} · DEF ${c1.defense.value ?? '-'} · DAÑ ${c1.damage.value ?? '-'}`
                                          : `Clic #${gen.startingClick} · ${gen.scoresVP ? 'Puntúa' : '0 PV'}`}
                                        {gen.maxOnMap ? ` · MAX ${gen.maxOnMap}` : ''} · {gen.actionKind}
                                      </p>
                                    </div>
                                  </div>
                                  <button
                                    type="button"
                                    disabled={spawningGenId === gen.id || Boolean(powerBlocked)}
                                    onClick={() => handleSpawnGeneratedUnit(validSelectedUnit, gen)}
                                    className="px-2.5 py-1.5 rounded-xl bg-sky-500 hover:bg-sky-400 disabled:opacity-40 text-slate-950 font-black text-[11px] shrink-0 flex items-center gap-1"
                                  >
                                    {spawningGenId === gen.id && (
                                      <Loader2 className="w-3 h-3 animate-spin" />
                                    )}
                                    + Generar{gen.actionKind === 'POWER' ? ' (POWER)' : ''}
                                  </button>
                                </div>
                                {powerBlocked && (
                                  <p className="text-[10px] font-bold text-amber-300">
                                    🔒 {powerBlocked}
                                  </p>
                                )}
                                {gen.bonusPerTwoCounters &&
                                  bonusCounterCount >= 2 &&
                                  isSelectedOwnedByActivePlayer &&
                                  currentPhase === 'actions' && (
                                    <button
                                      type="button"
                                      onClick={() =>
                                        handleSpawnGeneratedUnit(validSelectedUnit, gen, {
                                          spendTwoCountersName: gen.bonusPerTwoCounters,
                                        })
                                      }
                                      className="w-full py-1 px-2 rounded-lg bg-indigo-500/20 hover:bg-indigo-500/35 border border-indigo-400/50 text-indigo-200 text-[10px] font-black"
                                    >
                                      🎖️ +1 Extra gastando 2 {gen.bonusPerTwoCounters} (sin ficha)
                                    </button>
                                  )}
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    )}

                    {/* 3. KO Inheritance Info (Fight for Gotham City Inherited Technique) */}
                    {selectedMechanics.koInheritance && (
                      <div className="p-2.5 rounded-xl bg-emerald-950/30 border border-emerald-500/40 flex flex-wrap items-center justify-between gap-2 text-xs">
                        <div className="min-w-0 flex-1">
                          <p className="font-black text-emerald-300 flex items-center gap-1.5">
                            <ScrollText className="w-3.5 h-3.5" /> {selectedMechanics.koInheritance.traitName}
                          </p>
                          <p className="text-[11px] text-slate-300">
                            {selectedMechanics.koInheritance.summaryEs}
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() =>
                            setKoInheritancePrompt({
                              fallenUnit: validSelectedUnit,
                              ownerId: selectedOwner,
                              mechanic: selectedMechanics.koInheritance!,
                            })
                          }
                          className="px-2.5 py-1.5 rounded-xl bg-emerald-500/20 hover:bg-emerald-500/35 border border-emerald-400/50 text-emerald-200 font-bold text-[11px] shrink-0"
                        >
                          Herederos →
                        </button>
                      </div>
                    )}

                    {/* 4. Inherited Abilities already carried by this figure */}
                    {(validSelectedUnit.inheritedAbilities?.length ?? 0) > 0 && (
                      <div className="space-y-1.5">
                        <p className="text-[11px] font-black uppercase text-emerald-300">
                          📜 Habilidades Heredadas Activas:
                        </p>
                        {validSelectedUnit.inheritedAbilities!.map((inh) => (
                          <div
                            key={inh.id}
                            className="p-2.5 rounded-xl bg-emerald-950/30 border border-emerald-500/40 text-xs space-y-0.5"
                          >
                            <p className="font-black text-emerald-200">
                              📜 {inh.powerName}{' '}
                              <span className="font-normal text-slate-400">
                                (de {inh.sourceName})
                              </span>
                            </p>
                            <p className="text-[11px] text-slate-200 whitespace-pre-line break-words leading-relaxed">
                              {getReadableSpanishText(inh.description, inh.description)}
                            </p>
                          </div>
                        ))}
                      </div>
                    )}

                    {/* 5. Special Named Counters (Formidable Resolve, Slash, Rally, etc.) */}
                    {(selectedMechanics.namedCounters.length > 0 ||
                      (validSelectedUnit.counters?.length ?? 0) > 0) && (
                      <div className="space-y-2 pt-1 border-t border-surface-800">
                        <p className="text-[11px] font-black uppercase text-indigo-300">
                          🎖️ Contadores / Tokens Especiales:
                        </p>
                        <div className="flex flex-wrap gap-2">
                          {Array.from(
                            new Set([
                              ...selectedMechanics.namedCounters,
                              ...(validSelectedUnit.counters ?? []).map((c) => c.name),
                            ])
                          ).map((cntName) => {
                            const count =
                              (validSelectedUnit.counters ?? []).find((c) => c.name === cntName)
                                ?.count ?? 0;
                            const isFormidable = /formidable resolve/i.test(cntName);
                            const canSpendPlusOne =
                              isFormidable &&
                              count > 0 &&
                              isSelectedOwnedByActivePlayer &&
                              currentPhase === 'actions' &&
                              !validSelectedUnit.isKO &&
                              selectedMechanics.koCounterTriggers.some(
                                (t) => t.spendForAllStatsPlusOne
                              );
                            const canPreventKO =
                              isFormidable &&
                              count > 0 &&
                              validSelectedUnit.isKO &&
                              selectedMechanics.koCounterTriggers.some((t) => t.preventsFirstKO);
                            return (
                              <div
                                key={cntName}
                                className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-surface-950 border border-indigo-500/40 text-xs"
                              >
                                <span className="font-bold text-indigo-200">{cntName}:</span>
                                <button
                                  type="button"
                                  onClick={() =>
                                    adjustSpecialCounter(validSelectedUnit, cntName, -1)
                                  }
                                  className="w-6 h-6 rounded-lg bg-surface-800 hover:bg-surface-700 text-rose-300 font-black"
                                >
                                  -
                                </button>
                                <span className="font-mono font-black text-white w-5 text-center">
                                  {count}
                                </span>
                                <button
                                  type="button"
                                  onClick={() =>
                                    adjustSpecialCounter(validSelectedUnit, cntName, 1)
                                  }
                                  className="w-6 h-6 rounded-lg bg-surface-800 hover:bg-surface-700 text-emerald-300 font-black"
                                >
                                  +
                                </button>
                                {canSpendPlusOne && (
                                  <button
                                    type="button"
                                    onClick={() => {
                                      adjustSpecialCounter(validSelectedUnit, cntName, -1);
                                      updateUnitInAnyPlayer(
                                        validSelectedUnit.instanceId,
                                        (u) => {
                                          const cur = u.modifiers ?? { ...EMPTY_MODIFIERS };
                                          return {
                                            ...u,
                                            modifiers: {
                                              speed: Math.min(3, cur.speed + 1),
                                              attack: Math.min(3, cur.attack + 1),
                                              defense: Math.min(3, cur.defense + 1),
                                              damage: Math.min(3, cur.damage + 1),
                                            },
                                          };
                                        },
                                        {
                                          log: {
                                            category: 'power',
                                            message: `🎖️ ${validSelectedUnit.name} gastó 1 Formidable Resolve (FREE): +1 a todos los valores de combate.`,
                                          },
                                        }
                                      );
                                      showToast(`${validSelectedUnit.name}: +1 a todos los valores`);
                                    }}
                                    className="ml-1 px-2 py-0.5 rounded-lg bg-emerald-500 text-slate-950 text-[10px] font-black"
                                  >
                                    Usar (+1 todo)
                                  </button>
                                )}
                                {canPreventKO && (
                                  <button
                                    type="button"
                                    onClick={() => {
                                      const lastClick =
                                        activeUnitCatalog.dial[activeUnitCatalog.dial.length - 1]
                                          ?.click ?? 1;
                                      const healedClick = getPreviousValidClick(
                                        activeUnitCatalog.dial,
                                        lastClick,
                                        count
                                      );
                                      updateUnitInAnyPlayer(
                                        validSelectedUnit.instanceId,
                                        (u) => ({
                                          ...u,
                                          isKO: false,
                                          currentClick: healedClick,
                                          counters: (u.counters ?? []).filter(
                                            (c) => c.name !== cntName
                                          ),
                                        }),
                                        {
                                          log: {
                                            category: 'power',
                                            message: `🛡️ Formidable Resolve (${validSelectedUnit.name}): evitó su 1er KO quitando ${count} token(s) → vuelve en Clic #${healedClick}!`,
                                          },
                                        }
                                      );
                                      showToast(
                                        `🛡️ ${validSelectedUnit.name} evitó el KO y volvió en Clic #${healedClick}`
                                      );
                                    }}
                                    className="ml-1 px-2 py-0.5 rounded-lg bg-amber-500 text-slate-950 text-[10px] font-black"
                                  >
                                    🛡️ Evitar KO (Curar {count})
                                  </button>
                                )}
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    )}
                  </div>
                )}

              {/* Contextual Actions Panel (Available vs Blocked with Rule Justifications!) */}
              {!isSelectedOwnedByActivePlayer && (
                <div className="p-3 rounded-2xl bg-surface-900 border border-surface-700/80 text-xs text-slate-300 flex items-center gap-2">
                  <Lock className="w-4 h-4 text-amber-400 shrink-0" />
                  <span>
                    Inspeccionando a <strong>{activeUnitCatalog.name}</strong> ({opponentPlayer.name} — fuera de su turno). Sus habilidades se habilitan cuando le toque a {opponentPlayer.name}, pero podés aplicarle daño/curación del mapa, objetos o Outwit abajo.
                  </span>
                </div>
              )}

              {isSelectedOwnedByActivePlayer && validSelectedUnit.isKO && (
                <div className="p-3 rounded-2xl bg-rose-950/30 border border-rose-700/60 text-xs text-rose-200 flex items-center gap-2">
                  <Skull className="w-4 h-4 text-rose-400 shrink-0" />
                  <span>
                    <strong>{activeUnitCatalog.name}</strong> está en <strong>KO</strong>: no puede ejecutar acciones (Regla 1.1). Si un efecto del mapa o poder especial la revive, usá el panel de Curación abajo.
                  </span>
                </div>
              )}

              {isSelectedOwnedByActivePlayer && !validSelectedUnit.isKO && (
                <div className="bg-surface-900 border border-sky-500/35 rounded-2xl p-4 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h2 className="text-xs font-black uppercase tracking-wider text-sky-300 flex items-center gap-1.5">
                      <Zap className="w-4 h-4" /> Habilidades de {activeUnitCatalog.name} (Clic {validSelectedUnit.currentClick})
                    </h2>
                    <span className="text-[11px] font-mono text-slate-400">
                      {validSelectedUnit.actionTokens === 0
                        ? '🟢 Libre (0 fichas)'
                        : validSelectedUnit.actionTokens === 1
                        ? '🔵 1 ficha (puede actuar)'
                        : '🟠 Agotada (2 fichas · solo FREE)'}
                    </span>
                  </div>

                  {/* Available Actions Section */}
                  <div className="space-y-2">
                    <p className="text-[10px] font-black uppercase tracking-wider text-emerald-400 flex items-center gap-1">
                      <CheckCircle2 className="w-3.5 h-3.5" /> Disponibles Ahora ({availableActions.length})
                    </p>
                    {availableActions.length === 0 ? (
                      <p className="text-xs text-slate-400 p-2.5 rounded-xl bg-surface-950 border border-surface-800">
                        Esta figura no tiene acciones ejecutables en este momento. Revisá los motivos de bloqueo debajo.
                      </p>
                    ) : (
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        {availableActions.map((act) => {
                          const badgeTone =
                            act.kind === 'FREE'
                              ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40'
                              : act.kind === 'MOVE'
                              ? 'bg-sky-500/20 text-sky-300 border-sky-500/40'
                              : act.kind === 'CLOSE'
                              ? 'bg-rose-500/20 text-rose-300 border-rose-500/40'
                              : act.kind === 'RANGE'
                              ? 'bg-amber-500/20 text-amber-300 border-amber-500/40'
                              : act.kind === 'SPECIAL'
                              ? 'bg-white/15 text-sky-200 border-sky-300/60'
                              : act.kind === 'TRAIT'
                              ? 'bg-amber-500/15 text-amber-200 border-amber-400/50'
                              : 'bg-purple-500/20 text-purple-300 border-purple-500/40';

                          const rollBadge =
                            act.rollHint === 'coin'
                              ? '🪙 Moneda'
                              : act.rollHint === 'd6'
                              ? '🎲 1d6'
                              : act.rollHint === '2d6'
                              ? '🎲 2d6'
                              : act.rollHint === 'break_away'
                              ? act.hasAutoBreakAway
                                ? 'Auto'
                                : '🎲 1d6'
                              : null;

                          const isSelectedAct = activeAction?.id === act.id;
                          return (
                            <button
                              key={act.id}
                              type="button"
                              onClick={() => handleSelectAction(act)}
                              className={`p-2.5 rounded-xl border text-left transition flex flex-col gap-1 ${
                                isSelectedAct
                                  ? 'bg-sky-500/15 border-sky-400 ring-2 ring-sky-500/30'
                                  : 'bg-surface-950 border-surface-800 hover:border-sky-500/50'
                              }`}
                            >
                              <div className="flex items-center justify-between gap-2">
                                <span className="font-bold text-xs text-white">{act.label}</span>
                                <div className="flex items-center gap-1 shrink-0">
                                  {rollBadge && (
                                    <span className="text-[9px] font-black px-1.5 py-0.5 rounded bg-amber-500/20 text-amber-200 border border-amber-400/40">
                                      {rollBadge}
                                    </span>
                                  )}
                                  <span className={`text-[9px] font-black px-1.5 py-0.5 rounded border ${badgeTone}`}>
                                    {act.kind}
                                  </span>
                                </div>
                              </div>
                              <p className="text-[11px] text-slate-300 leading-relaxed whitespace-pre-line break-words">
                                {act.description}
                              </p>
                              {act.ruleJustification && (
                                <p className="text-[10px] text-emerald-400/90 leading-snug">
                                  ✓ {act.ruleJustification}
                                </p>
                              )}
                            </button>
                          );
                        })}
                      </div>
                    )}
                  </div>

                  {/* Blocked / Unavailable Actions with Rule Justifications */}
                  {blockedActions.length > 0 && (
                    <div className="pt-2 border-t border-surface-800 space-y-2">
                      <button
                        type="button"
                        onClick={() => setShowBlockedActions((v) => !v)}
                        className="w-full flex items-center justify-between text-[10px] font-black uppercase tracking-wider text-rose-300 hover:text-rose-200"
                      >
                        <span className="flex items-center gap-1">
                          <AlertTriangle className="w-3.5 h-3.5" /> No Disponibles / Bloqueadas por Reglas ({blockedActions.length})
                        </span>
                        <span className="text-slate-400 font-bold normal-case">
                          {showBlockedActions ? 'Ocultar' : 'Ver motivos'}
                        </span>
                      </button>

                      {showBlockedActions && (
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                          {blockedActions.map((act) => (
                            <div
                              key={act.id}
                              className="p-2 rounded-xl bg-rose-950/20 border border-rose-900/50 flex flex-col gap-0.5"
                            >
                              <div className="flex items-center justify-between gap-2">
                                <span className="font-bold text-[11px] text-rose-200 line-through decoration-rose-400/60">
                                  {act.label}
                                </span>
                                <span className="text-[9px] font-black px-1.5 py-0.5 rounded bg-rose-950/80 border border-rose-700/60 text-rose-300">
                                  {act.kind}
                                </span>
                              </div>
                              <p className="text-[10px] text-rose-200/90 leading-relaxed whitespace-pre-line break-words">
                                🚫 {act.disabledReason ?? act.ruleJustification ?? 'No disponible en este estado.'}
                              </p>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  )}

                  {/* Target & Options Sub-panel when an action requires a target */}
                  {activeAction && (
                    <div className="p-3.5 rounded-xl bg-surface-950 border border-sky-400/60 space-y-3">
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-black text-sky-300 flex items-center gap-1.5">
                          <Target className="w-4 h-4" /> Configurar: {activeAction.label}
                        </span>
                        <button
                          type="button"
                          onClick={() => setActiveAction(null)}
                          className="text-slate-400 hover:text-white"
                        >
                          <X className="w-4 h-4" />
                        </button>
                      </div>

                      {/* Target Selector */}
                      <div className="space-y-1">
                        <label className="block text-[10px] font-bold uppercase text-slate-400">
                          Objetivo ({activeAction.requiresTarget === 'enemy' ? `Figuras de ${opponentPlayer.name}` : activeAction.requiresTarget === 'ally' ? `Aliados de ${activePlayer.name}` : 'Cualquier figura en mesa'})
                        </label>
                        <select
                          value={selectedTargetId}
                          onChange={(e) => setSelectedTargetId(e.target.value)}
                          className="w-full bg-surface-900 border border-surface-700 rounded-xl px-3 py-2 text-xs text-white"
                        >
                          {(activeAction.requiresTarget === 'enemy'
                            ? opponentPlayer.units.filter(
                                (u) => !u.isKO && !isUnitFirstTurnImmune(u, matchSession.turnNumber)
                              )
                            : activeAction.requiresTarget === 'ally'
                            ? activePlayer.units.filter((u) => !u.isKO)
                            : allUnitsFlat.filter(
                                (u) =>
                                  !u.isKO &&
                                  (!opponentPlayer.units.some((o) => o.instanceId === u.instanceId) ||
                                    !isUnitFirstTurnImmune(u, matchSession.turnNumber))
                              )
                          ).map((cand) => {
                            const candCat = unitMap.get(cand.unitId);
                            const defInfo =
                              candCat && activeAction.attackKind
                                ? calculateDefenderEffectiveDefense(
                                    candCat,
                                    cand,
                                    activeAction.attackKind
                                  )
                                : null;
                            return (
                              <option key={cand.instanceId} value={cand.instanceId}>
                                {cand.name} (C{cand.currentClick} · {cand.actionTokens}T
                                {defInfo ? ` · Def ${defInfo.defense}` : ''})
                              </option>
                            );
                          })}
                        </select>
                      </div>

                      {/* Outwit slot selector */}
                      {activeAction.id === 'outwit' && (
                        <div className="flex flex-wrap gap-1.5">
                          {SLOTS.map((s) => (
                            <button
                              key={s}
                              type="button"
                              onClick={() => setOutwitSlot(s)}
                              className={`px-2.5 py-1 rounded-lg text-xs font-bold border ${
                                outwitSlot === s
                                  ? 'bg-rose-500 text-white border-rose-300'
                                  : 'bg-surface-900 border-surface-700 text-slate-300'
                              }`}
                            >
                              Anular {SLOT_LABELS_ES[s]}
                            </button>
                          ))}
                        </div>
                      )}

                      {/* Perplex slot & +/-1 selector */}
                      {activeAction.id === 'perplex' && (
                        <div className="flex flex-wrap items-center gap-2">
                          {(['speed', 'attack', 'defense'] as PowerSlot[]).map((s) => (
                            <button
                              key={s}
                              type="button"
                              onClick={() => setPerplexSlot(s)}
                              className={`px-2.5 py-1 rounded-lg text-xs font-bold border ${
                                perplexSlot === s
                                  ? 'bg-amber-500 text-slate-950 border-amber-300'
                                  : 'bg-surface-900 border-surface-700 text-slate-300'
                              }`}
                            >
                              {SLOT_LABELS_ES[s]}
                            </button>
                          ))}
                          <button
                            type="button"
                            onClick={() => setPerplexDelta(1)}
                            className={`px-2.5 py-1 rounded-lg text-xs font-black border ${
                              perplexDelta === 1
                                ? 'bg-emerald-500 text-slate-950 border-emerald-300'
                                : 'bg-surface-900 border-surface-700 text-slate-300'
                            }`}
                          >
                            +1
                          </button>
                          <button
                            type="button"
                            onClick={() => setPerplexDelta(-1)}
                            className={`px-2.5 py-1 rounded-lg text-xs font-black border ${
                              perplexDelta === -1
                                ? 'bg-rose-500 text-white border-rose-300'
                                : 'bg-surface-900 border-surface-700 text-slate-300'
                            }`}
                          >
                            -1
                          </button>
                        </div>
                      )}

                      {/* Blades/Claws/Fangs optional toggle on close attacks (dial OR equipment) */}
                      {activeAction.attackKind === 'close' &&
                        (activePowers.attack === 'blades_claws_fangs' ||
                          getActiveEquipmentBonuses(validSelectedUnit.equippedItems).grantedPowerIds.includes(
                            'blades_claws_fangs'
                          )) && (
                          <label className="flex items-center gap-2 text-xs text-rose-200 cursor-pointer">
                            <input
                              type="checkbox"
                              checked={useBladesOpt}
                              onChange={(e) => setUseBladesOpt(e.target.checked)}
                              className="rounded"
                            />
                            Usar <strong>Blades/Claws/Fangs</strong> (reemplaza daño normal por 1d6 si impacta)
                          </label>
                        )}

                      <button
                        type="button"
                        onClick={handleConfirmTargetedAction}
                        className="w-full py-2.5 rounded-xl bg-sky-500 hover:bg-sky-400 text-slate-950 font-black text-xs flex items-center justify-center gap-1.5"
                      >
                        <Dices className="w-4 h-4" />
                        {activeAction.attackKind
                          ? activeAction.costsActionToken
                            ? `Lanzar Ataque 2d6 (+1 ficha de acción)`
                            : `Lanzar Ataque 2d6 (Acción FREE · sin ficha)`
                          : `Ejecutar ${activeAction.label}`}
                      </button>
                    </div>
                  )}
                </div>
              )}

              {/* Unit Header with Portrait + Perplex/Outwit Drawer Toggle */}
              <div className="flex flex-wrap items-center justify-between gap-3 p-3 rounded-2xl bg-surface-900 border border-surface-700/80">
                <div className="flex items-center gap-3 min-w-0">
                  <FigureThumbnail
                    src={getMatchUnitPhoto(validSelectedUnit)}
                    name={activeUnitCatalog.name}
                    code={activeUnitCatalog.unit_code}
                    size="lg"
                    isKO={validSelectedUnit.isKO}
                  />
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <h2 className="font-black text-base sm:text-lg text-white truncate">
                        {activeUnitCatalog.name}
                      </h2>
                      <span
                        className={`text-[10px] font-bold px-2 py-0.5 rounded-full border ${
                          selectedOwner === 'p1'
                            ? 'bg-sky-500/15 border-sky-500/40 text-sky-300'
                            : 'bg-rose-500/15 border-rose-500/40 text-rose-300'
                        }`}
                      >
                        {selectedOwner === 'p1' ? p1.name : p2.name}
                      </span>
                    </div>
                    <p className="text-xs text-slate-400 font-mono">
                      {activeUnitCatalog.unit_code} ·{' '}
                      {validSelectedUnit.isGenerated ? '0 PV (Generado)' : `${validSelectedUnit.points} pts`} ·{' '}
                      {validSelectedUnit.isKO
                        ? 'KO'
                        : `Clic ${validSelectedUnit.currentClick}/${getMaxClickNumber(activeUnitCatalog.dial)}`}{' '}
                      · {validSelectedUnit.actionTokens} ficha(s)
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setShowModifiers((v) => !v)}
                    className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border text-xs font-bold transition ${
                      showModifiers || activeModsCount > 0
                        ? 'bg-amber-500/20 border-amber-400 text-amber-200'
                        : 'bg-surface-900 border-surface-700 text-slate-300'
                    }`}
                  >
                    <Sliders className="w-3.5 h-3.5" />
                    Perplex / Outwit
                    {activeModsCount > 0 && (
                      <span className="px-1.5 rounded-full bg-amber-400 text-slate-950 text-[10px] font-black">
                        {activeModsCount}
                      </span>
                    )}
                  </button>
                  <Link
                    href={`/unit?id=${encodeURIComponent(activeUnitCatalog.id)}`}
                    className="text-xs font-bold text-sky-400 hover:underline"
                  >
                    Ficha →
                  </Link>
                </div>
              </div>

              <InteractiveDial
                unit={activeUnitCatalog}
                initialClick={validSelectedUnit.startingClick}
                controlledClick={validSelectedUnit.currentClick}
                modifiers={combineUnitModifiers(validSelectedUnit)}
                outwittedSlots={validSelectedUnit.outwittedSlots}
                inHindering={validSelectedUnit.inHindering}
                onStopTriggered={(stopClick) =>
                  showToast(`🛑 ¡STOP click en ${activeUnitCatalog.name} (clic ${stopClick})!`)
                }
                onClickChange={(nextClick) =>
                  setUnitClick(validSelectedUnit, nextClick, activeUnitCatalog.dial.length)
                }
              />

              {/* Map Events, External Damage/Healing & 2026 Equipment Panel */}
              <div className="bg-surface-900 border border-indigo-500/40 rounded-2xl p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="text-xs font-black uppercase tracking-wider text-indigo-300 flex items-center gap-1.5">
                    <MapPin className="w-4 h-4" /> Mapa, Daño Externo, Curación y Objetos · {activeUnitCatalog.name}
                  </h3>
                  <button
                    type="button"
                    onClick={() => setShowMapPanel((v) => !v)}
                    className="text-[11px] font-bold text-slate-400 hover:text-white"
                  >
                    {showMapPanel ? 'Ocultar' : 'Mostrar'}
                  </button>
                </div>

                {showMapPanel && (
                  <div className="space-y-3">
                    <div className="grid grid-cols-3 gap-1 bg-surface-950 p-1 rounded-xl border border-surface-800">
                      <button
                        type="button"
                        onClick={() => setMapPanelTab('damage')}
                        className={`py-1.5 px-2 rounded-lg text-[11px] font-black transition ${
                          mapPanelTab === 'damage'
                            ? 'bg-rose-500 text-white'
                            : 'text-slate-400 hover:text-white'
                        }`}
                      >
                        💥 Daño Mapa / KB
                      </button>
                      <button
                        type="button"
                        onClick={() => setMapPanelTab('heal')}
                        className={`py-1.5 px-2 rounded-lg text-[11px] font-black transition ${
                          mapPanelTab === 'heal'
                            ? 'bg-emerald-500 text-slate-950'
                            : 'text-slate-400 hover:text-white'
                        }`}
                      >
                        💚 Curación Mapa
                      </button>
                      <button
                        type="button"
                        onClick={() => setMapPanelTab('equip')}
                        className={`py-1.5 px-2 rounded-lg text-[11px] font-black transition ${
                          mapPanelTab === 'equip'
                            ? 'bg-amber-500 text-slate-950'
                            : 'text-slate-400 hover:text-white'
                        }`}
                      >
                        🎒 Objetos ({(validSelectedUnit.equippedItems?.length ?? 0) + (validSelectedUnit.heldObject ? 1 : 0)})
                      </button>
                    </div>

                    {/* Tab 1: External / Map Damage */}
                    {mapPanelTab === 'damage' && (
                      <div className="space-y-3">
                        <p className="text-[11px] text-slate-400">
                          Registrá daño que ocurre en el mapa físico (choque/caída por Knockback, terreno destruido, trampas o poderes especiales). Respeta reductores y STOP clicks automáticamente.
                        </p>
                        <div className="flex flex-wrap gap-1.5">
                          <button
                            type="button"
                            disabled={validSelectedUnit.isKO}
                            onClick={() =>
                              handleApplyExternalDamage(
                                validSelectedUnit,
                                1,
                                'normal',
                                'Choque / caída Knockback'
                              )
                            }
                            className="px-2.5 py-1.5 rounded-xl bg-indigo-500/20 hover:bg-indigo-500/35 disabled:opacity-40 border border-indigo-400/50 text-indigo-200 text-xs font-bold"
                          >
                            💨 Knockback choque/caída (+1 normal)
                          </button>
                          <button
                            type="button"
                            disabled={validSelectedUnit.isKO}
                            onClick={() =>
                              handleApplyExternalDamage(
                                validSelectedUnit,
                                1,
                                'normal',
                                'Terreno destruido / escombros'
                              )
                            }
                            className="px-2.5 py-1.5 rounded-xl bg-amber-500/20 hover:bg-amber-500/35 disabled:opacity-40 border border-amber-400/50 text-amber-200 text-xs font-bold"
                          >
                            🧱 Terreno destruido (+1 normal)
                          </button>
                          <button
                            type="button"
                            disabled={validSelectedUnit.isKO}
                            onClick={() =>
                              handleApplyExternalDamage(
                                validSelectedUnit,
                                2,
                                'normal',
                                'Terreno destruido / objeto pesado'
                              )
                            }
                            className="px-2.5 py-1.5 rounded-xl bg-amber-600/20 hover:bg-amber-600/35 disabled:opacity-40 border border-amber-500/50 text-amber-100 text-xs font-bold"
                          >
                            🧱 Escombro pesado (+2 normal)
                          </button>
                          <button
                            type="button"
                            disabled={validSelectedUnit.isKO}
                            onClick={() =>
                              handleApplyExternalDamage(
                                validSelectedUnit,
                                1,
                                'unavoidable',
                                'Efecto inevitable del mapa'
                              )
                            }
                            className="px-2.5 py-1.5 rounded-xl bg-rose-500/20 hover:bg-rose-500/35 disabled:opacity-40 border border-rose-400/50 text-rose-200 text-xs font-bold"
                          >
                            🔥 +1 Daño Inevitable
                          </button>
                        </div>

                        <div className="p-2.5 rounded-xl bg-surface-950 border border-surface-800 flex flex-wrap items-center gap-2 text-xs">
                          <span className="font-bold text-slate-300">Daño personalizado:</span>
                          <select
                            value={extDamageAmount}
                            onChange={(e) => setExtDamageAmount(Number(e.target.value))}
                            className="bg-surface-900 border border-surface-700 rounded-lg px-2 py-1 font-mono font-bold text-white"
                          >
                            {[1, 2, 3, 4, 5, 6].map((n) => (
                              <option key={n} value={n}>
                                {n} daño
                              </option>
                            ))}
                          </select>
                          <select
                            value={extDamageType}
                            onChange={(e) =>
                              setExtDamageType(
                                e.target.value as 'normal' | 'penetrating' | 'unavoidable'
                              )
                            }
                            className="bg-surface-900 border border-surface-700 rounded-lg px-2 py-1 font-bold text-white"
                          >
                            <option value="normal">Normal (aplica reductores)</option>
                            <option value="penetrating">Penetrante (ignora reductores)</option>
                            <option value="unavoidable">Inevitable (ignora todo)</option>
                          </select>
                          <input
                            type="text"
                            value={extDamageReason}
                            onChange={(e) => setExtDamageReason(e.target.value)}
                            placeholder="Motivo (ej. Trampa, Poison, Terreno)"
                            className="flex-1 min-w-[140px] bg-surface-900 border border-surface-700 rounded-lg px-2.5 py-1 text-white"
                          />
                          <button
                            type="button"
                            disabled={validSelectedUnit.isKO}
                            onClick={() =>
                              handleApplyExternalDamage(
                                validSelectedUnit,
                                extDamageAmount,
                                extDamageType,
                                extDamageReason.trim() || 'Evento del mapa'
                              )
                            }
                            className="px-3 py-1 rounded-lg bg-rose-500 hover:bg-rose-400 disabled:opacity-40 text-white font-black"
                          >
                            Aplicar
                          </button>
                        </div>
                      </div>
                    )}

                    {/* Tab 2: External / Map Healing */}
                    {mapPanelTab === 'heal' && (
                      <div className="space-y-3">
                        <p className="text-[11px] text-slate-400">
                          Curá clics por casillas especiales, cartas de escenario, aliados o efectos que reviven figuras. Se anunciarán automáticamente los poderes que se reactiven en el nuevo clic.
                        </p>
                        <div className="flex flex-wrap gap-2">
                          {[1, 2, 3].map((h) => (
                            <button
                              key={h}
                              type="button"
                              disabled={!validSelectedUnit.isKO && validSelectedUnit.currentClick <= 1}
                              onClick={() =>
                                handleExternalHeal(
                                  validSelectedUnit,
                                  h,
                                  `Efecto del mapa (+${h})`
                                )
                              }
                              className="px-3 py-1.5 rounded-xl bg-emerald-500/20 hover:bg-emerald-500/35 disabled:opacity-40 border border-emerald-400/50 text-emerald-200 text-xs font-black flex items-center gap-1"
                            >
                              <Heart className="w-3.5 h-3.5" /> Curar +{h} clic{h > 1 ? 's' : ''}
                            </button>
                          ))}
                          <button
                            type="button"
                            onClick={() =>
                              setUnitClick(
                                validSelectedUnit,
                                validSelectedUnit.startingClick,
                                activeUnitCatalog.dial.length
                              )
                            }
                            className="px-3 py-1.5 rounded-xl bg-surface-800 hover:bg-surface-700 border border-surface-700 text-slate-200 text-xs font-bold"
                          >
                            Restaurar a Inicio (C{validSelectedUnit.startingClick})
                          </button>
                        </div>
                      </div>
                    )}

                    {/* Tab 3: Equipment & Map Objects (2026 Rules) */}
                    {mapPanelTab === 'equip' && (
                      <div className="space-y-3">
                        <p className="text-[11px] text-slate-400">
                          <strong className="text-amber-300">Regla 2026:</strong> al moverse o usar <strong>Sidestep</strong>, cualquier figura puede agarrar 1 objeto del mapa (Pesados y Terreno requieren <strong>Super Fuerza</strong>). Al usarlo en ataque o consumirlo se destruye; al caer KO, perder Super Fuerza o ser desarmado, vuelve al mapa o se destruye.
                        </p>

                        {/* Shared Map Objects Pool (Pick up, Disarm, Destroy, Debris & Add to Map!) */}
                        <div className="p-2.5 rounded-xl bg-sky-950/25 border border-sky-500/40 space-y-2 text-xs">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <p className="font-black text-sky-200 text-[11px] uppercase">
                              🗺️ Objetos en el Mapa ({availableOnMapObjects.length} disponibles ·{' '}
                              {mapObjects.filter((o) => o.status === 'debris').length} Escombros)
                            </p>
                          </div>

                          <div className="space-y-1.5">
                            {mapObjects
                              .filter((o) => o.status !== 'destroyed')
                              .map((obj) => {
                                const badge = getMapObjectKindBadge(obj.kind);
                                const holder = obj.heldByInstanceId
                                  ? allUnitsFlat.find((u) => u.instanceId === obj.heldByInstanceId)
                                  : null;
                                const pickCheck = canUnitPickUpMapObject(
                                  activeUnitCatalog,
                                  validSelectedUnit,
                                  obj
                                );
                                return (
                                  <div
                                    key={obj.id}
                                    className={`p-2 rounded-lg border flex flex-wrap items-center justify-between gap-2 ${
                                      obj.status === 'debris'
                                        ? 'bg-surface-950/50 border-surface-800 opacity-75'
                                        : obj.status === 'held'
                                        ? 'bg-sky-500/10 border-sky-400/40'
                                        : 'bg-surface-950 border-surface-800'
                                    }`}
                                  >
                                    <div className="min-w-0 flex-1">
                                      <p className="font-bold text-white flex flex-wrap items-center gap-1.5">
                                        <span>
                                          {obj.status === 'debris' ? '🪨' : badge.icon} {obj.name}
                                        </span>
                                        <span
                                          className={`px-1.5 py-0.5 rounded border text-[9px] font-bold ${badge.colorClass}`}
                                        >
                                          {obj.status === 'debris'
                                            ? 'Escombros (Terreno Difícil)'
                                            : badge.label}
                                        </span>
                                        {obj.indestructible && (
                                          <span className="px-1 py-0.5 rounded bg-indigo-500/20 text-indigo-200 text-[9px] font-bold">
                                            🛡️ Indestructible
                                          </span>
                                        )}
                                      </p>
                                      <p className="text-[10px] text-slate-400">
                                        {obj.status === 'held' && holder
                                          ? `✋ En mano de ${holder.name}`
                                          : obj.status === 'debris'
                                          ? 'Destruido → marcador de Escombros (no se puede levantar)'
                                          : obj.kind === 'consumable'
                                          ? obj.consumeHealClicks
                                            ? `Consumible FREE: cura ${obj.consumeHealClicks} clic`
                                            : `Consumible FREE: ${obj.consumeBuffNote}`
                                          : `+${obj.closeDamageBonus} DAÑ CLOSE · Arrojar Rango ${obj.throwRange} (${obj.throwDamage} DAÑ)`}
                                      </p>
                                    </div>

                                    {obj.status === 'on_map' && (
                                      <div className="flex items-center gap-1 shrink-0">
                                        <button
                                          type="button"
                                          disabled={!pickCheck.allowed}
                                          onClick={() =>
                                            handlePickUpMapObject(validSelectedUnit, obj.id)
                                          }
                                          title={pickCheck.reason ?? `Agarrar con ${validSelectedUnit.name}`}
                                          className="px-2 py-1 rounded-lg bg-sky-500 hover:bg-sky-400 disabled:opacity-40 text-slate-950 font-black text-[10px]"
                                        >
                                          ✋ Agarrar
                                        </button>
                                        <button
                                          type="button"
                                          onClick={() => handleDestroyMapObjectOnMap(obj.id)}
                                          className="px-2 py-1 rounded-lg bg-surface-900 hover:bg-rose-950 border border-surface-700 text-rose-300 font-bold text-[10px]"
                                          title="Destruir este objeto en el mapa"
                                        >
                                          💥
                                        </button>
                                      </div>
                                    )}

                                    {obj.status === 'held' && holder && (
                                      <div className="flex items-center gap-1 shrink-0">
                                        <button
                                          type="button"
                                          onClick={() =>
                                            handleDropOrDestroyHeldObject(holder, 'disarm_drop')
                                          }
                                          className="px-2 py-1 rounded-lg bg-amber-500/20 hover:bg-amber-500 hover:text-slate-950 border border-amber-400/50 text-amber-200 font-bold text-[10px]"
                                        >
                                          🫳 Desarmar
                                        </button>
                                        <button
                                          type="button"
                                          onClick={() =>
                                            handleDropOrDestroyHeldObject(holder, 'disarm_destroy')
                                          }
                                          className="px-2 py-1 rounded-lg bg-rose-500/20 hover:bg-rose-500 hover:text-white border border-rose-400/50 text-rose-200 font-bold text-[10px]"
                                        >
                                          💥 Destruir
                                        </button>
                                      </div>
                                    )}
                                  </div>
                                );
                              })}
                          </div>

                          <div className="pt-1 border-t border-sky-500/20 space-y-1">
                            <p className="text-[10px] font-bold text-slate-400">
                              + Colocar nuevo objeto/marcador en el mapa:
                            </p>
                            <div className="flex flex-wrap gap-1">
                              {MAP_OBJECT_PRESETS.map((preset) => (
                                <button
                                  key={preset.name}
                                  type="button"
                                  onClick={() => handleAddMapObjectToTable(preset)}
                                  className="px-2 py-1 rounded-lg bg-surface-950 hover:bg-sky-500/20 border border-surface-700 hover:border-sky-400/50 text-slate-200 text-[10px] font-bold"
                                >
                                  + {getMapObjectKindBadge(preset.kind).icon} {preset.name}
                                </button>
                              ))}
                            </div>
                          </div>
                        </div>

                        {/* Equipment dropped on map / Team Builder Reserve (Rule 25.2a: POWER +1 token OR FREE via effect!) */}
                        {((p1.teamEquipment?.length ?? 0) + (p2.teamEquipment?.length ?? 0)) > 0 && (
                          <div className="p-2.5 rounded-xl bg-indigo-950/30 border border-indigo-400/40 space-y-2 text-xs">
                            <p className="font-black text-indigo-200 text-[11px] uppercase">
                              🎒 Equipamiento en Mapa / Reserva (Regla 25.2a · Equipar cuesta POWER +1 ficha, o FREE si un efecto lo permite):
                            </p>
                            <div className="space-y-1.5">
                              {[...(p1.teamEquipment ?? []), ...(p2.teamEquipment ?? [])].map(
                                (teq) => (
                                  <div
                                    key={teq.id}
                                    className="p-2 rounded-lg bg-surface-950/80 border border-indigo-500/30 flex flex-wrap items-center justify-between gap-2"
                                  >
                                    <span className="font-bold text-indigo-100 text-[11px]">
                                      🎒 {teq.name}
                                    </span>
                                    <div className="flex flex-wrap gap-1.5">
                                      <button
                                        type="button"
                                        disabled={
                                          validSelectedUnit.isKO ||
                                          !isSelectedOwnedByActivePlayer ||
                                          currentPhase !== 'actions' ||
                                          Boolean(validSelectedUnit.actedThisTurn) ||
                                          (validSelectedUnit.actionTokens >= 2 &&
                                            !validSelectedUnit.colossalStaminaActive) ||
                                          actionsUsed >= actionLimit
                                        }
                                        onClick={() =>
                                          handleEquipFromTeamReserve(validSelectedUnit, teq, 'power')
                                        }
                                        className="px-2.5 py-1 rounded-lg bg-indigo-500 hover:bg-indigo-400 disabled:opacity-40 text-white font-black text-[10px]"
                                        title="Acción POWER estándar (Fase 2 · añade +1 ficha de acción y consume 1 acción del turno)"
                                      >
                                        ⚡ Equipar (POWER · +1 ficha)
                                      </button>
                                      <button
                                        type="button"
                                        disabled={validSelectedUnit.isKO}
                                        onClick={() =>
                                          handleEquipFromTeamReserve(validSelectedUnit, teq, 'free')
                                        }
                                        className="px-2.5 py-1 rounded-lg bg-emerald-500/20 hover:bg-emerald-500 hover:text-slate-950 disabled:opacity-40 border border-emerald-400/50 text-emerald-200 font-black text-[10px]"
                                        title="Equipar sin ficha (solo si un efecto/trait lo permite como FREE o al preparar la mesa)"
                                      >
                                        FREE / Efecto (0)
                                      </button>
                                    </div>
                                  </div>
                                )
                              )}
                            </div>
                          </div>
                        )}

                        {/* Currently Equipped */}
                        {(validSelectedUnit.equippedItems?.length ?? 0) > 0 ? (
                          <div className="space-y-1.5">
                            {validSelectedUnit.equippedItems!.map((eq) => (
                              <div
                                key={eq.id}
                                className="p-2.5 rounded-xl bg-amber-500/10 border border-amber-400/40 flex items-center justify-between gap-2 text-xs"
                              >
                                <div className="min-w-0">
                                  <p className="font-black text-amber-200 flex items-center gap-1.5">
                                    <Package className="w-3.5 h-3.5 shrink-0" />
                                    <span>{eq.name}</span>
                                    {formatItemModifiers(eq.modifiers) && (
                                      <span className="font-mono text-[10px] px-1.5 py-0.5 rounded bg-surface-950 text-emerald-300">
                                        {formatItemModifiers(eq.modifiers)}
                                      </span>
                                    )}
                                  </p>
                                  {eq.effect && (
                                    <p className="text-[11px] text-slate-300 whitespace-pre-line break-words leading-relaxed">
                                      {getReadableSpanishText(eq.effect, eq.effect)}
                                    </p>
                                  )}
                                </div>
                                <button
                                  type="button"
                                  onClick={() => handleUnequipItem(validSelectedUnit, eq.id)}
                                  className="px-2.5 py-1 rounded-lg bg-surface-950 hover:bg-rose-950 border border-surface-700 text-rose-300 text-[11px] font-bold shrink-0"
                                >
                                  Soltar
                                </button>
                              </div>
                            ))}
                          </div>
                        ) : (
                          <p className="text-xs text-slate-500 italic">
                            {activeUnitCatalog.name} no tiene objetos equipados actualmente.
                          </p>
                        )}

                        {/* Quick Presets */}
                        <div className="flex flex-wrap gap-1.5">
                          {EQUIPMENT_PRESETS.map((preset) => (
                            <button
                              key={preset.name}
                              type="button"
                              disabled={validSelectedUnit.isKO}
                              onClick={() => handleEquipItem(validSelectedUnit, preset)}
                              className="px-2.5 py-1.5 rounded-xl bg-surface-950 hover:bg-amber-500/20 disabled:opacity-40 border border-surface-700 hover:border-amber-400/60 text-slate-200 text-[11px] font-bold"
                            >
                              + {preset.name}
                              {formatItemModifiers(preset.modifiers)
                                ? ` (${formatItemModifiers(preset.modifiers)})`
                                : ''}
                            </button>
                          ))}
                        </div>

                        {/* Official HCUnits Equipment Search (All 339+ Expansions: Utility Belt FFGC & BTU, Batarang, Rings...) */}
                        <div className="p-2.5 rounded-xl bg-surface-950 border border-amber-500/35 space-y-2 text-xs">
                          <p className="font-bold text-amber-200">
                            🔍 Buscar equipamiento oficial HCUnits (todas las expansiones):
                          </p>
                          <div className="relative">
                            <input
                              type="text"
                              value={inMatchEqQuery}
                              onChange={(e) => setInMatchEqQuery(e.target.value)}
                              placeholder="Ej. Utility Belt, Batarang, Green Lantern Ring, Trick Arrow..."
                              className="w-full bg-surface-900 border border-surface-700 rounded-lg px-2.5 py-1.5 pr-8 text-white focus:outline-none focus:border-amber-400"
                            />
                            {inMatchEqLoading && (
                              <Loader2 className="w-3.5 h-3.5 text-amber-400 animate-spin absolute right-2.5 top-1/2 -translate-y-1/2" />
                            )}
                          </div>
                          {inMatchEqResults.length > 0 && (
                            <div className="space-y-1.5 max-h-48 overflow-y-auto pr-1">
                              {inMatchEqResults.map((eqU) => (
                                <div
                                  key={`inm-eq-${eqU.id}`}
                                  className="flex items-center justify-between gap-2 p-2 rounded-lg bg-surface-900 border border-surface-800"
                                >
                                  <div className="flex items-center gap-2 min-w-0">
                                    <FigureThumbnail
                                      src={eqU.image_url}
                                      name={eqU.name}
                                      code={eqU.unit_code}
                                      size="xs"
                                    />
                                    <div className="min-w-0">
                                      <p className="font-bold text-white truncate">
                                        {eqU.name}{' '}
                                        <span className="text-[9px] font-mono px-1 py-0.5 rounded bg-amber-500/20 text-amber-200 uppercase">
                                          {eqU.expansion_code}
                                        </span>
                                      </p>
                                      <p className="text-[10px] text-slate-400 truncate">
                                        {eqU.unit_code} · {eqU.expansion_name}
                                      </p>
                                    </div>
                                  </div>
                                  <button
                                    type="button"
                                    disabled={validSelectedUnit.isKO || equippingOfficialId === eqU.id}
                                    onClick={() => handleEquipOfficialUnit(validSelectedUnit, eqU)}
                                    className="px-2.5 py-1 rounded-lg bg-amber-500 hover:bg-amber-400 disabled:opacity-40 text-slate-950 font-black text-[11px] shrink-0"
                                  >
                                    {equippingOfficialId === eqU.id ? '...' : '+ Equipar'}
                                  </button>
                                </div>
                              ))}
                            </div>
                          )}
                        </div>

                        {/* Custom Equipment Form */}
                        <div className="p-2.5 rounded-xl bg-surface-950 border border-surface-800 space-y-2 text-xs">
                          <p className="font-bold text-slate-300">Equipar objeto personalizado:</p>
                          <div className="flex flex-wrap gap-2">
                            <input
                              type="text"
                              value={customEquipName}
                              onChange={(e) => setCustomEquipName(e.target.value)}
                              placeholder="Nombre (ej. Mjolnir, Escudo Vibranium)"
                              className="flex-1 min-w-[160px] bg-surface-900 border border-surface-700 rounded-lg px-2.5 py-1 text-white"
                            />
                            <select
                              value={customEquipSlot}
                              onChange={(e) =>
                                setCustomEquipSlot(e.target.value as PowerSlot | 'none')
                              }
                              className="bg-surface-900 border border-surface-700 rounded-lg px-2 py-1 text-white font-bold"
                            >
                              <option value="none">Sin mod. stat</option>
                              <option value="speed">Velocidad</option>
                              <option value="attack">Ataque</option>
                              <option value="defense">Defensa</option>
                              <option value="damage">Daño</option>
                            </select>
                            {customEquipSlot !== 'none' && (
                              <select
                                value={customEquipDelta}
                                onChange={(e) => setCustomEquipDelta(Number(e.target.value))}
                                className="bg-surface-900 border border-surface-700 rounded-lg px-2 py-1 text-white font-mono font-bold"
                              >
                                <option value={1}>+1</option>
                                <option value={2}>+2</option>
                                <option value={-1}>-1</option>
                              </select>
                            )}
                          </div>
                          <div className="flex flex-wrap gap-2">
                            <input
                              type="text"
                              value={customEquipEffect}
                              onChange={(e) => setCustomEquipEffect(e.target.value)}
                              placeholder="Nota de efecto (opcional, ej. Otorga Charge y Invulnerability)"
                              className="flex-1 min-w-[160px] bg-surface-900 border border-surface-700 rounded-lg px-2.5 py-1 text-white"
                            />
                            <button
                              type="button"
                              disabled={validSelectedUnit.isKO || !customEquipName.trim()}
                              onClick={() => {
                                const explicitMods =
                                  customEquipSlot === 'none'
                                    ? {}
                                    : { [customEquipSlot]: customEquipDelta };
                                const parsed = parseEquipmentFromCustomText(
                                  customEquipName.trim(),
                                  customEquipEffect.trim(),
                                  explicitMods
                                );
                                handleEquipItem(validSelectedUnit, {
                                  name: customEquipName.trim(),
                                  effect: parsed.effect,
                                  modifiers: parsed.modifiers,
                                  grantedPowers: parsed.grantedPowers,
                                  minRange: parsed.minRange,
                                });
                                setCustomEquipName('');
                                setCustomEquipEffect('');
                              }}
                              className="px-3 py-1 rounded-lg bg-amber-500 hover:bg-amber-400 disabled:opacity-40 text-slate-950 font-black"
                            >
                              Equipar
                            </button>
                          </div>
                        </div>

                        {/* Custom Bystander & Special Counter Quick Tools */}
                        <div className="p-2.5 rounded-xl bg-surface-950 border border-surface-800 space-y-2 text-xs">
                          <p className="font-bold text-slate-300">
                            ✨ Generar Bystander personalizado / Agregar Contador Especial:
                          </p>
                          <div className="flex flex-wrap gap-1.5">
                            <input
                              type="text"
                              value={customBystName}
                              onChange={(e) => setCustomBystName(e.target.value)}
                              placeholder="Nombre bystander (ej. Soldado, Dron, Totem)"
                              className="flex-1 min-w-[140px] bg-surface-900 border border-surface-700 rounded-lg px-2 py-1 text-white"
                            />
                            {(['speed', 'attack', 'defense', 'damage'] as const).map((k) => (
                              <input
                                key={k}
                                type="number"
                                min={0}
                                max={22}
                                value={customBystStats[k]}
                                onChange={(e) =>
                                  setCustomBystStats((prev) => ({
                                    ...prev,
                                    [k]: Number(e.target.value) || 0,
                                  }))
                                }
                                title={SLOT_LABELS_ES[k]}
                                className="w-12 bg-surface-900 border border-surface-700 rounded-lg px-1.5 py-1 font-mono text-center text-white"
                              />
                            ))}
                            <button
                              type="button"
                              disabled={!customBystName.trim()}
                              onClick={() => handleSpawnCustomBystander(selectedOwner)}
                              className="px-2.5 py-1 rounded-lg bg-purple-500 hover:bg-purple-400 disabled:opacity-40 text-white font-black"
                            >
                              + Bystander
                            </button>
                          </div>
                          <div className="flex flex-wrap gap-1.5 pt-1 border-t border-surface-800">
                            <input
                              type="text"
                              value={customCounterName}
                              onChange={(e) => setCustomCounterName(e.target.value)}
                              placeholder="Contador (ej. Formidable Resolve, Slash, Rally)"
                              className="flex-1 min-w-[160px] bg-surface-900 border border-surface-700 rounded-lg px-2 py-1 text-white"
                            />
                            <button
                              type="button"
                              disabled={!customCounterName.trim()}
                              onClick={() => {
                                adjustSpecialCounter(validSelectedUnit, customCounterName, 1);
                                setCustomCounterName('');
                              }}
                              className="px-2.5 py-1 rounded-lg bg-indigo-500 hover:bg-indigo-400 disabled:opacity-40 text-white font-black"
                            >
                              +1 Contador
                            </button>
                          </div>
                        </div>
                      </div>
                    )}
                  </div>
                )}
              </div>

              {/* Perplex / Outwit / Hindering Manual Controls */}
              {showModifiers && (
                <div className="bg-surface-900 border border-amber-500/40 rounded-2xl p-4 space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="text-xs font-black uppercase tracking-wider text-amber-300 flex items-center gap-1.5">
                      <Sliders className="w-4 h-4" /> Modificadores Temporales
                    </h3>
                    <button
                      type="button"
                      onClick={() => clearUnitEffects(validSelectedUnit.instanceId)}
                      className="text-[11px] font-bold text-rose-300 hover:underline"
                    >
                      Limpiar todos
                    </button>
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                    {SLOTS.map((slot) => {
                      const val = validSelectedUnit.modifiers?.[slot] ?? 0;
                      const outwitted = validSelectedUnit.outwittedSlots?.includes(slot) ?? false;
                      return (
                        <div
                          key={slot}
                          className="p-2.5 rounded-xl bg-surface-950 border border-surface-800 space-y-2 text-center"
                        >
                          <p className="text-[11px] font-bold uppercase text-slate-300">
                            {SLOT_LABELS_ES[slot]}
                          </p>
                          <div className="flex items-center justify-center gap-2">
                            <button
                              type="button"
                              onClick={() => updateModifier(validSelectedUnit.instanceId, slot, -1)}
                              className="w-7 h-7 rounded-lg bg-surface-800 hover:bg-surface-700 text-rose-300 font-black"
                            >
                              -1
                            </button>
                            <span
                              className={`font-mono font-black text-sm w-7 ${
                                val > 0
                                  ? 'text-emerald-300'
                                  : val < 0
                                  ? 'text-rose-300'
                                  : 'text-slate-400'
                              }`}
                            >
                              {val > 0 ? `+${val}` : val}
                            </span>
                            <button
                              type="button"
                              onClick={() => updateModifier(validSelectedUnit.instanceId, slot, 1)}
                              className="w-7 h-7 rounded-lg bg-surface-800 hover:bg-surface-700 text-emerald-300 font-black"
                            >
                              +1
                            </button>
                          </div>
                          <button
                            type="button"
                            onClick={() => toggleOutwitSlot(validSelectedUnit.instanceId, slot)}
                            className={`w-full py-1 rounded-lg text-[10px] font-black border flex items-center justify-center gap-1 transition ${
                              outwitted
                                ? 'bg-rose-600/30 border-rose-500 text-rose-200'
                                : 'bg-surface-900 border-surface-700 text-slate-400 hover:text-white'
                            }`}
                          >
                            <Ban className="w-3 h-3" />
                            {outwitted ? 'Anulado' : 'Outwit'}
                          </button>
                        </div>
                      );
                    })}
                  </div>

                  <div className="flex items-center justify-between pt-2 border-t border-surface-800">
                    <span className="text-xs text-slate-300 flex items-center gap-1.5">
                      <Shield className="w-3.5 h-3.5 text-emerald-400" />
                      En Terreno Difícil (Hindering: +1 Def a distancia)
                    </span>
                    <button
                      type="button"
                      onClick={() => toggleHindering(validSelectedUnit.instanceId)}
                      className={`px-3 py-1 rounded-lg text-xs font-bold border transition ${
                        validSelectedUnit.inHindering
                          ? 'bg-emerald-500 text-slate-950 border-emerald-300'
                          : 'bg-surface-950 border-surface-700 text-slate-300'
                      }`}
                    >
                      {validSelectedUnit.inHindering ? 'Activo' : 'Activar'}
                    </button>
                  </div>
                </div>
              )}

              {/* Multi-Size Dice Roller (d4-d100 + HeroClix) connected to Play-by-Play Log */}
              {showDice && (
                <DiceRoller
                  unitName={activeUnitCatalog.name}
                  attackValue={activeStats?.attack ?? null}
                  damageValue={activeStats?.damage ?? null}
                  hasPlasticity={activePowers.speed === 'plasticity'}
                  hasAutoBreakAway={
                    activePowers.speed === 'leap_climb' ||
                    activePowers.speed === 'phasing_teleport' ||
                    activePowers.speed === 'hypersonic_speed'
                  }
                  themeBonus={activePlayer.themeKeywords.length > 0 ? activePlayer.units.length : 0}
                  onRollLogged={(label, summary) => {
                    mutateMatch(
                      () => ({}),
                      {
                        category: 'dice',
                        message: `🎲 ${label}: ${summary}`,
                      }
                    );
                  }}
                />
              )}

              {/* Live Traits & Special Powers */}
              {(activeUnitCatalog.traits.length > 0 ||
                activeUnitCatalog.special_powers.length > 0 ||
                (activeUnitCatalog.improved_abilities?.length ?? 0) > 0) && (
                <div className="bg-surface-900 border border-surface-700/80 rounded-2xl p-4 space-y-2.5">
                  <h3 className="text-xs font-black uppercase tracking-wider text-amber-400 flex items-center gap-1.5">
                    <Star className="w-4 h-4" /> Traits y Poderes Especiales de {activeUnitCatalog.name}
                  </h3>
                  {activeUnitCatalog.traits.map((trait) => (
                    <div
                      key={trait.id}
                      className="p-2.5 rounded-xl bg-surface-950 border border-surface-800 space-y-0.5"
                    >
                      <p className="text-xs font-black text-amber-300">
                        ★ {langMode === 'en' ? trait.name_en : trait.name_es ?? trait.name_en}
                      </p>
                      <p className="text-xs text-slate-200 leading-relaxed whitespace-pre-line break-words">
                        {langMode === 'en'
                          ? trait.description_en
                          : getReadableSpanishText(trait.description_en, trait.description_es)}
                      </p>
                    </div>
                  ))}
                  {activeUnitCatalog.special_powers.map((sp) => (
                    <div
                      key={sp.id}
                      className="p-2.5 rounded-xl bg-surface-950 border border-sky-500/30 space-y-0.5"
                    >
                      <p className="text-xs font-black text-sky-300">
                        ✦ {langMode === 'en' ? sp.name_en : sp.name_es ?? sp.name_en} ({SLOT_LABELS_ES[sp.slot]})
                      </p>
                      <p className="text-xs text-slate-200 leading-relaxed whitespace-pre-line break-words">
                        {langMode === 'en'
                          ? sp.description_en
                          : getReadableSpanishText(sp.description_en, sp.description_es)}
                      </p>
                    </div>
                  ))}
                </div>
              )}
            </>
          ) : (
            <div className="p-8 rounded-2xl bg-surface-900 border border-surface-800 text-center space-y-2">
              <Loader2 className="w-6 h-6 animate-spin text-sky-400 mx-auto" />
              <p className="text-sm text-slate-400">
                Seleccioná una figura o esperá a que cargue su dial completo...
              </p>
            </div>
          )}
        </section>
      </div>

      {/* Add Figure Mid-Match Modal */}
      {addUnitModalFor && (
        <div
          className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => setAddUnitModalFor(null)}
        >
          <div
            className="bg-surface-900 border border-surface-700 rounded-2xl max-w-xl w-full max-h-[85vh] flex flex-col overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="p-4 border-b border-surface-800 flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span className="font-black text-sm text-white">Cargar figura para:</span>
                <button
                  type="button"
                  onClick={() => setAddUnitModalFor('p1')}
                  className={`px-2.5 py-1 rounded-lg text-xs font-black ${
                    addUnitModalFor === 'p1' ? 'bg-sky-500 text-slate-950' : 'bg-surface-800 text-slate-300'
                  }`}
                >
                  {p1.name}
                </button>
                <button
                  type="button"
                  onClick={() => setAddUnitModalFor('p2')}
                  className={`px-2.5 py-1 rounded-lg text-xs font-black ${
                    addUnitModalFor === 'p2' ? 'bg-rose-500 text-white' : 'bg-surface-800 text-slate-300'
                  }`}
                >
                  {p2.name}
                </button>
              </div>
              <button
                type="button"
                onClick={() => setAddUnitModalFor(null)}
                className="p-1.5 rounded-lg bg-surface-800 text-slate-300"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-3 border-b border-surface-800 relative">
              <input
                type="text"
                value={modalQuery}
                onChange={(e) => setModalQuery(e.target.value)}
                placeholder="Buscar figura real o emulada..."
                className="w-full bg-surface-950 border border-surface-700 rounded-xl px-3 py-2 text-sm text-white"
              />
              {modalSearching && (
                <Loader2 className="w-4 h-4 animate-spin text-sky-400 absolute right-6 top-1/2 -translate-y-1/2" />
              )}
            </div>
            <div className="p-3 overflow-y-auto space-y-2">
              {modalResults.map((u) => (
                <div
                  key={u.id}
                  className="p-2.5 rounded-xl bg-surface-950 border border-surface-800 flex items-center justify-between gap-2.5"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <FigureThumbnail
                      src={customPhotos[u.id] || u.image_url}
                      name={u.name}
                      code={u.unit_code}
                      size="md"
                    />
                    <div className="min-w-0">
                      <p className="font-bold text-xs text-white truncate">
                        {u.is_custom ? '[EMU] ' : ''}
                        {u.name}
                      </p>
                      <p className="text-[10px] text-slate-400 font-mono">{u.unit_code}</p>
                    </div>
                  </div>
                  <div className="flex gap-1 shrink-0">
                    {u.point_values.map((pts, idx) => (
                      <button
                        key={`${u.id}-${pts}-${idx}`}
                        type="button"
                        onClick={() => handleAddFigureMidMatch(addUnitModalFor, u, idx)}
                        className="px-2.5 py-1 rounded-lg bg-emerald-500/20 hover:bg-emerald-500 text-emerald-200 hover:text-slate-950 border border-emerald-500/40 text-xs font-mono font-bold"
                      >
                        +{pts} (C{u.starting_lines[idx] ?? 1})
                      </button>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Quick In-Match AI Judge Modal */}
      {aiModalOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => setAiModalOpen(false)}
        >
          <div
            className="bg-surface-900 border border-purple-500/50 rounded-2xl max-w-2xl w-full max-h-[88vh] flex flex-col overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="p-4 border-b border-surface-800 flex items-center justify-between gap-3">
              <h3 className="font-black text-white flex items-center gap-2">
                <Bot className="w-5 h-5 text-purple-400" /> Juez IA HeroClix (Con Contexto de Partida)
              </h3>
              <button
                type="button"
                onClick={() => setAiModalOpen(false)}
                className="p-1.5 rounded-lg bg-surface-800 text-slate-300"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="p-4 overflow-y-auto">
              <AiJudgeChat compact />
            </div>
          </div>
        </div>
      )}

      {/* Sideline Swap Modal (Return of Bruce Wayne / Shifting Focus / Alter Ego) */}
      {swapModalState && (
        <div
          className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => setSwapModalState(null)}
        >
          <div
            className="bg-surface-900 border border-indigo-400/60 rounded-2xl max-w-xl w-full max-h-[85vh] flex flex-col overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="p-4 border-b border-surface-800 flex items-center justify-between gap-2">
              <div>
                <p className="text-[10px] font-black uppercase text-indigo-300">
                  🔄 {swapModalState.mechanic.traitName} · Mismo Clic #{swapModalState.mu.currentClick}
                </p>
                <h3 className="font-black text-base text-white">
                  Reemplazar a {swapModalState.mu.name} desde Sideline (0 pts)
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setSwapModalState(null)}
                className="p-1.5 rounded-lg bg-surface-800 text-slate-300"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-4 overflow-y-auto space-y-4">
              {/* Loaded Sideline Figures */}
              <div className="space-y-2">
                <p className="text-xs font-black uppercase text-indigo-300">
                  Tu Sideline cargada ({(swapModalState.ownerId === 'p1' ? p1.sideline : p2.sideline)?.length ?? 0}):
                </p>
                {((swapModalState.ownerId === 'p1' ? p1.sideline : p2.sideline) ?? []).length === 0 ? (
                  <p className="text-xs text-slate-400 p-3 rounded-xl bg-surface-950 border border-surface-800">
                    No tenías figuras cargadas en la Sideline. Tocá el botón de abajo para traer los candidatos de la expansión al instante.
                  </p>
                ) : (
                  <div className="space-y-1.5">
                    {((swapModalState.ownerId === 'p1' ? p1.sideline : p2.sideline) ?? []).map(
                      (sl) => (
                        <button
                          key={sl.instanceId}
                          type="button"
                          onClick={() =>
                            handleExecuteSidelineSwap(swapModalState.mu, swapModalState.ownerId, {
                              unitId: sl.unitId,
                              name: sl.name,
                              unitCode: sl.unitCode,
                              imageUrl: sl.imageUrl,
                              points: sl.selectedPoints,
                              startingClick: sl.startingClick,
                              sidelineInstanceId: sl.instanceId,
                            })
                          }
                          className="w-full p-2.5 rounded-xl bg-surface-950 hover:bg-indigo-500/20 border border-surface-800 hover:border-indigo-400 flex items-center justify-between gap-2.5 text-left transition"
                        >
                          <div className="flex items-center gap-2.5 min-w-0">
                            <FigureThumbnail
                              src={customPhotos[sl.unitId] || sl.imageUrl}
                              name={sl.name}
                              code={sl.unitCode}
                              size="md"
                            />
                            <div className="min-w-0">
                              <p className="font-bold text-sm text-white truncate">{sl.name}</p>
                              <p className="text-[11px] text-slate-400 font-mono">
                                {sl.unitCode} · entra en Clic #{swapModalState.mu.currentClick}
                              </p>
                            </div>
                          </div>
                          <span className="px-2.5 py-1 rounded-lg bg-indigo-500 text-white text-xs font-black shrink-0">
                            Cambiar →
                          </span>
                        </button>
                      )
                    )}
                  </div>
                )}
              </div>

              {/* Quick Live Fetch of Set Candidates (e.g. all Masters of Time Batmans!) */}
              <div className="pt-3 border-t border-surface-800 space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="text-xs font-bold text-slate-300">
                    ¿Querés elegir otro candidato de la expansión directamente?
                  </p>
                  <button
                    type="button"
                    disabled={loadingSwapCandidates}
                    onClick={() => handleFetchSwapCandidatesFromSet(swapModalState.mechanic)}
                    className="px-3 py-1.5 rounded-xl bg-indigo-500/20 hover:bg-indigo-500/35 border border-indigo-400/50 text-indigo-200 text-xs font-bold flex items-center gap-1.5"
                  >
                    {loadingSwapCandidates ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <RefreshCw className="w-3.5 h-3.5" />
                    )}
                    Ver candidatos ({swapModalState.mechanic.suggestedNameQuery || 'Set'}{' '}
                    {(swapModalState.mechanic.suggestedSetId || 'MOT').toUpperCase()})
                  </button>
                </div>

                {swapExtraCandidates.length > 0 && (
                  <div className="space-y-1.5 max-h-60 overflow-y-auto pr-1">
                    {swapExtraCandidates
                      .filter((u) => u.id !== swapModalState.mu.unitId)
                      .map((u) => (
                        <button
                          key={u.id}
                          type="button"
                          onClick={() =>
                            handleExecuteSidelineSwap(swapModalState.mu, swapModalState.ownerId, {
                              unitId: u.id,
                              name: u.name,
                              unitCode: u.unit_code,
                              imageUrl: u.image_url,
                              points: u.point_values[0] ?? 60,
                              startingClick: u.starting_lines[0] ?? 1,
                            })
                          }
                          className="w-full p-2 rounded-xl bg-surface-950 hover:bg-indigo-500/20 border border-surface-800 hover:border-indigo-400 flex items-center justify-between gap-2 text-left"
                        >
                          <div className="flex items-center gap-2 min-w-0">
                            <FigureThumbnail
                              src={customPhotos[u.id] || u.image_url}
                              name={u.name}
                              code={u.unit_code}
                              size="sm"
                            />
                            <div className="min-w-0">
                              <p className="font-bold text-xs text-white truncate">{u.name}</p>
                              <p className="text-[10px] text-slate-400 font-mono">
                                {u.unit_code} · {u.keywords.slice(0, 3).join(', ')}
                              </p>
                            </div>
                          </div>
                          <span className="px-2 py-1 rounded-lg bg-indigo-500/25 border border-indigo-400/50 text-indigo-200 text-[11px] font-bold shrink-0">
                            Reemplazar
                          </span>
                        </button>
                      ))}
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* KO Inheritance Modal (Fight for Gotham City "Inherited Technique" & KO Pass-On) */}
      {koInheritancePrompt && (
        <div
          className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => setKoInheritancePrompt(null)}
        >
          <div
            className="bg-surface-900 border border-emerald-400/60 rounded-2xl max-w-lg w-full max-h-[85vh] flex flex-col overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="p-4 border-b border-surface-800 flex items-center justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <FigureThumbnail
                  src={getMatchUnitPhoto(koInheritancePrompt.fallenUnit)}
                  name={koInheritancePrompt.fallenUnit.name}
                  code={getMatchUnitCode(koInheritancePrompt.fallenUnit)}
                  size="sm"
                  isKO
                />
                <div>
                  <p className="text-[10px] font-black uppercase text-emerald-300">
                    📜 {koInheritancePrompt.mechanic.traitName} · Herencia al KO
                  </p>
                  <h3 className="font-black text-base text-white">
                    {koInheritancePrompt.fallenUnit.name} cayó KO — Elegí heredero
                  </h3>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setKoInheritancePrompt(null)}
                className="p-1.5 rounded-lg bg-surface-800 text-slate-300"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-4 overflow-y-auto space-y-3 text-xs">
              <p className="text-slate-300">{koInheritancePrompt.mechanic.summaryEs}</p>

              <div className="p-2.5 rounded-xl bg-emerald-950/30 border border-emerald-500/40 space-y-1">
                <p className="font-black text-emerald-300 text-[11px] uppercase">
                  Poderes a heredar:
                </p>
                {koInheritancePrompt.mechanic.inheritablePowers.map((p, i) => (
                  <div key={i}>
                    <p className="font-bold text-white">✦ {p.powerName}</p>
                    <p className="text-[11px] text-slate-300 whitespace-pre-line break-words leading-relaxed">
                      {getReadableSpanishText(p.description, p.description)}
                    </p>
                  </div>
                ))}
              </div>

              <div className="space-y-1.5">
                <p className="font-bold text-slate-300">Aliados sobrevivientes:</p>
                {(koInheritancePrompt.ownerId === 'p1' ? p1.units : p2.units)
                  .filter(
                    (u) => !u.isKO && u.instanceId !== koInheritancePrompt.fallenUnit.instanceId
                  )
                  .map((ally) => {
                    const allyCat = unitMap.get(ally.unitId);
                    const reqKw = koInheritancePrompt.mechanic.qualifyingKeyword;
                    const matchesKw = reqKw
                      ? (allyCat?.keywords ?? []).some(
                          (k) => k.toLowerCase() === reqKw.toLowerCase()
                        )
                      : true;
                    const unequippedOk = koInheritancePrompt.mechanic.requiresUnequipped
                      ? (ally.equippedItems?.length ?? 0) === 0
                      : true;
                    return (
                      <button
                        key={ally.instanceId}
                        type="button"
                        onClick={() =>
                          handleApplyInheritance(
                            ally,
                            koInheritancePrompt.fallenUnit,
                            koInheritancePrompt.mechanic.inheritablePowers
                          )
                        }
                        className={`w-full p-2.5 rounded-xl border flex items-center justify-between gap-2 text-left transition ${
                          matchesKw && unequippedOk
                            ? 'bg-emerald-500/10 hover:bg-emerald-500/25 border-emerald-400/50'
                            : 'bg-surface-950 hover:bg-surface-800 border-surface-800 opacity-75'
                        }`}
                      >
                        <div className="flex items-center gap-2 min-w-0">
                          <FigureThumbnail
                            src={getMatchUnitPhoto(ally)}
                            name={ally.name}
                            code={getMatchUnitCode(ally)}
                            size="sm"
                          />
                          <div className="min-w-0">
                            <p className="font-bold text-white truncate">{ally.name}</p>
                            <p className="text-[10px] text-slate-400">
                              {matchesKw && unequippedOk
                                ? `✅ Cumple requisito${reqKw ? ` (${reqKw})` : ''}`
                                : `⚠️ Verificar requisito${reqKw ? ` (${reqKw})` : ''}${
                                    !unequippedOk ? ' · ya equipado' : ''
                                  }`}
                            </p>
                          </div>
                        </div>
                        <span className="px-2.5 py-1 rounded-lg bg-emerald-500 text-slate-950 font-black text-[11px] shrink-0">
                          Heredar
                        </span>
                      </button>
                    );
                  })}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* End-of-Match Victory / Final Summary Modal */}
      {endMatchModalOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => setEndMatchModalOpen(false)}
        >
          <div
            className="bg-surface-900 border border-emerald-400/60 rounded-2xl max-w-xl w-full max-h-[88vh] flex flex-col overflow-hidden shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="p-5 border-b border-surface-800 bg-gradient-to-r from-emerald-950/60 via-surface-900 to-sky-950/60 flex items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <Trophy className="w-8 h-8 text-amber-400 shrink-0" />
                <div>
                  <p className="text-[11px] font-black uppercase tracking-wider text-emerald-300">
                    Fin de Partida · Turno #{matchSession.turnNumber}
                  </p>
                  <h3 className="text-xl font-black text-white">
                    {matchWinnerInfo.isTie
                      ? '¡Empate!'
                      : `¡Victoria para ${matchWinnerInfo.winnerName}!`}
                  </h3>
                  <p className="text-xs text-slate-300">{matchWinnerInfo.reason}</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setEndMatchModalOpen(false)}
                className="p-1.5 rounded-lg bg-surface-800 text-slate-300"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-5 overflow-y-auto space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {[
                  { pl: p1, vp: p1VP, accent: 'border-sky-500/40 text-sky-300' },
                  { pl: p2, vp: p2VP, accent: 'border-rose-500/40 text-rose-300' },
                ].map(({ pl, vp, accent }) => {
                  const alive = pl.units.filter((u) => !u.isKO).length;
                  return (
                    <div
                      key={pl.id}
                      className={`p-3.5 rounded-xl bg-surface-950 border ${accent} space-y-2`}
                    >
                      <div className="flex items-center justify-between">
                        <span className="font-black text-sm text-white">{pl.name}</span>
                        <span className="font-mono font-black text-base">{vp} PV</span>
                      </div>
                      <p className="text-[11px] text-slate-400">
                        Sobrevivientes: <strong className="text-white">{alive}/{pl.units.length}</strong> · Límite {pl.pointLimit} pts
                      </p>
                      <div className="space-y-1 pt-1 border-t border-surface-800">
                        {pl.units.map((u) => (
                          <div
                            key={u.instanceId}
                            className="flex items-center justify-between gap-2 text-[11px]"
                          >
                            <div className="flex items-center gap-1.5 min-w-0">
                              <FigureThumbnail
                                src={getMatchUnitPhoto(u)}
                                name={u.name}
                                code={getMatchUnitCode(u)}
                                size="xs"
                                isKO={u.isKO}
                              />
                              <span
                                className={`truncate ${
                                  u.isKO ? 'text-rose-400 line-through' : 'text-slate-200'
                                }`}
                              >
                                {u.name}
                              </span>
                            </div>
                            <span className="font-mono text-slate-400 shrink-0">
                              {u.isKO ? 'KO' : `C${u.currentClick}`}
                            </span>
                          </div>
                        ))}
                      </div>
                    </div>
                  );
                })}
              </div>

              <div className="flex flex-wrap items-center justify-end gap-2 pt-2 border-t border-surface-800">
                <button
                  type="button"
                  onClick={() => setEndMatchModalOpen(false)}
                  className="px-4 py-2 rounded-xl bg-surface-800 hover:bg-surface-700 text-slate-200 text-xs font-bold"
                >
                  Seguir revisando mesa
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setEndMatchModalOpen(false);
                    clearMatchSession();
                  }}
                  className="px-4 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-xs font-black"
                >
                  Nueva Partida (Menú de Carga)
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Quick In-Match PAC Modal */}
      {pacModalOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => setPacModalOpen(false)}
        >
          <div
            className="bg-surface-900 border border-surface-700 rounded-2xl max-w-2xl w-full max-h-[85vh] flex flex-col overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="p-4 border-b border-surface-800 flex items-center justify-between gap-3">
              <h3 className="font-black text-white flex items-center gap-2">
                <BookOpen className="w-5 h-5 text-sky-400" /> Consulta Rápida de PAC (Español)
              </h3>
              <button
                type="button"
                onClick={() => setPacModalOpen(false)}
                className="p-1.5 rounded-lg bg-surface-800 text-slate-300"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="p-3 border-b border-surface-800">
              <input
                type="text"
                value={pacSearch}
                onChange={(e) => setPacSearch(e.target.value)}
                placeholder="Buscar poder (ej. Outwit, Perplex, Impervious, Charge)..."
                className="w-full bg-surface-950 border border-surface-700 rounded-xl px-3 py-2 text-sm text-white focus:outline-none focus:border-sky-400"
              />
            </div>
            <div className="p-3 overflow-y-auto space-y-2">
              {filteredPac.map((p) => {
                const st = POWER_COLOR_STYLES[p.color];
                return (
                  <div
                    key={p.id}
                    className="p-3 rounded-xl bg-surface-950 border border-surface-800 space-y-1"
                  >
                    <div className="flex items-center gap-2">
                      <span className={`w-3.5 h-3.5 rounded ${st.bg} border ${st.border}`} />
                      <span className="font-bold text-sm text-white">{p.name_es}</span>
                      <span className="text-[10px] font-bold uppercase px-1.5 py-0.5 rounded bg-surface-800 text-sky-300">
                        {SLOT_LABELS_ES[p.slot]}
                      </span>
                    </div>
                    <p className="text-xs text-slate-300">{p.description_es}</p>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
