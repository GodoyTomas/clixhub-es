'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import {
  ArrowLeft,
  ArrowLeftRight,
  Crosshair,
  Loader2,
  Search,
  Sparkles,
  Star,
  X,
} from 'lucide-react';
import { POWER_COLOR_STYLES, SLOT_LABELS_ES } from '@/data/pac-powers';
import { useApp } from '@/context/AppContext';
import { clientFetchUnitDetail, clientSearchGlobalUnits } from '@/lib/catalog-client';
import { PowerSlot, Unit } from '@/types/heroclix';

const SLOTS: PowerSlot[] = ['speed', 'attack', 'defense', 'damage'];

export function UnitComparator() {
  const {
    langMode,
    compareUnitIds,
    toggleCompareUnit,
    clearCompareUnits,
    customUnits,
    getLocalUnit,
    offlineUnitCache,
    cacheUnitOffline,
    customPhotos,
  } = useApp();

  const [loadedUnits, setLoadedUnits] = useState<Record<string, Unit>>({});
  const [loading, setLoading] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState<Unit[]>([]);
  const [searching, setSearching] = useState(false);
  const attemptedFetchRef = useRef<Set<string>>(new Set());

  // Fetch full details for selected compare units (guarded against infinite loops!)
  useEffect(() => {
    const missing = compareUnitIds.filter((id) => {
      if (attemptedFetchRef.current.has(id)) return false;
      const local = getLocalUnit(id);
      if (local?.dial?.length) return false;
      if (loadedUnits[id]?.dial?.length) return false;
      return true;
    });
    if (missing.length === 0) return;

    for (const id of missing) attemptedFetchRef.current.add(id);

    let cancelled = false;
    let completed = false;
    setLoading(true);
    Promise.all(
      missing.map((id) =>
        clientFetchUnitDetail(id)
          .then((u) => (u ? ([id, u] as const) : null))
          .catch(() => null)
      )
    )
      .then((results) => {
        if (cancelled) return;
        completed = true;
        const map: Record<string, Unit> = {};
        for (const item of results) {
          if (item) {
            map[item[0]] = item[1];
            cacheUnitOffline(item[1]);
          }
        }
        if (Object.keys(map).length > 0) {
          setLoadedUnits((prev) => ({ ...prev, ...map }));
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
      if (!completed) {
        for (const id of missing) attemptedFetchRef.current.delete(id);
      }
    };
  }, [compareUnitIds, loadedUnits, getLocalUnit, cacheUnitOffline]);

  // Quick search to pick units directly inside /compare
  useEffect(() => {
    const trimmed = searchQuery.trim();
    if (trimmed.length < 2) {
      setSearchResults([]);
      return;
    }
    let cancelled = false;
    const controller = new AbortController();
    const timer = setTimeout(() => {
      setSearching(true);
      clientSearchGlobalUnits({ q: trimmed }, controller.signal)
        .then((d) => {
          if (!cancelled && Array.isArray(d.units)) {
            const qLower = trimmed.toLowerCase();
            const customMatches = customUnits.filter(
              (u) =>
                u.name.toLowerCase().includes(qLower) || u.unit_code.toLowerCase().includes(qLower)
            );
            setSearchResults([...customMatches, ...d.units].slice(0, 12));
          }
        })
        .catch(() => {})
        .finally(() => {
          if (!cancelled) setSearching(false);
        });
    }, 280);

    return () => {
      cancelled = true;
      clearTimeout(timer);
      controller.abort();
    };
  }, [searchQuery, customUnits]);

  const unitsToCompare: Unit[] = useMemo(() => {
    return compareUnitIds
      .map((id) => loadedUnits[id] ?? getLocalUnit(id) ?? offlineUnitCache[id])
      .filter((u): u is Unit => Boolean(u));
  }, [compareUnitIds, loadedUnits, getLocalUnit, offlineUnitCache]);

  const sharedKeywords = useMemo(() => {
    if (unitsToCompare.length < 2) return [];
    const setB = new Set(unitsToCompare[1].keywords);
    return unitsToCompare[0].keywords.filter((k) => setB.has(k));
  }, [unitsToCompare]);

  return (
    <div className="space-y-5">
      {/* Header */}
      <section className="rounded-2xl bg-surface-900 border border-surface-700/80 p-4 sm:p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <Link
              href="/"
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-400 hover:text-sky-300 mb-1"
            >
              <ArrowLeft className="w-3.5 h-3.5" /> Volver al catálogo
            </Link>
            <h1 className="text-2xl font-black text-white flex items-center gap-2">
              <ArrowLeftRight className="w-6 h-6 text-indigo-400" />
              Comparador de Figuras Lado a Lado
            </h1>
            <p className="text-xs sm:text-sm text-slate-400">
              Enfrentá hasta 2 figuras para comparar costos, rango, diales completos, keywords
              compartidas y habilidades.
            </p>
          </div>
          {compareUnitIds.length > 0 && (
            <button
              type="button"
              onClick={clearCompareUnits}
              className="px-3 py-2 rounded-xl bg-surface-800 hover:bg-rose-950 border border-surface-700 text-xs font-bold text-slate-300 hover:text-rose-300"
            >
              Limpiar selección
            </button>
          )}
        </div>

        {/* Inline unit picker */}
        <div className="relative">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Buscá una figura para agregar al comparador (ej. Spider-Man, Wolverine, Batman)..."
            className="w-full pl-10 pr-10 py-2.5 rounded-xl bg-surface-950 border border-surface-700 text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-indigo-400"
          />
          {searching && (
            <Loader2 className="w-4 h-4 text-indigo-400 animate-spin absolute right-3.5 top-1/2 -translate-y-1/2" />
          )}
        </div>

        {searchResults.length > 0 && (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2 pt-1">
            {searchResults.map((u) => {
              const selected = compareUnitIds.includes(u.id);
              return (
                <button
                  key={u.id}
                  type="button"
                  onClick={() => {
                    toggleCompareUnit(u.id, u.name);
                    setSearchQuery('');
                    setSearchResults([]);
                  }}
                  className={`p-2.5 rounded-xl border text-left flex items-center justify-between gap-2 transition ${
                    selected
                      ? 'bg-indigo-500/20 border-indigo-400 text-white'
                      : 'bg-surface-950 border-surface-800 hover:border-indigo-500/50 text-slate-200'
                  }`}
                >
                  <div className="min-w-0">
                    <p className="font-bold text-xs truncate">{u.name}</p>
                    <p className="text-[11px] text-slate-400 truncate">
                      {u.unit_code} · {u.point_values.join('/')} pts
                    </p>
                  </div>
                  <span className="text-[10px] font-black px-2 py-1 rounded-lg bg-indigo-500/20 text-indigo-300 shrink-0">
                    {selected ? 'Quitar' : '+ Comparar'}
                  </span>
                </button>
              );
            })}
          </div>
        )}
      </section>

      {/* Shared Keywords Highlight */}
      {unitsToCompare.length === 2 && (
        <section className="rounded-2xl bg-surface-900 border border-indigo-500/30 p-3.5 flex flex-wrap items-center justify-between gap-2 text-xs">
          <span className="font-bold text-indigo-300">
            Keywords en común (Theme Team compatible):
          </span>
          {sharedKeywords.length > 0 ? (
            <div className="flex flex-wrap gap-1.5">
              {sharedKeywords.map((kw) => (
                <span
                  key={kw}
                  className="px-2.5 py-0.5 rounded-lg bg-emerald-500/20 border border-emerald-500/40 text-emerald-200 font-bold"
                >
                  {kw}
                </span>
              ))}
            </div>
          ) : (
            <span className="text-slate-400">No comparten keywords.</span>
          )}
        </section>
      )}

      {/* Comparison Columns */}
      {loading && unitsToCompare.length < compareUnitIds.length ? (
        <div className="p-12 rounded-2xl bg-surface-900 border border-surface-800 flex items-center justify-center gap-2 text-slate-300">
          <Loader2 className="w-5 h-5 animate-spin text-indigo-400" />
          Cargando diales completos para comparar...
        </div>
      ) : unitsToCompare.length === 0 ? (
        <div className="p-12 rounded-2xl bg-surface-900 border border-surface-800 text-center space-y-2">
          <ArrowLeftRight className="w-10 h-10 text-slate-500 mx-auto" />
          <p className="text-lg font-bold text-white">Todavía no seleccionaste figuras</p>
          <p className="text-sm text-slate-400">
            Usá el buscador de arriba o tocá el ícono de comparar en cualquier tarjeta del catálogo.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          {unitsToCompare.map((unit) => (
            <article
              key={unit.id}
              className="rounded-2xl bg-surface-900 border border-surface-700/80 p-4 space-y-4"
            >
              {/* Unit Header */}
              <div className="flex items-start gap-4">
                <div className="w-24 h-28 rounded-xl bg-surface-950 border border-surface-800 flex items-center justify-center p-2 shrink-0">
                  <img
                    src={customPhotos[unit.id] || unit.image_url}
                    alt={unit.name}
                    referrerPolicy="no-referrer"
                    className="max-h-24 w-auto object-contain"
                  />
                </div>
                <div className="flex-1 min-w-0 space-y-1">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="text-[11px] font-mono font-bold text-sky-400">
                        {unit.unit_code} · {unit.rarity}
                      </p>
                      <Link
                        href={`/unit?id=${encodeURIComponent(unit.id)}`}
                        className="font-black text-xl text-white hover:text-sky-300 block truncate"
                      >
                        {unit.name}
                      </Link>
                      <p className="text-xs text-slate-400 truncate">{unit.expansion_name}</p>
                    </div>
                    <button
                      type="button"
                      onClick={() => toggleCompareUnit(unit.id, unit.name)}
                      className="p-1.5 rounded-lg bg-surface-800 hover:bg-rose-950 text-slate-400 hover:text-rose-300"
                      title="Quitar del comparador"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>

                  <div className="flex flex-wrap gap-1.5 pt-1 text-xs font-mono">
                    <span className="px-2 py-0.5 rounded bg-sky-500/15 border border-sky-500/40 text-sky-300 font-bold">
                      {unit.point_values.join(' / ')} pts
                    </span>
                    <span className="px-2 py-0.5 rounded bg-surface-950 border border-surface-700 text-slate-200 inline-flex items-center gap-1">
                      <Crosshair className="w-3 h-3 text-sky-400" /> Rango {unit.range} (
                      {'⚡'.repeat(Math.max(1, unit.targets))})
                    </span>
                    <span className="px-2 py-0.5 rounded bg-surface-950 border border-surface-700 text-slate-200">
                      {unit.dial.length} clics
                    </span>
                  </div>
                </div>
              </div>

              {/* Full Dial Table */}
              {unit.dial.length > 0 && (
                <div className="overflow-x-auto rounded-xl border border-surface-700">
                  <table className="w-full text-center text-xs font-mono">
                    <thead>
                      <tr className="bg-surface-800 text-slate-300 border-b border-surface-700">
                        <th className="py-1.5 px-2 text-left font-sans">Stat</th>
                        {unit.dial.map((c) => (
                          <th key={c.click} className="py-1.5 px-1.5">
                            C{c.click}
                            {c.is_stop_click ? '★' : ''}
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {SLOTS.map((slot) => (
                        <tr key={slot} className="border-b border-surface-800 last:border-b-0">
                          <td className="py-1.5 px-2 text-left font-sans font-semibold text-slate-300 bg-surface-950">
                            {SLOT_LABELS_ES[slot].slice(0, 3).toUpperCase()}
                          </td>
                          {unit.dial.map((c) => {
                            const cell = c[slot];
                            const st = POWER_COLOR_STYLES[cell.color];
                            return (
                              <td
                                key={`${slot}-${c.click}`}
                                className={`py-1.5 px-1.5 font-black ${st.bg} ${st.text}`}
                              >
                                {cell.value ?? '-'}
                              </td>
                            );
                          })}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}

              {/* Keywords */}
              <div className="flex flex-wrap gap-1">
                {unit.keywords.map((kw) => {
                  const isShared = sharedKeywords.includes(kw);
                  return (
                    <span
                      key={kw}
                      className={`text-[11px] font-semibold px-2 py-0.5 rounded-md border ${
                        isShared
                          ? 'bg-emerald-500/20 border-emerald-500/50 text-emerald-200'
                          : 'bg-surface-950 border-surface-800 text-slate-300'
                      }`}
                    >
                      {kw}
                    </span>
                  );
                })}
              </div>

              {/* Traits & Special Powers */}
              <div className="space-y-2">
                {unit.traits.map((t) => (
                  <div
                    key={t.id}
                    className="p-2.5 rounded-xl bg-surface-950 border border-surface-800 space-y-0.5"
                  >
                    <p className="text-xs font-bold text-amber-300 flex items-center gap-1">
                      <Star className="w-3 h-3" />{' '}
                      {langMode === 'en' ? t.name_en : t.name_es ?? t.name_en}
                    </p>
                    <p className="text-xs text-slate-300 leading-relaxed">
                      {langMode === 'en' ? t.description_en : t.description_es ?? t.description_en}
                    </p>
                  </div>
                ))}
                {unit.special_powers.map((sp) => (
                  <div
                    key={sp.id}
                    className="p-2.5 rounded-xl bg-surface-950 border border-sky-500/30 space-y-0.5"
                  >
                    <p className="text-xs font-bold text-sky-300 flex items-center gap-1">
                      <Sparkles className="w-3 h-3" />{' '}
                      {langMode === 'en' ? sp.name_en : sp.name_es ?? sp.name_en} (
                      {SLOT_LABELS_ES[sp.slot]})
                    </p>
                    <p className="text-xs text-slate-300 leading-relaxed">
                      {langMode === 'en'
                        ? sp.description_en
                        : sp.description_es ?? sp.description_en}
                    </p>
                  </div>
                ))}
              </div>
            </article>
          ))}
        </div>
      )}
    </div>
  );
}
