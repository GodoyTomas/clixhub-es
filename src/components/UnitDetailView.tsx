'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import {
  ArrowLeft,
  ArrowLeftRight,
  Briefcase,
  Crosshair,
  Languages,
  Loader2,
  Plus,
  Shield,
  Sparkles,
  Star,
  Zap,
} from 'lucide-react';
import { TEAM_ABILITIES } from '@/data/rules-data';
import { useApp } from '@/context/AppContext';
import { Unit } from '@/types/heroclix';
import { FigurePhoto } from './FigurePhoto';
import { InteractiveDial } from './InteractiveDial';

interface UnitDetailViewProps {
  unit: Unit;
}

export function UnitDetailView({ unit }: UnitDetailViewProps) {
  const {
    langMode,
    teams,
    activeTeamId,
    addUnitToTeam,
    ownedUnitIds,
    toggleOwnedUnit,
    favoriteUnitIds,
    toggleFavoriteUnit,
    compareUnitIds,
    toggleCompareUnit,
    cacheUnitOffline,
  } = useApp();
  const [selectedTeamId, setSelectedTeamId] = useState<string>(activeTeamId ?? teams[0]?.id ?? '');
  const [selectedPointIdx, setSelectedPointIdx] = useState<number>(0);

  // Cache viewed full unit dial for offline tabletop access
  useEffect(() => {
    cacheUnitOffline(unit);
  }, [unit, cacheUnitOffline]);

  const isOwned = ownedUnitIds.includes(unit.id);
  const isFav = favoriteUnitIds.includes(unit.id);
  const isComparing = compareUnitIds.includes(unit.id);

  // Live translation overrides (from /api/translate)
  const [liveTranslations, setLiveTranslations] = useState<
    Record<string, { text: string; provider: string }>
  >({});
  const [translatingId, setTranslatingId] = useState<string | null>(null);

  const handleTranslateAbility = async (
    key: string,
    englishText: string,
    contextType: 'trait' | 'special_power'
  ) => {
    setTranslatingId(key);
    try {
      const res = await fetch('/api/translate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text: englishText, contextType }),
      });
      if (res.ok) {
        const data = await res.json();
        setLiveTranslations((prev) => ({
          ...prev,
          [key]: { text: data.translated, provider: data.provider },
        }));
      }
    } finally {
      setTranslatingId(null);
    }
  };

  const resolvedTeamAbilities = unit.team_abilities
    .map((id) => TEAM_ABILITIES.find((ta) => ta.id === id))
    .filter(Boolean);

  return (
    <div className="space-y-6">
      {/* Breadcrumb */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link
          href="/"
          className="inline-flex items-center gap-2 text-sm font-semibold text-slate-300 hover:text-sky-300 transition"
        >
          <ArrowLeft className="w-4 h-4" />
          Volver al buscador de unidades
        </Link>
        <div className="flex flex-wrap items-center gap-1.5">
          {unit.formats.map((fmt) => (
            <span
              key={fmt}
              className="text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-surface-900 border border-surface-700 text-slate-300"
            >
              {fmt}
            </span>
          ))}
        </div>
      </div>

      {/* Main Grid: Photo + Summary on Left, Interactive Dial + Abilities on Right */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left column: Photo & Quick Card Stats */}
        <div className="lg:col-span-4 space-y-4">
          <FigurePhoto unit={unit} editable className="aspect-[10/11] w-full" />

          {/* Metadata Card */}
          <div className="bg-surface-900 border border-surface-700/80 rounded-2xl p-4 space-y-3">
            <div className="flex items-start justify-between gap-2">
              <div>
                <p className="text-xs font-mono font-bold text-sky-400">
                  {unit.unit_code} · #{unit.collector_number}
                </p>
                <h1 className="text-2xl font-black text-white leading-tight">{unit.name}</h1>
                {unit.real_name && (
                  <p className="text-sm text-slate-400">{unit.real_name}</p>
                )}
              </div>
              <span className="text-xs font-bold px-2.5 py-1 rounded-lg bg-amber-500/15 border border-amber-500/40 text-amber-300 shrink-0">
                {unit.rarity}
              </span>
            </div>

            <p className="text-xs text-slate-400">{unit.expansion_name}</p>

            {/* Quick Collection / Favorite / Compare Actions */}
            <div className="grid grid-cols-3 gap-1.5">
              <button
                type="button"
                onClick={() => toggleOwnedUnit(unit.id, unit.name)}
                className={`py-2 px-2 rounded-xl border text-[11px] font-bold flex items-center justify-center gap-1 transition ${
                  isOwned
                    ? 'bg-emerald-500/20 border-emerald-400 text-emerald-200'
                    : 'bg-surface-950 border-surface-700 text-slate-300 hover:border-slate-500'
                }`}
              >
                <Briefcase className="w-3.5 h-3.5" />
                {isOwned ? 'La tengo' : 'Maletín'}
              </button>
              <button
                type="button"
                onClick={() => toggleFavoriteUnit(unit.id, unit.name)}
                className={`py-2 px-2 rounded-xl border text-[11px] font-bold flex items-center justify-center gap-1 transition ${
                  isFav
                    ? 'bg-amber-500/20 border-amber-400 text-amber-200'
                    : 'bg-surface-950 border-surface-700 text-slate-300 hover:border-slate-500'
                }`}
              >
                <Star className={`w-3.5 h-3.5 ${isFav ? 'fill-current' : ''}`} />
                Favorita
              </button>
              <button
                type="button"
                onClick={() => toggleCompareUnit(unit.id, unit.name)}
                className={`py-2 px-2 rounded-xl border text-[11px] font-bold flex items-center justify-center gap-1 transition ${
                  isComparing
                    ? 'bg-indigo-500/25 border-indigo-400 text-indigo-200'
                    : 'bg-surface-950 border-surface-700 text-slate-300 hover:border-slate-500'
                }`}
              >
                <ArrowLeftRight className="w-3.5 h-3.5" />
                {isComparing ? 'En comp.' : 'Comparar'}
              </button>
            </div>

            {/* Range / Targets / Base */}
            <div className="grid grid-cols-3 gap-2 pt-2 border-t border-surface-800 text-center">
              <div className="bg-surface-950 rounded-xl p-2 border border-surface-800">
                <span className="block text-[10px] uppercase text-slate-400 font-bold">Rango</span>
                <span className="font-mono font-black text-lg text-white flex items-center justify-center gap-1">
                  <Crosshair className="w-3.5 h-3.5 text-sky-400" />
                  {unit.range}
                </span>
              </div>
              <div className="bg-surface-950 rounded-xl p-2 border border-surface-800">
                <span className="block text-[10px] uppercase text-slate-400 font-bold">
                  Objetivos
                </span>
                <span className="font-mono font-black text-lg text-amber-300">
                  {'⚡'.repeat(Math.max(1, unit.targets))}
                </span>
              </div>
              <div className="bg-surface-950 rounded-xl p-2 border border-surface-800">
                <span className="block text-[10px] uppercase text-slate-400 font-bold">Clics</span>
                <span className="font-mono font-black text-lg text-white">{unit.dial.length}</span>
              </div>
            </div>

            {/* Keywords */}
            <div>
              <h3 className="text-[11px] font-bold uppercase text-slate-400 mb-1.5">Keywords</h3>
              <div className="flex flex-wrap gap-1.5">
                {unit.keywords.map((kw) => (
                  <span
                    key={kw}
                    className="text-xs font-semibold px-2.5 py-1 rounded-lg bg-surface-800 text-slate-200 border border-surface-700"
                  >
                    {kw}
                  </span>
                ))}
              </div>
            </div>

            {/* Add to Team Box */}
            {teams.length > 0 && (
              <div className="pt-3 border-t border-surface-800 space-y-2">
                <label className="block text-[11px] font-bold uppercase text-emerald-400">
                  Agregar a un equipo
                </label>
                <div className="flex gap-2">
                  <select
                    value={selectedTeamId || teams[0].id}
                    onChange={(e) => setSelectedTeamId(e.target.value)}
                    className="flex-1 bg-surface-950 border border-surface-700 rounded-lg px-2.5 py-2 text-xs text-white"
                  >
                    {teams.map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.name} ({t.members.reduce((s, m) => s + m.selectedPoints, 0)}/{t.pointLimit} pts)
                      </option>
                    ))}
                  </select>
                  <select
                    value={selectedPointIdx}
                    onChange={(e) => setSelectedPointIdx(Number(e.target.value))}
                    className="w-24 bg-surface-950 border border-surface-700 rounded-lg px-2 py-2 text-xs text-white font-mono"
                  >
                    {unit.point_values.map((pts, idx) => (
                      <option key={pts} value={idx}>
                        {pts} pts
                      </option>
                    ))}
                  </select>
                </div>
                <button
                  type="button"
                  onClick={() => addUnitToTeam(selectedTeamId || teams[0].id, unit, selectedPointIdx)}
                  className="w-full py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-black text-xs flex items-center justify-center gap-1.5 transition"
                >
                  <Plus className="w-4 h-4" />
                  Agregar ({unit.point_values[selectedPointIdx]} pts) al Equipo
                </button>
              </div>
            )}
          </div>
        </div>

        {/* Right column: Interactive Dial + Traits + Special Powers + Team Abilities */}
        <div className="lg:col-span-8 space-y-5">
          <InteractiveDial unit={unit} />

          {/* Improved Movement / Targeting */}
          {unit.improved_abilities && unit.improved_abilities.length > 0 && (
            <section className="bg-surface-900 border border-surface-700/80 rounded-2xl p-4 space-y-2.5">
              <h2 className="text-sm font-black uppercase tracking-wider text-sky-400 flex items-center gap-2">
                <Zap className="w-4 h-4" /> Habilidades Mejoradas (Improved)
              </h2>
              <div className="space-y-2">
                {unit.improved_abilities.map((imp, i) => (
                  <div
                    key={i}
                    className="p-3 rounded-xl bg-surface-950 border border-surface-800 space-y-1"
                  >
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-xs font-bold uppercase text-amber-300">
                        {imp.type === 'movement' ? 'Movimiento Mejorado' : 'Puntería Mejorada'}
                      </span>
                      {imp.codes.map((c) => (
                        <span
                          key={c}
                          className="text-[11px] font-mono px-2 py-0.5 rounded bg-surface-800 text-slate-200"
                        >
                          {c}
                        </span>
                      ))}
                    </div>
                    {(langMode === 'es' || langMode === 'dual') && (
                      <p className="text-sm text-slate-200">{imp.description_es}</p>
                    )}
                    {(langMode === 'en' || langMode === 'dual') && (
                      <p className="text-xs text-slate-400 italic">EN: {imp.description_en}</p>
                    )}
                  </div>
                ))}
              </div>
            </section>
          )}

          {/* Traits */}
          {unit.traits.length > 0 && (
            <section className="bg-surface-900 border border-surface-700/80 rounded-2xl p-4 space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-black uppercase tracking-wider text-amber-400 flex items-center gap-2">
                  <Star className="w-4 h-4" /> Traits (Rasgos Permanentes)
                </h2>
                <span className="text-[11px] text-slate-400">Activos en todo el dial</span>
              </div>

              <div className="space-y-3">
                {unit.traits.map((trait) => {
                  const live = liveTranslations[trait.id];
                  const esText = live?.text ?? trait.description_es ?? trait.description_en;

                  return (
                    <div
                      key={trait.id}
                      className="p-3.5 rounded-xl bg-surface-950 border border-surface-800 space-y-2"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <h3 className="font-bold text-sm text-white">
                          ★ {langMode === 'en' ? trait.name_en : trait.name_es ?? trait.name_en}
                          {langMode === 'dual' && trait.name_es && (
                            <span className="text-xs font-normal text-slate-400 ml-2">
                              ({trait.name_en})
                            </span>
                          )}
                        </h3>
                        <button
                          type="button"
                          disabled={translatingId === trait.id}
                          onClick={() =>
                            handleTranslateAbility(trait.id, trait.description_en, 'trait')
                          }
                          className="inline-flex items-center gap-1 text-[11px] font-semibold px-2.5 py-1 rounded-lg bg-surface-800 hover:bg-surface-700 text-sky-300 border border-surface-700 transition"
                        >
                          {translatingId === trait.id ? (
                            <Loader2 className="w-3 h-3 animate-spin" />
                          ) : (
                            <Languages className="w-3 h-3" />
                          )}
                          Traducir IA/Glosario
                        </button>
                      </div>

                      {(langMode === 'es' || langMode === 'dual') && (
                        <p className="text-sm text-slate-200 leading-relaxed">{esText}</p>
                      )}
                      {live && (
                        <span className="inline-block text-[10px] font-mono text-emerald-400">
                          Traducido vía: {live.provider}
                        </span>
                      )}
                      {(langMode === 'en' || langMode === 'dual') && (
                        <p className="text-xs text-slate-400 italic border-t border-surface-800 pt-2">
                          EN: {trait.description_en}
                        </p>
                      )}
                    </div>
                  );
                })}
              </div>
            </section>
          )}

          {/* Special Powers */}
          {unit.special_powers.length > 0 && (
            <section className="bg-surface-900 border border-surface-700/80 rounded-2xl p-4 space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-black uppercase tracking-wider text-sky-300 flex items-center gap-2">
                  <Sparkles className="w-4 h-4" /> Poderes Especiales (Casilla Blanca)
                </h2>
              </div>

              <div className="space-y-3">
                {unit.special_powers.map((sp) => {
                  const live = liveTranslations[sp.id];
                  const esText = live?.text ?? sp.description_es ?? sp.description_en;

                  return (
                    <div
                      key={sp.id}
                      className="p-3.5 rounded-xl bg-surface-950 border border-sky-500/30 space-y-2"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <span className="w-3 h-3 rounded bg-white border border-sky-400 inline-block" />
                          <h3 className="font-bold text-sm text-white">
                            {langMode === 'en' ? sp.name_en : sp.name_es ?? sp.name_en}
                          </h3>
                          <span className="text-[10px] uppercase font-bold px-2 py-0.5 rounded bg-surface-800 text-slate-300">
                            {sp.slot}
                          </span>
                        </div>
                        <button
                          type="button"
                          disabled={translatingId === sp.id}
                          onClick={() =>
                            handleTranslateAbility(sp.id, sp.description_en, 'special_power')
                          }
                          className="inline-flex items-center gap-1 text-[11px] font-semibold px-2.5 py-1 rounded-lg bg-surface-800 hover:bg-surface-700 text-sky-300 border border-surface-700 transition"
                        >
                          {translatingId === sp.id ? (
                            <Loader2 className="w-3 h-3 animate-spin" />
                          ) : (
                            <Languages className="w-3 h-3" />
                          )}
                          Traducir IA/Glosario
                        </button>
                      </div>

                      {(langMode === 'es' || langMode === 'dual') && (
                        <p className="text-sm text-slate-200 leading-relaxed">{esText}</p>
                      )}
                      {live && (
                        <span className="inline-block text-[10px] font-mono text-emerald-400">
                          Traducido vía: {live.provider}
                        </span>
                      )}
                      {(langMode === 'en' || langMode === 'dual') && (
                        <p className="text-xs text-slate-400 italic border-t border-surface-800 pt-2">
                          EN: {sp.description_en}
                        </p>
                      )}
                    </div>
                  );
                })}
              </div>
            </section>
          )}

          {/* Team Abilities */}
          {resolvedTeamAbilities.length > 0 && (
            <section className="bg-surface-900 border border-surface-700/80 rounded-2xl p-4 space-y-3">
              <h2 className="text-sm font-black uppercase tracking-wider text-indigo-400 flex items-center gap-2">
                <Shield className="w-4 h-4" /> Team Abilities (Habilidades de Equipo)
              </h2>
              <div className="space-y-2.5">
                {resolvedTeamAbilities.map((ta) => {
                  if (!ta) return null;
                  return (
                    <div
                      key={ta.id}
                      className="p-3 rounded-xl bg-surface-950 border border-surface-800 space-y-1"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-bold text-sm text-white">
                          {langMode === 'en' ? ta.name_en : ta.name_es}
                        </span>
                        {ta.uncopyable && (
                          <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-purple-500/20 text-purple-300 border border-purple-500/40">
                            Incopiable
                          </span>
                        )}
                      </div>
                      {(langMode === 'es' || langMode === 'dual') && (
                        <p className="text-sm text-slate-200">{ta.description_es}</p>
                      )}
                      {(langMode === 'en' || langMode === 'dual') && (
                        <p className="text-xs text-slate-400 italic">EN: {ta.description_en}</p>
                      )}
                    </div>
                  );
                })}
              </div>
            </section>
          )}
        </div>
      </div>
    </div>
  );
}
