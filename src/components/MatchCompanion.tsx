'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import {
  Ban,
  BookOpen,
  Clock,
  Dices,
  Minus,
  Pause,
  Play,
  Plus,
  RotateCcw,
  Shield,
  SkipForward,
  Skull,
  Sliders,
  Sparkles,
  Star,
  Sun,
  Swords,
  Trash2,
  Trophy,
  Volume2,
  VolumeX,
  WifiOff,
  X,
  Zap,
} from 'lucide-react';
import { PAC_POWERS, POWER_COLOR_STYLES, SLOT_LABELS_ES } from '@/data/pac-powers';
import { useApp } from '@/context/AppContext';
import { MatchStatModifiers, PowerSlot, Unit } from '@/types/heroclix';
import { InteractiveDial } from './InteractiveDial';
import { DiceRoller } from './DiceRoller';

interface MatchCompanionProps {
  units: Unit[];
}

const SLOTS: PowerSlot[] = ['speed', 'attack', 'defense', 'damage'];
const EMPTY_MODIFIERS: MatchStatModifiers = { speed: 0, attack: 0, defense: 0, damage: 0 };

function formatTimer(seconds: number): string {
  const s = Math.max(0, seconds);
  const mins = Math.floor(s / 60);
  const secs = s % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

function playAlertBeep(urgent = false) {
  try {
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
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
    osc.stop(ctx.currentTime + (urgent ? 0.65 : 0.4));
    if ('vibrate' in navigator) {
      navigator.vibrate(urgent ? [250, 100, 250, 100, 350] : [180, 80, 180]);
    }
  } catch {
    // ignore audio restrictions
  }
}

export function MatchCompanion({ units }: MatchCompanionProps) {
  const {
    langMode,
    teams,
    matchSession,
    startMatchFromTeam,
    updateMatchSession,
    clearMatchSession,
    offlineUnitCache,
    cacheUnitOffline,
    showToast,
  } = useApp();

  const [timerRunning, setTimerRunning] = useState(false);
  const [soundEnabled, setSoundEnabled] = useState(true);
  const [wakeLockActive, setWakeLockActive] = useState(false);
  const wakeLockRef = useRef<{ release: () => Promise<void> } | null>(null);
  const warnedFiveMinRef = useRef(false);
  const warnedZeroRef = useRef(false);

  const [selectedUnitId, setSelectedUnitId] = useState<string | null>(null);
  const [pacModalOpen, setPacModalOpen] = useState(false);
  const [pacSearch, setPacSearch] = useState('');
  const [showDice, setShowDice] = useState(true);
  const [showModifiers, setShowModifiers] = useState(false);
  const [oppName, setOppName] = useState('');
  const [oppPoints, setOppPoints] = useState('75');
  const [detailedUnits, setDetailedUnits] = useState<Record<string, Unit>>({});

  const unitMap = useMemo(() => {
    const map = new Map(units.map((u) => [u.id, u]));
    for (const [id, cached] of Object.entries(offlineUnitCache)) {
      map.set(id, cached);
    }
    for (const [id, detail] of Object.entries(detailedUnits)) {
      map.set(id, detail);
    }
    return map;
  }, [units, offlineUnitCache, detailedUnits]);

  // Fetch full real click-by-click dials for every unit in the active match (using offline cache first!)
  const matchUnitIdsKey = matchSession
    ? Array.from(new Set(matchSession.units.map((u) => u.unitId))).sort().join(',')
    : '';

  useEffect(() => {
    if (!matchUnitIdsKey) return;
    const ids = matchUnitIdsKey.split(',').filter(Boolean);
    const idsToFetch = ids.filter(
      (id) => !detailedUnits[id]?.dial?.length && !offlineUnitCache[id]?.dial?.length
    );
    if (idsToFetch.length === 0) return;

    let cancelled = false;
    Promise.all(
      idsToFetch.map((id) =>
        fetch(`/api/units/${encodeURIComponent(id)}`)
          .then((r) => (r.ok ? r.json() : null))
          .then((d) => (d?.unit ? ([id, d.unit as Unit] as const) : null))
          .catch(() => null)
      )
    ).then((results) => {
      if (cancelled) return;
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
    };
  }, [matchUnitIdsKey, detailedUnits, offlineUnitCache, cacheUnitOffline]);

  const hasActiveSession = Boolean(matchSession);

  useEffect(() => {
    if (!timerRunning || !hasActiveSession) return;
    const id = setInterval(() => {
      updateMatchSession((prev) => ({
        ...prev,
        timerSecondsRemaining: Math.max(0, prev.timerSecondsRemaining - 1),
      }));
    }, 1000);
    return () => clearInterval(id);
  }, [timerRunning, hasActiveSession, updateMatchSession]);

  // Timer audio/vibration alerts at 5:00 and 0:00
  useEffect(() => {
    if (!matchSession || !timerRunning) return;
    const rem = matchSession.timerSecondsRemaining;
    if (rem <= 300 && rem > 0 && !warnedFiveMinRef.current) {
      warnedFiveMinRef.current = true;
      if (soundEnabled) playAlertBeep(false);
      showToast('⏱️ ¡Quedan 5 minutos de ronda!');
    }
    if (rem === 0 && !warnedZeroRef.current) {
      warnedZeroRef.current = true;
      setTimerRunning(false);
      if (soundEnabled) playAlertBeep(true);
      showToast('🔔 ¡Tiempo de ronda finalizado (00:00)!');
    }
  }, [matchSession, timerRunning, soundEnabled, showToast]);

  // Wake Lock API ("Modo Mesa: pantalla siempre encendida")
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
      showToast('☀️ Modo Mesa activo: la pantalla no se apagará');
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

  if (!matchSession) {
    return (
      <div className="max-w-3xl mx-auto space-y-5">
        <div className="rounded-2xl bg-surface-900 border border-surface-700/80 p-6 text-center space-y-3">
          <Swords className="w-12 h-12 text-sky-400 mx-auto" />
          <h1 className="text-2xl font-black text-white">Asistente de Partida en Vivo</h1>
          <p className="text-sm text-slate-400 max-w-lg mx-auto">
            Elegí uno de tus equipos guardados para controlar diales con freno automático en STOP,
            dados HeroClix, Perplex/Outwit, fichas de acción con Clearing real y reloj de torneo.
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          {teams.map((team) => {
            const pts = team.members.reduce((s, m) => s + m.selectedPoints, 0);
            const allOffline =
              team.members.length > 0 &&
              team.members.every((m) => Boolean(offlineUnitCache[m.unitId]?.dial?.length));
            return (
              <div
                key={team.id}
                className="p-4 rounded-2xl bg-surface-900 border border-surface-700/80 flex flex-col justify-between gap-3"
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <h2 className="font-black text-lg text-white">{team.name}</h2>
                    {allOffline && (
                      <span className="inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-500/15 border border-emerald-500/40 text-emerald-300">
                        <WifiOff className="w-3 h-3" /> Offline OK
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-slate-400">
                    {pts}/{team.pointLimit} pts · {team.format} · {team.members.length} figuras
                  </p>
                  <div className="mt-2 flex flex-wrap gap-1">
                    {team.members.map((m) => (
                      <span
                        key={m.instanceId}
                        className="text-[11px] px-2 py-0.5 rounded bg-surface-800 text-slate-300"
                      >
                        {m.name} ({m.selectedPoints})
                      </span>
                    ))}
                  </div>
                </div>
                <button
                  type="button"
                  disabled={team.members.length === 0}
                  onClick={() => startMatchFromTeam(team)}
                  className="w-full py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 disabled:opacity-40 text-slate-950 font-black text-xs flex items-center justify-center gap-1.5"
                >
                  <Play className="w-4 h-4 fill-current" /> Iniciar Partida
                </button>
              </div>
            );
          })}
        </div>

        <div className="text-center">
          <Link
            href="/teams"
            className="text-sm font-bold text-sky-400 hover:text-sky-300 underline"
          >
            Ir al Armador de Equipos para crear uno nuevo
          </Link>
        </div>
      </div>
    );
  }

  // Detect active Leadership on any living unit's current click (+1 action total)
  const hasLeadershipActive = matchSession.units.some((mu) => {
    if (mu.isKO) return false;
    const cat = unitMap.get(mu.unitId);
    const click = cat?.dial.find((d) => d.click === mu.currentClick);
    const outwitted = mu.outwittedSlots?.includes('damage');
    return !outwitted && click?.damage.power_id === 'leadership';
  });

  const baseActions = Math.max(1, Math.floor((matchSession.pointLimit ?? 300) / 100));
  const actionLimit = baseActions + (hasLeadershipActive ? 1 : 0);
  const actionsUsed = matchSession.actionsUsedThisTurn ?? 0;

  const myLostPoints = matchSession.units
    .filter((u) => u.isKO)
    .reduce((sum, u) => sum + u.points, 0);

  const oppEntries = matchSession.opponentEntries ?? [];
  const oppKoPoints = oppEntries.filter((o) => o.isKO).reduce((sum, o) => sum + o.points, 0);
  const totalMyVictoryPoints = matchSession.myVictoryPoints + oppKoPoints;

  // Real HeroClix Clearing Phase: clear tokens ONLY from units that were NOT given a token this turn
  const handleNextTurn = () => {
    let clearedCount = 0;
    updateMatchSession((prev) => ({
      ...prev,
      turnNumber: prev.turnNumber + 1,
      actionsUsedThisTurn: 0,
      units: prev.units.map((u) => {
        const shouldClear = !u.actedThisTurn && u.actionTokens > 0;
        if (shouldClear) clearedCount += 1;
        return {
          ...u,
          actionTokens: shouldClear ? 0 : u.actionTokens,
          actedThisTurn: false,
        };
      }),
    }));
    showToast(
      `Turno ${matchSession.turnNumber + 1} · Clearing aplicado (${clearedCount} figura${
        clearedCount === 1 ? '' : 's'
      } limpiada${clearedCount === 1 ? '' : 's'})`
    );
  };

  const setTokens = (instanceId: string, tokens: 0 | 1 | 2) => {
    updateMatchSession((prev) => {
      const target = prev.units.find((u) => u.instanceId === instanceId);
      const increased = target ? tokens > target.actionTokens : false;
      return {
        ...prev,
        actionsUsedThisTurn: increased
          ? (prev.actionsUsedThisTurn ?? 0) + 1
          : prev.actionsUsedThisTurn ?? 0,
        units: prev.units.map((u) =>
          u.instanceId === instanceId
            ? {
                ...u,
                actionTokens: tokens,
                actedThisTurn: tokens === 0 ? false : increased ? true : u.actedThisTurn,
              }
            : u
        ),
      };
    });
  };

  const setUnitClick = (instanceId: string, nextClick: number, maxClicks: number) => {
    const isKO = nextClick > maxClicks;
    updateMatchSession((prev) => ({
      ...prev,
      units: prev.units.map((u) =>
        u.instanceId === instanceId ? { ...u, currentClick: nextClick, isKO } : u
      ),
    }));
  };

  const applyDamageWithStop = (instanceId: string, unitId: string, amount: number) => {
    const mu = matchSession.units.find((u) => u.instanceId === instanceId);
    const cat = unitMap.get(unitId);
    if (!mu || mu.isKO) return;
    const maxClicks = cat?.dial.length || 6;

    let next = mu.currentClick;
    let hitStop: number | null = null;
    for (let step = 0; step < amount; step++) {
      next += 1;
      if (next > maxClicks) {
        next = maxClicks + 1;
        break;
      }
      const revealed = cat?.dial.find((d) => d.click === next);
      if (revealed?.is_stop_click) {
        hitStop = next;
        break;
      }
    }

    setUnitClick(instanceId, next, maxClicks);
    if (hitStop !== null) {
      showToast(`🛑 ¡STOP click en ${mu.name} (clic ${hitStop})! Giro detenido.`);
    }
  };

  const updateModifier = (instanceId: string, slot: PowerSlot, delta: number) => {
    updateMatchSession((prev) => ({
      ...prev,
      units: prev.units.map((u) => {
        if (u.instanceId !== instanceId) return u;
        const current = u.modifiers ?? { ...EMPTY_MODIFIERS };
        const nextVal = Math.max(-3, Math.min(3, (current[slot] ?? 0) + delta));
        return { ...u, modifiers: { ...current, [slot]: nextVal } };
      }),
    }));
  };

  const toggleOutwitSlot = (instanceId: string, slot: PowerSlot) => {
    updateMatchSession((prev) => ({
      ...prev,
      units: prev.units.map((u) => {
        if (u.instanceId !== instanceId) return u;
        const list = u.outwittedSlots ?? [];
        const next = list.includes(slot) ? list.filter((s) => s !== slot) : [...list, slot];
        return { ...u, outwittedSlots: next };
      }),
    }));
  };

  const toggleHindering = (instanceId: string) => {
    updateMatchSession((prev) => ({
      ...prev,
      units: prev.units.map((u) =>
        u.instanceId === instanceId ? { ...u, inHindering: !u.inHindering } : u
      ),
    }));
  };

  const clearUnitEffects = (instanceId: string) => {
    updateMatchSession((prev) => ({
      ...prev,
      units: prev.units.map((u) =>
        u.instanceId === instanceId
          ? {
              ...u,
              modifiers: { ...EMPTY_MODIFIERS },
              outwittedSlots: [],
              inHindering: false,
            }
          : u
      ),
    }));
    showToast('Buffs y Outwit limpiados');
  };

  const addOpponentEntry = (e: React.FormEvent) => {
    e.preventDefault();
    const pts = Math.max(5, Number(oppPoints) || 50);
    const entry = {
      id: `opp-${Date.now()}`,
      name: oppName.trim() || `Figura rival (${pts})`,
      points: pts,
      isKO: false,
    };
    updateMatchSession((prev) => ({
      ...prev,
      opponentEntries: [...(prev.opponentEntries ?? []), entry],
    }));
    setOppName('');
  };

  const toggleOpponentKO = (entryId: string) => {
    updateMatchSession((prev) => ({
      ...prev,
      opponentEntries: (prev.opponentEntries ?? []).map((o) =>
        o.id === entryId ? { ...o, isKO: !o.isKO } : o
      ),
    }));
  };

  const removeOpponentEntry = (entryId: string) => {
    updateMatchSession((prev) => ({
      ...prev,
      opponentEntries: (prev.opponentEntries ?? []).filter((o) => o.id !== entryId),
    }));
  };

  const activeInstanceId = selectedUnitId ?? matchSession.units[0]?.instanceId ?? null;
  const activeMatchUnit = matchSession.units.find((u) => u.instanceId === activeInstanceId) ?? null;
  const activeUnitCatalog = activeMatchUnit ? unitMap.get(activeMatchUnit.unitId) ?? null : null;
  const activeClickData =
    activeUnitCatalog && activeMatchUnit
      ? activeUnitCatalog.dial.find((d) => d.click === activeMatchUnit.currentClick) ?? null
      : null;

  const activeAtkVal =
    activeClickData && typeof activeClickData.attack.value === 'number'
      ? Math.max(0, activeClickData.attack.value + (activeMatchUnit?.modifiers?.attack ?? 0))
      : null;
  const activeDmgVal =
    activeClickData && typeof activeClickData.damage.value === 'number'
      ? Math.max(0, activeClickData.damage.value + (activeMatchUnit?.modifiers?.damage ?? 0))
      : null;
  const activeHasPlasticity =
    activeClickData?.speed.power_id === 'plasticity' &&
    !activeMatchUnit?.outwittedSlots?.includes('speed');
  const activeAutoBreakAway =
    !activeMatchUnit?.outwittedSlots?.includes('speed') &&
    (activeClickData?.speed.power_id === 'leap_climb' ||
      activeClickData?.speed.power_id === 'phasing_teleport' ||
      activeClickData?.speed.power_id === 'hypersonic_speed');

  const activeModsCount = activeMatchUnit
    ? Object.values(activeMatchUnit.modifiers ?? EMPTY_MODIFIERS).filter((v) => v !== 0).length +
      (activeMatchUnit.outwittedSlots?.length ?? 0) +
      (activeMatchUnit.inHindering ? 1 : 0)
    : 0;

  return (
    <div className="space-y-5">
      {/* Top Match HUD */}
      <section className="rounded-2xl bg-surface-900 border border-surface-700/80 p-4 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <span className="text-[11px] font-bold uppercase tracking-wider text-emerald-400">
              Partida Activa · Modo Mesa
            </span>
            <h1 className="text-xl font-black text-white">{matchSession.teamName}</h1>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={toggleWakeLock}
              className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border text-xs font-bold transition ${
                wakeLockActive
                  ? 'bg-amber-500/20 border-amber-400 text-amber-200'
                  : 'bg-surface-800 border-surface-700 text-slate-300 hover:text-white'
              }`}
              title="Evitar que la pantalla del celular se apague"
            >
              <Sun className="w-3.5 h-3.5" />
              {wakeLockActive ? 'Pantalla Fija ON' : 'Pantalla Fija'}
            </button>
            <button
              type="button"
              onClick={() => setSoundEnabled((s) => !s)}
              className="p-2 rounded-xl bg-surface-800 border border-surface-700 text-slate-300 hover:text-white"
              title={soundEnabled ? 'Silenciar alertas de reloj' : 'Activar sonido del reloj'}
            >
              {soundEnabled ? <Volume2 className="w-4 h-4 text-sky-400" /> : <VolumeX className="w-4 h-4" />}
            </button>
            <button
              type="button"
              onClick={() => setShowDice((v) => !v)}
              className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border text-xs font-bold transition ${
                showDice
                  ? 'bg-indigo-500/20 border-indigo-400 text-indigo-200'
                  : 'bg-surface-800 border-surface-700 text-slate-300'
              }`}
            >
              <Dices className="w-4 h-4" /> Dados
            </button>
            <button
              type="button"
              onClick={() => setPacModalOpen(true)}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-sky-500/15 hover:bg-sky-500/25 border border-sky-500/40 text-sky-300 text-xs font-bold"
            >
              <BookOpen className="w-4 h-4" /> PAC
            </button>
            <button
              type="button"
              onClick={() => {
                setTimerRunning(false);
                clearMatchSession();
              }}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-surface-800 hover:bg-rose-950 border border-surface-700 text-slate-300 hover:text-rose-300 text-xs font-bold"
            >
              <RotateCcw className="w-3.5 h-3.5" /> Cambiar
            </button>
          </div>
        </div>

        {/* 3 HUD Tiles */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          {/* Timer */}
          <div className="p-3.5 rounded-xl bg-surface-950 border border-surface-800 flex items-center justify-between gap-3">
            <div>
              <span className="text-[10px] font-bold uppercase text-slate-400 flex items-center gap-1">
                <Clock className="w-3 h-3" /> Reloj de Ronda
              </span>
              <p
                className={`text-2xl font-mono font-black ${
                  matchSession.timerSecondsRemaining < 300 ? 'text-rose-400 animate-pulse' : 'text-white'
                }`}
              >
                {formatTimer(matchSession.timerSecondsRemaining)}
              </p>
            </div>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => setTimerRunning((r) => !r)}
                className={`p-2.5 rounded-xl font-bold transition ${
                  timerRunning
                    ? 'bg-amber-500 text-slate-950'
                    : 'bg-emerald-500 text-slate-950'
                }`}
                title={timerRunning ? 'Pausar reloj' : 'Iniciar reloj'}
              >
                {timerRunning ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4" />}
              </button>
              <button
                type="button"
                onClick={() => {
                  setTimerRunning(false);
                  warnedFiveMinRef.current = false;
                  warnedZeroRef.current = false;
                  updateMatchSession((prev) => ({
                    ...prev,
                    timerSecondsRemaining: prev.timerDurationSeconds,
                  }));
                }}
                className="p-2.5 rounded-xl bg-surface-800 text-slate-300 hover:text-white"
                title="Reiniciar reloj a 50:00"
              >
                <RotateCcw className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* Turn & Actions Control */}
          <div className="p-3.5 rounded-xl bg-surface-950 border border-surface-800 flex items-center justify-between gap-3">
            <div>
              <span className="text-[10px] font-bold uppercase text-slate-400">
                Turno #{matchSession.turnNumber} · Acciones
              </span>
              <div className="flex items-center gap-1.5 mt-0.5">
                <button
                  type="button"
                  onClick={() =>
                    updateMatchSession((p) => ({
                      ...p,
                      actionsUsedThisTurn: Math.max(0, (p.actionsUsedThisTurn ?? 0) - 1),
                    }))
                  }
                  className="p-1 rounded bg-surface-800 text-slate-300"
                >
                  <Minus className="w-3 h-3" />
                </button>
                <span
                  className={`text-xl font-mono font-black ${
                    actionsUsed > actionLimit ? 'text-rose-400' : 'text-sky-300'
                  }`}
                >
                  {actionsUsed}/{actionLimit}
                </span>
                <button
                  type="button"
                  onClick={() =>
                    updateMatchSession((p) => ({
                      ...p,
                      actionsUsedThisTurn: (p.actionsUsedThisTurn ?? 0) + 1,
                    }))
                  }
                  className="p-1 rounded bg-surface-800 text-slate-300"
                >
                  <Plus className="w-3 h-3" />
                </button>
                {hasLeadershipActive && (
                  <span
                    className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-emerald-500/20 text-emerald-300 border border-emerald-500/40"
                    title="Liderazgo activo en mesa (+1 acción)"
                  >
                    +1 Lead
                  </span>
                )}
              </div>
            </div>
            <button
              type="button"
              onClick={handleNextTurn}
              className="px-3 py-2.5 rounded-xl bg-sky-500 hover:bg-sky-400 text-slate-950 font-black text-xs flex items-center gap-1.5 transition shrink-0"
              title="Avanza de turno y aplica Clearing real a figuras que descansaron"
            >
              <SkipForward className="w-4 h-4" /> Sig. Turno
            </button>
          </div>

          {/* Victory Points */}
          <div className="p-3.5 rounded-xl bg-surface-950 border border-surface-800 flex items-center justify-between gap-2">
            <div>
              <span className="text-[10px] font-bold uppercase text-amber-400 flex items-center gap-1">
                <Trophy className="w-3 h-3" /> Puntos de Victoria
              </span>
              <div className="flex items-center gap-2.5 mt-1">
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() =>
                      updateMatchSession((p) => ({
                        ...p,
                        myVictoryPoints: Math.max(0, p.myVictoryPoints - 25),
                      }))
                    }
                    className="p-1 rounded bg-surface-800 text-slate-300"
                  >
                    <Minus className="w-3 h-3" />
                  </button>
                  <span className="font-mono font-black text-xl text-emerald-300 px-1">
                    {totalMyVictoryPoints}
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      updateMatchSession((p) => ({
                        ...p,
                        myVictoryPoints: p.myVictoryPoints + 25,
                      }))
                    }
                    className="p-1 rounded bg-surface-800 text-slate-300"
                  >
                    <Plus className="w-3 h-3" />
                  </button>
                </div>
                <span className="text-xs text-slate-500">vs</span>
                <span className="text-xs text-rose-300 font-mono font-bold">
                  Rival: {myLostPoints}
                </span>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Match Workspace */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Left Sidebar: Roster + Rival KO Tracker */}
        <section className="lg:col-span-5 space-y-4">
          <div className="space-y-2.5">
            <h2 className="text-xs font-black uppercase tracking-wider text-slate-400 px-1">
              Tus Figuras en Mesa (tocá una para girar su dial)
            </h2>
            {matchSession.units.map((mu) => {
              const cat = unitMap.get(mu.unitId);
              const maxClicks = cat?.dial.length || 6;
              const selected = activeInstanceId === mu.instanceId;
              const currentClickObj = cat?.dial.find((d) => d.click === mu.currentClick);
              const hasEffects =
                Object.values(mu.modifiers ?? EMPTY_MODIFIERS).some((v) => v !== 0) ||
                (mu.outwittedSlots?.length ?? 0) > 0 ||
                Boolean(mu.inHindering);

              return (
                <div
                  key={mu.instanceId}
                  onClick={() => setSelectedUnitId(mu.instanceId)}
                  className={`p-3.5 rounded-2xl border cursor-pointer transition space-y-2.5 ${
                    mu.isKO
                      ? 'bg-red-950/20 border-red-900/50 opacity-75'
                      : selected
                      ? 'bg-surface-900 border-sky-400 ring-2 ring-sky-500/30'
                      : 'bg-surface-900 border-surface-700/80 hover:border-slate-500'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <p className="font-black text-base text-white flex items-center gap-1.5 truncate">
                        {mu.isKO && <Skull className="w-4 h-4 text-rose-400 shrink-0" />}
                        <span className="truncate">{mu.name}</span>
                        {currentClickObj?.is_stop_click && (
                          <span className="text-[9px] font-black px-1.5 py-0.5 rounded bg-red-600/30 border border-red-500 text-red-200">
                            STOP
                          </span>
                        )}
                      </p>
                      <p className="text-xs text-slate-400 font-mono flex items-center gap-2">
                        <span>
                          {mu.points} pts · {mu.isKO ? 'KO' : `Clic ${mu.currentClick}/${maxClicks}`}
                        </span>
                        {mu.actedThisTurn && (
                          <span className="text-[10px] font-sans font-bold text-amber-300">
                            · Actuó este turno
                          </span>
                        )}
                        {hasEffects && (
                          <span className="text-[10px] font-sans font-bold text-sky-300">
                            · Buffs
                          </span>
                        )}
                      </p>
                    </div>

                    {/* Quick Heal & Multi-Damage with STOP protection */}
                    <div className="flex items-center gap-1 shrink-0" onClick={(e) => e.stopPropagation()}>
                      <button
                        type="button"
                        onClick={() =>
                          setUnitClick(mu.instanceId, Math.max(1, mu.currentClick - 1), maxClicks)
                        }
                        className="px-2 py-1 rounded-lg bg-emerald-600/20 border border-emerald-500/40 text-emerald-300 text-xs font-bold"
                        title="Curar 1 clic"
                      >
                        -1
                      </button>
                      {[1, 2, 3].map((dmg) => (
                        <button
                          key={dmg}
                          type="button"
                          onClick={() => applyDamageWithStop(mu.instanceId, mu.unitId, dmg)}
                          className="px-2 py-1 rounded-lg bg-rose-600/20 hover:bg-rose-600/35 border border-rose-500/40 text-rose-300 text-xs font-mono font-bold"
                          title={`+${dmg} daño (frena en STOP)`}
                        >
                          +{dmg}
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Action Tokens Selector */}
                  <div
                    className="flex items-center justify-between pt-2 border-t border-surface-800"
                    onClick={(e) => e.stopPropagation()}
                  >
                    <span className="text-[11px] font-semibold text-slate-400">
                      Fichas de Acción:
                    </span>
                    <div className="flex items-center gap-1.5">
                      {([0, 1, 2] as const).map((t) => (
                        <button
                          key={t}
                          type="button"
                          onClick={() => setTokens(mu.instanceId, t)}
                          className={`px-2.5 py-1 rounded-lg text-xs font-mono font-bold border transition ${
                            mu.actionTokens === t
                              ? t === 2
                                ? 'bg-amber-500 text-slate-950 border-amber-300'
                                : t === 1
                                ? 'bg-sky-500 text-slate-950 border-sky-300'
                                : 'bg-emerald-500/25 text-emerald-200 border-emerald-500/50'
                              : 'bg-surface-950 text-slate-400 border-surface-700'
                          }`}
                        >
                          {t === 0 ? '0 (Libre)' : t === 1 ? '1 Token' : '2 (Agotado)'}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Rival KO Tracker */}
          <div className="p-4 rounded-2xl bg-surface-900 border border-surface-700/80 space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-black uppercase tracking-wider text-amber-400 flex items-center gap-1.5">
                <Trophy className="w-3.5 h-3.5" /> Figuras del Rival (KO → tus PV)
              </h3>
              <span className="text-[11px] font-mono text-emerald-300 font-bold">
                +{oppKoPoints} PV
              </span>
            </div>
            <form onSubmit={addOpponentEntry} className="flex gap-1.5">
              <input
                type="text"
                value={oppName}
                onChange={(e) => setOppName(e.target.value)}
                placeholder="Nombre (ej. Spider-Man)"
                className="flex-1 bg-surface-950 border border-surface-700 rounded-lg px-2.5 py-1.5 text-xs text-white"
              />
              <input
                type="number"
                min={5}
                step={5}
                value={oppPoints}
                onChange={(e) => setOppPoints(e.target.value)}
                className="w-16 bg-surface-950 border border-surface-700 rounded-lg px-2 py-1.5 text-xs text-white font-mono"
              />
              <button
                type="submit"
                className="px-2.5 py-1.5 rounded-lg bg-sky-500 text-slate-950 text-xs font-black"
              >
                +
              </button>
            </form>
            {oppEntries.length > 0 && (
              <div className="space-y-1.5">
                {oppEntries.map((o) => (
                  <div
                    key={o.id}
                    className={`flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg border text-xs ${
                      o.isKO
                        ? 'bg-emerald-950/30 border-emerald-600/40 text-emerald-200'
                        : 'bg-surface-950 border-surface-800 text-slate-300'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => toggleOpponentKO(o.id)}
                      className="flex items-center gap-2 flex-1 text-left"
                    >
                      <Skull
                        className={`w-3.5 h-3.5 ${o.isKO ? 'text-emerald-400' : 'text-slate-500'}`}
                      />
                      <span className={o.isKO ? 'line-through font-bold' : 'font-semibold'}>
                        {o.name}
                      </span>
                      <span className="font-mono text-[11px] opacity-80">({o.points} pts)</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => removeOpponentEntry(o.id)}
                      className="text-slate-500 hover:text-rose-400"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </section>

        {/* Right Workspace: Live Dial + Modifiers + Dice + Traits/Specials */}
        <section className="lg:col-span-7 space-y-4">
          {activeMatchUnit && activeUnitCatalog ? (
            <>
              <div className="flex flex-wrap items-center justify-between gap-2 px-1">
                <h2 className="font-black text-lg text-white">
                  Dial en Vivo: {activeUnitCatalog.name}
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
                    href={`/units/${activeUnitCatalog.id}`}
                    className="text-xs font-bold text-sky-400 hover:underline"
                  >
                    Ficha completa →
                  </Link>
                </div>
              </div>

              <InteractiveDial
                unit={activeUnitCatalog}
                initialClick={activeMatchUnit.startingClick}
                controlledClick={activeMatchUnit.currentClick}
                modifiers={activeMatchUnit.modifiers}
                outwittedSlots={activeMatchUnit.outwittedSlots}
                inHindering={activeMatchUnit.inHindering}
                onStopTriggered={(stopClick) =>
                  showToast(`🛑 ¡STOP click en ${activeUnitCatalog.name} (clic ${stopClick})!`)
                }
                onClickChange={(nextClick) =>
                  setUnitClick(
                    activeMatchUnit.instanceId,
                    nextClick,
                    activeUnitCatalog.dial.length
                  )
                }
              />

              {/* Perplex / Outwit / Hindering Live Controls */}
              {showModifiers && (
                <div className="bg-surface-900 border border-amber-500/40 rounded-2xl p-4 space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="text-xs font-black uppercase tracking-wider text-amber-300 flex items-center gap-1.5">
                      <Sliders className="w-4 h-4" /> Modificadores Temporales (Perplex / Outwit)
                    </h3>
                    <button
                      type="button"
                      onClick={() => clearUnitEffects(activeMatchUnit.instanceId)}
                      className="text-[11px] font-bold text-rose-300 hover:underline"
                    >
                      Limpiar todos
                    </button>
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                    {SLOTS.map((slot) => {
                      const val = activeMatchUnit.modifiers?.[slot] ?? 0;
                      const outwitted = activeMatchUnit.outwittedSlots?.includes(slot) ?? false;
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
                              onClick={() => updateModifier(activeMatchUnit.instanceId, slot, -1)}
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
                              onClick={() => updateModifier(activeMatchUnit.instanceId, slot, 1)}
                              className="w-7 h-7 rounded-lg bg-surface-800 hover:bg-surface-700 text-emerald-300 font-black"
                            >
                              +1
                            </button>
                          </div>
                          <button
                            type="button"
                            onClick={() => toggleOutwitSlot(activeMatchUnit.instanceId, slot)}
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
                      En Terreno Difícil (Hindering: +1 Defensa a distancia)
                    </span>
                    <button
                      type="button"
                      onClick={() => toggleHindering(activeMatchUnit.instanceId)}
                      className={`px-3 py-1 rounded-lg text-xs font-bold border transition ${
                        activeMatchUnit.inHindering
                          ? 'bg-emerald-500 text-slate-950 border-emerald-300'
                          : 'bg-surface-950 border-surface-700 text-slate-300'
                      }`}
                    >
                      {activeMatchUnit.inHindering ? 'Activo' : 'Activar'}
                    </button>
                  </div>
                </div>
              )}

              {/* Integrated HeroClix Dice Roller */}
              {showDice && (
                <DiceRoller
                  unitName={activeUnitCatalog.name}
                  attackValue={activeAtkVal}
                  damageValue={activeDmgVal}
                  hasPlasticity={activeHasPlasticity}
                  hasAutoBreakAway={activeAutoBreakAway}
                />
              )}

              {/* Live Traits, Improved & Special Powers (no need to leave /play!) */}
              {(activeUnitCatalog.traits.length > 0 ||
                activeUnitCatalog.special_powers.length > 0 ||
                (activeUnitCatalog.improved_abilities?.length ?? 0) > 0) && (
                <div className="bg-surface-900 border border-surface-700/80 rounded-2xl p-4 space-y-3">
                  <h3 className="text-xs font-black uppercase tracking-wider text-amber-400 flex items-center gap-1.5">
                    <Star className="w-4 h-4" /> Habilidades en Vivo de {activeUnitCatalog.name}
                  </h3>

                  {activeUnitCatalog.improved_abilities &&
                    activeUnitCatalog.improved_abilities.length > 0 && (
                      <div className="space-y-1.5">
                        {activeUnitCatalog.improved_abilities.map((imp, i) => (
                          <div
                            key={i}
                            className="p-2.5 rounded-xl bg-surface-950 border border-surface-800 text-xs text-slate-200 flex items-start gap-2"
                          >
                            <Zap className="w-3.5 h-3.5 text-sky-400 shrink-0 mt-0.5" />
                            <span>
                              {langMode === 'en' ? imp.description_en : imp.description_es}
                            </span>
                          </div>
                        ))}
                      </div>
                    )}

                  {activeUnitCatalog.traits.map((trait) => (
                    <div
                      key={trait.id}
                      className="p-3 rounded-xl bg-surface-950 border border-surface-800 space-y-1"
                    >
                      <p className="text-xs font-black text-amber-300">
                        ★ {langMode === 'en' ? trait.name_en : trait.name_es ?? trait.name_en}
                      </p>
                      {(langMode === 'es' || langMode === 'dual') && (
                        <p className="text-xs text-slate-200 leading-relaxed">
                          {trait.description_es ?? trait.description_en}
                        </p>
                      )}
                      {(langMode === 'en' || langMode === 'dual') && (
                        <p className="text-[11px] text-slate-400 italic">EN: {trait.description_en}</p>
                      )}
                    </div>
                  ))}

                  {activeUnitCatalog.special_powers.map((sp) => (
                    <div
                      key={sp.id}
                      className="p-3 rounded-xl bg-surface-950 border border-sky-500/30 space-y-1"
                    >
                      <div className="flex items-center gap-2">
                        <Sparkles className="w-3.5 h-3.5 text-sky-400" />
                        <p className="text-xs font-black text-white">
                          {langMode === 'en' ? sp.name_en : sp.name_es ?? sp.name_en}
                        </p>
                        <span className="text-[10px] uppercase font-bold px-1.5 py-0.5 rounded bg-surface-800 text-slate-300">
                          {SLOT_LABELS_ES[sp.slot]}
                        </span>
                      </div>
                      {(langMode === 'es' || langMode === 'dual') && (
                        <p className="text-xs text-slate-200 leading-relaxed">
                          {sp.description_es ?? sp.description_en}
                        </p>
                      )}
                      {(langMode === 'en' || langMode === 'dual') && (
                        <p className="text-[11px] text-slate-400 italic">EN: {sp.description_en}</p>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </>
          ) : (
            <div className="p-8 rounded-2xl bg-surface-900 border border-surface-800 text-center text-slate-400">
              Seleccioná una figura de tu equipo para controlar su dial.
            </div>
          )}
        </section>
      </div>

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
