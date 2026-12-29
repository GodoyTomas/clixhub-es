'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import {
  AlertTriangle,
  Backpack,
  Briefcase,
  CheckCircle2,
  Copy,
  Download,
  DownloadCloud,
  HardDrive,
  Loader2,
  Play,
  Plus,
  QrCode,
  RefreshCw,
  Search,
  Share2,
  ShieldCheck,
  Sparkles,
  Trash2,
  Upload,
  Users,
  Wand2,
  WifiOff,
  X,
} from 'lucide-react';
import { useApp } from '@/context/AppContext';
import {
  clientFetchFeaturedUnits,
  clientFetchUnitDetail,
  clientFetchUnitsByExpansion,
  clientSearchEquipment,
  clientSearchGlobalUnits,
} from '@/lib/catalog-client';
import { calculateThemeTeam, POINT_LIMIT_OPTIONS } from '@/lib/match-rules';
import {
  parseEquipmentFromCustomText,
  parseEquipmentFromUnit,
} from '@/lib/equipment-effects';
import { PAC_BY_ID } from '@/data/pac-powers';
import { decodeSharedTeam, encodeSharedTeam } from '@/lib/team-share';
import { FORMAT_META, validateTeamFormat } from '@/lib/format-validator';
import { FormatLegality, PowerSlot, Unit } from '@/types/heroclix';
import { getReadableSpanishText } from '@/lib/translator';
import { FigureThumbnail } from './FigureThumbnail';
import { TeamQrModal } from './TeamQrModal';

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
    addSidelineToTeam,
    removeSidelineFromTeam,
    addEquipmentToTeam,
    removeEquipmentFromTeam,
    toggleEquipmentFree,
    assignEquipmentToMember,
    updateTeamEquipment,
    updateTeamMeta,
    startMatchFromTeam,
    showToast,
    customPhotos,
    customUnits,
    offlineUnitCache,
    ownedUnitIds,
    cacheTeamUnitsOffline,
    isTeamCachedOffline,
    exportUserData,
    importUserData,
  } = useApp();
  const backupInputRef = useRef<HTMLInputElement | null>(null);

  const [newTeamName, setNewTeamName] = useState('');
  const [newPointLimit, setNewPointLimit] = useState(300);
  const [newFormat, setNewFormat] = useState<FormatLegality>('Modern');
  const [pickerMode, setPickerMode] = useState<'main' | 'sideline' | 'equipment'>('main');
  const [pickerQuery, setPickerQuery] = useState('');
  const [pickerOnlyOwned, setPickerOnlyOwned] = useState(false);
  const [pickerOnlyCustom, setPickerOnlyCustom] = useState(false);
  const [pickerOnlyTeamUp, setPickerOnlyTeamUp] = useState(false);
  const [pickerOnlyLegacy, setPickerOnlyLegacy] = useState(false);
  const [teamUpCatalog, setTeamUpCatalog] = useState<Unit[] | null>(null);
  const [legacyCatalog, setLegacyCatalog] = useState<Unit[] | null>(null);
  const [loadingSpecialCatalog, setLoadingSpecialCatalog] = useState(false);
  const [motBatmans, setMotBatmans] = useState<Unit[] | null>(null);
  const [loadingMotBatmans, setLoadingMotBatmans] = useState(false);
  const [equipmentCatalog, setEquipmentCatalog] = useState<Unit[]>([]);
  const [loadingEquipment, setLoadingEquipment] = useState(false);
  const [addingEquipmentId, setAddingEquipmentId] = useState<string | null>(null);
  const [editingDeckEqId, setEditingDeckEqId] = useState<string | null>(null);
  const [customEqName, setCustomEqName] = useState('');
  const [customEqPts, setCustomEqPts] = useState(5);
  const [customEqFree, setCustomEqFree] = useState(false);
  const [customEqSlot, setCustomEqSlot] = useState<PowerSlot | 'none'>('damage');
  const [customEqDelta, setCustomEqDelta] = useState(1);
  const [customEqEffect, setCustomEqEffect] = useState('');
  const [pointLimitDraft, setPointLimitDraft] = useState<string>('300');
  const [liveFeaturedUnits, setLiveFeaturedUnits] = useState<Unit[]>(units);
  const [pickerRemoteUnits, setPickerRemoteUnits] = useState<Unit[] | null>(null);
  const [suggestMode, setSuggestMode] = useState(false);
  const [suggestLoading, setSuggestLoading] = useState(false);
  const [suggestedUnits, setSuggestedUnits] = useState<Unit[] | null>(null);
  const [cachingOffline, setCachingOffline] = useState(false);
  const [qrModalMode, setQrModalMode] = useState<'share' | 'import' | null>(null);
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
    if (!pickerOnlyTeamUp && !pickerOnlyLegacy) return;
    if (pickerOnlyTeamUp && teamUpCatalog !== null && !pickerOnlyLegacy) return;
    if (pickerOnlyLegacy && legacyCatalog !== null && !pickerOnlyTeamUp) return;
    if (teamUpCatalog !== null && legacyCatalog !== null) return;
    let cancelled = false;
    setLoadingSpecialCatalog(true);
    clientSearchGlobalUnits({})
      .then((d) => {
        if (!cancelled && Array.isArray(d.units)) {
          setTeamUpCatalog(d.units.filter((u) => Boolean(u.is_team_up_card)));
          setLegacyCatalog(d.units.filter((u) => Boolean(u.is_legacy_card)));
        }
      })
      .catch(() => {})
      .finally(() => {
        if (!cancelled) setLoadingSpecialCatalog(false);
      });
    return () => {
      cancelled = true;
    };
  }, [pickerOnlyTeamUp, pickerOnlyLegacy, teamUpCatalog, legacyCatalog]);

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

  useEffect(() => {
    if (pickerMode !== 'equipment') return;
    let cancelled = false;
    const controller = new AbortController();
    const timer = setTimeout(() => {
      setLoadingEquipment(true);
      clientSearchEquipment(pickerQuery.trim(), undefined, controller.signal)
        .then((list) => {
          if (!cancelled) setEquipmentCatalog(list);
        })
        .catch(() => {})
        .finally(() => {
          if (!cancelled) setLoadingEquipment(false);
        });
    }, 220);
    return () => {
      cancelled = true;
      clearTimeout(timer);
      controller.abort();
    };
  }, [pickerMode, pickerQuery]);

  const handleAddOfficialEquipment = async (eq: Unit, freeCost: boolean) => {
    if (!activeTeam) return;
    setAddingEquipmentId(eq.id);
    const pts = eq.point_values[0] ?? 0;
    try {
      const detail = await clientFetchUnitDetail(eq.id);
      if (detail) {
        const parsed = parseEquipmentFromUnit(detail);
        addEquipmentToTeam(activeTeam.id, {
          unitId: eq.id,
          unitCode: eq.unit_code,
          name: `${eq.name} [${eq.expansion_code.toUpperCase()}]`,
          points: pts,
          freeCost,
          effect: parsed.effect,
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
          constructFreeWithKeyword: parsed.constructFreeWithKeyword,
          powerBoostNotes: parsed.powerBoostNotes,
          imageUrl: eq.image_url,
        });
        return;
      }
    } catch {
      // fallback below
    } finally {
      setAddingEquipmentId(null);
    }
    addEquipmentToTeam(activeTeam.id, {
      unitId: eq.id,
      unitCode: eq.unit_code,
      name: `${eq.name} [${eq.expansion_code.toUpperCase()}]`,
      points: pts,
      freeCost,
      effect: `Equipamiento oficial (${eq.expansion_name})`,
      imageUrl: eq.image_url,
    });
  };

  const handleLoadReturnOfBruceBatmans = async () => {
    setPickerMode('sideline');
    setLoadingMotBatmans(true);
    try {
      const motUnits = await clientFetchUnitsByExpansion('mot');
      const bats = motUnits.filter((u) => /batman/i.test(u.name));
      setMotBatmans(bats);
      setPickerQuery('');
      showToast(`Se encontraron ${bats.length} Batmans de Masters of Time (Sideline 0 pts)`);
    } catch {
      showToast('No se pudieron cargar los Batmans de Masters of Time');
    } finally {
      setLoadingMotBatmans(false);
    }
  };

  const activeTeam = useMemo(
    () => teams.find((t) => t.id === activeTeamId) ?? teams[0] ?? null,
    [teams, activeTeamId]
  );

  const memberPoints = useMemo(() => {
    if (!activeTeam) return 0;
    return activeTeam.members.reduce((acc, m) => acc + m.selectedPoints, 0);
  }, [activeTeam]);

  const equipmentPoints = useMemo(() => {
    if (!activeTeam) return 0;
    return (activeTeam.equipment ?? []).reduce(
      (acc, eq) => acc + (eq.freeCost ? 0 : eq.points),
      0
    );
  }, [activeTeam]);

  const totalPoints = memberPoints + equipmentPoints;
  const hasBatmanInTeam = Boolean(
    activeTeam?.members.some(
      (m) =>
        /batman/i.test(m.name) ||
        m.expansionCode.toUpperCase() === 'MOT'
    )
  );

  const remainingPoints = activeTeam ? Math.max(0, activeTeam.pointLimit - totalPoints) : 0;

  // Calculate Theme Team (shared keywords across all members)
  const { sharedKeywords } = useMemo(() => {
    if (!activeTeam) return { sharedKeywords: [] as string[] };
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
    if (pickerMode === 'sideline' && motBatmans && !pickerQuery.trim()) {
      return motBatmans;
    }
    const baseSource =
      pickerOnlyLegacy && legacyCatalog && !pickerQuery.trim()
        ? legacyCatalog
        : pickerOnlyTeamUp && teamUpCatalog && !pickerQuery.trim()
        ? teamUpCatalog
        : suggestMode && suggestedUnits
        ? suggestedUnits
        : pickerRemoteUnits ?? liveFeaturedUnits;
    const seen = new Set(customUnits.map((u) => u.id));
    const source = pickerOnlyCustom
      ? customUnits
      : [...customUnits, ...baseSource.filter((u) => !seen.has(u.id))];
    const q = pickerQuery.trim().toLowerCase();
    return source.filter((u) => {
      if (pickerOnlyCustom && !u.is_custom) return false;
      if (pickerOnlyTeamUp && !u.is_team_up_card) return false;
      if (pickerOnlyLegacy && !u.is_legacy_card) return false;
      if (pickerOnlyOwned && !ownedSet.has(u.id)) return false;
      if (suggestMode && remainingPoints > 0 && pickerMode === 'main') {
        if (!u.point_values.some((p) => p <= remainingPoints)) return false;
        if (themeKeywordTarget && !u.keywords.some((k) => k.toLowerCase() === themeKeywordTarget.toLowerCase())) {
          return false;
        }
      }
      if (activeTeam && pickerMode === 'main' && !u.formats.includes(activeTeam.format)) {
        if (!q && !u.is_custom && !pickerOnlyTeamUp && !pickerOnlyLegacy) return false;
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
    pickerMode,
    motBatmans,
    liveFeaturedUnits,
    pickerRemoteUnits,
    teamUpCatalog,
    legacyCatalog,
    suggestedUnits,
    customUnits,
    suggestMode,
    remainingPoints,
    themeKeywordTarget,
    pickerQuery,
    pickerOnlyOwned,
    pickerOnlyCustom,
    pickerOnlyTeamUp,
    pickerOnlyLegacy,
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
        ? `✨ Theme Team: ${sharedKeywords.join(', ')} (+3 iniciativa 2d6)`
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

  const handleDownloadBackup = () => {
    const json = exportUserData();
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `clixhub-respaldo-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
    showToast('Respaldo JSON descargado (equipos, maletín y figuras emuladas)');
  };

  const handleUploadBackup = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        importUserData(reader.result);
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  const overLimit = activeTeam ? totalPoints > activeTeam.pointLimit : false;
  const pct = activeTeam ? Math.min(100, (totalPoints / Math.max(1, activeTeam.pointLimit)) * 100) : 0;
  const teamOfflineReady = activeTeam ? isTeamCachedOffline(activeTeam) : false;

  const tournamentValidation = useMemo(() => {
    if (!activeTeam) return null;
    const map = new Map<string, Unit>();
    for (const u of liveFeaturedUnits) map.set(u.id, u);
    for (const u of customUnits) map.set(u.id, u);
    for (const u of Object.values(offlineUnitCache)) map.set(u.id, u);
    if (pickerRemoteUnits) {
      for (const u of pickerRemoteUnits) map.set(u.id, u);
    }
    return validateTeamFormat({
      members: activeTeam.members,
      sideline: activeTeam.sideline ?? [],
      equipment: activeTeam.equipment ?? [],
      pointLimit: activeTeam.pointLimit,
      format: activeTeam.format,
      unitMap: map,
    });
  }, [activeTeam, liveFeaturedUnits, customUnits, offlineUnitCache, pickerRemoteUnits]);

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
          <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-emerald-500/10 border border-emerald-500/40 text-emerald-300 font-bold">
              <HardDrive className="w-3.5 h-3.5" /> Guardado automático ({teams.length} equipo{teams.length === 1 ? '' : 's'})
            </span>
            <button
              type="button"
              onClick={() => setQrModalMode('import')}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-sky-500/15 hover:bg-sky-500/30 border border-sky-400/50 text-sky-200 font-bold"
              title="Escanear código QR o pegar código de equipo de un amigo"
            >
              <QrCode className="w-3.5 h-3.5 text-sky-300" /> Importar QR
            </button>
            <button
              type="button"
              onClick={handleDownloadBackup}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-surface-800 hover:bg-surface-700 border border-surface-700 text-slate-200 font-bold"
              title="Descargar archivo de respaldo con todos tus equipos"
            >
              <Download className="w-3.5 h-3.5 text-sky-400" /> Respaldar
            </button>
            <button
              type="button"
              onClick={() => backupInputRef.current?.click()}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-surface-800 hover:bg-surface-700 border border-surface-700 text-slate-200 font-bold"
              title="Restaurar equipos desde un archivo JSON"
            >
              <Upload className="w-3.5 h-3.5 text-amber-400" /> Restaurar
            </button>
            <input
              ref={backupInputRef}
              type="file"
              accept="application/json,.json"
              onChange={handleUploadBackup}
              className="hidden"
            />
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
              const pts =
                t.members.reduce((s, m) => s + m.selectedPoints, 0) +
                (t.equipment ?? []).reduce((s, e) => s + (e.freeCost ? 0 : e.points), 0);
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
                  onClick={() => setQrModalMode('share')}
                  disabled={activeTeam.members.length === 0}
                  className="px-2.5 py-2 rounded-xl bg-sky-500/20 hover:bg-sky-500/35 disabled:opacity-40 border border-sky-400/60 text-sky-200 text-xs font-black flex items-center gap-1"
                  title="Generar Código QR offline para compartir con tu rival"
                >
                  <QrCode className="w-4 h-4" /> QR
                </button>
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
                  {activeTeam.members.length} figs ({memberPoints} pts)
                  {equipmentPoints > 0 ? ` + ${equipmentPoints} eq` : ''}
                  {(activeTeam.sideline?.length ?? 0) > 0
                    ? ` · ${activeTeam.sideline!.length} sideline (0 pts)`
                    : ''}{' '}
                  · {Math.max(1, Math.floor(activeTeam.pointLimit / 100))} acc/turno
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

              {/* Official HeroClix 2026-2027 Tournament Format Validator */}
              {tournamentValidation && (
                <div
                  className={`p-2.5 rounded-xl border text-xs space-y-1.5 ${
                    tournamentValidation.isLegal
                      ? 'bg-emerald-950/35 border-emerald-500/45 text-emerald-200'
                      : tournamentValidation.errors.length > 0
                      ? 'bg-rose-950/35 border-rose-500/50 text-rose-200'
                      : 'bg-amber-950/30 border-amber-500/40 text-amber-200'
                  }`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-black flex items-center gap-1.5">
                      <ShieldCheck className="w-4 h-4 shrink-0" />
                      {tournamentValidation.isLegal
                        ? `✅ LEGAL EN ${FORMAT_META[tournamentValidation.format].label.toUpperCase()}`
                        : tournamentValidation.errors.length > 0
                        ? `❌ ${tournamentValidation.errors.length} error(es) de legalidad (${FORMAT_META[tournamentValidation.format].badge})`
                        : `⚠️ Revisar formato ${FORMAT_META[tournamentValidation.format].badge}`}
                    </span>
                    <span className="text-[10px] font-mono text-slate-300">
                      Primes: {tournamentValidation.stats.primeCount}/1 · Sideline:{' '}
                      {tournamentValidation.stats.sidelineCount}/
                      {tournamentValidation.stats.maxSidelineAllowed}
                      {tournamentValidation.stats.teamUpCount > 0
                        ? ` · 🤝 Team-Up: ${tournamentValidation.stats.teamUpCount}`
                        : ''}
                      {tournamentValidation.stats.legacyCount > 0
                        ? ` · 🏛️ Legacy: ${tournamentValidation.stats.legacyCount}`
                        : ''}
                    </span>
                  </div>
                  <p className="text-[10px] text-slate-300/90">
                    {FORMAT_META[tournamentValidation.format].summary}
                  </p>
                  {tournamentValidation.errors.map((err) => (
                    <div
                      key={err.id}
                      className="text-[11px] bg-rose-950/60 border border-rose-500/40 rounded-lg px-2 py-1 text-rose-100"
                    >
                      <strong>• {err.title}:</strong> {err.detail}
                    </div>
                  ))}
                  {tournamentValidation.warnings.map((warn) => (
                    <div
                      key={warn.id}
                      className="text-[11px] bg-amber-950/50 border border-amber-500/40 rounded-lg px-2 py-1 text-amber-100"
                    >
                      <strong>⚠️ {warn.title}:</strong> {warn.detail}
                    </div>
                  ))}
                </div>
              )}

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
                        {kw} (+3 init 2d6)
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
                    <FigureThumbnail
                      src={customPhotos[m.unitId] || m.imageUrl}
                      name={m.name}
                      code={m.unitCode}
                      size="md"
                    />
                    <div className="flex-1 min-w-0">
                      <Link
                        href={`/unit?id=${encodeURIComponent(m.unitId)}`}
                        className="font-bold text-sm text-white hover:text-sky-300 flex items-center gap-1.5 min-w-0"
                      >
                        <span className="truncate">{m.name}</span>
                        {m.isTeamUpCard && (
                          <span className="px-1.5 py-0.5 rounded bg-sky-500/25 border border-sky-400/70 text-sky-200 text-[9px] font-black shrink-0">
                            🤝 TEAM-UP
                          </span>
                        )}
                        {m.isLegacyCard && (
                          <span className="px-1.5 py-0.5 rounded bg-amber-500/25 border border-amber-400/70 text-amber-200 text-[9px] font-black shrink-0">
                            🏛️ LEGACY
                          </span>
                        )}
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

            {/* Sideline / Reemplazos (0 pts — Return of Bruce Wayne, Shifting Focus, Alter Ego) */}
            <div className="p-3.5 rounded-xl bg-surface-950 border border-indigo-500/35 space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="text-xs font-black uppercase tracking-wider text-indigo-300 flex items-center gap-1.5">
                    <RefreshCw className="w-3.5 h-3.5" /> Sideline / Reemplazos ({activeTeam.sideline?.length ?? 0}) · 0 pts
                  </h3>
                  <p className="text-[11px] text-slate-400">
                    Figuras de recambio (ej. <em>Return of Bruce Wayne</em>, <em>Shifting Focus</em>, <em>Alter Ego</em>). <strong>No consumen puntos de equipo.</strong>
                  </p>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {hasBatmanInTeam && (
                    <button
                      type="button"
                      onClick={handleLoadReturnOfBruceBatmans}
                      disabled={loadingMotBatmans}
                      className="px-2.5 py-1.5 rounded-xl bg-indigo-500/20 hover:bg-indigo-500/35 border border-indigo-400/50 text-indigo-200 text-[11px] font-bold flex items-center gap-1"
                    >
                      {loadingMotBatmans ? (
                        <Loader2 className="w-3 h-3 animate-spin" />
                      ) : (
                        <RefreshCw className="w-3 h-3" />
                      )}
                      Ver Batmans MOT (Return of Bruce Wayne)
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      setMotBatmans(null);
                      setPickerMode('sideline');
                    }}
                    className="px-2.5 py-1.5 rounded-xl bg-surface-800 hover:bg-surface-700 border border-surface-700 text-slate-200 text-[11px] font-bold"
                  >
                    + Buscar Sideline
                  </button>
                </div>
              </div>

              {(activeTeam.sideline?.length ?? 0) > 0 && (
                <div className="space-y-1.5">
                  {activeTeam.sideline!.map((sl) => (
                    <div
                      key={sl.instanceId}
                      className="flex items-center justify-between gap-2.5 p-2 rounded-xl bg-surface-900 border border-indigo-500/25 text-xs"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <FigureThumbnail
                          src={customPhotos[sl.unitId] || sl.imageUrl}
                          name={sl.name}
                          code={sl.unitCode}
                          size="sm"
                        />
                        <div className="min-w-0">
                          <Link
                            href={`/unit?id=${encodeURIComponent(sl.unitId)}`}
                            className="font-bold text-white hover:text-indigo-300 truncate block"
                          >
                            {sl.name}
                          </Link>
                          <p className="text-[10px] text-slate-400 font-mono">
                            {sl.unitCode} · Línea {sl.selectedPoints} pts (C{sl.startingClick})
                          </p>
                        </div>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <span className="px-2 py-0.5 rounded-md bg-indigo-500/20 border border-indigo-400/40 text-indigo-200 font-mono text-[10px] font-black">
                          0 pts (Sideline)
                        </span>
                        <button
                          type="button"
                          onClick={() => removeSidelineFromTeam(activeTeam.id, sl.instanceId)}
                          className="p-1 rounded-lg hover:bg-rose-950 text-slate-400 hover:text-rose-400"
                          title="Quitar de Sideline"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Team Equipment / Weapons (Paid or Free 0 pts) */}
            <div className="p-3.5 rounded-xl bg-surface-950 border border-amber-500/35 space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="text-xs font-black uppercase tracking-wider text-amber-300 flex items-center gap-1.5">
                    <Backpack className="w-3.5 h-3.5" /> Equipamiento / Armas ({activeTeam.equipment?.length ?? 0}) · {equipmentPoints} pts
                  </h3>
                  <p className="text-[11px] text-slate-400">
                    Agregá armas u objetos equipables (consumiendo puntos o marcados como <strong>Gratis 0 pts</strong>) y pre-equipalos a tus figuras.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setPickerMode('equipment')}
                  className="px-2.5 py-1.5 rounded-xl bg-amber-500/20 hover:bg-amber-500/35 border border-amber-400/50 text-amber-200 text-[11px] font-bold"
                >
                  + Agregar Armas / Equipo
                </button>
              </div>

              {(activeTeam.equipment?.length ?? 0) > 0 && (
                <div className="space-y-2">
                  {activeTeam.equipment!.map((eq) => (
                    <div
                      key={eq.id}
                      className="p-2.5 rounded-xl bg-surface-900 border border-amber-500/25 flex flex-wrap items-center justify-between gap-2 text-xs"
                    >
                      <div className="flex items-center gap-2 min-w-0 flex-1">
                        {eq.imageUrl && (
                          <FigureThumbnail
                            src={eq.imageUrl}
                            name={eq.name}
                            code={eq.unitCode}
                            size="xs"
                          />
                        )}
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <p className="font-bold text-amber-200">{eq.name}</p>
                            {eq.unitCode && (
                              <span className="px-1.5 py-0.5 rounded bg-surface-800 border border-surface-700 text-[9px] font-mono text-slate-300">
                                {eq.unitCode}
                              </span>
                            )}
                          </div>
                          <p className="text-[11px] text-slate-300 whitespace-pre-line break-words leading-snug">
                            {getReadableSpanishText(eq.effect, eq.effect)}
                          </p>
                          <div className="mt-1 flex flex-wrap gap-1">
                            {(eq.grantedPowers ?? []).map((pid) => (
                              <span
                                key={pid}
                                className="px-1.5 py-0.5 rounded bg-sky-500/15 border border-sky-400/40 text-sky-200 text-[9px] font-bold"
                              >
                                ⚡ {PAC_BY_ID[pid]?.name_es.split(' (')[0] ?? pid}
                              </span>
                            ))}
                            {eq.modes && eq.modes.length > 0 && (
                              <span className="px-1.5 py-0.5 rounded bg-indigo-500/20 border border-indigo-400/50 text-indigo-200 text-[9px] font-bold">
                                {eq.wheelType === 'd6_random'
                                  ? `🎲 1d6 · ${eq.modes.length} modos`
                                  : eq.wheelType === 'dial'
                                  ? `🎛️ Dial · ${eq.modes.length} clics`
                                  : `🎡 ${eq.modes.length} modos`}{' '}
                                ({eq.modes.map((m) => m.name).join(' · ')})
                              </span>
                            )}
                            {eq.cardDeck && (
                              <button
                                type="button"
                                onClick={() =>
                                  setEditingDeckEqId((cur) => (cur === eq.id ? null : eq.id))
                                }
                                className="px-1.5 py-0.5 rounded bg-amber-500/20 hover:bg-amber-500/35 border border-amber-400/60 text-amber-100 text-[9px] font-black"
                              >
                                {eq.cardDeck.kind === 'trick_arrow'
                                  ? `🏹 ${eq.cardDeck.selected.length}/${eq.cardDeck.maxCards} Flechas (Elegir ▾)`
                                  : `📜 One-Shot: ${eq.cardDeck.selected[0]?.name ?? 'Elegir'} (Cambiar ▾)`}
                              </button>
                            )}
                            {eq.swapEquipmentOptions && eq.swapEquipmentOptions.length > 0 && (
                              <span className="px-1.5 py-0.5 rounded bg-cyan-500/15 border border-cyan-400/40 text-cyan-200 text-[9px] font-bold">
                                🔄 Cambiable ({eq.swapEquipmentOptions.length} versiones)
                              </span>
                            )}
                            {eq.constructPool && eq.constructPool.length > 0 && (
                              <span className="px-1.5 py-0.5 rounded bg-emerald-500/15 border border-emerald-400/40 text-emerald-200 text-[9px] font-bold">
                                💍 {eq.constructPool.length} Constructs
                              </span>
                            )}
                            {eq.giantReach && (
                              <span className="px-1.5 py-0.5 rounded bg-orange-500/15 border border-orange-400/40 text-orange-200 text-[9px] font-bold">
                                🔨 Giant Reach {eq.giantReach}
                              </span>
                            )}
                            {eq.sidelineEquipMinRoll && (
                              <span className="px-1.5 py-0.5 rounded bg-purple-500/20 border border-purple-400/50 text-purple-200 text-[9px] font-bold">
                                💎 Sideline Active (Tirada {eq.sidelineEquipMinRoll}+)
                              </span>
                            )}
                            {eq.healsOnClear && (
                              <span className="px-1.5 py-0.5 rounded bg-emerald-500/15 border border-emerald-400/40 text-emerald-200 text-[9px] font-bold">
                                💚 Cura al limpiar
                              </span>
                            )}
                            {eq.beginningTrigger && (
                              <span className="px-1.5 py-0.5 rounded bg-emerald-500/15 border border-emerald-400/40 text-emerald-200 text-[9px] font-bold">
                                🌅 Inicio de turno
                              </span>
                            )}
                            {eq.actionEffect && (
                              <span className="px-1.5 py-0.5 rounded bg-purple-500/15 border border-purple-400/40 text-purple-200 text-[9px] font-bold">
                                🎯 Acción {eq.actionEffect.kind}
                              </span>
                            )}
                            {eq.onHitEffect && (
                              <span className="px-1.5 py-0.5 rounded bg-rose-500/15 border border-rose-400/40 text-rose-200 text-[9px] font-bold">
                                💥 Efecto al impactar
                              </span>
                            )}
                          </div>
                          {eq.cardDeck && editingDeckEqId === eq.id && (
                            <div className="mt-2 p-2 rounded-lg bg-surface-950 border border-amber-500/40 space-y-1.5">
                              <p className="text-[10px] font-black text-amber-200 uppercase">
                                {eq.cardDeck.kind === 'trick_arrow'
                                  ? `Elegí hasta ${eq.cardDeck.maxCards} Trick Arrow cards (${eq.cardDeck.selected.length}/${eq.cardDeck.maxCards}):`
                                  : 'Elegí tu Utility Belt One-Shot (0 pts en Sideline):'}
                              </p>
                              <div className="grid grid-cols-1 sm:grid-cols-2 gap-1 max-h-52 overflow-y-auto pr-1">
                                {eq.cardDeck.pool.map((card) => {
                                  const isPicked = eq.cardDeck!.selected.some(
                                    (s) => s.id === card.id
                                  );
                                  return (
                                    <button
                                      key={card.id}
                                      type="button"
                                      onClick={() => {
                                        const deck = eq.cardDeck!;
                                        let nextSelected = deck.selected;
                                        if (deck.maxCards === 1) {
                                          nextSelected = [{ ...card, faceUp: deck.kind === 'one_shot' }];
                                        } else if (isPicked) {
                                          nextSelected = deck.selected.filter((s) => s.id !== card.id);
                                        } else if (deck.selected.length < deck.maxCards) {
                                          nextSelected = [
                                            ...deck.selected,
                                            { ...card, faceUp: false },
                                          ];
                                        } else {
                                          showToast(
                                            `Máximo ${deck.maxCards} cartas: desmarcá una antes de agregar otra`
                                          );
                                          return;
                                        }
                                        updateTeamEquipment(activeTeam.id, eq.id, {
                                          cardDeck: { ...deck, selected: nextSelected },
                                        });
                                      }}
                                      className={`p-1.5 rounded-lg border text-left transition ${
                                        isPicked
                                          ? 'bg-amber-500/20 border-amber-400 text-white'
                                          : 'bg-surface-900 border-surface-800 text-slate-300 hover:border-amber-500/40'
                                      }`}
                                    >
                                      <p className="text-[10px] font-black truncate">
                                        {isPicked ? '✓ ' : '+ '}
                                        {card.name}
                                      </p>
                                      <p className="text-[9px] text-slate-400 line-clamp-2 leading-tight">
                                        {card.description}
                                      </p>
                                    </button>
                                  );
                                })}
                              </div>
                            </div>
                          )}
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                        <select
                          value={eq.assignedToInstanceId ?? ''}
                          onChange={(e) =>
                            assignEquipmentToMember(activeTeam.id, eq.id, e.target.value || undefined)
                          }
                          className="bg-surface-950 border border-surface-700 rounded-lg px-2 py-1 text-[11px] text-slate-200 max-w-[155px]"
                          title="Asignar equipamiento a una figura al iniciar partida"
                        >
                          <option value="">En reserva / Mapa</option>
                          {activeTeam.members.map((m) => (
                            <option key={m.instanceId} value={m.instanceId}>
                              Equipado: {m.name}
                            </option>
                          ))}
                        </select>
                        <button
                          type="button"
                          onClick={() => toggleEquipmentFree(activeTeam.id, eq.id)}
                          className={`px-2 py-1 rounded-lg border text-[10px] font-mono font-black transition ${
                            eq.freeCost
                              ? 'bg-emerald-500/20 border-emerald-400/60 text-emerald-300'
                              : 'bg-amber-500/20 border-amber-400/60 text-amber-200'
                          }`}
                          title="Alternar entre consumir puntos de equipo o Gratis (0 pts)"
                        >
                          {eq.freeCost ? 'GRATIS (0 pts)' : `${eq.points} pts`}
                        </button>
                        <button
                          type="button"
                          onClick={() => removeEquipmentFromTeam(activeTeam.id, eq.id)}
                          className="p-1 rounded-lg hover:bg-rose-950 text-slate-400 hover:text-rose-400"
                          title="Quitar equipamiento"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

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

          {/* Right Panel: Quick Unit Picker (Main Force / Sideline 0 pts / Equipment) */}
          <section className="lg:col-span-5 bg-surface-900 border border-surface-700/80 rounded-2xl p-4 space-y-3">
            {/* 3-Tab Picker Mode */}
            <div className="grid grid-cols-3 gap-1 bg-surface-950 p-1 rounded-xl border border-surface-800">
              <button
                type="button"
                onClick={() => {
                  setPickerMode('main');
                  setMotBatmans(null);
                }}
                className={`py-1.5 px-2 rounded-lg text-[11px] font-black transition ${
                  pickerMode === 'main'
                    ? 'bg-sky-500 text-slate-950'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                + Fuerza
              </button>
              <button
                type="button"
                onClick={() => setPickerMode('sideline')}
                className={`py-1.5 px-2 rounded-lg text-[11px] font-black transition ${
                  pickerMode === 'sideline'
                    ? 'bg-indigo-500 text-white'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                🔄 Sideline (0)
              </button>
              <button
                type="button"
                onClick={() => setPickerMode('equipment')}
                className={`py-1.5 px-2 rounded-lg text-[11px] font-black transition ${
                  pickerMode === 'equipment'
                    ? 'bg-amber-500 text-slate-950'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                🎒 Armas/Eq
              </button>
            </div>

            {pickerMode !== 'equipment' ? (
              <>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h2 className="font-black text-xs uppercase tracking-wider text-sky-400">
                    {pickerMode === 'sideline'
                      ? 'Agregar a Sideline (No consume puntos)'
                      : `Agregar a Fuerza (${activeTeam.format})`}
                  </h2>
                  <div className="flex items-center gap-1.5">
                    {pickerMode === 'sideline' && (
                      <button
                        type="button"
                        onClick={handleLoadReturnOfBruceBatmans}
                        className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-indigo-500/20 border border-indigo-400/60 text-indigo-200 text-[11px] font-bold"
                      >
                        🦇 Batmans MOT
                      </button>
                    )}
                    {pickerMode === 'main' && (
                      <>
                        <button
                          type="button"
                          onClick={() => {
                            setPickerOnlyTeamUp((v) => !v);
                            setPickerOnlyLegacy(false);
                          }}
                          className={`inline-flex items-center gap-1 px-2 py-1 rounded-lg border text-[11px] font-bold transition ${
                            pickerOnlyTeamUp
                              ? 'bg-sky-500/25 border-sky-400 text-sky-200'
                              : 'bg-surface-950 border-surface-700 text-slate-400 hover:text-white'
                          }`}
                          title="Filtrar Cartas Team-Up (Cartas Alternativas oficiales · Regla: sin nombres repetidos en fuerza inicial)"
                        >
                          {loadingSpecialCatalog && pickerOnlyTeamUp && (
                            <Loader2 className="w-3 h-3 animate-spin" />
                          )}
                          🤝 Team-Up
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setPickerOnlyLegacy((v) => !v);
                            setPickerOnlyTeamUp(false);
                          }}
                          className={`inline-flex items-center gap-1 px-2 py-1 rounded-lg border text-[11px] font-bold transition ${
                            pickerOnlyLegacy
                              ? 'bg-amber-500/25 border-amber-400 text-amber-200'
                              : 'bg-surface-950 border-surface-700 text-slate-400 hover:text-white'
                          }`}
                          title="Filtrar Legacy Cards (actualizan miniaturas clásicas a reglas Modern Age · no legales en Pulp)"
                        >
                          {loadingSpecialCatalog && pickerOnlyLegacy && (
                            <Loader2 className="w-3 h-3 animate-spin" />
                          )}
                          🏛️ Legacy
                        </button>
                      </>
                    )}
                    <button
                      type="button"
                      onClick={() => setPickerOnlyCustom((v) => !v)}
                      className={`inline-flex items-center gap-1 px-2 py-1 rounded-lg border text-[11px] font-bold transition ${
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
                      className={`inline-flex items-center gap-1 px-2 py-1 rounded-lg border text-[11px] font-bold transition ${
                        pickerOnlyOwned
                          ? 'bg-emerald-500/20 border-emerald-400 text-emerald-200'
                          : 'bg-surface-950 border-surface-700 text-slate-400 hover:text-white'
                      }`}
                    >
                      <Briefcase className="w-3 h-3" />
                      ({ownedUnitIds.length})
                    </button>
                  </div>
                </div>

                {/* Remaining Points Theme Assistant */}
                {pickerMode === 'main' && remainingPoints > 0 && (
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
                    onChange={(e) => {
                      setMotBatmans(null);
                      setPickerQuery(e.target.value);
                    }}
                    placeholder={
                      pickerMode === 'sideline'
                        ? 'Buscar figura para Sideline 0 pts (ej. Batman, Spider-Man)...'
                        : 'Buscar figura por nombre, código o keyword...'
                    }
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
                            <Link
                              href={`/unit?id=${encodeURIComponent(u.id)}`}
                              className="font-bold text-sm text-white hover:text-sky-300 flex items-center gap-1.5 min-w-0"
                            >
                              <span className="truncate">{u.name}</span>
                              {u.is_team_up_card && (
                                <span className="px-1.5 py-0.5 rounded bg-sky-500/25 border border-sky-400/70 text-sky-200 text-[9px] font-black shrink-0">
                                  🤝 TEAM-UP
                                </span>
                              )}
                              {u.is_legacy_card && (
                                <span className="px-1.5 py-0.5 rounded bg-amber-500/25 border border-amber-400/70 text-amber-200 text-[9px] font-black shrink-0">
                                  🏛️ LEGACY
                                </span>
                              )}
                            </Link>
                            <p className="text-[11px] text-slate-400 truncate">
                              {u.unit_code} · {u.keywords.slice(0, 2).join(', ')}
                            </p>
                          </div>
                        </div>
                        <div className="flex flex-wrap gap-1 shrink-0 justify-end">
                          {pickerMode === 'sideline' ? (
                            <button
                              type="button"
                              onClick={() => addSidelineToTeam(activeTeam.id, u, 0)}
                              className="px-2.5 py-1 rounded-lg bg-indigo-500/20 hover:bg-indigo-500 text-indigo-200 hover:text-white border border-indigo-400/50 text-xs font-bold transition"
                            >
                              + Sideline (0)
                            </button>
                          ) : (
                            u.point_values.map((pts, idx) => (
                              <button
                                key={`${u.id}-${pts}-${idx}`}
                                type="button"
                                onClick={() => addUnitToTeam(activeTeam.id, u, idx)}
                                title={`Agregar a ${pts} pts (Clic inicial ${u.starting_lines[idx] ?? 1})`}
                                className="px-2 py-1 rounded-lg bg-emerald-600/20 hover:bg-emerald-500 text-emerald-300 hover:text-slate-950 border border-emerald-500/40 text-xs font-mono font-bold transition"
                              >
                                +{pts} (C{u.starting_lines[idx] ?? 1})
                              </button>
                            ))
                          )}
                        </div>
                      </div>
                    ))
                  )}
                </div>
              </>
            ) : (
              /* Equipment / Weapons Catalog + Custom Creator */
              <div className="space-y-3">
                <div className="relative">
                  <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={pickerQuery}
                    onChange={(e) => setPickerQuery(e.target.value)}
                    placeholder="Buscar en TODAS las expansiones (ej. Utility Belt, Batarang, Ring, Sword)..."
                    className="w-full pl-9 pr-9 py-2 rounded-xl bg-surface-950 border border-surface-700 text-xs text-white focus:outline-none focus:border-amber-400"
                  />
                  {loadingEquipment && (
                    <Loader2 className="w-4 h-4 text-amber-400 animate-spin absolute right-3 top-1/2 -translate-y-1/2" />
                  )}
                </div>

                {/* Custom Weapon / Equipment Quick Creator */}
                <div className="p-2.5 rounded-xl bg-surface-950 border border-amber-500/35 space-y-2 text-xs">
                  <p className="font-black text-amber-300 text-[11px] uppercase">
                    Crear arma / equipamiento personalizado
                  </p>
                  <div className="flex flex-wrap gap-1.5">
                    <input
                      type="text"
                      value={customEqName}
                      onChange={(e) => setCustomEqName(e.target.value)}
                      placeholder="Nombre (ej. Espada, Batarang, Escudo)"
                      className="flex-1 min-w-[140px] bg-surface-900 border border-surface-700 rounded-lg px-2 py-1 text-white"
                    />
                    <input
                      type="number"
                      min={0}
                      max={100}
                      value={customEqFree ? 0 : customEqPts}
                      disabled={customEqFree}
                      onChange={(e) => setCustomEqPts(Math.max(0, Number(e.target.value) || 0))}
                      className="w-16 bg-surface-900 border border-surface-700 rounded-lg px-2 py-1 font-mono text-white disabled:opacity-40"
                      title="Costo en puntos"
                    />
                    <label className="flex items-center gap-1 px-2 py-1 rounded-lg bg-surface-900 border border-surface-700 text-[11px] cursor-pointer">
                      <input
                        type="checkbox"
                        checked={customEqFree}
                        onChange={(e) => setCustomEqFree(e.target.checked)}
                      />
                      Gratis (0)
                    </label>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    <select
                      value={customEqSlot}
                      onChange={(e) => setCustomEqSlot(e.target.value as PowerSlot | 'none')}
                      className="bg-surface-900 border border-surface-700 rounded-lg px-2 py-1 text-white"
                    >
                      <option value="none">Sin mod. stat</option>
                      <option value="speed">Velocidad</option>
                      <option value="attack">Ataque</option>
                      <option value="defense">Defensa</option>
                      <option value="damage">Daño</option>
                    </select>
                    {customEqSlot !== 'none' && (
                      <select
                        value={customEqDelta}
                        onChange={(e) => setCustomEqDelta(Number(e.target.value))}
                        className="bg-surface-900 border border-surface-700 rounded-lg px-2 py-1 font-mono text-white"
                      >
                        <option value={1}>+1</option>
                        <option value={2}>+2</option>
                        <option value={-1}>-1</option>
                      </select>
                    )}
                    <input
                      type="text"
                      value={customEqEffect}
                      onChange={(e) => setCustomEqEffect(e.target.value)}
                      placeholder="Efecto / poder que otorga"
                      className="flex-1 min-w-[120px] bg-surface-900 border border-surface-700 rounded-lg px-2 py-1 text-white"
                    />
                    <button
                      type="button"
                      disabled={!customEqName.trim()}
                      onClick={() => {
                        const explicitMods =
                          customEqSlot === 'none' ? {} : { [customEqSlot]: customEqDelta };
                        const parsed = parseEquipmentFromCustomText(
                          customEqName.trim(),
                          customEqEffect.trim(),
                          explicitMods
                        );
                        addEquipmentToTeam(activeTeam.id, {
                          name: customEqName.trim(),
                          points: customEqFree ? 0 : customEqPts,
                          freeCost: customEqFree,
                          effect: parsed.effect,
                          modifiers: parsed.modifiers,
                          grantedPowers: parsed.grantedPowers,
                          minRange: parsed.minRange,
                        });
                        setCustomEqName('');
                        setCustomEqEffect('');
                      }}
                      className="px-3 py-1 rounded-lg bg-amber-500 hover:bg-amber-400 disabled:opacity-40 text-slate-950 font-black"
                    >
                      Agregar
                    </button>
                  </div>
                </div>

                {/* Real HCUnits Equipment Results */}
                <div className="space-y-2 max-h-[380px] overflow-y-auto pr-1">
                  {equipmentCatalog.length === 0 && !loadingEquipment ? (
                    <p className="text-xs text-slate-400 text-center py-6">
                      Sin equipamiento encontrado para ese filtro. Podés crearlo arriba en 1 segundo.
                    </p>
                  ) : (
                    equipmentCatalog.slice(0, 60).map((eq) => {
                      const pts = eq.point_values[0] ?? 0;
                      return (
                        <div
                          key={eq.id}
                          className="p-2.5 rounded-xl bg-surface-950 border border-surface-800 hover:border-amber-500/40 transition flex items-center justify-between gap-2"
                        >
                          <div className="flex items-center gap-2 min-w-0">
                            <FigureThumbnail
                              src={eq.image_url}
                              name={eq.name}
                              code={eq.unit_code}
                              size="sm"
                            />
                            <div className="min-w-0">
                              <div className="flex items-center gap-1.5 min-w-0">
                                <p className="font-bold text-xs text-white truncate">{eq.name}</p>
                                <span className="px-1.5 py-0.5 rounded bg-amber-500/20 border border-amber-400/40 text-amber-200 text-[9px] font-mono font-black uppercase shrink-0">
                                  {eq.expansion_code}
                                </span>
                              </div>
                              <p className="text-[10px] text-slate-400 truncate">
                                {eq.unit_code} · {eq.expansion_name}
                              </p>
                            </div>
                          </div>
                          <div className="flex items-center gap-1 shrink-0">
                            {pts > 0 && (
                              <button
                                type="button"
                                disabled={addingEquipmentId === eq.id}
                                onClick={() => handleAddOfficialEquipment(eq, false)}
                                className="px-2 py-1 rounded-lg bg-amber-500/20 hover:bg-amber-500 disabled:opacity-50 text-amber-200 hover:text-slate-950 border border-amber-400/50 text-[11px] font-mono font-bold"
                              >
                                {addingEquipmentId === eq.id ? '...' : `+${pts} pts`}
                              </button>
                            )}
                            <button
                              type="button"
                              disabled={addingEquipmentId === eq.id}
                              onClick={() => handleAddOfficialEquipment(eq, true)}
                              className="px-2 py-1 rounded-lg bg-emerald-500/20 hover:bg-emerald-500 disabled:opacity-50 text-emerald-200 hover:text-slate-950 border border-emerald-400/50 text-[11px] font-bold"
                              title="Agregar sin consumir puntos de equipo (0 pts)"
                            >
                              {addingEquipmentId === eq.id ? '...' : '+Gratis (0)'}
                            </button>
                          </div>
                        </div>
                      );
                    })
                  )}
                </div>
              </div>
            )}
          </section>
        </div>
      )}

      {qrModalMode && (
        <TeamQrModal
          mode={qrModalMode}
          team={qrModalMode === 'share' && activeTeam ? activeTeam : undefined}
          onImportTeam={(decoded) => {
            importTeam({
              name: decoded.name,
              format: decoded.format,
              pointLimit: decoded.pointLimit,
              members: decoded.members,
              sideline: decoded.sideline,
              equipment: decoded.equipment,
            });
            showToast(`📱 Equipo "${decoded.name}" importado por QR`);
          }}
          onClose={() => setQrModalMode(null)}
        />
      )}
    </div>
  );
}
