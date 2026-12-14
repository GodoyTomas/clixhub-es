'use client';

import React, { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import {
  BookOpen,
  Clock,
  Pause,
  Play,
  Plus,
  Minus,
  RotateCcw,
  SkipForward,
  Skull,
  Swords,
  Trophy,
  X,
} from 'lucide-react';
import { PAC_POWERS, POWER_COLOR_STYLES } from '@/data/pac-powers';
import { useApp } from '@/context/AppContext';
import { Unit } from '@/types/heroclix';
import { InteractiveDial } from './InteractiveDial';

interface MatchCompanionProps {
  units: Unit[];
}

function formatTimer(seconds: number): string {
  const s = Math.max(0, seconds);
  const mins = Math.floor(s / 60);
  const secs = s % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export function MatchCompanion({ units }: MatchCompanionProps) {
  const {
    teams,
    matchSession,
    startMatchFromTeam,
    updateMatchSession,
    clearMatchSession,
    showToast,
  } = useApp();

  const [timerRunning, setTimerRunning] = useState(false);
  const [selectedUnitId, setSelectedUnitId] = useState<string | null>(null);
  const [pacModalOpen, setPacModalOpen] = useState(false);
  const [pacSearch, setPacSearch] = useState('');
  const [detailedUnits, setDetailedUnits] = useState<Record<string, Unit>>({});

  const unitMap = useMemo(() => {
    const map = new Map(units.map((u) => [u.id, u]));
    for (const [id, detail] of Object.entries(detailedUnits)) {
      map.set(id, detail);
    }
    return map;
  }, [units, detailedUnits]);

  // Fetch full real click-by-click dials for every unit in the active match
  useEffect(() => {
    if (!matchSession) return;
    const idsToFetch = Array.from(new Set(matchSession.units.map((u) => u.unitId))).filter(
      (id) => !detailedUnits[id]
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
        if (item) updates[item[0]] = item[1];
      }
      if (Object.keys(updates).length > 0) {
        setDetailedUnits((prev) => ({ ...prev, ...updates }));
      }
    });

    return () => {
      cancelled = true;
    };
  }, [matchSession, detailedUnits]);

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
            Elegí uno de tus equipos guardados para controlar los diales clic a clic, fichas de
            acción, turnos, puntos de victoria y el reloj de torneo desde tu celular o PC.
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          {teams.map((team) => {
            const pts = team.members.reduce((s, m) => s + m.selectedPoints, 0);
            return (
              <div
                key={team.id}
                className="p-4 rounded-2xl bg-surface-900 border border-surface-700/80 flex flex-col justify-between gap-3"
              >
                <div>
                  <h2 className="font-black text-lg text-white">{team.name}</h2>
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

  const myLostPoints = matchSession.units
    .filter((u) => u.isKO)
    .reduce((sum, u) => sum + u.points, 0);

  const handleNextTurn = () => {
    updateMatchSession((prev) => ({
      ...prev,
      turnNumber: prev.turnNumber + 1,
      units: prev.units.map((u) => ({
        ...u,
        // Smart helper: clear 2-token units automatically on turn advance
        actionTokens: u.actionTokens === 2 ? 0 : u.actionTokens,
      })),
    }));
    showToast(`Turno ${matchSession.turnNumber + 1} · Fichas dobles limpiadas`);
  };

  const setTokens = (instanceId: string, tokens: 0 | 1 | 2) => {
    updateMatchSession((prev) => ({
      ...prev,
      units: prev.units.map((u) =>
        u.instanceId === instanceId ? { ...u, actionTokens: tokens } : u
      ),
    }));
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

  const activeInstanceId = selectedUnitId ?? matchSession.units[0]?.instanceId ?? null;
  const activeMatchUnit = matchSession.units.find((u) => u.instanceId === activeInstanceId) ?? null;
  const activeUnitCatalog = activeMatchUnit ? unitMap.get(activeMatchUnit.unitId) ?? null : null;

  return (
    <div className="space-y-5">
      {/* Top Match HUD: Timer, Turn, Victory Points */}
      <section className="rounded-2xl bg-surface-900 border border-surface-700/80 p-4 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <span className="text-[11px] font-bold uppercase tracking-wider text-emerald-400">
              Partida Activa
            </span>
            <h1 className="text-xl font-black text-white">{matchSession.teamName}</h1>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setPacModalOpen(true)}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-sky-500/15 hover:bg-sky-500/25 border border-sky-500/40 text-sky-300 text-xs font-bold"
            >
              <BookOpen className="w-4 h-4" /> PAC Rápida
            </button>
            <button
              type="button"
              onClick={() => {
                setTimerRunning(false);
                clearMatchSession();
              }}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-surface-800 hover:bg-rose-950 border border-surface-700 text-slate-300 hover:text-rose-300 text-xs font-bold"
            >
              <RotateCcw className="w-3.5 h-3.5" /> Cambiar Equipo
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
                  matchSession.timerSecondsRemaining < 300 ? 'text-rose-400' : 'text-white'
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

          {/* Turn Control */}
          <div className="p-3.5 rounded-xl bg-surface-950 border border-surface-800 flex items-center justify-between gap-3">
            <div>
              <span className="text-[10px] font-bold uppercase text-slate-400">Turno Actual</span>
              <p className="text-2xl font-mono font-black text-sky-300">
                #{matchSession.turnNumber}
              </p>
            </div>
            <button
              type="button"
              onClick={handleNextTurn}
              className="px-3.5 py-2.5 rounded-xl bg-sky-500 hover:bg-sky-400 text-slate-950 font-black text-xs flex items-center gap-1.5 transition"
            >
              <SkipForward className="w-4 h-4" /> Siguiente Turno
            </button>
          </div>

          {/* Victory Points */}
          <div className="p-3.5 rounded-xl bg-surface-950 border border-surface-800 flex items-center justify-between gap-2">
            <div>
              <span className="text-[10px] font-bold uppercase text-amber-400 flex items-center gap-1">
                <Trophy className="w-3 h-3" /> Puntos de Victoria
              </span>
              <div className="flex items-center gap-3 mt-1">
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
                  <span className="font-mono font-black text-lg text-emerald-300 px-1">
                    {matchSession.myVictoryPoints}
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
                  Rival (KO tuyos): {myLostPoints}
                </span>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Match Workspace: Roster Sidebar + Live Selected Dial */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Team Units Status Cards */}
        <section className="lg:col-span-5 space-y-2.5">
          <h2 className="text-xs font-black uppercase tracking-wider text-slate-400 px-1">
            Tus Figuras en Mesa (tocá una para girar su dial)
          </h2>
          {matchSession.units.map((mu) => {
            const cat = unitMap.get(mu.unitId);
            const maxClicks = cat?.dial.length ?? 6;
            const selected = activeInstanceId === mu.instanceId;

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
                  <div>
                    <p className="font-black text-base text-white flex items-center gap-1.5">
                      {mu.isKO && <Skull className="w-4 h-4 text-rose-400" />}
                      {mu.name}
                    </p>
                    <p className="text-xs text-slate-400 font-mono">
                      {mu.points} pts ·{' '}
                      {mu.isKO ? 'KO' : `Clic ${mu.currentClick}/${maxClicks}`}
                    </p>
                  </div>

                  {/* Quick +1 Damage / Heal */}
                  <div className="flex items-center gap-1" onClick={(e) => e.stopPropagation()}>
                    <button
                      type="button"
                      onClick={() =>
                        setUnitClick(mu.instanceId, Math.max(1, mu.currentClick - 1), maxClicks)
                      }
                      className="px-2 py-1 rounded-lg bg-emerald-600/20 border border-emerald-500/40 text-emerald-300 text-xs font-bold"
                    >
                      -1
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        setUnitClick(
                          mu.instanceId,
                          Math.min(maxClicks + 1, mu.currentClick + 1),
                          maxClicks
                        )
                      }
                      className="px-2 py-1 rounded-lg bg-rose-600/20 border border-rose-500/40 text-rose-300 text-xs font-bold"
                    >
                      +1 daño
                    </button>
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
                        {t === 0 ? '0 (Libre)' : t === 1 ? '1 Token' : '2 (Descansa)'}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            );
          })}
        </section>

        {/* Live Selected Unit Interactive Dial */}
        <section className="lg:col-span-7 space-y-3">
          {activeMatchUnit && activeUnitCatalog ? (
            <>
              <div className="flex items-center justify-between px-1">
                <h2 className="font-black text-lg text-white">
                  Dial en Vivo: {activeUnitCatalog.name}
                </h2>
                <Link
                  href={`/units/${activeUnitCatalog.id}`}
                  className="text-xs font-bold text-sky-400 hover:underline"
                >
                  Ver ficha y Traits completos →
                </Link>
              </div>
              <InteractiveDial
                unit={activeUnitCatalog}
                initialClick={activeMatchUnit.startingClick}
                controlledClick={activeMatchUnit.currentClick}
                onClickChange={(nextClick) =>
                  setUnitClick(
                    activeMatchUnit.instanceId,
                    nextClick,
                    activeUnitCatalog.dial.length
                  )
                }
              />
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
                        {p.slot}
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
