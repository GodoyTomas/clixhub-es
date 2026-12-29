'use client';

import React, { useEffect, useMemo, useState } from 'react';
import {
  Ban,
  Crosshair,
  Footprints,
  Heart,
  Minus,
  Plus,
  RotateCcw,
  Shield,
  Skull,
  Sparkles,
  Swords,
  Table2,
  Wind,
  Zap,
} from 'lucide-react';
import { getPacPower, POWER_COLOR_STYLES, SLOT_LABELS_ES } from '@/data/pac-powers';
import { useApp } from '@/context/AppContext';
import {
  applyDamageWithStopRule,
  getMaxClickNumber,
  getPreviousValidClick,
} from '@/lib/match-rules';
import { getReadableSpanishText } from '@/lib/translator';
import { CombatStatCell, MatchStatModifiers, PowerSlot, Unit } from '@/types/heroclix';
import { CircularHeroClixDial } from './CircularHeroClixDial';

interface InteractiveDialProps {
  unit: Unit;
  initialClick?: number;
  controlledClick?: number;
  onClickChange?: (click: number) => void;
  onStopTriggered?: (stopClick: number) => void;
  modifiers?: MatchStatModifiers;
  outwittedSlots?: PowerSlot[];
  inHindering?: boolean;
  compact?: boolean;
}

const SLOTS: PowerSlot[] = ['speed', 'attack', 'defense', 'damage'];

function SlotIcon({ slot, unit }: { slot: PowerSlot; unit: Unit }) {
  if (slot === 'speed') {
    return unit.combat_symbols.speed === 'wing' ? (
      <Wind className="w-4 h-4" />
    ) : (
      <Footprints className="w-4 h-4" />
    );
  }
  if (slot === 'attack') {
    return unit.combat_symbols.attack === 'sharpshooter' ? (
      <Crosshair className="w-4 h-4" />
    ) : (
      <Swords className="w-4 h-4" />
    );
  }
  if (slot === 'defense') return <Shield className="w-4 h-4" />;
  return <Zap className="w-4 h-4" />;
}

export function InteractiveDial({
  unit,
  initialClick = 1,
  controlledClick,
  onClickChange,
  onStopTriggered,
  modifiers,
  outwittedSlots = [],
  inHindering = false,
  compact = false,
}: InteractiveDialProps) {
  const { langMode, showToast } = useApp();
  const [internalClick, setInternalClick] = useState<number>(initialClick);
  const [selectedSlot, setSelectedSlot] = useState<PowerSlot | null>('speed');
  const [showFullTable, setShowFullTable] = useState(false);
  const [viewMode, setViewMode] = useState<'cards' | 'circular'>('cards');

  useEffect(() => {
    setInternalClick(initialClick);
  }, [unit.id, initialClick]);

  const currentClick = controlledClick ?? internalClick;
  const maxClickNumber = useMemo(() => getMaxClickNumber(unit.dial), [unit.dial]);
  const clickData = useMemo(
    () => unit.dial.find((d) => d.click === currentClick) ?? null,
    [unit.dial, currentClick]
  );
  const isKO = !clickData;

  const setClick = (next: number) => {
    const clamped = Math.max(1, Math.min(maxClickNumber + 1, next));
    if (onClickChange) {
      onClickChange(clamped);
    } else {
      setInternalClick(clamped);
    }
  };

  /**
   * Apply N damage clicks, stopping automatically if a STOP click is revealed along the way!
   */
  const applyDamage = (amount: number) => {
    if (isKO || amount <= 0) return;
    const { nextClick, hitStopClick } = applyDamageWithStopRule(unit.dial, currentClick, amount);
    setClick(nextClick);
    if (hitStopClick !== null) {
      if (onStopTriggered) {
        onStopTriggered(hitStopClick);
      } else {
        showToast(`¡STOP click en clic ${hitStopClick}! Se detuvo el giro del dial.`);
      }
    }
  };

  const resolveCellInfo = (slot: PowerSlot, cell: CombatStatCell) => {
    if (cell.color === 'white' && cell.special_power_id) {
      const sp = unit.special_powers.find((s) => s.id === cell.special_power_id);
      if (sp) {
        return {
          isSpecial: true,
          titleEs: sp.name_es ?? sp.name_en,
          titleEn: sp.name_en,
          descEs: getReadableSpanishText(sp.description_en, sp.description_es),
          descEn: sp.description_en,
          actionType: 'PODER ESPECIAL',
        };
      }
    }
    const pac = getPacPower(slot, cell.color, cell.power_id);
    if (pac) {
      return {
        isSpecial: false,
        titleEs: pac.name_es,
        titleEn: pac.name_en,
        descEs: pac.description_es,
        descEn: pac.description_en,
        actionType: pac.action_type ?? 'ESTÁNDAR',
      };
    }
    return null;
  };

  const activeInfo =
    clickData && selectedSlot ? resolveCellInfo(selectedSlot, clickData[selectedSlot]) : null;
  const activeSlotOutwitted = selectedSlot ? outwittedSlots.includes(selectedSlot) : false;

  return (
    <div className="bg-surface-900 border border-surface-700/80 rounded-2xl p-4 space-y-4">
      {/* Header + Starting Lines */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span className="text-xs font-bold uppercase tracking-wider text-sky-400">
            Dial Interactivo
          </span>
          <span className="text-xs px-2 py-0.5 rounded-full bg-surface-800 border border-surface-700 text-slate-300 font-mono">
            {isKO ? 'KO' : `Clic ${currentClick} / ${maxClickNumber}`}
          </span>
          {clickData?.is_stop_click && (
            <span className="text-[11px] font-black px-2 py-0.5 rounded-full bg-red-600/20 border border-red-500 text-red-300 animate-pulse">
              STOP
            </span>
          )}
          {inHindering && (
            <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-600/20 border border-emerald-500/50 text-emerald-300">
              Hindering (+1 Def Rango)
            </span>
          )}
        </div>

        {/* Starting Lines & Dial View Switcher */}
        <div className="flex flex-wrap items-center gap-1.5">
          <div className="inline-flex rounded-lg bg-surface-950 border border-surface-700 p-0.5">
            <button
              type="button"
              onClick={() => setViewMode('cards')}
              className={`px-2 py-0.5 rounded-md text-[11px] font-bold transition ${
                viewMode === 'cards'
                  ? 'bg-sky-500 text-slate-950'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              📊 Cuadrantes
            </button>
            <button
              type="button"
              onClick={() => setViewMode('circular')}
              className={`px-2 py-0.5 rounded-md text-[11px] font-bold transition ${
                viewMode === 'circular'
                  ? 'bg-sky-500 text-slate-950'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              🔵 Base Circular
            </button>
          </div>
          {unit.point_values.map((pts, idx) => {
            const startClick = unit.starting_lines[idx] ?? 1;
            const activeStart = currentClick === startClick;
            return (
              <button
                key={`${pts}-${startClick}`}
                type="button"
                onClick={() => setClick(startClick)}
                className={`text-xs font-bold px-2.5 py-1 rounded-lg border transition ${
                  activeStart
                    ? 'bg-emerald-500/20 border-emerald-400 text-emerald-300'
                    : 'bg-surface-800 border-surface-700 text-slate-300 hover:border-slate-500'
                }`}
              >
                {pts} pts (C{startClick})
              </button>
            );
          })}
          {!compact && (
            <button
              type="button"
              onClick={() => setShowFullTable((v) => !v)}
              className="text-xs font-semibold px-2.5 py-1 rounded-lg bg-surface-800 hover:bg-surface-700 border border-surface-700 text-slate-300 flex items-center gap-1"
            >
              <Table2 className="w-3.5 h-3.5" />
              {showFullTable ? 'Ocultar tabla' : 'Dial completo'}
            </button>
          )}
        </div>
      </div>

      {/* Main 4 Combat Values OR Circular Base Dial */}
      {viewMode === 'circular' ? (
        <div className="py-2 flex flex-col items-center">
          <CircularHeroClixDial
            unit={unit}
            currentClick={currentClick}
            isKO={isKO}
            modifiers={modifiers}
            outwittedSlots={outwittedSlots}
            onTurnClick={(next) => setClick(next)}
            compact={compact}
          />
        </div>
      ) : isKO ? (
        <div className="py-8 rounded-xl bg-red-950/30 border border-red-800/50 flex flex-col items-center justify-center gap-2 text-center">
          <Skull className="w-10 h-10 text-red-400" />
          <p className="font-black text-xl text-red-300 tracking-wide">FIGURA EN KO</p>
          <p className="text-xs text-slate-400">
            Tocá &ldquo;Curar&rdquo; o seleccioná un clic para volver al dial.
          </p>
        </div>
      ) : (
        clickData && (
          <div className="grid grid-cols-4 gap-2 sm:gap-3">
            {SLOTS.map((slot) => {
              const cell = clickData[slot];
              const style = POWER_COLOR_STYLES[cell.color];
              const info = resolveCellInfo(slot, cell);
              const isSelected = selectedSlot === slot;
              const isOutwitted = outwittedSlots.includes(slot);
              const mod = modifiers?.[slot] ?? 0;
              const effectiveVal =
                typeof cell.value === 'number' ? Math.max(0, cell.value + mod) : cell.value;

              return (
                <button
                  key={slot}
                  type="button"
                  onClick={() => setSelectedSlot(slot)}
                  className={`relative flex flex-col items-center justify-between rounded-xl p-2.5 sm:p-3 border-2 transition cursor-pointer ${
                    style.bg
                  } ${style.text} ${
                    isSelected
                      ? 'border-white ring-4 ' + style.ring + ' scale-[1.02]'
                      : style.border + ' opacity-95 hover:opacity-100'
                  } ${isOutwitted ? 'opacity-65' : ''}`}
                >
                  <div className="flex items-center gap-1 text-[10px] sm:text-xs font-bold uppercase opacity-90">
                    <SlotIcon slot={slot} unit={unit} />
                    <span className="hidden sm:inline">{SLOT_LABELS_ES[slot]}</span>
                  </div>
                  <div className="flex items-baseline justify-center gap-1 my-1.5 font-mono">
                    <span className="text-2xl sm:text-3xl font-black leading-none">
                      {effectiveVal ?? '-'}
                    </span>
                    {mod !== 0 && typeof cell.value === 'number' && (
                      <span
                        className={`text-[10px] font-black px-1 py-0.5 rounded bg-slate-950/80 ${
                          mod > 0 ? 'text-emerald-300' : 'text-rose-300'
                        }`}
                      >
                        {mod > 0 ? `+${mod}` : mod}
                      </span>
                    )}
                  </div>
                  <div
                    className={`text-[10px] font-bold truncate w-full text-center opacity-95 ${
                      isOutwitted ? 'line-through' : ''
                    }`}
                  >
                    {info
                      ? langMode === 'en'
                        ? info.titleEn
                        : info.titleEs.split(' (')[0]
                      : '—'}
                  </div>
                  {cell.color === 'white' && !isOutwitted && (
                    <Sparkles className="w-3.5 h-3.5 absolute top-1.5 right-1.5 text-sky-600" />
                  )}
                  {isOutwitted && (
                    <span
                      className="absolute top-1 right-1 inline-flex items-center gap-0.5 px-1 py-0.5 rounded bg-rose-600 text-white text-[8px] font-black uppercase"
                      title="Poder anulado por Outwit"
                    >
                      <Ban className="w-2.5 h-2.5" />
                      OUTWIT
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        )
      )}

      {/* Click Turning Controls (with Multi-Damage + STOP protection) */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => setClick(getPreviousValidClick(unit.dial, currentClick, 1))}
            disabled={currentClick <= (unit.dial[0]?.click ?? 1)}
            className="flex items-center gap-1 px-2.5 py-2 rounded-xl bg-emerald-600/20 hover:bg-emerald-600/35 disabled:opacity-40 border border-emerald-500/40 text-emerald-300 text-xs font-bold transition"
          >
            <Heart className="w-3.5 h-3.5" />
            <Minus className="w-3 h-3" /> Curar
          </button>
          {[1, 2, 3, 4].map((dmg) => (
            <button
              key={dmg}
              type="button"
              onClick={() => applyDamage(dmg)}
              disabled={isKO}
              className={`flex items-center gap-0.5 px-2.5 py-2 rounded-xl disabled:opacity-40 border text-xs font-mono font-black transition ${
                dmg === 1
                  ? 'bg-rose-600/25 hover:bg-rose-600/40 border-rose-500/50 text-rose-200'
                  : 'bg-rose-950/50 hover:bg-rose-900/60 border-rose-700/50 text-rose-300'
              }`}
              title={`Aplicar ${dmg} de daño (se frena automáticamente en STOP)`}
            >
              <Plus className="w-3 h-3" />
              {dmg}
            </button>
          ))}
          <button
            type="button"
            onClick={() => setClick(initialClick)}
            className="p-2 rounded-xl bg-surface-800 hover:bg-surface-700 border border-surface-700 text-slate-300 transition"
            title="Reiniciar al clic inicial"
          >
            <RotateCcw className="w-4 h-4" />
          </button>
        </div>

        {/* Click Number Strip */}
        <div className="flex items-center gap-1 overflow-x-auto max-w-full py-0.5">
          {unit.dial.map((c) => {
            const isStart = unit.starting_lines.includes(c.click);
            const active = currentClick === c.click;
            return (
              <button
                key={c.click}
                type="button"
                onClick={() => setClick(c.click)}
                className={`w-7 h-7 rounded-lg text-xs font-mono font-bold border transition shrink-0 ${
                  active
                    ? 'bg-sky-500 text-slate-950 border-sky-300 scale-105'
                    : c.is_stop_click
                    ? 'bg-red-950/60 text-red-300 border-red-500/70 hover:bg-red-900/60'
                    : isStart
                    ? 'bg-emerald-950/50 text-emerald-300 border-emerald-600/70 hover:bg-emerald-900/50'
                    : 'bg-surface-800 text-slate-300 border-surface-700 hover:border-slate-500'
                }`}
                title={
                  c.is_stop_click
                    ? `Clic ${c.click} (STOP)`
                    : isStart
                    ? `Clic ${c.click} (Línea inicial)`
                    : `Clic ${c.click}`
                }
              >
                {c.click}
              </button>
            );
          })}
          <button
            type="button"
            onClick={() => setClick(maxClickNumber + 1)}
            className={`px-2 h-7 rounded-lg text-[11px] font-bold border transition shrink-0 ${
              isKO
                ? 'bg-red-600 text-white border-red-400'
                : 'bg-surface-800 text-red-400 border-surface-700 hover:border-red-500/60'
            }`}
          >
            KO
          </button>
        </div>
      </div>

      {/* Selected Power Explanation */}
      {!isKO && selectedSlot && clickData && (
        <div className="rounded-xl bg-surface-950/80 border border-surface-700/80 p-3.5 space-y-1.5">
          {activeInfo ? (
            <>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span
                    className={`w-3 h-3 rounded-full ${
                      POWER_COLOR_STYLES[clickData[selectedSlot].color].bg
                    } border border-white/40`}
                  />
                  <h4
                    className={`font-bold text-sm text-white ${
                      activeSlotOutwitted ? 'line-through text-rose-300' : ''
                    }`}
                  >
                    {langMode === 'en' ? activeInfo.titleEn : activeInfo.titleEs}
                  </h4>
                  {activeSlotOutwitted && (
                    <span className="text-[10px] font-black px-1.5 py-0.5 rounded bg-rose-600/30 border border-rose-500 text-rose-300">
                      ANULADO (OUTWIT)
                    </span>
                  )}
                  {langMode === 'dual' && activeInfo.titleEs !== activeInfo.titleEn && (
                    <span className="text-xs text-slate-400">({activeInfo.titleEn})</span>
                  )}
                </div>
                <span className="text-[10px] font-bold uppercase px-2 py-0.5 rounded bg-surface-800 text-sky-300 border border-surface-700">
                  {SLOT_LABELS_ES[selectedSlot]} · {activeInfo.actionType}
                </span>
              </div>

              {(langMode === 'es' || langMode === 'dual') && (
                <p className="text-xs sm:text-sm text-slate-200 leading-relaxed whitespace-pre-line break-words">
                  {activeInfo.descEs}
                </p>
              )}
              {langMode === 'dual' && (
                <p className="text-xs text-slate-400 italic border-t border-surface-800 pt-1.5 mt-1.5 whitespace-pre-line break-words">
                  EN: {activeInfo.descEn}
                </p>
              )}
              {langMode === 'en' && (
                <p className="text-xs sm:text-sm text-slate-200 leading-relaxed whitespace-pre-line break-words">
                  {activeInfo.descEn}
                </p>
              )}
            </>
          ) : (
            <p className="text-xs text-slate-400">
              <strong>{SLOT_LABELS_ES[selectedSlot]}:</strong> Sin poder activo en el clic{' '}
              {currentClick}. Tocá cualquier casilla de color para ver su regla en español.
            </p>
          )}
        </div>
      )}

      {/* Full Dial Table View */}
      {showFullTable && (
        <div className="overflow-x-auto rounded-xl border border-surface-700">
          <table className="w-full text-center text-xs font-mono">
            <thead>
              <tr className="bg-surface-800 text-slate-300 border-b border-surface-700">
                <th className="py-2 px-2 text-left font-sans">Valor</th>
                {unit.dial.map((c) => (
                  <th
                    key={c.click}
                    onClick={() => setClick(c.click)}
                    className={`py-2 px-2 cursor-pointer transition ${
                      currentClick === c.click ? 'bg-sky-500 text-slate-950' : 'hover:bg-surface-700'
                    }`}
                  >
                    C{c.click}
                    {c.is_stop_click ? '★' : ''}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {SLOTS.map((slot) => (
                <tr key={slot} className="border-b border-surface-800 last:border-b-0">
                  <td className="py-2 px-2 text-left font-sans font-semibold text-slate-300 bg-surface-900">
                    {SLOT_LABELS_ES[slot]}
                  </td>
                  {unit.dial.map((c) => {
                    const cell = c[slot];
                    const st = POWER_COLOR_STYLES[cell.color];
                    return (
                      <td
                        key={`${slot}-${c.click}`}
                        onClick={() => {
                          setClick(c.click);
                          setSelectedSlot(slot);
                        }}
                        className={`py-2 px-2 font-black cursor-pointer ${st.bg} ${st.text} ${
                          currentClick === c.click ? 'ring-2 ring-inset ring-white' : ''
                        }`}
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
    </div>
  );
}
