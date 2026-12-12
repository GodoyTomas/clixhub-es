'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import {
  CheckCircle2,
  Copy,
  Play,
  Plus,
  Search,
  Sparkles,
  Trash2,
  Users,
  AlertTriangle,
} from 'lucide-react';
import { useApp } from '@/context/AppContext';
import { FormatLegality, Unit } from '@/types/heroclix';

interface TeamBuilderProps {
  units: Unit[];
}

export function TeamBuilder({ units }: TeamBuilderProps) {
  const router = useRouter();
  const {
    teams,
    activeTeamId,
    setActiveTeamId,
    createTeam,
    deleteTeam,
    addUnitToTeam,
    removeMemberFromTeam,
    updateTeamMeta,
    startMatchFromTeam,
    showToast,
    customPhotos,
  } = useApp();

  const [newTeamName, setNewTeamName] = useState('');
  const [newPointLimit, setNewPointLimit] = useState(300);
  const [newFormat, setNewFormat] = useState<FormatLegality>('Modern');
  const [pickerQuery, setPickerQuery] = useState('');
  const [pickerRemoteUnits, setPickerRemoteUnits] = useState<Unit[] | null>(null);

  useEffect(() => {
    const trimmed = pickerQuery.trim();
    if (trimmed.length < 2) {
      setPickerRemoteUnits(null);
      return;
    }
    let cancelled = false;
    const controller = new AbortController();
    const timer = setTimeout(() => {
      fetch(`/api/units?q=${encodeURIComponent(trimmed)}&scope=all`, {
        signal: controller.signal,
      })
        .then((r) => (r.ok ? r.json() : null))
        .then((d) => {
          if (!cancelled && d && Array.isArray(d.units)) {
            setPickerRemoteUnits(d.units);
          }
        })
        .catch(() => {});
    }, 280);

    return () => {
      cancelled = true;
      clearTimeout(timer);
      controller.abort();
    };
  }, [pickerQuery]);

  const activeTeam = useMemo(
    () => teams.find((t) => t.id === activeTeamId) ?? teams[0] ?? null,
    [teams, activeTeamId]
  );

  const totalPoints = useMemo(() => {
    if (!activeTeam) return 0;
    return activeTeam.members.reduce((acc, m) => acc + m.selectedPoints, 0);
  }, [activeTeam]);

  // Calculate Theme Team (shared keywords across all members)
  const sharedKeywords = useMemo(() => {
    if (!activeTeam || activeTeam.members.length < 2) return [];
    const firstSet = new Set(activeTeam.members[0].keywords);
    return Array.from(firstSet).filter((kw) =>
      activeTeam.members.every((m) => m.keywords.includes(kw))
    );
  }, [activeTeam]);

  const pickerUnits = useMemo(() => {
    const source = pickerRemoteUnits ?? units;
    const q = pickerQuery.trim().toLowerCase();
    return source.filter((u) => {
      if (activeTeam && !u.formats.includes(activeTeam.format)) {
        // Still allow viewing if searching specifically, otherwise prioritize legal units
        if (!q) return false;
      }
      if (!q) return true;
      return (
        u.name.toLowerCase().includes(q) ||
        u.unit_code.toLowerCase().includes(q) ||
        u.keywords.some((k) => k.toLowerCase().includes(q)) ||
        u.expansion_name.toLowerCase().includes(q)
      );
    });
  }, [units, pickerRemoteUnits, pickerQuery, activeTeam]);

  const handleCreate = (e: React.FormEvent) => {
    e.preventDefault();
    createTeam(newTeamName || `Equipo ${teams.length + 1}`, newPointLimit, newFormat);
    setNewTeamName('');
  };

  const handleCopyTeam = () => {
    if (!activeTeam) return;
    const lines = [
      `Equipo: ${activeTeam.name} (${totalPoints}/${activeTeam.pointLimit} pts · ${activeTeam.format})`,
      sharedKeywords.length > 0
        ? `Theme Team: ${sharedKeywords.join(', ')} (+${activeTeam.members.length} iniciativa)`
        : 'Sin Theme Team',
      '---',
      ...activeTeam.members.map(
        (m) => `• ${m.name} [${m.unitCode}] - ${m.selectedPoints} pts (Clic ${m.startingClick})`
      ),
    ];
    navigator.clipboard?.writeText(lines.join('\n')).then(() => {
      showToast('Lista de equipo copiada al portapapeles');
    });
  };

  const handleStartMatch = () => {
    if (!activeTeam || activeTeam.members.length === 0) return;
    startMatchFromTeam(activeTeam);
    router.push('/play');
  };

  const overLimit = activeTeam ? totalPoints > activeTeam.pointLimit : false;
  const pct = activeTeam ? Math.min(100, (totalPoints / Math.max(1, activeTeam.pointLimit)) * 100) : 0;

  return (
    <div className="space-y-6">
      {/* Header + Create New Team */}
      <section className="rounded-2xl bg-surface-900 border border-surface-700/80 p-4 sm:p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-2xl font-black text-white flex items-center gap-2">
              <Users className="w-6 h-6 text-sky-400" />
              Armador de Equipos (Team Builder)
            </h1>
            <p className="text-xs sm:text-sm text-slate-400">
              Armá fuerzas por puntos y formato, detectá Theme Teams automáticamente y pasá directo a
              jugar.
            </p>
          </div>
        </div>

        <form onSubmit={handleCreate} className="grid grid-cols-1 sm:grid-cols-12 gap-2.5">
          <input
            type="text"
            value={newTeamName}
            onChange={(e) => setNewTeamName(e.target.value)}
            placeholder="Nombre del nuevo equipo (ej. Liga de la Justicia 300)"
            className="sm:col-span-5 bg-surface-950 border border-surface-700 rounded-xl px-3.5 py-2.5 text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-sky-400"
          />
          <select
            value={newPointLimit}
            onChange={(e) => setNewPointLimit(Number(e.target.value))}
            className="sm:col-span-2 bg-surface-950 border border-surface-700 rounded-xl px-3 py-2.5 text-sm text-white font-mono"
          >
            <option value={300}>300 pts</option>
            <option value={400}>400 pts</option>
            <option value={500}>500 pts</option>
            <option value={600}>600 pts</option>
            <option value={1000}>1000 pts</option>
          </select>
          <select
            value={newFormat}
            onChange={(e) => setNewFormat(e.target.value as FormatLegality)}
            className="sm:col-span-2 bg-surface-950 border border-surface-700 rounded-xl px-3 py-2.5 text-sm text-white"
          >
            <option value="Modern">Modern</option>
            <option value="Silver">Silver</option>
            <option value="Golden">Golden</option>
            <option value="Pulp">Pulp</option>
          </select>
          <button
            type="submit"
            className="sm:col-span-3 rounded-xl bg-sky-500 hover:bg-sky-400 text-slate-950 font-black text-sm py-2.5 px-4 flex items-center justify-center gap-1.5 transition"
          >
            <Plus className="w-4 h-4" /> Crear Equipo
          </button>
        </form>

        {/* Saved Teams Pills */}
        {teams.length > 0 && (
          <div className="flex flex-wrap gap-2 pt-2 border-t border-surface-800">
            {teams.map((t) => {
              const pts = t.members.reduce((s, m) => s + m.selectedPoints, 0);
              const selected = activeTeam?.id === t.id;
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setActiveTeamId(t.id)}
                  className={`px-3 py-1.5 rounded-xl text-xs font-bold border transition flex items-center gap-2 ${
                    selected
                      ? 'bg-sky-500/20 border-sky-400 text-sky-200'
                      : 'bg-surface-950 border-surface-700 text-slate-300 hover:border-slate-500'
                  }`}
                >
                  <span>{t.name}</span>
                  <span className="font-mono text-[11px] opacity-80">
                    {pts}/{t.pointLimit}
                  </span>
                </button>
              );
            })}
          </div>
        )}
      </section>

      {activeTeam && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Active Team Roster */}
          <section className="lg:col-span-7 bg-surface-900 border border-surface-700/80 rounded-2xl p-4 sm:p-5 space-y-4">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="space-y-1 flex-1 min-w-[200px]">
                <input
                  type="text"
                  value={activeTeam.name}
                  onChange={(e) => updateTeamMeta(activeTeam.id, { name: e.target.value })}
                  className="w-full bg-transparent text-xl font-black text-white focus:outline-none border-b border-transparent focus:border-sky-400 pb-0.5"
                />
                <div className="flex flex-wrap items-center gap-2 text-xs text-slate-400">
                  <span>Formato:</span>
                  <select
                    value={activeTeam.format}
                    onChange={(e) =>
                      updateTeamMeta(activeTeam.id, { format: e.target.value as FormatLegality })
                    }
                    className="bg-surface-950 border border-surface-700 rounded-md px-2 py-0.5 text-slate-200"
                  >
                    <option value="Modern">Modern</option>
                    <option value="Silver">Silver</option>
                    <option value="Golden">Golden</option>
                    <option value="Pulp">Pulp</option>
                  </select>
                  <span>Límite:</span>
                  <input
                    type="number"
                    step={50}
                    min={100}
                    value={activeTeam.pointLimit}
                    onChange={(e) =>
                      updateTeamMeta(activeTeam.id, { pointLimit: Number(e.target.value) || 300 })
                    }
                    className="w-20 bg-surface-950 border border-surface-700 rounded-md px-2 py-0.5 text-slate-200 font-mono"
                  />
                  <span>pts</span>
                </div>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={handleCopyTeam}
                  className="p-2 rounded-xl bg-surface-800 hover:bg-surface-700 border border-surface-700 text-slate-200"
                  title="Copiar lista de equipo"
                >
                  <Copy className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => deleteTeam(activeTeam.id)}
                  className="p-2 rounded-xl bg-rose-950/60 hover:bg-rose-900/70 border border-rose-700/60 text-rose-300"
                  title="Eliminar equipo"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* Points Bar + Theme Team Status */}
            <div className="p-3.5 rounded-xl bg-surface-950 border border-surface-800 space-y-2.5">
              <div className="flex items-center justify-between text-sm font-bold">
                <span className={overLimit ? 'text-rose-400 flex items-center gap-1.5' : 'text-white'}>
                  {overLimit && <AlertTriangle className="w-4 h-4" />}
                  Total: {totalPoints} / {activeTeam.pointLimit} pts
                </span>
                <span className="text-xs font-mono text-slate-400">
                  {activeTeam.members.length} figuras · {Math.max(1, Math.floor(activeTeam.pointLimit / 100))}{' '}
                  acciones/turno
                </span>
              </div>
              <div className="h-2.5 rounded-full bg-surface-800 overflow-hidden">
                <div
                  className={`h-full rounded-full transition-all ${
                    overLimit ? 'bg-rose-500' : 'bg-gradient-to-r from-sky-500 to-emerald-400'
                  }`}
                  style={{ width: `${pct}%` }}
                />
              </div>

              <div className="pt-1 flex flex-wrap items-center justify-between gap-2">
                {sharedKeywords.length > 0 ? (
                  <div className="flex flex-wrap items-center gap-1.5 text-xs text-emerald-300">
                    <CheckCircle2 className="w-4 h-4 shrink-0" />
                    <span className="font-bold">Theme Team activo:</span>
                    {sharedKeywords.map((kw) => (
                      <span
                        key={kw}
                        className="px-2 py-0.5 rounded-md bg-emerald-500/20 border border-emerald-500/40 font-bold"
                      >
                        {kw} (+{activeTeam.members.length} init)
                      </span>
                    ))}
                  </div>
                ) : (
                  <span className="text-xs text-slate-400 flex items-center gap-1.5">
                    <Sparkles className="w-3.5 h-3.5 text-slate-500" />
                    {activeTeam.members.length < 2
                      ? 'Agregá al menos 2 figuras con una keyword en común para formar Theme Team.'
                      : 'Equipo mixto (sin keyword compartida por todas las figuras).'}
                  </span>
                )}
              </div>
            </div>

            {/* Roster List */}
            {activeTeam.members.length === 0 ? (
              <div className="py-10 text-center rounded-xl border border-dashed border-surface-700 text-slate-400 text-sm">
                Tu equipo está vacío. Agregá figuras desde el panel de la derecha o desde el buscador.
              </div>
            ) : (
              <div className="space-y-2.5">
                {activeTeam.members.map((m) => (
                  <div
                    key={m.instanceId}
                    className="flex items-center gap-3 p-2.5 rounded-xl bg-surface-950 border border-surface-800"
                  >
                    <img
                      src={customPhotos[m.unitId] || m.imageUrl}
                      alt={m.name}
                      referrerPolicy="no-referrer"
                      className="w-12 h-12 rounded-lg object-contain bg-surface-900 border border-surface-800 shrink-0 p-1"
                    />
                    <div className="flex-1 min-w-0">
                      <Link
                        href={`/units/${m.unitId}`}
                        className="font-bold text-sm text-white hover:text-sky-300 truncate block"
                      >
                        {m.name}
                      </Link>
                      <p className="text-[11px] text-slate-400 truncate">
                        {m.unitCode} · Clic inicial {m.startingClick} · {m.keywords.slice(0, 3).join(', ')}
                      </p>
                    </div>
                    <span className="font-mono font-black text-sm text-sky-300 shrink-0">
                      {m.selectedPoints} pts
                    </span>
                    <button
                      type="button"
                      onClick={() => removeMemberFromTeam(activeTeam.id, m.instanceId)}
                      className="p-1.5 rounded-lg hover:bg-rose-950 text-slate-400 hover:text-rose-400 transition"
                      title="Quitar del equipo"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                ))}
              </div>
            )}

            {/* Launch Match Button */}
            <button
              type="button"
              disabled={activeTeam.members.length === 0}
              onClick={handleStartMatch}
              className="w-full py-3 rounded-xl bg-emerald-500 hover:bg-emerald-400 disabled:opacity-40 text-slate-950 font-black text-sm flex items-center justify-center gap-2 transition shadow-lg shadow-emerald-500/20"
            >
              <Play className="w-4 h-4 fill-current" />
              Cargar este equipo en el Asistente de Partida
            </button>
          </section>

          {/* Right Panel: Quick Unit Picker */}
          <section className="lg:col-span-5 bg-surface-900 border border-surface-700/80 rounded-2xl p-4 space-y-3">
            <h2 className="font-black text-sm uppercase tracking-wider text-sky-400">
              Agregar Figuras ({activeTeam.format})
            </h2>
            <div className="relative">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={pickerQuery}
                onChange={(e) => setPickerQuery(e.target.value)}
                placeholder="Filtrar por nombre o keyword..."
                className="w-full pl-9 pr-3 py-2 rounded-xl bg-surface-950 border border-surface-700 text-xs text-white focus:outline-none focus:border-sky-400"
              />
            </div>

            <div className="space-y-2 max-h-[540px] overflow-y-auto pr-1">
              {pickerUnits.map((u) => (
                <div
                  key={u.id}
                  className="p-2.5 rounded-xl bg-surface-950 border border-surface-800 flex items-center justify-between gap-2"
                >
                  <div className="min-w-0">
                    <p className="font-bold text-sm text-white truncate">{u.name}</p>
                    <p className="text-[11px] text-slate-400 truncate">
                      {u.unit_code} · {u.keywords.slice(0, 2).join(', ')}
                    </p>
                  </div>
                  <div className="flex flex-wrap gap-1 shrink-0 justify-end">
                    {u.point_values.map((pts, idx) => (
                      <button
                        key={`${u.id}-${pts}`}
                        type="button"
                        onClick={() => addUnitToTeam(activeTeam.id, u, idx)}
                        className="px-2 py-1 rounded-lg bg-emerald-600/20 hover:bg-emerald-500 text-emerald-300 hover:text-slate-950 border border-emerald-500/40 text-xs font-mono font-bold transition"
                      >
                        +{pts}
                      </button>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          </section>
        </div>
      )}
    </div>
  );
}
