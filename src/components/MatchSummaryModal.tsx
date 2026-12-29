'use client';

import React, { useState } from 'react';
import {
  Check,
  Copy,
  Flame,
  RotateCcw,
  Save,
  Share2,
  Skull,
  Star,
  Trophy,
  X,
} from 'lucide-react';
import { ComputedMatchSummary } from '@/lib/combat-analytics';

interface MatchSummaryModalProps {
  summary: ComputedMatchSummary;
  alreadySaved?: boolean;
  onSaveHistory: () => void;
  onStartNewMatch: () => void;
  onClose: () => void;
}

export function MatchSummaryModal({
  summary,
  alreadySaved = false,
  onSaveHistory,
  onStartNewMatch,
  onClose,
}: MatchSummaryModalProps) {
  const [copied, setCopied] = useState(false);
  const [saved, setSaved] = useState(alreadySaved);

  const totalVP = Math.max(1, summary.p1VP + summary.p2VP);
  const p1BarPct = Math.round((summary.p1VP / totalVP) * 100);
  const p2BarPct = 100 - p1BarPct;

  const handleCopyWhatsapp = async () => {
    try {
      await navigator.clipboard.writeText(summary.whatsappText);
      setCopied(true);
      setTimeout(() => setCopied(false), 2500);
    } catch {
      // Fallback ignored
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="w-full max-w-lg rounded-3xl bg-surface-900 border-2 border-amber-400/70 shadow-2xl shadow-amber-500/15 overflow-hidden">
        {/* Esports Banner Header */}
        <div className="relative p-5 bg-gradient-to-br from-amber-500/25 via-surface-900 to-sky-500/15 border-b border-surface-800">
          <button
            type="button"
            onClick={onClose}
            className="absolute top-3 right-3 p-1.5 rounded-lg bg-surface-800/80 text-slate-300 hover:text-white"
            aria-label="Cerrar"
          >
            <X className="w-4 h-4" />
          </button>
          <div className="flex items-center gap-3">
            <div className="w-12 h-12 rounded-2xl bg-amber-400/20 border border-amber-400 flex items-center justify-center shrink-0">
              <Trophy className="w-6 h-6 text-amber-300" />
            </div>
            <div>
              <p className="text-[10px] font-black uppercase tracking-widest text-amber-300">
                Resumen Oficial de Partida · {summary.pointLimit} pts
              </p>
              <h2 className="text-lg sm:text-xl font-black text-white leading-tight">
                {summary.winnerLabel}
              </h2>
            </div>
          </div>
        </div>

        <div className="p-5 space-y-4">
          {/* Scoreboard Comparison */}
          <div className="grid grid-cols-2 gap-3">
            <div
              className={`p-3.5 rounded-2xl border-2 text-center ${
                summary.winnerSide === 'p1'
                  ? 'bg-sky-950/50 border-sky-400'
                  : 'bg-surface-950 border-surface-800'
              }`}
            >
              <p className="text-[10px] font-black uppercase text-sky-300 truncate">
                {summary.p1Name}
              </p>
              <p className="text-[11px] text-slate-400 truncate">{summary.p1TeamName}</p>
              <p className="text-3xl font-black font-mono text-white mt-1">
                {summary.p1VP} <span className="text-xs text-sky-300">PV</span>
              </p>
              <p className="text-[10px] text-slate-400 mt-0.5">
                {summary.p1Survivors}/{summary.p1Total} figuras en pie
              </p>
            </div>

            <div
              className={`p-3.5 rounded-2xl border-2 text-center ${
                summary.winnerSide === 'p2'
                  ? 'bg-rose-950/50 border-rose-400'
                  : 'bg-surface-950 border-surface-800'
              }`}
            >
              <p className="text-[10px] font-black uppercase text-rose-300 truncate">
                {summary.p2Name}
              </p>
              <p className="text-[11px] text-slate-400 truncate">{summary.p2TeamName}</p>
              <p className="text-3xl font-black font-mono text-white mt-1">
                {summary.p2VP} <span className="text-xs text-rose-300">PV</span>
              </p>
              <p className="text-[10px] text-slate-400 mt-0.5">
                {summary.p2Survivors}/{summary.p2Total} figuras en pie
              </p>
            </div>
          </div>

          {/* VP Tug-of-war Bar */}
          <div className="space-y-1">
            <div className="h-2.5 rounded-full overflow-hidden bg-surface-950 border border-surface-800 flex">
              <div
                className="bg-sky-400 transition-all"
                style={{ width: `${p1BarPct}%` }}
              />
              <div
                className="bg-rose-500 transition-all"
                style={{ width: `${p2BarPct}%` }}
              />
            </div>
            <div className="flex justify-between text-[10px] text-slate-400 font-mono">
              <span>{p1BarPct}% PV</span>
              <span>{summary.turnsPlayed} turnos jugados</span>
              <span>{p2BarPct}% PV</span>
            </div>
          </div>

          {/* MVP Card */}
          {summary.mvp && (
            <div className="p-3.5 rounded-2xl bg-gradient-to-r from-amber-500/20 via-yellow-500/10 to-surface-950 border border-amber-400/60 flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-amber-400/25 border border-amber-300 flex items-center justify-center shrink-0">
                <Star className="w-5 h-5 text-amber-300 fill-current" />
              </div>
              <div className="min-w-0">
                <p className="text-[10px] font-black uppercase tracking-wider text-amber-300">
                  ⭐ MVP de la Partida
                </p>
                <p className="text-sm font-black text-white truncate">{summary.mvp.name}</p>
                <p className="text-[11px] text-amber-100/90">{summary.mvp.reason}</p>
              </div>
            </div>
          )}

          {/* Match Telemetry Pills */}
          <div className="grid grid-cols-3 gap-2 text-center">
            <div className="p-2.5 rounded-xl bg-surface-950 border border-surface-800">
              <p className="text-[10px] font-bold text-slate-400">KOs Totales</p>
              <p className="text-lg font-black font-mono text-white flex items-center justify-center gap-1">
                <Skull className="w-4 h-4 text-rose-400" /> {summary.totalKOs}
              </p>
            </div>
            <div className="p-2.5 rounded-xl bg-surface-950 border border-surface-800">
              <p className="text-[10px] font-bold text-slate-400">Critical Hits</p>
              <p className="text-lg font-black font-mono text-amber-300 flex items-center justify-center gap-1">
                <Flame className="w-4 h-4 text-amber-400" /> {summary.critHits}
              </p>
            </div>
            <div className="p-2.5 rounded-xl bg-surface-950 border border-surface-800">
              <p className="text-[10px] font-bold text-slate-400">Critical Miss</p>
              <p className="text-lg font-black font-mono text-rose-300">{summary.critMisses}</p>
            </div>
          </div>

          {/* Action Buttons */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1">
            <button
              type="button"
              disabled={saved}
              onClick={() => {
                onSaveHistory();
                setSaved(true);
              }}
              className="py-2.5 px-3 rounded-xl bg-emerald-500 hover:bg-emerald-400 disabled:opacity-60 text-slate-950 font-black text-xs flex items-center justify-center gap-1.5"
            >
              {saved ? <Check className="w-4 h-4" /> : <Save className="w-4 h-4" />}
              {saved ? 'Guardado en Historial ✓' : 'Guardar en Historial'}
            </button>

            <button
              type="button"
              onClick={handleCopyWhatsapp}
              className="py-2.5 px-3 rounded-xl bg-sky-500/20 hover:bg-sky-500/35 border border-sky-400/60 text-sky-100 font-black text-xs flex items-center justify-center gap-1.5"
            >
              {copied ? <Check className="w-4 h-4 text-emerald-300" /> : <Share2 className="w-4 h-4" />}
              {copied ? '¡Copiado para WhatsApp!' : 'Copiar para WhatsApp'}
            </button>
          </div>

          <div className="flex items-center justify-between gap-2 pt-2 border-t border-surface-800">
            <button
              type="button"
              onClick={onClose}
              className="px-3 py-2 rounded-xl bg-surface-800 hover:bg-surface-700 text-slate-200 text-xs font-bold"
            >
              Seguir viendo mesa
            </button>
            <button
              type="button"
              onClick={onStartNewMatch}
              className="px-4 py-2 rounded-xl bg-rose-500/20 hover:bg-rose-500 hover:text-white border border-rose-400/60 text-rose-200 text-xs font-black flex items-center gap-1.5"
            >
              <RotateCcw className="w-3.5 h-3.5" /> Nueva Partida
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
