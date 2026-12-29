'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import {
  CheckCircle2,
  Coins,
  Cpu,
  Dices,
  Loader2,
  Play,
  Plus,
  Search,
  Swords,
  Trash2,
  Users,
} from 'lucide-react';
import { useApp } from '@/context/AppContext';
import { clientFetchFeaturedUnits, clientSearchGlobalUnits } from '@/lib/catalog-client';
import {
  calculateThemeTeam,
  flipCoin,
  POINT_LIMIT_OPTIONS,
  rollMultiDice,
} from '@/lib/match-rules';
import { TeamEquipment, TeamMember, Unit } from '@/types/heroclix';
import { FigureThumbnail } from './FigureThumbnail';

interface MatchSetupMenuProps {
  seedUnits: Unit[];
}

function unitToMember(unit: Unit, pointIdx = 0): TeamMember {
  const safeIdx = Math.min(Math.max(0, pointIdx), Math.max(0, unit.point_values.length - 1));
  return {
    instanceId: `setup-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    unitId: unit.id,
    unitCode: unit.unit_code,
    name: unit.name,
    expansionCode: unit.expansion_code,
    imageUrl: unit.image_url,
    selectedPoints: unit.point_values[safeIdx] ?? unit.point_values[0] ?? 50,
    startingClick: unit.starting_lines[safeIdx] ?? 1,
    keywords: unit.keywords,
    teamAbilities: unit.team_abilities,
    formats: unit.formats,
  };
}

export function MatchSetupMenu({ seedUnits }: MatchSetupMenuProps) {
  const { hydrated, teams, customUnits, customPhotos, startTwoPlayerMatch, showToast } = useApp();

  const [pointLimit, setPointLimit] = useState<number>(300);
  const [customPointsMode, setCustomPointsMode] = useState<boolean>(false);
  const [timerMinutes, setTimerMinutes] = useState<number>(50);
  const [knownUnits, setKnownUnits] = useState<Record<string, Unit>>({});

  const [p1Name, setP1Name] = useState('Jugador 1');
  const [p1TeamName, setP1TeamName] = useState(teams[0]?.name ?? 'Equipo Jugador 1');
  const [p1Members, setP1Members] = useState<TeamMember[]>(() =>
    teams[0]?.members.map((m) => ({ ...m })) ?? []
  );
  const [p1Sideline, setP1Sideline] = useState<TeamMember[]>(() =>
    teams[0]?.sideline?.map((m) => ({ ...m })) ?? []
  );
  const [p1Equipment, setP1Equipment] = useState<TeamEquipment[]>(() =>
    teams[0]?.equipment?.map((e) => ({ ...e })) ?? []
  );

  const [p2Name, setP2Name] = useState('Jugador 2');
  const [p2TeamName, setP2TeamName] = useState(teams[1]?.name ?? 'Equipo Jugador 2');
  const [p2Members, setP2Members] = useState<TeamMember[]>(() =>
    teams[1]?.members.map((m) => ({ ...m })) ?? []
  );
  const [p2Sideline, setP2Sideline] = useState<TeamMember[]>(() =>
    teams[1]?.sideline?.map((m) => ({ ...m })) ?? []
  );
  const [p2Equipment, setP2Equipment] = useState<TeamEquipment[]>(() =>
    teams[1]?.equipment?.map((e) => ({ ...e })) ?? []
  );

  const syncedSavedTeamsRef = useRef(false);
  useEffect(() => {
    if (!hydrated || syncedSavedTeamsRef.current) return;
    syncedSavedTeamsRef.current = true;
    if (teams[0]) {
      setP1TeamName(teams[0].name);
      setP1Members(teams[0].members.map((m) => ({ ...m })));
      setP1Sideline((teams[0].sideline ?? []).map((m) => ({ ...m })));
      setP1Equipment((teams[0].equipment ?? []).map((e) => ({ ...e })));
    }
    if (teams[1]) {
      setP2TeamName(teams[1].name);
      setP2Members(teams[1].members.map((m) => ({ ...m })));
      setP2Sideline((teams[1].sideline ?? []).map((m) => ({ ...m })));
      setP2Equipment((teams[1].equipment ?? []).map((e) => ({ ...e })));
    }
  }, [hydrated, teams]);

  const [startingPlayer, setStartingPlayer] = useState<'p1' | 'p2'>('p1');
  const [initResult, setInitResult] = useState<string | null>(null);

  const [targetSlot, setTargetSlot] = useState<'p1' | 'p2'>('p1');
  const [addTargetKind, setAddTargetKind] = useState<'main' | 'sideline'>('main');
  const [query, setQuery] = useState('');
  const [onlyCustom, setOnlyCustom] = useState(false);
  const [featured, setFeatured] = useState<Unit[]>(seedUnits);
  const [remoteUnits, setRemoteUnits] = useState<Unit[] | null>(null);
  const [searching, setSearching] = useState(false);

  useEffect(() => {
    let cancelled = false;
    clientFetchFeaturedUnits().then((list) => {
      if (!cancelled && list.length > 0) setFeatured(list);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    const trimmed = query.trim();
    if (trimmed.length < 2) {
      setRemoteUnits(null);
      setSearching(false);
      return;
    }
    let cancelled = false;
    const controller = new AbortController();
    const timer = setTimeout(() => {
      setSearching(true);
      clientSearchGlobalUnits({ q: trimmed }, controller.signal)
        .then((res) => {
          if (!cancelled && Array.isArray(res.units)) {
            setRemoteUnits(res.units);
          }
        })
        .catch(() => {})
        .finally(() => {
          if (!cancelled) setSearching(false);
        });
    }, 260);
    return () => {
      cancelled = true;
      clearTimeout(timer);
      controller.abort();
    };
  }, [query]);

  const pickerUnits = useMemo(() => {
    const base = onlyCustom ? customUnits : remoteUnits ?? featured;
    const seen = new Set(customUnits.map((u) => u.id));
    const combined = onlyCustom ? customUnits : [...customUnits, ...base.filter((u) => !seen.has(u.id))];
    const q = query.trim().toLowerCase();
    if (!q) return combined.slice(0, 40);
    return combined
      .filter(
        (u) =>
          u.name.toLowerCase().includes(q) ||
          u.unit_code.toLowerCase().includes(q) ||
          u.keywords.some((k) => k.toLowerCase().includes(q))
      )
      .slice(0, 40);
  }, [customUnits, remoteUnits, featured, onlyCustom, query]);

  const p1Points =
    p1Members.reduce((s, m) => s + m.selectedPoints, 0) +
    p1Equipment.reduce((s, e) => s + (e.freeCost ? 0 : e.points), 0);
  const p2Points =
    p2Members.reduce((s, m) => s + m.selectedPoints, 0) +
    p2Equipment.reduce((s, e) => s + (e.freeCost ? 0 : e.points), 0);
  const p1Theme = useMemo(() => calculateThemeTeam(p1Members, pointLimit), [p1Members, pointLimit]);
  const p2Theme = useMemo(() => calculateThemeTeam(p2Members, pointLimit), [p2Members, pointLimit]);

  const handleLoadSavedTeam = (player: 'p1' | 'p2', teamId: string) => {
    const found = teams.find((t) => t.id === teamId);
    if (!found) return;
    const idMap = new Map<string, string>();
    const clonedMembers = found.members.map((m) => {
      const nextId = `${player}-${Date.now()}-${m.instanceId}`;
      idMap.set(m.instanceId, nextId);
      return { ...m, instanceId: nextId };
    });
    const clonedSideline = (found.sideline ?? []).map((m) => ({
      ...m,
      instanceId: `${player}-sl-${Date.now()}-${m.instanceId}`,
    }));
    const clonedEquip = (found.equipment ?? []).map((e) => ({
      ...e,
      id: `${player}-eq-${Date.now()}-${e.id}`,
      assignedToInstanceId: e.assignedToInstanceId ? idMap.get(e.assignedToInstanceId) : undefined,
    }));
    if (player === 'p1') {
      setP1TeamName(found.name);
      setP1Members(clonedMembers);
      setP1Sideline(clonedSideline);
      setP1Equipment(clonedEquip);
    } else {
      setP2TeamName(found.name);
      setP2Members(clonedMembers);
      setP2Sideline(clonedSideline);
      setP2Equipment(clonedEquip);
    }
    showToast(`Equipo "${found.name}" cargado en ${player === 'p1' ? p1Name : p2Name}`);
  };

  const unitLookup = useMemo(() => {
    const map = new Map<string, Unit>();
    for (const u of seedUnits) map.set(u.id, u);
    for (const u of featured) map.set(u.id, u);
    if (remoteUnits) {
      for (const u of remoteUnits) map.set(u.id, u);
    }
    for (const u of customUnits) map.set(u.id, u);
    for (const u of Object.values(knownUnits)) map.set(u.id, u);
    return map;
  }, [seedUnits, featured, remoteUnits, customUnits, knownUnits]);

  const handleAddUnit = (unit: Unit, pointIdx: number) => {
    setKnownUnits((prev) => (prev[unit.id] ? prev : { ...prev, [unit.id]: unit }));
    const member = unitToMember(unit, pointIdx);
    if (addTargetKind === 'sideline') {
      if (targetSlot === 'p1') setP1Sideline((prev) => [...prev, member]);
      else setP2Sideline((prev) => [...prev, member]);
      showToast(
        `🔄 ${unit.name} agregado a Sideline (0 pts) de ${targetSlot === 'p1' ? p1Name : p2Name}`
      );
      return;
    }
    if (targetSlot === 'p1') {
      setP1Members((prev) => [...prev, member]);
    } else {
      setP2Members((prev) => [...prev, member]);
    }
    showToast(
      `Agregado ${unit.name} (${member.selectedPoints} pts · C${member.startingClick}) a ${
        targetSlot === 'p1' ? p1Name : p2Name
      }`
    );
  };

  const handleChangeMemberLine = (
    player: 'p1' | 'p2',
    instanceId: string,
    unit: Unit,
    pointIdx: number
  ) => {
    const safeIdx = Math.min(Math.max(0, pointIdx), Math.max(0, unit.point_values.length - 1));
    const nextPoints = unit.point_values[safeIdx] ?? unit.point_values[0] ?? 50;
    const nextClick = unit.starting_lines[safeIdx] ?? 1;
    const updater = (prev: TeamMember[]) =>
      prev.map((m) =>
        m.instanceId === instanceId
          ? { ...m, selectedPoints: nextPoints, startingClick: nextClick }
          : m
      );
    if (player === 'p1') setP1Members(updater);
    else setP2Members(updater);
  };

  const handleRollInitiative = () => {
    const r1 = rollMultiDice(6, 2, p1Theme.initiativeBonus);
    const r2 = rollMultiDice(6, 2, p2Theme.initiativeBonus);
    const winner: 'p1' | 'p2' = r1.total >= r2.total ? 'p1' : 'p2';
    setStartingPlayer(winner);
    const winnerName = winner === 'p1' ? p1Name : p2Name;
    const summary = `Iniciativa: ${p1Name} sacó ${r1.total} ([${r1.rolls.join('+')}]${
      p1Theme.initiativeBonus ? `+${p1Theme.initiativeBonus}` : ''
    }) vs ${p2Name} sacó ${r2.total} ([${r2.rolls.join('+')}]${
      p2Theme.initiativeBonus ? `+${p2Theme.initiativeBonus}` : ''
    }) → Empieza ${winnerName}.`;
    setInitResult(summary);
    showToast(`¡Empieza ${winnerName}!`);
  };

  const handleFlipInitCoin = () => {
    const coin = flipCoin();
    const winner: 'p1' | 'p2' = coin.isHeads ? 'p1' : 'p2';
    setStartingPlayer(winner);
    const winnerName = winner === 'p1' ? p1Name : p2Name;
    const summary = `Moneda de inicio: salió ${coin.side.toUpperCase()} (${
      coin.isHeads ? p1Name : p2Name
    }) → Empieza ${winnerName}.`;
    setInitResult(summary);
    showToast(`🪙 ¡${coin.side}! Empieza ${winnerName}`);
  };

  const handleStartMatch = () => {
    if (p1Members.length === 0 && p2Members.length === 0) {
      showToast('Cargá al menos una figura en alguno de los jugadores para iniciar');
      return;
    }
    startTwoPlayerMatch({
      player1Name: p1Name,
      player1TeamName: p1TeamName,
      player1Members: p1Members,
      player1Sideline: p1Sideline,
      player1Equipment: p1Equipment,
      player2Name: p2Name,
      player2TeamName: p2TeamName,
      player2Members: p2Members,
      player2Sideline: p2Sideline,
      player2Equipment: p2Equipment,
      pointLimit,
      startingPlayerId: startingPlayer,
      timerMinutes,
      initialLogMessage: initResult ?? undefined,
    });
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <section className="rounded-2xl bg-gradient-to-br from-surface-900 via-surface-900 to-sky-950/30 border border-surface-700/80 p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <span className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-emerald-400">
              <Swords className="w-3.5 h-3.5" /> Modo Mesa · Partida Momento a Momento
            </span>
            <h1 className="text-2xl sm:text-3xl font-black text-white">
              Menú de Carga de Jugadores y Figuras
            </h1>
            <p className="text-xs sm:text-sm text-slate-400 max-w-2xl">
              Cargá las figuras reales o emuladas de cada jugador, tirá iniciativa y jugá turno por
              turno con acciones automáticas según el dial actual, tokens, liderazgo y dados.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 text-xs">
            <label className="flex items-center gap-1.5 bg-surface-950 border border-surface-700 rounded-xl px-3 py-2">
              <span className="text-slate-400 font-bold">Puntos:</span>
              <select
                value={customPointsMode ? 'custom' : String(pointLimit)}
                onChange={(e) => {
                  if (e.target.value === 'custom') {
                    setCustomPointsMode(true);
                  } else {
                    setCustomPointsMode(false);
                    setPointLimit(Number(e.target.value));
                  }
                }}
                className="bg-transparent text-white font-mono font-bold focus:outline-none"
              >
                {POINT_LIMIT_OPTIONS.map((pts) => (
                  <option key={pts} value={String(pts)} className="bg-surface-900">
                    {pts} pts ({Math.max(1, Math.floor(pts / 100))} acc)
                  </option>
                ))}
                <option value="custom" className="bg-surface-900">
                  Personalizado...
                </option>
              </select>
            </label>
            {customPointsMode && (
              <label className="flex items-center gap-1.5 bg-surface-950 border border-sky-500/60 rounded-xl px-2.5 py-1.5">
                <input
                  type="number"
                  min={50}
                  max={5000}
                  step={50}
                  value={pointLimit}
                  onChange={(e) => {
                    const n = parseInt(e.target.value, 10);
                    if (!Number.isNaN(n)) setPointLimit(Math.max(50, Math.min(5000, n)));
                  }}
                  className="w-20 bg-transparent text-white font-mono font-black focus:outline-none"
                />
                <span className="text-[11px] font-mono text-sky-300">
                  pts ({Math.max(1, Math.floor(pointLimit / 100))} acc)
                </span>
              </label>
            )}
            <label className="flex items-center gap-1.5 bg-surface-950 border border-surface-700 rounded-xl px-3 py-2">
              <span className="text-slate-400 font-bold">Ronda:</span>
              <select
                value={timerMinutes}
                onChange={(e) => setTimerMinutes(Number(e.target.value))}
                className="bg-transparent text-white font-mono font-bold focus:outline-none"
              >
                <option value={30} className="bg-surface-900">30 min</option>
                <option value={50} className="bg-surface-900">50 min</option>
                <option value={60} className="bg-surface-900">60 min</option>
                <option value={90} className="bg-surface-900">90 min</option>
              </select>
            </label>
          </div>
        </div>
      </section>

      {/* Two Player Roster Panels */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        {(
          [
            {
              id: 'p1' as const,
              name: p1Name,
              setName: setP1Name,
              teamName: p1TeamName,
              setTeamName: setP1TeamName,
              members: p1Members,
              setMembers: setP1Members,
              sideline: p1Sideline,
              setSideline: setP1Sideline,
              equipment: p1Equipment,
              points: p1Points,
              theme: p1Theme,
              border: 'border-sky-500/40',
              badge: 'bg-sky-500/20 text-sky-300 border-sky-500/40',
            },
            {
              id: 'p2' as const,
              name: p2Name,
              setName: setP2Name,
              teamName: p2TeamName,
              setTeamName: setP2TeamName,
              members: p2Members,
              setMembers: setP2Members,
              sideline: p2Sideline,
              setSideline: setP2Sideline,
              equipment: p2Equipment,
              points: p2Points,
              theme: p2Theme,
              border: 'border-rose-500/40',
              badge: 'bg-rose-500/20 text-rose-300 border-rose-500/40',
            },
          ]
        ).map((pl) => (
          <section
            key={pl.id}
            onClick={() => setTargetSlot(pl.id)}
            className={`rounded-2xl bg-surface-900 border p-4 space-y-3 transition ${
              targetSlot === pl.id ? `${pl.border} ring-2 ring-white/10` : 'border-surface-700/80'
            }`}
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 flex-1 min-w-[160px]">
                <span className={`px-2 py-0.5 rounded-lg border text-[11px] font-black uppercase ${pl.badge}`}>
                  {pl.id === 'p1' ? 'J1' : 'J2'}
                </span>
                <input
                  type="text"
                  value={pl.name}
                  onChange={(e) => pl.setName(e.target.value)}
                  className="bg-surface-950 border border-surface-700 rounded-lg px-2.5 py-1 text-sm font-black text-white w-full max-w-[170px]"
                />
              </div>
              <div className="text-right">
                <span
                  className={`font-mono text-xs font-black block ${
                    pl.points > pointLimit ? 'text-rose-400' : 'text-slate-200'
                  }`}
                >
                  {pl.points}/{pointLimit} pts ({pl.members.length})
                </span>
                <span
                  className={`text-[10px] font-bold ${
                    pl.points > pointLimit ? 'text-rose-400' : 'text-emerald-400'
                  }`}
                >
                  {pl.points > pointLimit
                    ? `⚠️ Excede por +${pl.points - pointLimit} pts`
                    : `Quedan ${pointLimit - pl.points} pts`}
                </span>
              </div>
            </div>

            {/* Load from Saved Team */}
            <div className="flex flex-wrap items-center gap-2">
              <select
                value=""
                onChange={(e) => {
                  if (e.target.value) handleLoadSavedTeam(pl.id, e.target.value);
                }}
                className="flex-1 bg-surface-950 border border-surface-700 rounded-xl px-2.5 py-1.5 text-xs text-slate-200"
              >
                <option value="">Cargar equipo guardado...</option>
                {teams.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.name} ({t.members.reduce((s, m) => s + m.selectedPoints, 0)} pts · {t.members.length} figs)
                  </option>
                ))}
              </select>
              {pl.members.length > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    pl.setMembers([]);
                    pl.setSideline([]);
                  }}
                  className="px-2.5 py-1.5 rounded-xl bg-surface-800 hover:bg-rose-950 text-slate-400 hover:text-rose-300 text-xs font-bold"
                >
                  Vaciar
                </button>
              )}
            </div>

            {pl.theme.sharedKeywords.length > 0 && (
              <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-emerald-300">
                <CheckCircle2 className="w-3.5 h-3.5" />
                <span className="font-bold">Theme:</span>
                {pl.theme.sharedKeywords.slice(0, 3).map((k) => (
                  <span key={k} className="px-1.5 py-0.5 rounded bg-emerald-500/15 border border-emerald-500/40 font-bold">
                    {k}
                  </span>
                ))}
                <span className="font-mono text-sky-300">
                  +{pl.theme.initiativeBonus} init · {pl.theme.ttpcUses} TTPC
                </span>
              </div>
            )}

            {/* Loaded Figures List */}
            {pl.members.length === 0 ? (
              <div className="py-6 text-center rounded-xl border border-dashed border-surface-700 text-xs text-slate-400">
                Tocá acá para seleccionar a <strong>{pl.name}</strong> y agregá figuras desde el buscador de abajo.
              </div>
            ) : (
              <div className="space-y-1.5 max-h-56 overflow-y-auto pr-1">
                {pl.members.map((m) => {
                  const catalogUnit = unitLookup.get(m.unitId);
                  const hasMultiLines = catalogUnit && catalogUnit.point_values.length > 1;
                  const currentLineIdx = catalogUnit
                    ? Math.max(
                        0,
                        catalogUnit.point_values.findIndex(
                          (pts, idx) =>
                            pts === m.selectedPoints &&
                            (catalogUnit.starting_lines[idx] ?? 1) === m.startingClick
                        )
                      )
                    : 0;
                  return (
                    <div
                      key={m.instanceId}
                      className="flex items-center justify-between gap-2.5 px-2.5 py-2 rounded-xl bg-surface-950 border border-surface-800 text-xs"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <FigureThumbnail
                          src={customPhotos[m.unitId] || m.imageUrl || catalogUnit?.image_url}
                          name={m.name}
                          code={m.unitCode}
                          size="sm"
                        />
                        <div className="min-w-0">
                          <p className="font-bold text-white truncate">{m.name}</p>
                          <p className="text-[10px] text-slate-400 font-mono">
                            {m.unitCode} · Línea inicial C{m.startingClick}
                          </p>
                        </div>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        {hasMultiLines && catalogUnit ? (
                          <select
                            value={currentLineIdx}
                            onClick={(e) => e.stopPropagation()}
                            onChange={(e) =>
                              handleChangeMemberLine(
                                pl.id,
                                m.instanceId,
                                catalogUnit,
                                Number(e.target.value)
                              )
                            }
                            className="bg-surface-900 border border-sky-500/40 rounded-lg px-2 py-0.5 text-[11px] font-mono font-bold text-sky-300 focus:outline-none"
                            title="Cambiar línea de puntos de esta figura"
                          >
                            {catalogUnit.point_values.map((pts, idx) => (
                              <option key={`${m.instanceId}-${pts}-${idx}`} value={idx}>
                                {pts} pts (C{catalogUnit.starting_lines[idx] ?? 1})
                              </option>
                            ))}
                          </select>
                        ) : (
                          <span className="font-mono font-bold text-sky-300">
                            {m.selectedPoints} pts (C{m.startingClick})
                          </span>
                        )}
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            pl.setMembers((prev) => prev.filter((x) => x.instanceId !== m.instanceId));
                          }}
                          className="text-slate-500 hover:text-rose-400"
                          title="Quitar figura"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            {/* Loaded Sideline (0 pts) & Equipment Badges */}
            {(pl.sideline.length > 0 || pl.equipment.length > 0) && (
              <div className="pt-2 border-t border-surface-800 space-y-1.5 text-[11px]">
                {pl.sideline.length > 0 && (
                  <div className="space-y-1">
                    <span className="font-black uppercase text-[10px] text-indigo-300">
                      🔄 Sideline ({pl.sideline.length} · 0 pts):
                    </span>
                    <div className="flex flex-wrap gap-1">
                      {pl.sideline.map((sl) => (
                        <span
                          key={sl.instanceId}
                          className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-indigo-500/15 border border-indigo-400/40 text-indigo-200 font-bold"
                        >
                          <FigureThumbnail
                            src={customPhotos[sl.unitId] || sl.imageUrl}
                            name={sl.name}
                            code={sl.unitCode}
                            size="xs"
                          />
                          {sl.name}
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              pl.setSideline((prev) =>
                                prev.filter((x) => x.instanceId !== sl.instanceId)
                              );
                            }}
                            className="text-indigo-300 hover:text-rose-300 ml-0.5"
                          >
                            ×
                          </button>
                        </span>
                      ))}
                    </div>
                  </div>
                )}
                {pl.equipment.length > 0 && (
                  <div className="flex flex-wrap items-center gap-1">
                    <span className="font-black uppercase text-[10px] text-amber-300">
                      🎒 Equipo ({pl.equipment.length}):
                    </span>
                    {pl.equipment.map((eq) => (
                      <span
                        key={eq.id}
                        className="px-2 py-0.5 rounded-md bg-amber-500/15 border border-amber-400/40 text-amber-200 font-bold"
                      >
                        {eq.name} ({eq.freeCost ? '0 pts' : `${eq.points} pts`})
                      </span>
                    ))}
                  </div>
                )}
              </div>
            )}
          </section>
        ))}
      </div>

      {/* Initiative + Launch Match Bar */}
      <section className="rounded-2xl bg-surface-900 border border-emerald-500/40 p-4 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="space-y-1.5">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleRollInitiative}
              className="px-3.5 py-2 rounded-xl bg-indigo-500/20 hover:bg-indigo-500/35 border border-indigo-400/50 text-indigo-200 text-xs font-black flex items-center gap-1.5"
            >
              <Dices className="w-4 h-4" /> Tirar Iniciativa (2d6 + Theme)
            </button>
            <button
              type="button"
              onClick={handleFlipInitCoin}
              className="px-3 py-2 rounded-xl bg-amber-500/20 hover:bg-amber-500/35 border border-amber-400/50 text-amber-200 text-xs font-black flex items-center gap-1.5"
              title="Lanzar moneda (Cara = J1, Cruz = J2)"
            >
              <Coins className="w-4 h-4" /> Moneda (Cara/Cruz)
            </button>
            <div className="flex items-center gap-1 text-xs">
              <span className="text-slate-400">Empieza:</span>
              <button
                type="button"
                onClick={() => setStartingPlayer('p1')}
                className={`px-2.5 py-1 rounded-lg font-bold border ${
                  startingPlayer === 'p1'
                    ? 'bg-sky-500 text-slate-950 border-sky-300'
                    : 'bg-surface-950 border-surface-700 text-slate-300'
                }`}
              >
                {p1Name}
              </button>
              <button
                type="button"
                onClick={() => setStartingPlayer('p2')}
                className={`px-2.5 py-1 rounded-lg font-bold border ${
                  startingPlayer === 'p2'
                    ? 'bg-rose-500 text-white border-rose-300'
                    : 'bg-surface-950 border-surface-700 text-slate-300'
                }`}
              >
                {p2Name}
              </button>
            </div>
          </div>
          {initResult && <p className="text-xs text-emerald-300 font-semibold">{initResult}</p>}
        </div>

        <button
          type="button"
          onClick={handleStartMatch}
          className="px-6 py-3 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-black text-sm flex items-center justify-center gap-2 shadow-lg shadow-emerald-500/20 transition shrink-0"
        >
          <Play className="w-4 h-4 fill-current" /> Iniciar Partida Momento a Momento
        </button>
      </section>

      {/* Shared Figure Picker (Real Catalog + Emulated Figures) */}
      <section className="rounded-2xl bg-surface-900 border border-surface-700/80 p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-xs font-black uppercase tracking-wider text-sky-400 flex items-center gap-1.5">
              <Users className="w-4 h-4" /> Buscar y Cargar Figuras para:
            </h2>
            <button
              type="button"
              onClick={() => setTargetSlot('p1')}
              className={`px-2.5 py-1 rounded-lg text-xs font-black border ${
                targetSlot === 'p1'
                  ? 'bg-sky-500 text-slate-950 border-sky-300'
                  : 'bg-surface-950 border-surface-700 text-slate-300'
              }`}
            >
              + {p1Name}
            </button>
            <button
              type="button"
              onClick={() => setTargetSlot('p2')}
              className={`px-2.5 py-1 rounded-lg text-xs font-black border ${
                targetSlot === 'p2'
                  ? 'bg-rose-500 text-white border-rose-300'
                  : 'bg-surface-950 border-surface-700 text-slate-300'
              }`}
            >
              + {p2Name}
            </button>
            <div className="flex items-center gap-1 pl-1 border-l border-surface-700">
              <button
                type="button"
                onClick={() => setAddTargetKind('main')}
                className={`px-2 py-1 rounded-lg text-[11px] font-bold border ${
                  addTargetKind === 'main'
                    ? 'bg-emerald-500/20 border-emerald-400 text-emerald-200'
                    : 'bg-surface-950 border-surface-700 text-slate-400'
                }`}
              >
                Fuerza
              </button>
              <button
                type="button"
                onClick={() => setAddTargetKind('sideline')}
                className={`px-2 py-1 rounded-lg text-[11px] font-bold border ${
                  addTargetKind === 'sideline'
                    ? 'bg-indigo-500/25 border-indigo-400 text-indigo-200'
                    : 'bg-surface-950 border-surface-700 text-slate-400'
                }`}
              >
                🔄 Sideline (0 pts)
              </button>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setOnlyCustom((v) => !v)}
              className={`px-2.5 py-1 rounded-lg border text-xs font-bold flex items-center gap-1 ${
                onlyCustom
                  ? 'bg-purple-500/25 border-purple-400 text-purple-200'
                  : 'bg-surface-950 border-surface-700 text-slate-300'
              }`}
            >
              <Cpu className="w-3.5 h-3.5" /> Emuladas ({customUnits.length})
            </button>
            <Link
              href="/emulator"
              className="px-2.5 py-1 rounded-lg bg-purple-600/20 hover:bg-purple-600/35 border border-purple-500/40 text-purple-200 text-xs font-bold flex items-center gap-1"
            >
              <Plus className="w-3.5 h-3.5" /> Emular Nueva
            </Link>
          </div>
        </div>

        <div className="relative">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Buscá en las 339 expansiones o tus figuras emuladas (ej. Captain America, Batman, Liderazgo)..."
            className="w-full pl-10 pr-10 py-2.5 rounded-xl bg-surface-950 border border-surface-700 text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-sky-400"
          />
          {searching && (
            <Loader2 className="w-4 h-4 text-sky-400 animate-spin absolute right-3.5 top-1/2 -translate-y-1/2" />
          )}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5 max-h-96 overflow-y-auto pr-1">
          {pickerUnits.map((u) => (
            <div
              key={u.id}
              className="p-2.5 rounded-xl bg-surface-950 border border-surface-800 hover:border-sky-500/40 transition flex items-center justify-between gap-2.5"
            >
              <div className="flex items-center gap-2.5 min-w-0">
                <FigureThumbnail
                  src={customPhotos[u.id] || u.image_url}
                  name={u.name}
                  code={u.unit_code}
                  size="md"
                />
                <div className="min-w-0">
                  <p className="font-bold text-xs text-white truncate flex items-center gap-1">
                    {u.is_custom && (
                      <span className="text-[9px] px-1 py-0.5 rounded bg-purple-500/25 text-purple-200 font-black">
                        EMU
                      </span>
                    )}
                    <span className="truncate">{u.name}</span>
                  </p>
                  <p className="text-[10px] text-slate-400 truncate">
                    {u.unit_code} · {u.keywords.slice(0, 2).join(', ')}
                  </p>
                </div>
              </div>
              <div className="flex flex-wrap gap-1 shrink-0 justify-end">
                {u.point_values.map((pts, idx) => {
                  const startClick = u.starting_lines[idx] ?? 1;
                  return (
                    <button
                      key={`${u.id}-${pts}-${idx}`}
                      type="button"
                      onClick={() => handleAddUnit(u, idx)}
                      title={`Agregar a ${pts} puntos comenzando en Clic ${startClick}`}
                      className={`px-2 py-1 rounded-lg border text-[11px] font-mono font-bold transition ${
                        targetSlot === 'p1'
                          ? 'bg-sky-500/20 hover:bg-sky-500 text-sky-200 hover:text-slate-950 border-sky-500/40'
                          : 'bg-rose-500/20 hover:bg-rose-500 text-rose-200 hover:text-white border-rose-500/40'
                      }`}
                    >
                      +{pts} (C{startClick})
                    </button>
                  );
                })}
              </div>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
