'use client';

import React, { useMemo, useState } from 'react';
import {
  BookOpen,
  ExternalLink,
  RefreshCw,
  Search,
  Shield,
  Sparkles,
  X,
} from 'lucide-react';
import { POWER_COLOR_STYLES, SLOT_LABELS_ES } from '@/data/pac-powers';
import { useApp } from '@/context/AppContext';
import {
  PacPower,
  PowerSlot,
  RuleSection,
  SyncStatusInfo,
  TeamAbility,
} from '@/types/heroclix';

interface RulesBrowserProps {
  pac: PacPower[];
  sections: RuleSection[];
  teamAbilities: TeamAbility[];
  version: string;
  updatedAt: string;
  syncStatus: SyncStatusInfo;
}

const SLOTS: PowerSlot[] = ['speed', 'attack', 'defense', 'damage'];

const CATEGORY_LABELS: Record<RuleSection['category'], string> = {
  core: 'Base y Turnos',
  combat: 'Combate y Daño',
  movement: 'Movimiento y Vuelo',
  terrain: 'Terreno y Visión',
  team: 'Theme Teams',
  keyphrase: 'Frases Clave',
  formats: 'Formatos',
};

export function RulesBrowser({
  pac,
  sections,
  teamAbilities,
  version,
  updatedAt,
  syncStatus,
}: RulesBrowserProps) {
  const { langMode } = useApp();
  const [tab, setTab] = useState<'pac' | 'rules' | 'team'>('pac');
  const [query, setQuery] = useState('');
  const [slotFilter, setSlotFilter] = useState<PowerSlot | 'all'>('all');
  const [categoryFilter, setCategoryFilter] = useState<RuleSection['category'] | 'all'>('all');

  const q = query.trim().toLowerCase();

  const filteredPac = useMemo(() => {
    return pac.filter((p) => {
      if (slotFilter !== 'all' && p.slot !== slotFilter) return false;
      if (!q) return true;
      return (
        p.name_en.toLowerCase().includes(q) ||
        p.name_es.toLowerCase().includes(q) ||
        p.description_es.toLowerCase().includes(q) ||
        p.description_en.toLowerCase().includes(q)
      );
    });
  }, [pac, slotFilter, q]);

  const filteredSections = useMemo(() => {
    return sections.filter((s) => {
      if (categoryFilter !== 'all' && s.category !== categoryFilter) return false;
      if (!q) return true;
      const hay = [
        s.title_es,
        s.title_en,
        s.summary_es,
        s.content_es,
        s.content_en,
        ...s.keywords,
      ]
        .join(' ')
        .toLowerCase();
      return hay.includes(q);
    });
  }, [sections, categoryFilter, q]);

  const filteredTeamAbilities = useMemo(() => {
    if (!q) return teamAbilities;
    return teamAbilities.filter((t) =>
      [t.name_en, t.name_es, t.description_es, t.description_en, t.universe]
        .join(' ')
        .toLowerCase()
        .includes(q)
    );
  }, [teamAbilities, q]);

  return (
    <div className="space-y-5">
      {/* Header & Version Banner */}
      <section className="rounded-2xl bg-surface-900 border border-surface-700/80 p-4 sm:p-6 space-y-4">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="space-y-1">
            <h1 className="text-2xl font-black text-white flex items-center gap-2">
              <BookOpen className="w-6 h-6 text-sky-400" />
              Reglamento Comprensivo y PAC Interactiva
            </h1>
            <p className="text-xs sm:text-sm text-slate-400">
              Todos los 48 poderes estándar de la PAC por color, reglas oficiales resumidas y Team
              Abilities en español e inglés.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 text-xs">
            <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-emerald-300 font-semibold">
              <RefreshCw className="w-3.5 h-3.5" />
              {version} · Act. {updatedAt}
            </span>
            <a
              href="https://wizkids.com/heroclix/rules/"
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-surface-950 hover:bg-surface-800 border border-surface-700 text-slate-300 transition"
            >
              Portal Oficial WizKids <ExternalLink className="w-3.5 h-3.5" />
            </a>
          </div>
        </div>

        {/* Search + Tabs */}
        <div className="flex flex-col sm:flex-row gap-3">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Buscar poder, regla o palabra clave (ej. Outwit, Knockback, Stealth, STOP, Mystics)..."
              className="w-full pl-10 pr-9 py-2.5 rounded-xl bg-surface-950 border border-surface-700 text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-sky-400"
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

          <div className="flex bg-surface-950 border border-surface-700 rounded-xl p-1 text-xs font-bold">
            <button
              type="button"
              onClick={() => setTab('pac')}
              className={`px-3.5 py-2 rounded-lg transition ${
                tab === 'pac' ? 'bg-sky-500 text-slate-950' : 'text-slate-300 hover:text-white'
              }`}
            >
              PAC (48)
            </button>
            <button
              type="button"
              onClick={() => setTab('rules')}
              className={`px-3.5 py-2 rounded-lg transition ${
                tab === 'rules' ? 'bg-sky-500 text-slate-950' : 'text-slate-300 hover:text-white'
              }`}
            >
              Reglas ({sections.length})
            </button>
            <button
              type="button"
              onClick={() => setTab('team')}
              className={`px-3.5 py-2 rounded-lg transition ${
                tab === 'team' ? 'bg-sky-500 text-slate-950' : 'text-slate-300 hover:text-white'
              }`}
            >
              Team Abilities ({teamAbilities.length})
            </button>
          </div>
        </div>
      </section>

      {/* TAB 1: PAC (48 Standard Powers) */}
      {tab === 'pac' && (
        <div className="space-y-4">
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => setSlotFilter('all')}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold border transition ${
                slotFilter === 'all'
                  ? 'bg-sky-500/20 border-sky-400 text-sky-300'
                  : 'bg-surface-900 border-surface-700 text-slate-300'
              }`}
            >
              Todos los valores (48)
            </button>
            {SLOTS.map((s) => (
              <button
                key={s}
                type="button"
                onClick={() => setSlotFilter(s)}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold border transition ${
                  slotFilter === s
                    ? 'bg-sky-500/20 border-sky-400 text-sky-300'
                    : 'bg-surface-900 border-surface-700 text-slate-300'
                }`}
              >
                {SLOT_LABELS_ES[s]} (12)
              </button>
            ))}
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3.5">
            {filteredPac.map((power) => {
              const st = POWER_COLOR_STYLES[power.color];
              return (
                <article
                  key={power.id}
                  className="bg-surface-900 border border-surface-700/80 rounded-2xl p-4 space-y-2.5 flex flex-col"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-2.5">
                      <span
                        className={`w-6 h-6 rounded-lg shrink-0 border-2 ${st.bg} ${st.border}`}
                        title={st.labelEs}
                      />
                      <div>
                        <h3 className="font-black text-sm text-white leading-tight">
                          {langMode === 'en' ? power.name_en : power.name_es}
                        </h3>
                        <p className="text-[11px] text-slate-400">
                          {SLOT_LABELS_ES[power.slot]} · Color {st.labelEs}
                        </p>
                      </div>
                    </div>
                    {power.action_type && (
                      <span className="text-[10px] font-bold uppercase px-2 py-0.5 rounded bg-surface-800 text-sky-300 border border-surface-700 shrink-0">
                        {power.action_type}
                      </span>
                    )}
                  </div>

                  {(langMode === 'es' || langMode === 'dual') && (
                    <p className="text-xs sm:text-sm text-slate-200 leading-relaxed">
                      {power.description_es}
                    </p>
                  )}
                  {(langMode === 'en' || langMode === 'dual') && (
                    <p className="text-xs text-slate-400 italic border-t border-surface-800 pt-2">
                      EN: {power.description_en}
                    </p>
                  )}
                </article>
              );
            })}
          </div>
        </div>
      )}

      {/* TAB 2: Comprehensive Rulebook */}
      {tab === 'rules' && (
        <div className="space-y-4">
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => setCategoryFilter('all')}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold border transition ${
                categoryFilter === 'all'
                  ? 'bg-sky-500/20 border-sky-400 text-sky-300'
                  : 'bg-surface-900 border-surface-700 text-slate-300'
              }`}
            >
              Todas las categorías
            </button>
            {(Object.keys(CATEGORY_LABELS) as RuleSection['category'][]).map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => setCategoryFilter(cat)}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold border transition ${
                  categoryFilter === cat
                    ? 'bg-sky-500/20 border-sky-400 text-sky-300'
                    : 'bg-surface-900 border-surface-700 text-slate-300'
                }`}
              >
                {CATEGORY_LABELS[cat]}
              </button>
            ))}
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            {filteredSections.map((sec) => (
              <article
                key={sec.id}
                className="bg-surface-900 border border-surface-700/80 rounded-2xl p-5 space-y-3"
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <span className="text-[11px] font-mono font-bold text-sky-400">
                      Sección {sec.section_number} · {CATEGORY_LABELS[sec.category]}
                    </span>
                    <h2 className="text-lg font-black text-white">
                      {langMode === 'en' ? sec.title_en : sec.title_es}
                    </h2>
                  </div>
                </div>

                <p className="text-xs font-semibold text-emerald-300 bg-emerald-500/10 border border-emerald-500/20 rounded-xl px-3 py-2">
                  Resumen: {sec.summary_es}
                </p>

                {(langMode === 'es' || langMode === 'dual') && (
                  <p className="text-sm text-slate-200 whitespace-pre-line leading-relaxed">
                    {sec.content_es}
                  </p>
                )}
                {(langMode === 'en' || langMode === 'dual') && (
                  <p className="text-xs text-slate-400 italic border-t border-surface-800 pt-2">
                    EN: {sec.content_en}
                  </p>
                )}
              </article>
            ))}
          </div>
        </div>
      )}

      {/* TAB 3: Team Abilities */}
      {tab === 'team' && (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {filteredTeamAbilities.map((ta) => (
            <article
              key={ta.id}
              className="bg-surface-900 border border-surface-700/80 rounded-2xl p-4 space-y-2"
            >
              <div className="flex items-center justify-between gap-2">
                <h3 className="font-black text-base text-white flex items-center gap-2">
                  <Shield className="w-4 h-4 text-indigo-400" />
                  {langMode === 'en' ? ta.name_en : ta.name_es}
                </h3>
                <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-surface-800 text-slate-300">
                  {ta.universe}
                </span>
              </div>
              {ta.uncopyable && (
                <span className="inline-block text-[10px] font-bold px-2 py-0.5 rounded bg-purple-500/20 text-purple-300 border border-purple-500/40">
                  Incopiable (Wild Card no puede copiarla)
                </span>
              )}
              {(langMode === 'es' || langMode === 'dual') && (
                <p className="text-sm text-slate-200 leading-relaxed">{ta.description_es}</p>
              )}
              {(langMode === 'en' || langMode === 'dual') && (
                <p className="text-xs text-slate-400 italic border-t border-surface-800 pt-2">
                  EN: {ta.description_en}
                </p>
              )}
            </article>
          ))}
        </div>
      )}

      {/* Auto-Sync Status Footer */}
      <section className="rounded-2xl bg-surface-900/70 border border-surface-800 p-4 flex flex-wrap items-center justify-between gap-3 text-xs text-slate-400">
        <div className="flex items-center gap-2">
          <Sparkles className="w-4 h-4 text-sky-400 shrink-0" />
          <span>
            Modo de base de datos:{' '}
            <strong className="text-white uppercase">{syncStatus.mode}</strong> · Traductor:{' '}
            <strong className="text-sky-300">{syncStatus.translatorMode}</strong> · Última revisión
            de reglas: <strong className="text-white">{syncStatus.lastRulesSync}</strong>
          </span>
        </div>
        <span className="font-mono text-[11px] text-slate-500">
          Sincronización automática vía scripts/sync + GitHub Actions
        </span>
      </section>
    </div>
  );
}
