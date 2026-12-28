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
  RotateCcw,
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
import { PAC_POWERS, POWER_COLOR_STYLES, SLOT_LABELS_ES } from '@/data/pac-powers';
import { useApp } from '@/context/AppContext';
import { clientFetchUnitDetail, clientSearchGlobalUnits } from '@/lib/catalog-client';
import {
  applyClearingPhase,
  applyDamageWithStopRule,
  calculateDamageAfterReducers,
  calculateDefenderEffectiveDefense,
  ContextualUnitAction,
  describeClickPowersSummary,
  flipCoin,
  getActivePowerIds,
  getAvailableUnitActions,
  getEffectiveCombatStats,
  rollDie,
} from '@/lib/match-rules';
import {
  EquippedItem,
  MatchLogEntry,
  MatchPhase,
  MatchPlayerState,
  MatchStatModifiers,
  MatchUnitState,
  PowerSlot,
  Unit,
} from '@/types/heroclix';
import { InteractiveDial } from './InteractiveDial';
import { DiceRoller, HeroClixDieFace } from './DiceRoller';
import { MatchSetupMenu } from './MatchSetupMenu';
import { AiJudgeChat } from './AiJudgeChat';
import { MatchTimer } from './MatchTimer';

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
  let speed = base.speed ?? 0;
  let attack = base.attack ?? 0;
  let defense = base.defense ?? 0;
  let damage = base.damage ?? 0;
  for (const item of mu.equippedItems ?? []) {
    speed += item.modifiers?.speed ?? 0;
    attack += item.modifiers?.attack ?? 0;
    defense += item.modifiers?.defense ?? 0;
    damage += item.modifiers?.damage ?? 0;
  }
  return { speed, attack, defense, damage };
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

  // Helper to update a specific player + append a log entry
  const mutateMatch = (
    mutator: (p1Cur: MatchPlayerState, p2Cur: MatchPlayerState) => {
      p1?: MatchPlayerState;
      p2?: MatchPlayerState;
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
      const patch = mutator(cur1, cur2);
      const next1 = patch.p1 ?? cur1;
      const next2 = patch.p2 ?? cur2;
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

  // Detect Leadership & Willpower units for active player (Beginning of Turn)
  const leadershipUnits = activePlayer.units.filter((mu) => {
    if (mu.isKO) return false;
    const cat = unitMap.get(mu.unitId);
    const click = cat?.dial.find((d) => d.click === mu.currentClick) ?? null;
    const activeP = getActivePowerIds(click, mu.outwittedSlots);
    return activeP.damage === 'leadership';
  });

  const willpowerUnits = activePlayer.units.filter((mu) => {
    if (mu.isKO || mu.actionTokens === 0) return false;
    const cat = unitMap.get(mu.unitId);
    const click = cat?.dial.find((d) => d.click === mu.currentClick) ?? null;
    const activeP = getActivePowerIds(click, mu.outwittedSlots);
    return activeP.defense === 'willpower';
  });

  const hasLeadershipActive = leadershipUnits.length > 0;
  const baseActions = Math.max(1, Math.floor((activePlayer.pointLimit ?? 300) / 100));
  const actionLimit = baseActions + (hasLeadershipActive ? 1 : 0);
  const actionsUsed = matchSession.actionsUsedThisTurn ?? 0;

  // Victory points: KO'd units of P2 count for P1, and KO'd units of P1 count for P2!
  const p1VP =
    p1.manualVictoryPoints +
    p2.units.filter((u) => u.isKO).reduce((s, u) => s + u.points, 0);
  const p2VP =
    p2.manualVictoryPoints +
    p1.units.filter((u) => u.isKO).reduce((s, u) => s + u.points, 0);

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

  const contextualActions =
    activeUnitCatalog && validSelectedUnit && isSelectedOwnedByActivePlayer
      ? getAvailableUnitActions(activeUnitCatalog, validSelectedUnit, {
          actionsUsed,
          actionLimit,
          hasLivingEnemies: opponentPlayer.units.some((u) => !u.isKO),
          hasLivingAllies: activePlayer.units.some(
            (u) => !u.isKO && u.instanceId !== validSelectedUnit.instanceId
          ),
        })
      : [];

  const availableActions = contextualActions.filter((a) => a.canExecute);
  const blockedActions = contextualActions.filter((a) => !a.canExecute);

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

  // Phase 1: Execute Willpower (rolls 1d6, on 5-6 removes 1 token from self)
  const handleRunWillpower = (unitState: MatchUnitState) => {
    const roll = rollDie(6);
    const success = roll >= 5;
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
          message: `Fuerza de Voluntad (${unitState.name}): lanzó 1d6 → [${roll}]. ${
            success ? '¡ÉXITO! Retiró 1 ficha de acción.' : 'Falló (necesitaba 5-6).'
          }`,
        },
      }
    );
    showToast(
      success
        ? `✨ ¡Willpower ${roll}! Se retiró 1 ficha de ${unitState.name}`
        : `Willpower sacó ${roll} (sin efecto)`
    );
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

  // Direct click / damage controls with STOP protection, power announcements & KO equipment drop
  const setUnitClick = (mu: MatchUnitState, nextClick: number, maxClicks: number) => {
    const isKO = nextClick > maxClicks;
    const cat = unitMap.get(mu.unitId);
    const powersNote =
      !isKO && cat ? describeClickPowersSummary(cat, nextClick, mu.outwittedSlots).join(', ') : '';
    const droppedItems = isKO ? mu.equippedItems ?? [] : [];
    const dropMsg =
      droppedItems.length > 0
        ? ` 🎒 Soltó en el mapa: ${droppedItems.map((i) => i.name).join(', ')} (Regla 2026).`
        : '';

    updateUnitInAnyPlayer(
      mu.instanceId,
      (u) => ({
        ...u,
        currentClick: nextClick,
        isKO,
        equippedItems: isKO ? [] : u.equippedItems,
      }),
      {
        log: {
          category: isKO ? 'ko' : 'damage',
          message: isKO
            ? `💀 ${mu.name} quedó en KO (${mu.points} PV para el rival).${dropMsg}`
            : `${mu.name} pasó al clic ${nextClick}/${maxClicks}${
                powersNote ? ` · Poderes activos: ${powersNote}` : ''
              }.`,
        },
      }
    );
    if (!isKO && powersNote && nextClick !== mu.currentClick) {
      showToast(`${mu.name} C${nextClick}: ${powersNote}`);
    } else if (isKO && dropMsg) {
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
    const dropMsg =
      droppedItems.length > 0
        ? ` 🎒 Soltó en el mapa: ${droppedItems.map((i) => i.name).join(', ')} (Regla 2026).`
        : '';

    updateUnitInAnyPlayer(
      mu.instanceId,
      (u) => ({
        ...u,
        currentClick: nextClick,
        isKO,
        equippedItems: isKO ? [] : u.equippedItems,
      }),
      {
        log: {
          category: isKO ? 'ko' : 'damage',
          message: isKO
            ? `💀 ${mu.name} recibió ${amount} daño${reason ? ` (${reason})` : ''} → ¡KO! (+${mu.points} PV).${dropMsg}`
            : hitStopClick !== null
            ? `🛑 ${mu.name} recibió ${amount} daño${reason ? ` (${reason})` : ''} → ¡FRENO EN STOP (Clic ${hitStopClick})! Poderes: ${powersNote}`
            : `${mu.name} recibió ${amount} daño${reason ? ` (${reason})` : ''} → Clic ${nextClick}/${cat.dial.length} · Poderes: ${powersNote}`,
        },
      }
    );
    if (hitStopClick !== null) {
      showToast(`🛑 ¡STOP clic ${hitStopClick} en ${mu.name}! (${powersNote})`);
    } else if (isKO) {
      showToast(`💀 ¡${mu.name} KO! +${mu.points} PV${droppedItems.length ? ' (soltó equipo)' : ''}`);
    } else if (powersNote) {
      showToast(`${mu.name} → C${nextClick}: ${powersNote}`);
    }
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
      false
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

  // External / Map healing (works even to revive from KO if a special map effect revives)
  const handleExternalHeal = (mu: MatchUnitState, healClicks: number, reason: string) => {
    const cat = unitMap.get(mu.unitId);
    if (!cat || !cat.dial.length) return;
    const baseClick = mu.isKO ? cat.dial.length + 1 : mu.currentClick;
    const nextClick = Math.max(1, baseClick - healClicks);
    const powersNote = describeClickPowersSummary(cat, nextClick, mu.outwittedSlots).join(', ');
    updateUnitInAnyPlayer(
      mu.instanceId,
      (u) => ({ ...u, currentClick: nextClick, isKO: false }),
      {
        log: {
          category: 'power',
          message: `💚 Curación (${reason}): ${mu.name} curó ${healClicks} clic(s) → Clic ${nextClick}/${cat.dial.length} · Poderes: ${powersNote}`,
        },
      }
    );
    showToast(`💚 ${mu.name} curó a C${nextClick}: ${powersNote}`);
  };

  // Equip / Unequip Map Objects (2026 Rules)
  const handleEquipItem = (
    mu: MatchUnitState,
    item: Omit<EquippedItem, 'id'>
  ) => {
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
    showToast(`🎒 ${mu.name} equipó ${item.name}`);
  };

  const handleUnequipItem = (mu: MatchUnitState, itemId: string) => {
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
          message: `📦 ${mu.name} soltó "${target.name}" en el mapa (Regla 2026: Unequip deja el objeto en el mapa, no lo destruye).`,
        },
      }
    );
    showToast(`📦 ${target.name} soltado en el mapa`);
  };

  // Execute Contextual Action from Dial!
  const handleSelectAction = (action: ContextualUnitAction) => {
    if (!validSelectedUnit || !activeUnitCatalog) return;
    setPendingAttack(null);

    if (action.id === 'leadership') {
      handleRunLeadership(validSelectedUnit);
      return;
    }
    if (action.id === 'willpower') {
      handleRunWillpower(validSelectedUnit);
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

      if (action.id.startsWith('special:') || action.id.startsWith('trait:')) {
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

      updateUnitInAnyPlayer(
        validSelectedUnit.instanceId,
        (u) => ({
          ...u,
          actionTokens: nextTokens,
          actedThisTurn: action.costsActionToken ? true : u.actedThisTurn,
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
            }`,
          },
        }
      );
      showToast(`${validSelectedUnit.name}: ${action.label}`);
      return;
    }

    // Actions requiring target selection (Enemy / Ally / Any)
    setActiveAction(action);
    setUseBladesOpt(false);
    const enemyLiving = opponentPlayer.units.filter((u) => !u.isKO);
    const allyLiving = activePlayer.units.filter(
      (u) => !u.isKO && u.instanceId !== validSelectedUnit.instanceId
    );
    if (action.requiresTarget === 'enemy') {
      setSelectedTargetId(enemyLiving[0]?.instanceId ?? '');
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
      showToast('Seleccioná una figura objetivo (podés cargar figuras del rival arriba)');
      return;
    }

    // 1. Outwit (FREE)
    if (activeAction.id === 'outwit') {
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
                }
              : u;
          return {
            p1: { ...c1, units: c1.units.map((u) => applyOutwit(markUser(u))) },
            p2: { ...c2, units: c2.units.map((u) => applyOutwit(markUser(u))) },
          };
        },
        {
          category: 'power',
          message: `🚫 Outwit (${validSelectedUnit.name}): anuló ${SLOT_LABELS_ES[outwitSlot]} de ${targetUnitState.name}.`,
        }
      );
      showToast(`Outwit aplicado a ${SLOT_LABELS_ES[outwitSlot]} de ${targetUnitState.name}`);
      setActiveAction(null);
      return;
    }

    // 2. Perplex (FREE)
    if (activeAction.id === 'perplex') {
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
            return { ...u, modifiers: { ...cur, [perplexSlot]: nextV } };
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
          } ${SLOT_LABELS_ES[perplexSlot]} a ${targetUnitState.name}.`,
        }
      );
      showToast(
        `Perplex ${perplexDelta > 0 ? '+1' : '-1'} ${SLOT_LABELS_ES[perplexSlot]} en ${targetUnitState.name}`
      );
      setActiveAction(null);
      return;
    }

    // 3. Poison (FREE -> 1 damage to adjacent enemy)
    if (activeAction.id === 'poison') {
      updateUnitInAnyPlayer(validSelectedUnit.instanceId, (u) => ({
        ...u,
        usedFreePowersThisTurn: Array.from(new Set([...(u.usedFreePowersThisTurn ?? []), 'poison'])),
      }));
      applyDamageWithStop(targetUnitState, 1, `Veneno de ${validSelectedUnit.name}`);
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

    // 6. Telekinesis (POWER)
    if (activeAction.id === 'telekinesis') {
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
            category: 'power',
            message: `🌀 Telequinesis (${validSelectedUnit.name}): reposicionó a ${targetUnitState.name} en rango mínimo 4.`,
          },
        }
      );
      showToast(`Telequinesis aplicada sobre ${targetUnitState.name}`);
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

    const defCalc = defenderCatalog
      ? calculateDefenderEffectiveDefense(defenderCatalog, targetUnitState, attackKind)
      : { defense: 17, bonuses: [] };

    const d1 = rollDie(6);
    const d2 = rollDie(6);
    const sum = d1 + d2;
    const isCrit = d1 === 6 && d2 === 6;
    const isCritMiss = d1 === 1 && d2 === 1;

    const cceBonus =
      attackKind === 'close' && activePowers.damage === 'close_combat_expert' ? 1 : 0;
    const rceBonus =
      attackKind === 'range' && activePowers.damage === 'ranged_combat_expert' ? 1 : 0;
    const effectiveAtk = activeStats.attack + cceBonus + rceBonus;
    const totalAttack = effectiveAtk + sum;
    const hit = !isCritMiss && (isCrit || totalAttack >= defCalc.defense);

    let baseRawDamage = activeStats.damage + cceBonus + rceBonus;
    let usedBlades = false;
    if (activeAction.id === 'quake') {
      baseRawDamage = 2;
    } else if (activeAction.id === 'pulse_wave') {
      baseRawDamage = 1;
    } else if (activeAction.id === 'incapacitate') {
      baseRawDamage = targetUnitState.actionTokens >= 2 ? 1 : 0;
    } else if (
      hit &&
      attackKind === 'close' &&
      useBladesOpt &&
      activePowers.attack === 'blades_claws_fangs'
    ) {
      baseRawDamage = rollDie(6);
      usedBlades = true;
    }
    const rawDamage = baseRawDamage + (isCrit ? 1 : 0);

    // Assign action token to attacker now!
    const nextTokens = Math.min(2, validSelectedUnit.actionTokens + 1) as 0 | 1 | 2;
    updateUnitInAnyPlayer(
      validSelectedUnit.instanceId,
      (u) => ({
        ...u,
        actionTokens: nextTokens,
        actedThisTurn: true,
      }),
      {
        actionsUsedDelta: 1,
        log: {
          category: 'dice',
          message: `🎲 ${validSelectedUnit.name} (${activeAction.label}) → ${targetUnitState.name}: 2d6 [${d1},${d2}] + ${effectiveAtk} = ${totalAttack} vs Def ${defCalc.defense} → ${
            isCrit
              ? `🔥 ¡CRITICAL HIT! (Doble 6 · Impacto automático · ${rawDamage} daño)`
              : isCritMiss
              ? '💀 ¡CRITICAL MISS! (Doble 1 · Fallo automático · 1 daño inevitable al atacante)'
              : hit
              ? `¡IMPACTO!${d1 === d2 ? ` (Dobles ${d1}-${d2})` : ''} (${rawDamage} daño bruto${usedBlades ? ' vía Blades' : ''})`
              : `Falló${d1 === d2 ? ` (Dobles ${d1}-${d2})` : ''}`
          }`,
        },
      }
    );

    if (isCrit) {
      if (soundEnabled) playAlertBeep(false);
      showToast(`🔥 ¡CRITICAL HIT! Doble 6 en ${validSelectedUnit.name} (+1 daño automático)`);
    } else if (isCritMiss) {
      if (soundEnabled) playAlertBeep(true);
      showToast(`💀 ¡CRITICAL MISS! Doble 1 en ${validSelectedUnit.name} (1 daño inevitable)`);
      applyDamageWithStop(validSelectedUnit, 1, 'Critical Miss (Doble 1)');
    }

    const hasMastermind =
      activeAction.id !== 'pulse_wave' && defenderActivePowers.defense === 'mastermind';
    const hasMystics =
      activeAction.id !== 'pulse_wave' &&
      Boolean(defenderCatalog?.team_abilities?.includes('mystics'));
    const hasKnockback =
      activeAction.id === 'quake' ||
      activePowers.speed === 'force_blast' ||
      (attackKind === 'close' && activePowers.attack === 'super_strength');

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
        activeAction.id !== 'pulse_wave' && defenderActivePowers.defense === 'super_senses',
      hasShapeChange:
        activeAction.id !== 'pulse_wave' && defenderActivePowers.damage === 'shape_change',
      hasImpervious:
        activeAction.id !== 'pulse_wave' && defenderActivePowers.defense === 'impervious',
      hasMastermind,
      mastermindTargetId: null,
      hasMystics,
      mysticsApplied: false,
      hasKnockback,
      knockbackCrashApplied: false,
      evaded: null,
      imperviousSaved: null,
      hasStealEnergy: attackKind === 'close' && activePowers.attack === 'steal_energy',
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
            Boolean(pendingAttack.imperviousSaved)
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

  // Phase 3: Real Clearing + Pass Turn to Opponent Player!
  const handleEndTurnAndClear = () => {
    const clearResult = applyClearingPhase(activePlayer.units);
    const nextPlayerId: 'p1' | 'p2' = activePlayerId === 'p1' ? 'p2' : 'p1';
    const nextPlayerName = nextPlayerId === 'p1' ? p1.name : p2.name;

    mutateMatch(
      (c1, c2) => ({
        p1: activePlayerId === 'p1' ? { ...c1, units: clearResult.units } : c1,
        p2: activePlayerId === 'p2' ? { ...c2, units: clearResult.units } : c2,
        nextActivePlayerId: nextPlayerId,
        nextPhase: 'beginning',
        incrementTurn: true,
        resetActionsUsed: true,
      }),
      {
        category: 'turn',
        playerName: nextPlayerName,
        message: `Clearing de ${activePlayer.name}: ${
          clearResult.clearedCount > 0
            ? `${clearResult.clearedCount} figura(s) limpiada(s) (${clearResult.clearedNames.join(', ')})`
            : 'ninguna figura limpiada'
        }. → Turno #${matchSession.turnNumber + 1} de ${nextPlayerName}.`,
      }
    );

    setActiveAction(null);
    setPendingAttack(null);
    setLeadershipSuccessUnitId(null);
    const nextFirstLiving = opponentPlayer.units.find((u) => !u.isKO) ?? opponentPlayer.units[0];
    if (nextFirstLiving) setSelectedInstanceId(nextFirstLiving.instanceId);

    showToast(
      `Turno #${matchSession.turnNumber + 1}: ${nextPlayerName} (${clearResult.clearedCount} limpiada/s)`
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
    willpowerUnits.filter((u) => !u.usedFreePowersThisTurn?.includes('willpower')).length;
  const readyActiveUnits = activePlayer.units.filter((u) => !u.isKO && u.actionTokens < 2);
  const actionsRemaining = Math.max(0, actionLimit - actionsUsed);
  const clearingReadyUnits = activePlayer.units.filter(
    (u) => !u.isKO && !u.actedThisTurn && u.actionTokens > 0
  );

  const guideMessage = pendingAttack && !pendingAttack.applied
    ? `Resolvé el ataque de ${pendingAttack.attackerName} sobre ${pendingAttack.defenderName} (Super Senses / Impervious / Mastermind / Aplicar Daño).`
    : currentPhase === 'beginning'
    ? pendingBeginningCount > 0
      ? `Tenés ${pendingBeginningCount} poder(es) de Inicio de Turno (Liderazgo / Willpower). Tiralos ahora o pasá a Fase de Acciones.`
      : `Sin poderes de Inicio pendientes. Avanzá a la Fase de Acciones (${actionsRemaining} acciones disponibles).`
    : currentPhase === 'actions'
    ? actionsRemaining > 0 && readyActiveUnits.length > 0
      ? `Te quedan ${actionsRemaining} acción(es) y ${readyActiveUnits.length} figura(s) lista(s) para actuar. Tocá una figura de ${activePlayer.name} y elegí una habilidad de su clic actual.`
      : `Sin acciones o figuras libres restantes. Pasá a Fase 3 (Clearing) para limpiar ${clearingReadyUnits.length} figura(s) y ceder el turno a ${opponentPlayer.name}.`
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

        <div className="p-3 rounded-xl bg-gradient-to-r from-sky-950/60 via-surface-950 to-indigo-950/50 border border-sky-500/35 flex flex-wrap items-center justify-between gap-2 text-xs">
          <div className="flex items-start gap-2 min-w-0 flex-1">
            <Compass className="w-4 h-4 text-sky-400 shrink-0 mt-0.5" />
            <div className="space-y-0.5">
              <p className="font-black text-sky-200 uppercase text-[10px] tracking-wider">
                Guía Momento a Momento · {activePlayer.pointLimit} pts ({baseActions} acc base
                {hasLeadershipActive ? ' + 1 Liderazgo' : ''})
              </p>
              <p className="text-slate-200 leading-snug">{guideMessage}</p>
            </div>
          </div>
          {activePlayer.ttpcTotal > 0 && (
            <span className="px-2.5 py-1 rounded-lg bg-purple-500/15 border border-purple-400/40 text-purple-200 font-mono font-bold text-[11px] shrink-0">
              TTPC: {Math.max(0, activePlayer.ttpcTotal - activePlayer.ttpcUsed)}/{activePlayer.ttpcTotal}
            </span>
          )}
        </div>

        {/* Phase 1 Banner: Beginning of Turn (Leadership & Willpower triggers!) */}
        {currentPhase === 'beginning' && (
          <div className="p-3.5 rounded-xl bg-surface-950 border border-emerald-500/35 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-xs font-black uppercase text-emerald-300 flex items-center gap-1.5">
                <Crown className="w-4 h-4" /> Inicio de Turno de {activePlayer.name}
              </p>
              <button
                type="button"
                onClick={() => mutateMatch(() => ({ nextPhase: 'actions' }))}
                className="px-3 py-1 rounded-lg bg-sky-500 text-slate-950 text-xs font-black"
              >
                Ir a Fase de Acciones →
              </button>
            </div>

            {leadershipUnits.length === 0 && willpowerUnits.length === 0 ? (
              <p className="text-xs text-slate-400">
                Ninguna figura activa tiene Liderazgo ni Fuerza de Voluntad con fichas pendientes en
                su clic actual. Avanzá a la Fase de Acciones.
              </p>
            ) : (
              <div className="flex flex-wrap gap-2">
                {leadershipUnits.map((lu) => {
                  const used = lu.usedFreePowersThisTurn?.includes('leadership');
                  return (
                    <button
                      key={`lead-${lu.instanceId}`}
                      type="button"
                      disabled={used}
                      onClick={() => handleRunLeadership(lu)}
                      className="px-3 py-2 rounded-xl bg-emerald-500/20 hover:bg-emerald-500/35 disabled:opacity-45 border border-emerald-400/60 text-emerald-200 text-xs font-bold flex items-center gap-1.5"
                    >
                      <Crown className="w-3.5 h-3.5" />
                      {used
                        ? `Liderazgo ejecutado (${lu.name})`
                        : `Ejecutar Liderazgo: ${lu.name} (1d6)`}
                    </button>
                  );
                })}
                {willpowerUnits.map((wu) => {
                  const used = wu.usedFreePowersThisTurn?.includes('willpower');
                  return (
                    <button
                      key={`wp-${wu.instanceId}`}
                      type="button"
                      disabled={used}
                      onClick={() => handleRunWillpower(wu)}
                      className="px-3 py-2 rounded-xl bg-amber-500/20 hover:bg-amber-500/35 disabled:opacity-45 border border-amber-400/60 text-amber-200 text-xs font-bold flex items-center gap-1.5"
                    >
                      <Sparkles className="w-3.5 h-3.5" />
                      {used
                        ? `Willpower lanzada (${wu.name})`
                        : `Willpower: ${wu.name} (${wu.actionTokens} ficha/s · 1d6)`}
                    </button>
                  );
                })}
              </div>
            )}

            {/* Leadership 5-6 Ally Token Removal Picker */}
            {leadershipSuccessUnitId && (
              <div className="p-2.5 rounded-xl bg-emerald-950/50 border border-emerald-400/60 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-emerald-200">
                    ¡Liderazgo exitoso (5-6)! Elegí un aliado con fichas para limpiarle 1 token:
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
                    .map((ally) => (
                      <button
                        key={ally.instanceId}
                        type="button"
                        onClick={() => handleLeadershipRemoveToken(ally)}
                        className="px-2.5 py-1.5 rounded-lg bg-emerald-500 text-slate-950 text-xs font-black"
                      >
                        -1 ficha a {ally.name} ({ally.points} pts · {ally.actionTokens}T)
                      </button>
                    ))}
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

        {/* Phase 3 Banner: Clearing Preview */}
        {currentPhase === 'clearing' && (
          <div className="p-3.5 rounded-xl bg-surface-950 border border-amber-500/40 flex flex-wrap items-center justify-between gap-3">
            <div className="text-xs text-slate-200 space-y-1">
              <p className="font-black uppercase text-amber-300">
                Fase de Clearing de {activePlayer.name}
              </p>
              <p className="text-slate-400">
                Se limpiarán las fichas de acción de las figuras que descansaron este turno:{' '}
                <strong className="text-emerald-300">
                  {activePlayer.units
                    .filter((u) => !u.isKO && !u.actedThisTurn && u.actionTokens > 0)
                    .map((u) => u.name)
                    .join(', ') || 'ninguna'}
                </strong>
              </p>
            </div>
            <button
              type="button"
              onClick={handleEndTurnAndClear}
              className="px-4 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-xs font-black"
            >
              Confirmar Clearing y Pasar Turno →
            </button>
          </div>
        )}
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
                          <div className="flex items-center justify-between gap-2">
                            <div className="min-w-0">
                              <p className="font-black text-sm text-white flex items-center gap-1.5 truncate">
                                {mu.isKO && <Skull className="w-4 h-4 text-rose-400 shrink-0" />}
                                <span className="truncate">{mu.name}</span>
                                {clickObj?.is_stop_click && (
                                  <span className="text-[9px] font-black px-1.5 py-0.5 rounded bg-red-600/30 border border-red-500 text-red-200">
                                    STOP
                                  </span>
                                )}
                              </p>
                              <p className="text-[11px] text-slate-400 font-mono flex items-center gap-2">
                                <span>
                                  {mu.points} pts ·{' '}
                                  {mu.isKO
                                    ? 'KO'
                                    : maxClicks > 0
                                    ? `Clic ${mu.currentClick}/${maxClicks}`
                                    : 'Cargando...'}
                                </span>
                                {mu.actedThisTurn && (
                                  <span className="text-[10px] font-sans font-bold text-amber-300">
                                    · Actuó
                                  </span>
                                )}
                              </p>
                            </div>

                            <div
                              className="flex items-center gap-1 shrink-0"
                              onClick={(e) => e.stopPropagation()}
                            >
                              <button
                                type="button"
                                disabled={maxClicks === 0}
                                onClick={() =>
                                  setUnitClick(mu, Math.max(1, mu.currentClick - 1), maxClicks)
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

                          {/* Equipped Items Badges on Roster Card */}
                          {!mu.isKO && (mu.equippedItems?.length ?? 0) > 0 && (
                            <div className="flex flex-wrap gap-1">
                              {mu.equippedItems!.map((eq) => (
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
                            </div>
                          )}

                          {/* Action Tokens Strip */}
                          <div
                            className="flex items-center justify-between pt-1.5 border-t border-surface-800"
                            onClick={(e) => e.stopPropagation()}
                          >
                            <span className="text-[10px] font-semibold text-slate-400">Fichas:</span>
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
                        <h3 className="font-black text-base text-white">
                          {pendingAttack.attackerName} → {pendingAttack.defenderName}
                        </h3>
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
                              <p className="text-[11px] text-slate-300 leading-snug line-clamp-2">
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
                              <p className="text-[10px] text-rose-200/90 leading-snug">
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
                            ? opponentPlayer.units.filter((u) => !u.isKO)
                            : activeAction.requiresTarget === 'ally'
                            ? activePlayer.units.filter((u) => !u.isKO)
                            : allUnitsFlat.filter((u) => !u.isKO)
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

                      {/* Blades/Claws/Fangs optional toggle on close attacks */}
                      {activeAction.attackKind === 'close' &&
                        activePowers.attack === 'blades_claws_fangs' && (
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
                          ? `Lanzar Ataque 2d6 (+1 ficha de acción)`
                          : `Ejecutar ${activeAction.label}`}
                      </button>
                    </div>
                  )}
                </div>
              )}

              {/* Unit Header + Perplex/Outwit Drawer Toggle */}
              <div className="flex flex-wrap items-center justify-between gap-2 px-1">
                <h2 className="font-black text-base sm:text-lg text-white flex items-center gap-2">
                  Dial: {activeUnitCatalog.name}
                  <span
                    className={`text-[10px] font-bold px-2 py-0.5 rounded-full border ${
                      selectedOwner === 'p1'
                        ? 'bg-sky-500/15 border-sky-500/40 text-sky-300'
                        : 'bg-rose-500/15 border-rose-500/40 text-rose-300'
                    }`}
                  >
                    {selectedOwner === 'p1' ? p1.name : p2.name}
                  </span>
                </h2>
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
                        🎒 Objetos ({validSelectedUnit.equippedItems?.length ?? 0})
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
                          <strong className="text-amber-300">Regla 2026:</strong> cualquier figura elegible puede equipar objetos del mapa. Sus bonificadores se suman automáticamente al dial y combate. Al desequipar o caer KO, el objeto queda en el mapa.
                        </p>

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
                                    <p className="text-[11px] text-slate-300">{eq.effect}</p>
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
                                handleEquipItem(validSelectedUnit, {
                                  name: customEquipName.trim(),
                                  effect: customEquipEffect.trim() || 'Objeto equipado del mapa',
                                  modifiers:
                                    customEquipSlot === 'none'
                                      ? {}
                                      : { [customEquipSlot]: customEquipDelta },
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
                      <p className="text-xs text-slate-200 leading-relaxed">
                        {langMode === 'en' ? trait.description_en : trait.description_es ?? trait.description_en}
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
                      <p className="text-xs text-slate-200 leading-relaxed">
                        {langMode === 'en' ? sp.description_en : sp.description_es ?? sp.description_en}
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
                  className="p-2.5 rounded-xl bg-surface-950 border border-surface-800 flex items-center justify-between gap-2"
                >
                  <div className="min-w-0">
                    <p className="font-bold text-xs text-white truncate">
                      {u.is_custom ? '[EMU] ' : ''}
                      {u.name}
                    </p>
                    <p className="text-[10px] text-slate-400 font-mono">{u.unit_code}</p>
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
                            className="flex items-center justify-between text-[11px]"
                          >
                            <span className={u.isKO ? 'text-rose-400 line-through' : 'text-slate-200'}>
                              {u.name}
                            </span>
                            <span className="font-mono text-slate-400">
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
