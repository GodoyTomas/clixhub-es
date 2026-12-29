'use client';

import React, { useDeferredValue, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import {
  ArrowLeftRight,
  Briefcase,
  Cpu,
  Database,
  Filter,
  Loader2,
  Plus,
  RefreshCw,
  Search,
  Sparkles,
  Star,
  X,
} from 'lucide-react';
import { PAC_BY_ID, PAC_POWERS, POWER_COLOR_STYLES } from '@/data/pac-powers';
import { DEFAULT_EXPLORER_STATE, useApp } from '@/context/AppContext';
import {
  clientFetchExpansions,
  clientFetchFeaturedUnits,
  clientFetchUnitsByExpansion,
  clientSearchGlobalUnits,
} from '@/lib/catalog-client';
import { buildFigureFallbackDataUri } from '@/lib/hcunits-normalize';
import { getUnitSizeProfile } from '@/lib/size-rules';
import { getRarityVisualStyle, getTeamAbilityBadge } from '@/lib/visual-badges';
import {
  Expansion,
  FormatLegality,
  SyncStatusInfo,
  Unit,
  UnitRarity,
  Universe,
} from '@/types/heroclix';

interface UnitExplorerProps {
  initialUnits: Unit[];
  expansions: Expansion[];
  syncStatus: SyncStatusInfo;
}

const RARITY_STYLES: Record<UnitRarity, string> = {
  Common: 'bg-slate-700/90 text-slate-100',
  Uncommon: 'bg-emerald-600/30 text-emerald-200 border border-emerald-500/50',
  Rare: 'bg-slate-200/20 text-white border border-slate-300/50',
  'Super Rare': 'bg-amber-500/25 text-amber-200 border border-amber-400/60',
  Chase: 'bg-amber-900/60 text-amber-200 border border-amber-500/70',
  Prime: 'bg-emerald-500/25 text-emerald-200 border border-emerald-400',
  LE: 'bg-purple-500/25 text-purple-200 border border-purple-400/60',
  Legacy: 'bg-sky-500/25 text-sky-200 border border-sky-400/60',
};

const PAGE_SIZE = 36;

export function UnitExplorer({ initialUnits, expansions, syncStatus }: UnitExplorerProps) {
  const {
    hydrated,
    teams,
    activeTeamId,
    addUnitToTeam,
    customPhotos,
    customUnits,
    langMode,
    explorerState,
    setExplorerState,
    ownedUnitIds,
    toggleOwnedUnit,
    favoriteUnitIds,
    toggleFavoriteUnit,
    compareUnitIds,
    toggleCompareUnit,
    clearCompareUnits,
  } = useApp();

  const {
    query,
    selectedExpansion,
    selectedUniverse,
    selectedFormat,
    selectedRarity,
    selectedPower,
    maxPoints,
    onlyOwned,
    onlyFavorites,
    onlyCustom,
    sortBy,
    showFilters,
    visibleCount,
    cachedUnits,
    cachedKey,
    globalSearchActive,
    scrollY,
  } = explorerState;

  const [loadingExpansion, setLoadingExpansion] = useState(false);
  const [searchingGlobal, setSearchingGlobal] = useState(false);
  const [liveExpansions, setLiveExpansions] = useState<Expansion[]>(expansions);
  const [featuredUnits, setFeaturedUnits] = useState<Unit[]>(initialUnits);

  useEffect(() => {
    let cancelled = false;
    clientFetchExpansions().then((sets) => {
      if (!cancelled && sets.length > 0) setLiveExpansions(sets);
    });
    clientFetchFeaturedUnits().then((list) => {
      if (!cancelled && list.length > 0) setFeaturedUnits(list);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  const units = useMemo(() => {
    const base = cachedUnits ?? featuredUnits;
    if (onlyCustom) return customUnits;
    if (
      (selectedExpansion !== 'all' && selectedExpansion !== 'all_expansions') ||
      customUnits.length === 0
    ) {
      return base;
    }
    const seen = new Set(customUnits.map((u) => u.id));
    return [...customUnits, ...base.filter((u) => !seen.has(u.id))];
  }, [cachedUnits, featuredUnits, customUnits, onlyCustom, selectedExpansion]);

  const setQuery = (val: string) =>
    setExplorerState((prev) => ({ ...prev, query: val, scrollY: 0 }));
  const setSelectedExpansion = (val: string) =>
    setExplorerState((prev) => ({ ...prev, selectedExpansion: val, scrollY: 0 }));
  const setSelectedUniverse = (val: Universe | 'all') =>
    setExplorerState((prev) => ({ ...prev, selectedUniverse: val }));
  const setSelectedFormat = (val: FormatLegality | 'all') =>
    setExplorerState((prev) => ({ ...prev, selectedFormat: val }));
  const setSelectedRarity = (val: UnitRarity | 'all') =>
    setExplorerState((prev) => ({ ...prev, selectedRarity: val }));
  const setSelectedPower = (val: string) =>
    setExplorerState((prev) => ({ ...prev, selectedPower: val }));
  const setMaxPoints = (val: string) =>
    setExplorerState((prev) => ({ ...prev, maxPoints: val }));
  const toggleOnlyOwned = () =>
    setExplorerState((prev) => ({ ...prev, onlyOwned: !prev.onlyOwned, scrollY: 0 }));
  const toggleOnlyFavorites = () =>
    setExplorerState((prev) => ({ ...prev, onlyFavorites: !prev.onlyFavorites, scrollY: 0 }));
  const toggleOnlyCustom = () =>
    setExplorerState((prev) => ({ ...prev, onlyCustom: !prev.onlyCustom, scrollY: 0 }));
  const setSortBy = (val: 'name' | 'points_asc' | 'points_desc' | 'number') =>
    setExplorerState((prev) => ({ ...prev, sortBy: val }));
  const setShowFilters = (updater: (v: boolean) => boolean) =>
    setExplorerState((prev) => ({ ...prev, showFilters: updater(prev.showFilters) }));
  const setVisibleCount = (updater: number | ((c: number) => number)) =>
    setExplorerState((prev) => ({
      ...prev,
      visibleCount: typeof updater === 'function' ? updater(prev.visibleCount) : updater,
    }));

  // Restore scroll position smoothly once hydrated and units are ready
  const [scrollRestored, setScrollRestored] = useState(false);
  useEffect(() => {
    if (!hydrated || scrollRestored || loadingExpansion || searchingGlobal) return;
    if (scrollY > 0) {
      setScrollRestored(true);
      requestAnimationFrame(() => {
        window.scrollTo({ top: scrollY, behavior: 'instant' as ScrollBehavior });
      });
    } else {
      setScrollRestored(true);
    }
  }, [hydrated, scrollRestored, loadingExpansion, searchingGlobal, scrollY]);

  const rememberScroll = () => {
    const y = window.scrollY;
    setExplorerState((prev) => ({ ...prev, scrollY: y }));
    try {
      const { cachedUnits: _u, cachedKey: _k, ...serializable } = explorerState;
      sessionStorage.setItem(
        'clixhub_explorer_v1',
        JSON.stringify({ ...serializable, scrollY: y })
      );
    } catch {}
  };

  // Dynamically load ANY of the 339 expansions, ALL 339 expansions at once, or search globally!
  const isAllSetsSelected = selectedExpansion === 'all_expansions';
  const hasGlobalFilter =
    selectedExpansion === 'all' &&
    (query.trim().length >= 2 ||
      selectedUniverse !== 'all' ||
      selectedFormat !== 'all' ||
      selectedRarity !== 'all' ||
      selectedPower !== 'all' ||
      Boolean(maxPoints) ||
      onlyOwned ||
      onlyFavorites);

  useEffect(() => {
    if (!hydrated) return;

    const currentKey = isAllSetsSelected
      ? 'all_expansions'
      : selectedExpansion !== 'all'
      ? `exp:${selectedExpansion}`
      : hasGlobalFilter
      ? 'all_expansions'
      : 'featured';

    // Already cached in AppContext for this exact scope -> instant filtering with zero flicker!
    if (cachedKey === currentKey && cachedUnits !== null) {
      return;
    }

    if (selectedExpansion !== 'all' && !isAllSetsSelected) {
      let cancelled = false;
      setSearchingGlobal(false);
      setLoadingExpansion(true);
      clientFetchUnitsByExpansion(selectedExpansion)
        .then((list) => {
          if (!cancelled && Array.isArray(list)) {
            setExplorerState((prev) => ({
              ...prev,
              cachedUnits: list,
              cachedKey: currentKey,
              globalSearchActive: false,
              visibleCount: PAGE_SIZE,
            }));
          }
        })
        .finally(() => {
          if (!cancelled) setLoadingExpansion(false);
        });
      return () => {
        cancelled = true;
      };
    }

    // Load complete global catalog (ALL 339 expansions) ONCE when user picks "Todas las expansiones" OR searches/filters!
    if (isAllSetsSelected || hasGlobalFilter) {
      let cancelled = false;
      const controller = new AbortController();
      const delay = isAllSetsSelected ? 0 : 200;
      const timer = setTimeout(() => {
        setSearchingGlobal(true);
        clientSearchGlobalUnits({}, controller.signal)
          .then((data) => {
            if (!cancelled && Array.isArray(data.units)) {
              setExplorerState((prev) => ({
                ...prev,
                cachedUnits: data.units,
                cachedKey: 'all_expansions',
                globalSearchActive: Boolean(data.searchedAllExpansions),
                visibleCount: Math.max(PAGE_SIZE, prev.visibleCount),
              }));
            }
          })
          .catch(() => {})
          .finally(() => {
            if (!cancelled) setSearchingGlobal(false);
          });
      }, delay);

      return () => {
        cancelled = true;
        clearTimeout(timer);
        controller.abort();
      };
    }

    setSearchingGlobal(false);
    if (cachedUnits !== null || cachedKey !== 'featured' || globalSearchActive) {
      setExplorerState((prev) => ({
        ...prev,
        cachedUnits: null,
        cachedKey: 'featured',
        globalSearchActive: false,
        visibleCount: PAGE_SIZE,
      }));
    }
  }, [
    hydrated,
    selectedExpansion,
    isAllSetsSelected,
    hasGlobalFilter,
    cachedKey,
    cachedUnits,
    globalSearchActive,
    setExplorerState,
  ]);

  const deferredQuery = useDeferredValue(query);
  const ownedSet = useMemo(() => new Set(ownedUnitIds), [ownedUnitIds]);
  const favoriteSet = useMemo(() => new Set(favoriteUnitIds), [favoriteUnitIds]);
  const compareSet = useMemo(() => new Set(compareUnitIds), [compareUnitIds]);

  const filteredUnits = useMemo(() => {
    const q = deferredQuery.trim().toLowerCase();
    const maxPts = maxPoints ? Number(maxPoints) : null;
    const looksLikeCode = q ? /\d/.test(q) : false;

    const list = units.filter((u) => {
      if (onlyCustom && !u.is_custom) return false;
      if (onlyOwned && !ownedSet.has(u.id)) return false;
      if (onlyFavorites && !favoriteSet.has(u.id)) return false;
      if (selectedUniverse !== 'all' && u.universe !== selectedUniverse) return false;
      if (selectedFormat !== 'all' && !u.formats.includes(selectedFormat)) return false;
      if (selectedRarity !== 'all' && u.rarity !== selectedRarity) return false;
      if (maxPts !== null && !Number.isNaN(maxPts)) {
        if (!u.point_values.some((p) => p <= maxPts)) return false;
      }
      if (selectedPower !== 'all') {
        const hasInSummary = u.powers_summary?.includes(selectedPower) ?? false;
        const hasPower =
          hasInSummary ||
          u.dial.some(
            (c) =>
              c.speed.power_id === selectedPower ||
              c.attack.power_id === selectedPower ||
              c.defense.power_id === selectedPower ||
              c.damage.power_id === selectedPower
          );
        if (!hasPower) return false;
      }
      if (q) {
        const nameLower = u.name.toLowerCase();
        if (looksLikeCode) {
          if (!nameLower.includes(q) && !u.unit_code.toLowerCase().includes(q)) return false;
        } else {
          if (!nameLower.includes(q)) return false;
        }
      }
      return true;
    });

    if (sortBy === 'points_asc') {
      return [...list].sort((a, b) => Math.min(...a.point_values) - Math.min(...b.point_values));
    }
    if (sortBy === 'points_desc') {
      return [...list].sort((a, b) => Math.max(...b.point_values) - Math.max(...a.point_values));
    }
    if (sortBy === 'name') {
      return [...list].sort((a, b) => a.name.localeCompare(b.name));
    }
    if (q) {
      return [...list].sort((a, b) => {
        const an = a.name.toLowerCase();
        const bn = b.name.toLowerCase();
        const aRank = an === q ? 0 : an.startsWith(q) ? 1 : 2;
        const bRank = bn === q ? 0 : bn.startsWith(q) ? 1 : 2;
        if (aRank !== bRank) return aRank - bRank;
        return a.name.localeCompare(b.name);
      });
    }
    return list;
  }, [
    units,
    deferredQuery,
    selectedUniverse,
    selectedFormat,
    selectedRarity,
    selectedPower,
    maxPoints,
    onlyOwned,
    onlyFavorites,
    onlyCustom,
    ownedSet,
    favoriteSet,
    sortBy,
  ]);

  const visibleUnits = useMemo(
    () => filteredUnits.slice(0, visibleCount),
    [filteredUnits, visibleCount]
  );

  const activeFiltersCount = [
    selectedExpansion !== 'all' && selectedExpansion !== 'all_expansions',
    selectedUniverse !== 'all',
    selectedFormat !== 'all',
    selectedRarity !== 'all',
    selectedPower !== 'all',
    Boolean(maxPoints),
    onlyOwned,
    onlyFavorites,
    onlyCustom,
  ].filter(Boolean).length;

  const resetFilters = () => {
    setExplorerState({ ...DEFAULT_EXPLORER_STATE, cachedKey: 'featured' });
  };

  const targetTeamId = activeTeamId ?? teams[0]?.id;

  return (
    <div className="space-y-5">
      {/* Hero & Search Bar */}
      <section className="rounded-2xl bg-gradient-to-br from-surface-900 via-surface-900 to-indigo-950/40 border border-surface-700/80 p-4 sm:p-6">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="space-y-1.5">
            <div className="inline-flex items-center gap-2 text-[11px] font-bold uppercase tracking-wider text-sky-400">
              <Sparkles className="w-3.5 h-3.5" />
              Catálogo Completo · Fotos Reales de Miniaturas · Traducción al Español
            </div>
            <h1 className="text-2xl sm:text-3xl font-black tracking-tight text-white">
              Todas las unidades de HeroClix ({liveExpansions.length} expansiones)
            </h1>
            <p className="text-sm text-slate-400 max-w-2xl">
              Elegí cualquier expansión histórica o reciente para ver la foto real de cada figura,
              girar su dial clic a clic y leer sus poderes traducidos al español.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 text-xs">
            <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-surface-950/80 border border-surface-700 text-slate-300">
              <Database className="w-3.5 h-3.5 text-sky-400" />
              <strong>{liveExpansions.length}</strong> sets disponibles
            </span>
            <Link
              href="/rules"
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-surface-950/80 hover:bg-surface-800 border border-surface-700 text-emerald-300 transition"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              {syncStatus.rulesVersion}
            </Link>
          </div>
        </div>

        {/* Search Input + Quick Expansion Picker (ALL 339 sets!) */}
        <div className="mt-4 grid grid-cols-1 md:grid-cols-12 gap-2.5">
          <div className="relative md:col-span-6">
            <Search className="w-5 h-5 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Buscar figura (ej. Spider-Man, Batman, Iron Man, #052)..."
              className="w-full pl-11 pr-10 py-3 rounded-xl bg-surface-950 border border-surface-700 text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-sky-400 transition"
            />
            {query && (
              <button
                type="button"
                onClick={() => setQuery('')}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-white"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>

          <div className="md:col-span-4">
            <select
              value={selectedExpansion}
              onChange={(e) => setSelectedExpansion(e.target.value)}
              className="w-full py-3 px-3 rounded-xl bg-surface-950 border border-surface-700 text-sm text-white focus:outline-none focus:border-sky-400"
              aria-label="Seleccionar expansión"
            >
              <option value="all_expansions">
                Todas las expansiones ({liveExpansions.length} sets · catálogo completo)
              </option>
              <option value="all">
                Destacadas recientes (5 sets · {featuredUnits.length} figuras)
              </option>
              {liveExpansions.map((exp) => (
                <option key={exp.id} value={exp.id}>
                  [{exp.code}] {exp.name} ({exp.unit_count})
                </option>
              ))}
            </select>
          </div>

          <button
            type="button"
            onClick={() => setShowFilters((v) => !v)}
            className={`md:col-span-2 flex items-center justify-center gap-2 px-4 py-3 rounded-xl border text-sm font-bold transition ${
              showFilters || activeFiltersCount > 0
                ? 'bg-sky-500/15 border-sky-400/60 text-sky-300'
                : 'bg-surface-800 border-surface-700 text-slate-200 hover:bg-surface-700'
            }`}
          >
            <Filter className="w-4 h-4" />
            Filtros
            {activeFiltersCount > 0 && (
              <span className="px-1.5 py-0.5 rounded-full bg-sky-500 text-slate-950 text-[11px] font-black">
                {activeFiltersCount}
              </span>
            )}
          </button>
        </div>

        {/* Quick Collection & Compare Pills */}
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={toggleOnlyOwned}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border text-xs font-bold transition ${
              onlyOwned
                ? 'bg-emerald-500/20 border-emerald-400 text-emerald-200'
                : 'bg-surface-950/80 border-surface-700 text-slate-300 hover:border-slate-500'
            }`}
          >
            <Briefcase className="w-3.5 h-3.5" />
            Mi Maletín ({ownedUnitIds.length})
          </button>
          <button
            type="button"
            onClick={toggleOnlyFavorites}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border text-xs font-bold transition ${
              onlyFavorites
                ? 'bg-amber-500/20 border-amber-400 text-amber-200'
                : 'bg-surface-950/80 border-surface-700 text-slate-300 hover:border-slate-500'
            }`}
          >
            <Star className={`w-3.5 h-3.5 ${onlyFavorites ? 'fill-current' : ''}`} />
            Favoritas ({favoriteUnitIds.length})
          </button>
          <button
            type="button"
            onClick={toggleOnlyCustom}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border text-xs font-bold transition ${
              onlyCustom
                ? 'bg-purple-500/20 border-purple-400 text-purple-200'
                : 'bg-surface-950/80 border-surface-700 text-slate-300 hover:border-slate-500'
            }`}
          >
            <Cpu className="w-3.5 h-3.5" />
            Emuladas ({customUnits.length})
          </button>
          <Link
            href="/emulator"
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border bg-purple-600/20 hover:bg-purple-600/35 border-purple-500/40 text-purple-200 text-xs font-bold transition"
          >
            <Plus className="w-3.5 h-3.5" />
            Emular Figura
          </Link>
          <Link
            href="/compare"
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border text-xs font-bold transition ${
              compareUnitIds.length > 0
                ? 'bg-indigo-500/20 border-indigo-400 text-indigo-200'
                : 'bg-surface-950/80 border-surface-700 text-slate-300 hover:border-slate-500'
            }`}
          >
            <ArrowLeftRight className="w-3.5 h-3.5" />
            Comparador ({compareUnitIds.length}/2)
          </Link>
        </div>

        {/* Expandable Advanced Filters */}
        {showFilters && (
          <div className="mt-4 pt-4 border-t border-surface-800 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
            <div>
              <label className="block text-[11px] font-bold uppercase text-slate-400 mb-1">
                Universo
              </label>
              <select
                value={selectedUniverse}
                onChange={(e) => setSelectedUniverse(e.target.value as Universe | 'all')}
                className="w-full rounded-lg bg-surface-950 border border-surface-700 px-2.5 py-2 text-xs text-white"
              >
                <option value="all">Todos</option>
                <option value="Marvel">Marvel</option>
                <option value="DC">DC Comics</option>
                <option value="Indy">Indy / Otros</option>
              </select>
            </div>

            <div>
              <label className="block text-[11px] font-bold uppercase text-slate-400 mb-1">
                Formato
              </label>
              <select
                value={selectedFormat}
                onChange={(e) => setSelectedFormat(e.target.value as FormatLegality | 'all')}
                className="w-full rounded-lg bg-surface-950 border border-surface-700 px-2.5 py-2 text-xs text-white"
              >
                <option value="all">Todos</option>
                <option value="Modern">Modern Age</option>
                <option value="Silver">Silver Age</option>
                <option value="Golden">Golden Age</option>
                <option value="Pulp">Pulp (C/U/R)</option>
              </select>
            </div>

            <div>
              <label className="block text-[11px] font-bold uppercase text-slate-400 mb-1">
                Rareza
              </label>
              <select
                value={selectedRarity}
                onChange={(e) => setSelectedRarity(e.target.value as UnitRarity | 'all')}
                className="w-full rounded-lg bg-surface-950 border border-surface-700 px-2.5 py-2 text-xs text-white"
              >
                <option value="all">Todas</option>
                <option value="Common">Common</option>
                <option value="Uncommon">Uncommon</option>
                <option value="Rare">Rare</option>
                <option value="Super Rare">Super Rare</option>
                <option value="Chase">Chase</option>
                <option value="Prime">Prime</option>
                <option value="LE">LE</option>
                <option value="Legacy">Legacy</option>
              </select>
            </div>

            <div>
              <label className="block text-[11px] font-bold uppercase text-slate-400 mb-1">
                Poder en el Dial
              </label>
              <select
                value={selectedPower}
                onChange={(e) => setSelectedPower(e.target.value)}
                className="w-full rounded-lg bg-surface-950 border border-surface-700 px-2.5 py-2 text-xs text-white"
              >
                <option value="all">Cualquier poder</option>
                {PAC_POWERS.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name_es}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-[11px] font-bold uppercase text-slate-400 mb-1">
                Puntos máximos
              </label>
              <input
                type="number"
                min={10}
                max={1000}
                step={5}
                value={maxPoints}
                onChange={(e) => setMaxPoints(e.target.value)}
                placeholder="Ej. 100"
                className="w-full rounded-lg bg-surface-950 border border-surface-700 px-2.5 py-2 text-xs text-white"
              />
            </div>
          </div>
        )}
      </section>

      {/* Results Header & Sort */}
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-400">
        <div className="flex items-center gap-2">
          {loadingExpansion || searchingGlobal ? (
            <span className="inline-flex items-center gap-1.5 text-sky-300 font-semibold">
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
              {searchingGlobal
                ? `Buscando todas las coincidencias en las ${liveExpansions.length} expansiones...`
                : 'Cargando figuras reales de la expansión...'}
            </span>
          ) : (
            <span>
              Mostrando <strong className="text-white">{visibleUnits.length}</strong> de{' '}
              <strong className="text-white">{filteredUnits.length}</strong>{' '}
              {globalSearchActive
                ? `coincidencias en todas las ${liveExpansions.length} expansiones`
                : 'unidades'}
            </span>
          )}
          {(activeFiltersCount > 0 || query) && (
            <button
              type="button"
              onClick={resetFilters}
              className="text-sky-400 hover:text-sky-300 font-semibold underline"
            >
              Limpiar filtros
            </button>
          )}
        </div>

        <div className="flex items-center gap-2">
          <span>Ordenar:</span>
          <select
            value={sortBy}
            onChange={(e) =>
              setSortBy(e.target.value as 'name' | 'points_asc' | 'points_desc' | 'number')
            }
            className="rounded-lg bg-surface-900 border border-surface-700 px-2.5 py-1 text-xs text-white"
          >
            <option value="number">Número de colección</option>
            <option value="name">Nombre (A-Z)</option>
            <option value="points_asc">Puntos (menor a mayor)</option>
            <option value="points_desc">Puntos (mayor a menor)</option>
          </select>
        </div>
      </div>

      {/* Units Grid */}
      {loadingExpansion ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
          {Array.from({ length: 8 }).map((_, i) => (
            <div
              key={i}
              className="h-80 rounded-2xl bg-surface-900 border border-surface-800 animate-pulse"
            />
          ))}
        </div>
      ) : visibleUnits.length === 0 ? (
        <div className="rounded-2xl bg-surface-900 border border-surface-800 p-10 text-center space-y-2">
          <p className="text-lg font-bold text-white">No se encontraron unidades</p>
          <p className="text-sm text-slate-400">
            Probá limpiando algunos filtros o seleccionando otra expansión en el menú superior.
          </p>
          <button
            type="button"
            onClick={resetFilters}
            className="mt-2 px-4 py-2 rounded-xl bg-sky-500 text-slate-950 text-xs font-bold"
          >
            Restablecer vista
          </button>
        </div>
      ) : (
        <>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
            {visibleUnits.map((unit) => {
              const firstClick = unit.dial[0];
              const photoSrc = customPhotos[unit.id] || unit.image_url;
              const rarityVis = getRarityVisualStyle(unit.rarity, unit.rarity === 'Prime');

              return (
                <article
                  key={unit.id}
                  className={`group bg-surface-900 border-2 ${rarityVis.cardBorder} ${rarityVis.cardGlow} hover:border-sky-400 rounded-2xl overflow-hidden flex flex-col transition shadow-lg shadow-black/25`}
                >
                  <Link
                    href={`/unit?id=${encodeURIComponent(unit.id)}`}
                    onClick={rememberScroll}
                    className="relative flex items-center justify-center h-56 bg-[radial-gradient(circle_at_50%_45%,#1e293b_0%,#0e1420_65%,#090b10_100%)] p-3 overflow-hidden"
                  >
                    <div className="pointer-events-none absolute bottom-4 w-32 h-5 rounded-full bg-sky-400/15 blur-lg" />
                    <img
                      src={photoSrc}
                      alt={unit.name}
                      loading="lazy"
                      referrerPolicy="no-referrer"
                      onError={(e) => {
                        const target = e.currentTarget;
                        if (!target.dataset.fallback) {
                          target.dataset.fallback = '1';
                          target.src = buildFigureFallbackDataUri(unit.name, unit.unit_code);
                        }
                      }}
                      className="relative z-10 max-h-48 w-auto object-contain drop-shadow-[0_12px_18px_rgba(0,0,0,0.8)] transition duration-300 group-hover:scale-110"
                    />
                    <span
                      className={`absolute top-2.5 left-2.5 z-20 text-[10px] font-black px-2 py-0.5 rounded-md border ${rarityVis.badgeClass}`}
                    >
                      {rarityVis.label}
                    </span>
                    <span className="absolute top-2.5 right-2.5 z-20 text-[11px] font-mono font-bold px-2 py-0.5 rounded-md bg-surface-950/90 border border-surface-700 text-sky-300">
                      {unit.point_values.join(' / ')} pts
                    </span>
                  </Link>

                  <div className="p-3.5 flex-1 flex flex-col gap-2.5">
                    <div>
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[11px] font-mono font-bold text-slate-400">
                          {unit.unit_code}
                        </span>
                        <span className="text-[10px] font-semibold text-slate-400 truncate max-w-[155px]">
                          {unit.expansion_name}
                        </span>
                      </div>
                      <Link
                        href={`/unit?id=${encodeURIComponent(unit.id)}`}
                        onClick={rememberScroll}
                        className="block font-black text-base text-white group-hover:text-sky-300 transition truncate"
                      >
                        {unit.name}
                      </Link>
                      {unit.real_name && (
                        <p className="text-xs text-slate-400 truncate">{unit.real_name}</p>
                      )}
                      {(unit.team_abilities ?? []).length > 0 && (
                        <div className="flex flex-wrap gap-1 mt-1">
                          {unit.team_abilities.slice(0, 2).map((ta) => {
                            const info = getTeamAbilityBadge(ta);
                            return (
                              <span
                                key={`ta-${unit.id}-${ta}`}
                                title={info.shortRule}
                                className={`inline-flex items-center gap-0.5 px-1.5 py-0.2 rounded-full border text-[9px] font-bold ${info.pillClass}`}
                              >
                                {info.icon} {info.label}
                              </span>
                            );
                          })}
                        </div>
                      )}
                    </div>

                    {/* Click-1 Combat Values (if loaded) OR Readable PAC Power Badges */}
                    {firstClick && firstClick.speed.value !== null ? (
                      <div className="grid grid-cols-4 gap-1.5 text-center font-mono">
                        {(
                          [
                            ['speed', 'VEL'],
                            ['attack', 'ATQ'],
                            ['defense', 'DEF'],
                            ['damage', 'DAÑ'],
                          ] as const
                        ).map(([slot, shortLabel]) => {
                          const cell = firstClick[slot];
                          const st = POWER_COLOR_STYLES[cell.color];
                          return (
                            <div
                              key={slot}
                              className={`rounded-lg py-1 px-1 border ${st.bg} ${st.text} ${st.border}`}
                            >
                              <span className="block text-[8px] font-sans font-bold opacity-80 leading-none">
                                {shortLabel}
                              </span>
                              <span className="text-xs font-black leading-tight">
                                {cell.value ?? '-'}
                              </span>
                            </div>
                          );
                        })}
                      </div>
                    ) : (
                      <div className="space-y-1.5">
                        <div className="flex flex-wrap items-center gap-1">
                          {(unit.powers_summary ?? []).slice(0, 3).map((pid) => {
                            const pac = PAC_BY_ID[pid];
                            if (!pac) return null;
                            const st = POWER_COLOR_STYLES[pac.color];
                            const label =
                              langMode === 'en'
                                ? pac.name_en
                                : pac.name_es.split(' (')[0];
                            return (
                              <span
                                key={pid}
                                className="inline-flex items-center gap-1 text-[10px] font-semibold px-2 py-0.5 rounded-md bg-surface-950 border border-surface-700/90 text-slate-200"
                                title={`${pac.name_es} — ${pac.summary_es}`}
                              >
                                <span
                                  className={`w-2 h-2 rounded-sm shrink-0 ${st.bg} border ${st.border}`}
                                />
                                <span className="truncate max-w-[92px]">{label}</span>
                              </span>
                            );
                          })}
                          {(unit.powers_summary?.length ?? 0) > 3 && (
                            <span className="text-[10px] font-semibold text-slate-400 px-1">
                              +{(unit.powers_summary?.length ?? 0) - 3}
                            </span>
                          )}
                          {(unit.powers_summary?.length ?? 0) === 0 && (
                            <span className="text-[11px] text-slate-500">
                              {unit.dial_length
                                ? `${unit.dial_length} clics · Ver ficha completa`
                                : 'Tocá para ver dial completo'}
                            </span>
                          )}
                        </div>
                        {unit.dial_length && (unit.powers_summary?.length ?? 0) > 0 && (
                          <p className="text-[10px] text-slate-400 font-mono flex flex-wrap items-center gap-1.5">
                            <span>
                              {unit.dial_length} clics
                              {unit.combat_symbols.speed === 'wing' ? ' · Vuelo' : ''}
                              {unit.combat_symbols.attack === 'sharpshooter'
                                ? ' · Francotirador'
                                : ''}
                            </span>
                            {getUnitSizeProfile(unit).shortBadge && (
                              <span className="px-1.5 py-0.5 rounded bg-purple-500/20 border border-purple-400/40 text-purple-200 font-sans font-black text-[9px]">
                                {getUnitSizeProfile(unit).shortBadge}
                              </span>
                            )}
                          </p>
                        )}
                      </div>
                    )}

                    {/* Footer Actions */}
                    <div className="mt-auto pt-2 border-t border-surface-800 flex items-center gap-1.5">
                      <Link
                        href={`/unit?id=${encodeURIComponent(unit.id)}`}
                        onClick={rememberScroll}
                        className="flex-1 text-center py-2 rounded-xl bg-sky-500/15 hover:bg-sky-500/25 border border-sky-500/40 text-sky-300 text-xs font-bold transition"
                      >
                        Ver Dial
                      </Link>
                      <button
                        type="button"
                        onClick={() => toggleOwnedUnit(unit.id, unit.name)}
                        className={`p-2 rounded-xl border transition ${
                          ownedSet.has(unit.id)
                            ? 'bg-emerald-500/25 border-emerald-400 text-emerald-200'
                            : 'bg-surface-950 hover:bg-surface-800 border-surface-700 text-slate-400 hover:text-white'
                        }`}
                        title={
                          ownedSet.has(unit.id)
                            ? 'En Mi Maletín (clic para quitar)'
                            : 'Marcar como "La tengo" en Mi Maletín'
                        }
                      >
                        <Briefcase className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => toggleFavoriteUnit(unit.id, unit.name)}
                        className={`p-2 rounded-xl border transition ${
                          favoriteSet.has(unit.id)
                            ? 'bg-amber-500/25 border-amber-400 text-amber-300'
                            : 'bg-surface-950 hover:bg-surface-800 border-surface-700 text-slate-400 hover:text-white'
                        }`}
                        title="Guardar en Favoritas"
                      >
                        <Star
                          className={`w-3.5 h-3.5 ${
                            favoriteSet.has(unit.id) ? 'fill-current' : ''
                          }`}
                        />
                      </button>
                      <button
                        type="button"
                        onClick={() => toggleCompareUnit(unit.id, unit.name)}
                        className={`p-2 rounded-xl border transition ${
                          compareSet.has(unit.id)
                            ? 'bg-indigo-500/30 border-indigo-400 text-indigo-200'
                            : 'bg-surface-950 hover:bg-surface-800 border-surface-700 text-slate-400 hover:text-white'
                        }`}
                        title="Agregar al Comparador lado a lado"
                      >
                        <ArrowLeftRight className="w-3.5 h-3.5" />
                      </button>
                      {targetTeamId && (
                        <button
                          type="button"
                          onClick={() => addUnitToTeam(targetTeamId, unit, 0)}
                          className="p-2 rounded-xl bg-emerald-600/20 hover:bg-emerald-600/35 border border-emerald-500/40 text-emerald-300 transition"
                          title="Agregar al equipo activo"
                        >
                          <Plus className="w-4 h-4" />
                        </button>
                      )}
                    </div>
                  </div>
                </article>
              );
            })}
          </div>

          {visibleCount < filteredUnits.length && (
            <div className="flex flex-wrap items-center justify-center gap-2.5 pt-2">
              <button
                type="button"
                onClick={() => setVisibleCount((c) => c + PAGE_SIZE * 2)}
                className="px-5 py-2.5 rounded-xl bg-surface-900 hover:bg-surface-800 border border-surface-700 text-sky-300 font-bold text-sm transition"
              >
                Cargar más ({filteredUnits.length - visibleCount} restantes)
              </button>
              <button
                type="button"
                onClick={() => setVisibleCount(filteredUnits.length)}
                className="px-5 py-2.5 rounded-xl bg-sky-500/15 hover:bg-sky-500/25 border border-sky-500/40 text-sky-200 font-bold text-sm transition"
              >
                Mostrar todas ({filteredUnits.length})
              </button>
            </div>
          )}
        </>
      )}

      {/* Floating Compare Bar */}
      {compareUnitIds.length > 0 && (
        <div className="fixed bottom-20 md:bottom-5 left-1/2 -translate-x-1/2 z-40 flex items-center gap-3 px-4 py-2.5 rounded-2xl bg-surface-900/95 border border-indigo-500/60 shadow-2xl shadow-indigo-950/60 backdrop-blur-md">
          <span className="text-xs font-bold text-indigo-200 flex items-center gap-1.5">
            <ArrowLeftRight className="w-4 h-4 text-indigo-400" />
            Comparador: {compareUnitIds.length}/2 figuras
          </span>
          <button
            type="button"
            onClick={toggleOnlyCustom}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border text-xs font-bold transition ${
              onlyCustom
                ? 'bg-purple-500/20 border-purple-400 text-purple-200'
                : 'bg-surface-950/80 border-surface-700 text-slate-300 hover:border-slate-500'
            }`}
          >
            <Cpu className="w-3.5 h-3.5" />
            Emuladas ({customUnits.length})
          </button>
          <Link
            href="/emulator"
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border bg-purple-600/20 hover:bg-purple-600/35 border-purple-500/40 text-purple-200 text-xs font-bold transition"
          >
            <Plus className="w-3.5 h-3.5" />
            Emular Figura
          </Link>
          <Link
            href="/compare"
            className="px-3 py-1.5 rounded-xl bg-indigo-500 hover:bg-indigo-400 text-white text-xs font-black transition"
          >
            Comparar ahora →
          </Link>
          <button
            type="button"
            onClick={clearCompareUnits}
            className="p-1 rounded-lg hover:bg-surface-800 text-slate-400 hover:text-white"
            title="Limpiar selección"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}
    </div>
  );
}
