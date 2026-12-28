'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import {
  AlertTriangle,
  Briefcase,
  CheckCircle2,
  Copy,
  DownloadCloud,
  Loader2,
  Play,
  Plus,
  Search,
  Share2,
  Sparkles,
  Trash2,
  Users,
  Wand2,
  WifiOff,
  X,
} from 'lucide-react';
import { useApp } from '@/context/AppContext';
import { clientFetchFeaturedUnits, clientSearchGlobalUnits } from '@/lib/catalog-client';
import { calculateThemeTeam, POINT_LIMIT_OPTIONS } from '@/lib/match-rules';
import { decodeSharedTeam, encodeSharedTeam } from '@/lib/team-share';
import { FormatLegality, Unit } from '@/types/heroclix';

interface TeamBuilderProps {
  units: Unit[];
}

export function TeamBuilder({ units }: TeamBuilderProps) {
  const router = useRouter();
  const {
    hydrated,
    teams,
    activeTeamId,
    setActiveTeamId,
    createTeam,
    importTeam,
    deleteTeam,
    addUnitToTeam,
    removeMemberFromTeam,
    updateTeamMeta,
    startMatchFromTeam,
    showToast,
    customPhotos,
    customUnits,
    ownedUnitIds,
    cacheTeamUnitsOffline,
    isTeamCachedOffline,
  } = useApp();

  const [newTeamName, setNewTeamName] = useState('');
  const [newPointLimit, setNewPointLimit] = useState(300);
  const [newFormat, setNewFormat] = useState<FormatLegality>('Modern');
  const [pickerQuery, setPickerQuery] = useState('');
  const [pickerOnlyOwned, setPickerOnlyOwned] = useState(false);
  const [pickerOnlyCustom, setPickerOnlyCustom] = useState(false);
  const [pointLimitDraft, setPointLimitDraft] = useState<string>('300');
  const [liveFeaturedUnits, setLiveFeaturedUnits] = useState<Unit[]>(units);
  const [pickerRemoteUnits, setPickerRemoteUnits] = useState<Unit[] | null>(null);
  const [suggestMode, setSuggestMode] = useState(false);
  const [suggestLoading, setSuggestLoading] = useState(false);
  const [suggestedUnits, setSuggestedUnits] = useState<Unit[] | null>(null);
  const [cachingOffline, setCachingOffline] = useState(false);
  const importedRef = useRef(false);

  useEffect(() => {
    let cancelled = false;
    clientFetchFeaturedUnits().then((list) => {
      if (!cancelled && list.length > 0) setLiveFeaturedUnits(list);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  // Auto-import shared team when opening /teams?import=<code>
  useEffect(() => {
    if (!hydrated || importedRef.current) return;
    const params = new URLSearchParams(window.location.search);
    const code = params.get('import');
    if (!code) return;
    importedRef.current = true;
    const decoded = decodeSharedTeam(code);
    if (decoded) {
      importTeam(decoded);
    } else {
      showToast('El enlace del equipo compartido no es válido');
    }
    router.replace('/teams');
  }, [hydrated, importTeam, router, showToast]);

  useEffect(() => {
    const trimmed = pickerQuery.trim();
    if (trimmed.length < 2) {
      setPickerRemoteUnits(null);
      return;
    }
    let cancelled = false;
    const controller = new AbortController();
    const timer = setTimeout(() => {
      clientSearchGlobalUnits({ q: trimmed }, controller.signal)
        .then((d) => {
          if (!cancelled && Array.isArray(d.units)) {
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

  const remainingPoints = activeTeam ? Math.max(0, activeTeam.pointLimit - totalPoints) : 0;

  // Calculate Theme Team (shared keywords across all members) & TTPC
  const { sharedKeywords, ttpcUses } = useMemo(() => {
    if (!activeTeam) return { sharedKeywords: [] as string[], ttpcUses: 0 };
    return calculateThemeTeam(activeTeam.members, activeTeam.pointLimit);
  }, [activeTeam]);

  // Primary theme keyword candidate (if 1 member, use its first keyword; if 2+, use shared keyword)
  const themeKeywordTarget = useMemo(() => {
    if (sharedKeywords.length > 0) return sharedKeywords[0];
    if (activeTeam && activeTeam.members.length === 1) {
      return activeTeam.members[0].keywords[0] ?? null;
    }
    return null;
  }, [sharedKeywords, activeTeam]);

  // Format legality check for members
  const illegalMembers = useMemo(() => {
    if (!activeTeam) return [];
    const unitLookup = new Map<string, Unit>();
    for (const u of units) unitLookup.set(u.id, u);
    for (const u of liveFeaturedUnits) unitLookup.set(u.id, u);
    for (const u of customUnits) unitLookup.set(u.id, u);
    return activeTeam.members.filter((m) => {
      const fmts = m.formats ?? unitLookup.get(m.unitId)?.formats;
      if (!fmts || fmts.length === 0) return false;
      return !fmts.includes(activeTeam.format);
    });
  }, [activeTeam, units, liveFeaturedUnits, customUnits]);

  const handleSuggestRemaining = async () => {
    if (!activeTeam || remainingPoints <= 0) return;
    if (suggestMode) {
      setSuggestMode(false);
      setSuggestedUnits(null);
      return;
    }

    setSuggestMode(true);
    setSuggestLoading(true);
    try {
      const data = await clientSearchGlobalUnits({
        maxPoints: remainingPoints,
        format: activeTeam.format,
        keyword: themeKeywordTarget ?? undefined,
      });
      if (Array.isArray(data.units)) {
        setSuggestedUnits(data.units);
      }
    } catch {
      setSuggestedUnits(null);
    } finally {
      setSuggestLoading(false);
    }
  };

  // Reset suggestion mode and sync pointLimit draft when switching teams
  useEffect(() => {
    setSuggestMode(false);
    setSuggestedUnits(null);
    if (activeTeam) {
      setPointLimitDraft(String(activeTeam.pointLimit));
    }
  }, [activeTeam?.id, activeTeam?.pointLimit]);

  const ownedSet = useMemo(() => new Set(ownedUnitIds), [ownedUnitIds]);

  const pickerUnits = useMemo(() => {
    const baseSource =
      suggestMode && suggestedUnits
        ? suggestedUnits
        : pickerRemoteUnits ?? liveFeaturedUnits;
    const seen = new Set(customUnits.map((u) => u.id));
    const source = pickerOnlyCustom
      ? customUnits
      : [...customUnits, ...baseSource.filter((u) => !seen.has(u.id))];
    const q = pickerQuery.trim().toLowerCase();
    return source.filter((u) => {
      if (pickerOnlyCustom && !u.is_custom) return false;
      if (pickerOnlyOwned && !ownedSet.has(u.id)) return false;
      if (suggestMode && remainingPoints > 0) {
        if (!u.point_values.some((p) => p <= remainingPoints)) return false;
        if (themeKeywordTarget && !u.keywords.some((k) => k.toLowerCase() === themeKeywordTarget.toLowerCase())) {
          return false;
        }
      }
      if (activeTeam && !u.formats.includes(activeTeam.format)) {
        if (!q && !u.is_custom) return false;
      }
      if (!q) return true;
      const nameLower = u.name.toLowerCase();
      const codeLower = u.unit_code.toLowerCase();
      const kwMatch = u.keywords.some((k) => k.toLowerCase().includes(q));
      return /\d/.test(q)
        ? nameLower.includes(q) || codeLower.includes(q)
        : nameLower.includes(q) || kwMatch;
    });
  }, [
    liveFeaturedUnits,
    pickerRemoteUnits,
    suggestedUnits,
    customUnits,
    suggestMode,
    remainingPoints,
    themeKeywordTarget,
    pickerQuery,
    pickerOnlyOwned,
    pickerOnlyCustom,
    ownedSet,
    activeTeam,
  ]);

  const handleCreate = (e: React.FormEvent) => {
    e.preventDefault();
    createTeam(newTeamName || `Equipo ${teams.length + 1}`, newPointLimit, newFormat);
    setNewTeamName('');
  };

  const handleCopyTeam = () => {
    if (!activeTeam) return;
    const lines = [
      `🛡️ Equipo: ${activeTeam.name} (${totalPoints}/${activeTeam.pointLimit} pts · ${activeTeam.format})`,
      sharedKeywords.length > 0
        ? `✨ Theme Team: ${sharedKeywords.join(', ')} (+${activeTeam.members.length} iniciativa · ${ttpcUses} TTPC)`
        : 'Sin Theme Team',
      '---',
      ...activeTeam.members.map(
        (m) => `• ${m.name} [${m.unitCode}] - ${m.selectedPoints} pts (Clic ${m.startingClick})`
      ),
    ];
    navigator.clipboard?.writeText(lines.join('\n')).then(() => {
      showToast('Lista de equipo copiada para WhatsApp / texto');
    });
  };

  const handleShareLink = () => {
    if (!activeTeam || activeTeam.members.length === 0) return;
    const code = encodeSharedTeam(activeTeam);
    const url = `${window.location.origin}/teams?import=${code}`;
    navigator.clipboard?.writeText(url).then(() => {
      showToast('Link para compartir equipo copiado al portapapeles');
    });
  };

  const handleCacheOffline = async () => {
    if (!activeTeam || activeTeam.members.length === 0) return;
    setCachingOffline(true);
    try {
      await cacheTeamUnitsOffline(activeTeam);
    } finally {
      setCachingOffline(false);
    }
  };

  const handleStartMatch = () => {
    if (!activeTeam || activeTeam.members.length === 0) return;
    startMatchFromTeam(activeTeam);
    router.push('/play');
  };

  const overLimit = activeTeam ? totalPoints > activeTeam.pointLimit : false;
  const pct = activeTeam ? Math.min(100, (totalPoints / Math.max(1, activeTeam.pointLimit)) * 100) : 0;
  const teamOfflineReady = activeTeam ? isTeamCachedOffline(activeTeam) : false;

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
              Armá fuerzas por puntos y formato, detectá Theme Teams + TTPC, compartí por link y
              guardá tus diales offline para torneos.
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
            {POINT_LIMIT_OPTIONS.map((pts) => (
              <option key={pts} value={pts}>
                {pts} pts
              </option>
            ))}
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
                    min={50}
                    max={5000}
                    value={pointLimitDraft}
                    onChange={(e) => {
                      setPointLimitDraft(e.target.value);
                      const parsed = Number(e.target.value);
                      if (parsed >= 50 && parsed <= 5000) {
                        updateTeamMeta(activeTeam.id, { pointLimit: parsed });
                      }
                    }}
                    onBlur={() => {
                      const parsed = Number(pointLimitDraft);
                      const safe = parsed >= 50 && parsed <= 5000 ? parsed : 300;
                      setPointLimitDraft(String(safe));
                      updateTeamMeta(activeTeam.id, { pointLimit: safe });
                    }}
                    className="w-20 bg-surface-950 border border-surface-700 rounded-md px-2 py-0.5 text-slate-200 font-mono"
                  />
                  <span>pts</span>
                </div>
              </div>

              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={handleShareLink}
                  disabled={activeTeam.members.length === 0}
                  className="p-2 rounded-xl bg-indigo-600/20 hover:bg-indigo-600/35 disabled:opacity-40 border border-indigo-500/40 text-indigo-300"
                  title="Copiar link para compartir equipo"
                >
                  <Share2 className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={handleCopyTeam}
                  className="p-2 rounded-xl bg-surface-800 hover:bg-surface-700 border border-surface-700 text-slate-200"
                  title="Copiar lista de texto para WhatsApp"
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

            {/* Points Bar + Theme Team + TTPC + Legality Warnings */}
            <div className="p-3.5 rounded-xl bg-surface-950 border border-surface-800 space-y-2.5">
              <div className="flex items-center justify-between text-sm font-bold">
                <span className={overLimit ? 'text-rose-400 flex items-center gap-1.5' : 'text-white'}>
                  {overLimit && <AlertTriangle className="w-4 h-4" />}
                  Total: {totalPoints} / {activeTeam.pointLimit} pts
                  {!overLimit && remainingPoints > 0 && (
                    <span className="text-xs font-normal text-slate-400 ml-1.5">
                      (sobran {remainingPoints})
                    </span>
                  )}
                </span>
                <span className="text-xs font-mono text-slate-400">
                  {activeTeam.members.length} figuras ·{' '}
                  {Math.max(1, Math.floor(activeTeam.pointLimit / 100))} acc/turno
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
                    <span className="font-bold">Theme Team:</span>
                    {sharedKeywords.map((kw) => (
                      <span
                        key={kw}
                        className="px-2 py-0.5 rounded-md bg-emerald-500/20 border border-emerald-500/40 font-bold"
                      >
                        {kw} (+{activeTeam.members.length} init)
                      </span>
                    ))}
                    <span className="px-2 py-0.5 rounded-md bg-sky-500/15 border border-sky-500/40 text-sky-300 font-bold">
                      {ttpcUses} TTPC
                    </span>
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

              {illegalMembers.length > 0 && (
                <div className="p-2.5 rounded-lg bg-amber-500/10 border border-amber-500/40 text-xs text-amber-200 flex items-start gap-2">
                  <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-amber-400" />
                  <span>
                    <strong>Aviso de formato ({activeTeam.format}):</strong>{' '}
                    {illegalMembers.map((m) => m.name).join(', ')} podría(n) no ser legal(es) en
                    este formato.
                  </span>
                </div>
              )}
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
                        href={`/unit?id=${encodeURIComponent(m.unitId)}`}
                        className="font-bold text-sm text-white hover:text-sky-300 truncate block"
                      >
                        {m.name}
                      </Link>
                      <p className="text-[11px] text-slate-400 truncate">
                        {m.unitCode} · Clic inicial {m.startingClick} ·{' '}
                        {m.keywords.slice(0, 3).join(', ')}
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

            {/* Launch Match + Offline Tournament Cache Buttons */}
            <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5">
              <button
                type="button"
                disabled={activeTeam.members.length === 0}
                onClick={handleStartMatch}
                className="sm:col-span-8 py-3 rounded-xl bg-emerald-500 hover:bg-emerald-400 disabled:opacity-40 text-slate-950 font-black text-sm flex items-center justify-center gap-2 transition shadow-lg shadow-emerald-500/20"
              >
                <Play className="w-4 h-4 fill-current" />
                Jugar con este Equipo
              </button>
              <button
                type="button"
                disabled={activeTeam.members.length === 0 || cachingOffline}
                onClick={handleCacheOffline}
                className={`sm:col-span-4 py-3 px-3 rounded-xl border text-xs font-bold flex items-center justify-center gap-1.5 transition disabled:opacity-40 ${
                  teamOfflineReady
                    ? 'bg-emerald-500/15 border-emerald-500/50 text-emerald-300'
                    : 'bg-surface-800 hover:bg-surface-700 border-surface-700 text-slate-200'
                }`}
                title="Descarga y guarda todos los diales de este equipo en tu dispositivo para usar sin señal"
              >
                {cachingOffline ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : teamOfflineReady ? (
                  <WifiOff className="w-4 h-4" />
                ) : (
                  <DownloadCloud className="w-4 h-4" />
                )}
                {teamOfflineReady ? 'Listo Offline ✓' : 'Guardar Offline'}
              </button>
            </div>
          </section>

          {/* Right Panel: Quick Unit Picker + Remaining Points Assistant */}
          <section className="lg:col-span-5 bg-surface-900 border border-surface-700/80 rounded-2xl p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="font-black text-sm uppercase tracking-wider text-sky-400">
                Agregar Figuras ({activeTeam.format})
              </h2>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setPickerOnlyCustom((v) => !v)}
                  className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border text-[11px] font-bold transition ${
                    pickerOnlyCustom
                      ? 'bg-purple-500/20 border-purple-400 text-purple-200'
                      : 'bg-surface-950 border-surface-700 text-slate-400 hover:text-white'
                  }`}
                >
                  Emuladas ({customUnits.length})
                </button>
                <button
                  type="button"
                  onClick={() => setPickerOnlyOwned((v) => !v)}
                  className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border text-[11px] font-bold transition ${
                    pickerOnlyOwned
                      ? 'bg-emerald-500/20 border-emerald-400 text-emerald-200'
                      : 'bg-surface-950 border-surface-700 text-slate-400 hover:text-white'
                  }`}
                >
                  <Briefcase className="w-3 h-3" />
                  Maletín ({ownedUnitIds.length})
                </button>
              </div>
            </div>

            {/* Remaining Points Theme Assistant */}
            {remainingPoints > 0 && (
              <button
                type="button"
                onClick={handleSuggestRemaining}
                className={`w-full py-2 px-3 rounded-xl border text-xs font-bold flex items-center justify-between gap-2 transition ${
                  suggestMode
                    ? 'bg-amber-500/20 border-amber-400 text-amber-200'
                    : 'bg-indigo-500/15 hover:bg-indigo-500/25 border-indigo-500/40 text-indigo-200'
                }`}
              >
                <span className="flex items-center gap-1.5">
                  {suggestLoading ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Wand2 className="w-3.5 h-3.5" />
                  )}
                  {suggestMode
                    ? `Mostrando sugerencias ≤ ${remainingPoints} pts${
                        themeKeywordTarget ? ` (${themeKeywordTarget})` : ''
                      }`
                    : `Sugerir figuras (${
                        themeKeywordTarget ? `${themeKeywordTarget} · ` : ''
                      }≤ ${remainingPoints} pts)`}
                </span>
                {suggestMode && <X className="w-3.5 h-3.5" />}
              </button>
            )}

            <div className="relative">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={pickerQuery}
                onChange={(e) => setPickerQuery(e.target.value)}
                placeholder="Buscar figura por nombre, código o keyword..."
                className="w-full pl-9 pr-3 py-2 rounded-xl bg-surface-950 border border-surface-700 text-xs text-white focus:outline-none focus:border-sky-400"
              />
            </div>

            <div className="space-y-2 max-h-[520px] overflow-y-auto pr-1">
              {pickerUnits.length === 0 ? (
                <p className="text-xs text-slate-400 text-center py-6">
                  {pickerOnlyOwned
                    ? 'No hay figuras de Mi Maletín que coincidan. Marcá tus miniaturas desde el buscador.'
                    : 'Sin resultados para este filtro.'}
                </p>
              ) : (
                pickerUnits.slice(0, 80).map((u) => (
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
                          key={`${u.id}-${pts}-${idx}`}
                          type="button"
                          onClick={() => addUnitToTeam(activeTeam.id, u, idx)}
                          className="px-2 py-1 rounded-lg bg-emerald-600/20 hover:bg-emerald-500 text-emerald-300 hover:text-slate-950 border border-emerald-500/40 text-xs font-mono font-bold transition"
                        >
                          +{pts}
                        </button>
                      ))}
                    </div>
                  </div>
                ))
              )}
            </div>
          </section>
        </div>
      )}
    </div>
  );
}
