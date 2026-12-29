'use client';

import React from 'react';
import { RotateCcw, RotateCw, ShieldAlert, Skull } from 'lucide-react';
import { getPacPower, POWER_COLOR_STYLES } from '@/data/pac-powers';
import { getRarityVisualStyle, getTeamAbilityBadge } from '@/lib/visual-badges';
import {
  DialClick,
  MatchStatModifiers,
  PowerSlot,
  Unit,
} from '@/types/heroclix';

interface CircularHeroClixDialProps {
  unit: Unit;
  currentClick: number;
  isKO?: boolean;
  modifiers?: MatchStatModifiers;
  outwittedSlots?: PowerSlot[];
  actionTokens?: 0 | 1 | 2;
  onTurnClick?: (nextClick: number) => void;
  compact?: boolean;
}

const SLOT_META: Array<{
  slot: PowerSlot;
  icon: string;
  label: string;
}> = [
  { slot: 'speed', icon: '⚡', label: 'VEL' },
  { slot: 'attack', icon: '⚔️', label: 'ATQ' },
  { slot: 'defense', icon: '🛡️', label: 'DEF' },
  { slot: 'damage', icon: '💥', label: 'DAÑ' },
];

export function CircularHeroClixDial({
  unit,
  currentClick,
  isKO = false,
  modifiers,
  outwittedSlots = [],
  actionTokens = 0,
  onTurnClick,
  compact = false,
}: CircularHeroClixDialProps) {
  const clicks = unit.dial ?? [];
  const maxClick = clicks.reduce((m, c) => Math.max(m, c.click), 1);
  const activeIndex = Math.max(
    0,
    clicks.findIndex((c) => c.click === currentClick)
  );
  const clickData: DialClick | null = isKO
    ? null
    : clicks.find((c) => c.click === currentClick) ?? clicks[0] ?? null;

  const isStop = Boolean(clickData?.is_stop_click);
  const rarityStyle = getRarityVisualStyle(unit.rarity, unit.rarity === 'Prime');
  const totalSlots = Math.max(8, maxClick + 2);
  const rotationDeg = -(currentClick - 1) * (360 / totalSlots);

  const canPrev = !isKO && activeIndex > 0;
  const canNext = !isKO && activeIndex < clicks.length - 1;

  const getModifiedValue = (slot: PowerSlot, raw: number | '★' | null | undefined): string => {
    if (raw === '★') return '★';
    if (typeof raw !== 'number') return '—';
    const delta = modifiers?.[slot] ?? 0;
    return String(Math.max(0, raw + delta));
  };

  return (
    <div className="flex flex-col items-center gap-3">
      {/* Authentic Circular HeroClix Base */}
      <div
        className={`relative select-none flex items-center justify-center rounded-full ${
          compact ? 'w-56 h-56' : 'w-64 h-64 sm:w-72 sm:h-72'
        }`}
      >
        {/* Outer Rarity Glow & Ring */}
        <div
          className={`absolute inset-0 rounded-full border-[5px] transition-all duration-300 ${
            isKO
              ? 'border-rose-600 shadow-[0_0_28px_rgba(225,29,72,0.55)]'
              : isStop
              ? 'border-rose-500 animate-pulse shadow-[0_0_26px_rgba(244,63,94,0.65)]'
              : 'shadow-[0_12px_36px_rgba(0,0,0,0.65)]'
          }`}
          style={{
            borderColor: isKO ? '#e11d48' : isStop ? '#f43f5e' : rarityStyle.ringColor,
            background:
              'radial-gradient(circle at 35% 25%, #1e293b 0%, #0f172a 58%, #020617 100%)',
          }}
        />

        {/* Rotating Click Numbers Ring */}
        <div
          className="absolute inset-2 rounded-full border border-slate-700/80 transition-transform duration-500 ease-out"
          style={{ transform: `rotate(${rotationDeg}deg)` }}
        >
          {Array.from({ length: totalSlots }, (_, idx) => {
            const clickNum = idx + 1;
            const angle = idx * (360 / totalSlots);
            const dialEntry = clicks.find((c) => c.click === clickNum);
            const isStart = unit.starting_lines.includes(clickNum);
            const isCur = !isKO && clickNum === currentClick;
            return (
              <div
                key={`ring-${clickNum}`}
                className="absolute inset-0 flex justify-center pt-1"
                style={{ transform: `rotate(${angle}deg)` }}
              >
                <span
                  className={`text-[9px] font-mono font-black leading-none px-1 rounded ${
                    isCur
                      ? 'bg-sky-400 text-slate-950 scale-110'
                      : dialEntry?.is_stop_click
                      ? 'text-rose-400'
                      : isStart
                      ? 'text-emerald-300'
                      : dialEntry
                      ? 'text-slate-400'
                      : 'text-rose-700/70'
                  }`}
                >
                  {dialEntry ? clickNum : 'KO'}
                </span>
              </div>
            );
          })}
        </div>

        {/* Inner Base Deck */}
        <div className="relative z-10 w-[78%] h-[78%] rounded-full bg-surface-950/95 border border-slate-700/90 shadow-inner flex flex-col items-center justify-between p-3 text-center">
          {/* Top Arc: Unit Name + Rarity + Action Tokens */}
          <div className="space-y-0.5 max-w-[92%]">
            <div className="flex items-center justify-center gap-1">
              <span
                className={`px-1.5 py-0.2 rounded border text-[8px] font-black uppercase ${rarityStyle.badgeClass}`}
              >
                {rarityStyle.short}
              </span>
              <span className="text-[9px] font-mono text-slate-400">
                #{unit.unit_code}
              </span>
              {actionTokens > 0 && (
                <span className="px-1.5 rounded-full bg-sky-500/25 border border-sky-400/60 text-sky-200 text-[8px] font-black">
                  {actionTokens}T
                </span>
              )}
            </div>
            <p className="text-[11px] font-black text-white truncate px-1">{unit.name}</p>
            <p className="text-[9px] text-slate-400 font-mono">
              {isKO ? 'FUERA DE COMBATE' : `CLIC #${currentClick} / ${maxClick}`}
              {unit.range > 0 ? ` · RNG ${unit.range}` : ' · MELEE'}
            </p>
          </div>

          {/* Center Cutout: Authentic 4-Quadrant HeroClix Stat Window */}
          {isKO ? (
            <div className="my-auto px-4 py-2 rounded-xl bg-rose-950/90 border-2 border-rose-500 text-rose-200 flex flex-col items-center gap-1">
              <Skull className="w-6 h-6 text-rose-400" />
              <span className="text-base font-black tracking-widest">K.O.</span>
            </div>
          ) : clickData ? (
            <div className="w-full px-1">
              {isStop && (
                <div className="mb-1 inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-rose-600 text-white text-[9px] font-black uppercase tracking-wider shadow">
                  <ShieldAlert className="w-3 h-3" /> STOP CLICK
                </div>
              )}
              <div className="grid grid-cols-2 gap-1.5 bg-slate-900/90 p-1.5 rounded-xl border border-slate-700">
                {SLOT_META.map(({ slot, icon, label }) => {
                  const cell = clickData[slot];
                  const isOutwitted = outwittedSlots.includes(slot);
                  const style = POWER_COLOR_STYLES[cell.color];
                  const pac = getPacPower(slot, cell.color, cell.power_id);
                  const mod = modifiers?.[slot] ?? 0;
                  const val = getModifiedValue(slot, cell.value);
                  return (
                    <div
                      key={slot}
                      title={
                        isOutwitted
                          ? `${label} anulado por Outwit`
                          : pac
                          ? `${pac.name_es}: ${pac.description_es}`
                          : cell.color === 'white'
                          ? 'Poder Especial (cuadro blanco)'
                          : `${label}: sin poder`
                      }
                      className={`relative rounded-lg px-1.5 py-1 flex items-center justify-between border ${
                        isOutwitted
                          ? 'bg-slate-950 border-rose-500/70 opacity-60 line-through'
                          : style.bg === 'bg-transparent'
                          ? 'bg-slate-950 border-slate-700 text-white'
                          : `${style.bg} ${style.text} border-white/25`
                      }`}
                    >
                      <span className="text-[10px] opacity-85">{icon}</span>
                      <span className="font-mono font-black text-sm leading-none">
                        {val}
                      </span>
                      {mod !== 0 && !isOutwitted && (
                        <span
                          className={`absolute -top-1.5 -right-1 px-1 rounded-full text-[8px] font-black ${
                            mod > 0
                              ? 'bg-emerald-400 text-slate-950'
                              : 'bg-rose-500 text-white'
                          }`}
                        >
                          {mod > 0 ? `+${mod}` : mod}
                        </span>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          ) : (
            <div className="text-xs text-slate-400">Sin datos de dial</div>
          )}

          {/* Bottom Arc: Interactive Turn Dial Controls */}
          <div className="flex items-center justify-center gap-2">
            {onTurnClick && (
              <>
                <button
                  type="button"
                  disabled={!canPrev}
                  onClick={() => {
                    if (canPrev) onTurnClick(clicks[activeIndex - 1].click);
                  }}
                  className="px-2 py-0.5 rounded-lg bg-emerald-500/20 hover:bg-emerald-500 hover:text-slate-950 disabled:opacity-30 border border-emerald-400/50 text-emerald-200 text-[10px] font-black flex items-center gap-0.5"
                  title="Girar atrás (curar 1 clic)"
                >
                  <RotateCcw className="w-3 h-3" /> -1
                </button>
                <button
                  type="button"
                  disabled={!canNext}
                  onClick={() => {
                    if (canNext) onTurnClick(clicks[activeIndex + 1].click);
                  }}
                  className="px-2 py-0.5 rounded-lg bg-rose-500/20 hover:bg-rose-500 hover:text-white disabled:opacity-30 border border-rose-400/50 text-rose-200 text-[10px] font-black flex items-center gap-0.5"
                  title="Girar adelante (1 daño)"
                >
                  +1 <RotateCw className="w-3 h-3" />
                </button>
              </>
            )}
          </div>
        </div>
      </div>

      {/* Team Ability Visual Emblems */}
      {(unit.team_abilities ?? []).length > 0 && (
        <div className="flex flex-wrap justify-center gap-1">
          {unit.team_abilities.map((ta) => {
            const info = getTeamAbilityBadge(ta);
            return (
              <span
                key={`cd-ta-${ta}`}
                title={info.shortRule}
                className={`px-2 py-0.5 rounded-full border text-[10px] font-bold ${info.pillClass}`}
              >
                {info.icon} {info.label}
              </span>
            );
          })}
        </div>
      )}
    </div>
  );
}
