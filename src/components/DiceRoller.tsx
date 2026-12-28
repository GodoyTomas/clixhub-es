'use client';

import React, { useState } from 'react';
import {
  Coins,
  Dices,
  Flame,
  Heart,
  Minus,
  Plus,
  Shield,
  Skull,
  Sparkles,
  Swords,
  Trophy,
} from 'lucide-react';
import { DieSides, flipCoin, rollDie, rollMultiDice } from '@/lib/match-rules';

interface DiceRollerProps {
  unitName?: string;
  attackValue?: number | null;
  damageValue?: number | null;
  hasPlasticity?: boolean;
  hasAutoBreakAway?: boolean;
  themeBonus?: number;
  onRollLogged?: (label: string, summary: string, dice: number[]) => void;
}

interface RollRecord {
  id: number;
  label: string;
  dice: number[];
  coinSide?: 'Cara' | 'Cruz';
  sides: number;
  summary: string;
  tone: 'success' | 'crit' | 'fail' | 'neutral';
}

const DIE_SIZES: Array<{ sides: DieSides; label: string; accent: string }> = [
  { sides: 6, label: 'd6', accent: 'border-sky-500/60 bg-sky-500/15 text-sky-200' },
  { sides: 8, label: 'd8', accent: 'border-indigo-500/60 bg-indigo-500/15 text-indigo-200' },
  { sides: 10, label: 'd10', accent: 'border-purple-500/60 bg-purple-500/15 text-purple-200' },
  { sides: 12, label: 'd12', accent: 'border-pink-500/60 bg-pink-500/15 text-pink-200' },
  { sides: 20, label: 'd20', accent: 'border-amber-500/60 bg-amber-500/15 text-amber-200' },
  { sides: 100, label: 'd100', accent: 'border-rose-500/60 bg-rose-500/15 text-rose-200' },
];

export function DiceRoller({
  unitName,
  attackValue,
  damageValue,
  hasPlasticity = false,
  hasAutoBreakAway = false,
  themeBonus = 0,
  onRollLogged,
}: DiceRollerProps) {
  const [mode, setMode] = useState<'heroclix' | 'poly'>('heroclix');
  const [targetDefense, setTargetDefense] = useState<number>(17);
  const [selectedSides, setSelectedSides] = useState<DieSides>(6);
  const [diceCount, setDiceCount] = useState<number>(2);
  const [diceModifier, setDiceModifier] = useState<number>(0);
  const [history, setHistory] = useState<RollRecord[]>([]);

  const pushRoll = (entry: Omit<RollRecord, 'id'>) => {
    setHistory((prev) => [{ ...entry, id: Date.now() + Math.random() }, ...prev].slice(0, 8));
    onRollLogged?.(entry.label, entry.summary, entry.dice);
  };

  const rollAttack = () => {
    const d1 = rollDie(6);
    const d2 = rollDie(6);
    const sum = d1 + d2;
    const atk = typeof attackValue === 'number' ? attackValue : 10;
    const total = sum + atk;

    if (d1 === 6 && d2 === 6) {
      const critDmg =
        typeof damageValue === 'number' ? `${damageValue + 1} daño (+1 crítico)` : '+1 daño';
      pushRoll({
        label: `Ataque 2d6${unitName ? ` (${unitName})` : ''}`,
        dice: [d1, d2],
        sides: 6,
        summary: `¡GOLPE CRÍTICO! (Doble 6) · Total ${total} · ${critDmg}`,
        tone: 'crit',
      });
      return;
    }

    if (d1 === 1 && d2 === 1) {
      pushRoll({
        label: `Ataque 2d6${unitName ? ` (${unitName})` : ''}`,
        dice: [d1, d2],
        sides: 6,
        summary: `¡FALLO CRÍTICO! (Doble 1) · 1 daño inevitable al atacante`,
        tone: 'fail',
      });
      return;
    }

    const hit = total >= targetDefense;
    pushRoll({
      label: `Ataque (${atk} + ${sum}) vs Def ${targetDefense}`,
      dice: [d1, d2],
      sides: 6,
      summary: hit
        ? `¡IMPACTO! Total ${total} ≥ ${targetDefense}${
            typeof damageValue === 'number' ? ` (${damageValue} daño)` : ''
          }`
        : `Falló · Total ${total} < ${targetDefense}`,
      tone: hit ? 'success' : 'fail',
    });
  };

  const rollCheck56 = (powerLabel: string) => {
    const d = rollDie(6);
    const ok = d >= 5;
    pushRoll({
      label: powerLabel,
      dice: [d],
      sides: 6,
      summary: ok ? `¡ÉXITO con ${d}! (necesitaba 5-6)` : `Falló con ${d} (necesitaba 5-6)`,
      tone: ok ? 'success' : 'fail',
    });
  };

  const rollBreakAway = () => {
    if (hasAutoBreakAway) {
      pushRoll({
        label: 'Break Away',
        dice: [],
        sides: 6,
        summary: '¡Separación AUTOMÁTICA por poder de movimiento!',
        tone: 'success',
      });
      return;
    }
    const d = rollDie(6);
    const bonus = hasPlasticity ? 2 : 0;
    const total = d + bonus;
    const ok = total >= 4;
    pushRoll({
      label: hasPlasticity ? 'Break Away (+2 Plasticity)' : 'Break Away',
      dice: [d],
      sides: 6,
      summary: ok
        ? `¡Se separa! (${d}${bonus ? '+2' : ''} = ${total} ≥ 4)`
        : `Atrapado (${d}${bonus ? '+2' : ''} = ${total} < 4)`,
      tone: ok ? 'success' : 'fail',
    });
  };

  const rollBlades = () => {
    const d = rollDie(6);
    pushRoll({
      label: 'Blades/Claws/Fangs',
      dice: [d],
      sides: 6,
      summary: `Inflige ${d} de daño con Cuchillas/Garras`,
      tone: d >= 4 ? 'crit' : 'neutral',
    });
  };

  const rollRegen = () => {
    const d = rollDie(6);
    const healed = Math.max(0, d - 2);
    pushRoll({
      label: 'Regeneración / Support',
      dice: [d],
      sides: 6,
      summary: healed > 0 ? `Cura ${healed} clic(s) (${d} - 2)` : `Sin curación (${d} - 2 = 0)`,
      tone: healed > 0 ? 'success' : 'fail',
    });
  };

  const rollInitiative = () => {
    const res = rollMultiDice(6, 2, themeBonus);
    pushRoll({
      label: themeBonus > 0 ? `Iniciativa 2d6 (+${themeBonus} Theme)` : 'Iniciativa 2d6',
      dice: res.rolls,
      sides: 6,
      summary: `Iniciativa total: ${res.total} (${res.rolls.join(' + ')}${
        themeBonus ? ` + ${themeBonus}` : ''
      })`,
      tone: res.rawTotal === 12 ? 'crit' : 'neutral',
    });
  };

  const handleCoinFlip = () => {
    const res = flipCoin();
    pushRoll({
      label: 'Moneda (Cara / Cruz)',
      dice: [],
      coinSide: res.side,
      sides: 2,
      summary: res.isHeads ? '🪙 ¡CARA!' : '🪙 ¡CRUZ!',
      tone: res.isHeads ? 'crit' : 'neutral',
    });
  };

  const handlePolyRoll = (sides: DieSides = selectedSides, count: number = diceCount, mod: number = diceModifier) => {
    const res = rollMultiDice(sides, count, mod);
    const modText = mod !== 0 ? (mod > 0 ? ` + ${mod}` : ` - ${Math.abs(mod)}`) : '';
    const isMax = count === 1 && res.rolls[0] === sides;
    const isMin = count === 1 && res.rolls[0] === 1;
    pushRoll({
      label: `${count}d${sides}${modText}`,
      dice: res.rolls,
      sides,
      summary: `Total: ${res.total}${count > 1 || mod !== 0 ? ` (dados: ${res.rawTotal}${modText})` : ''}${
        isMax ? ' · ¡MÁXIMO!' : isMin ? ' · ¡Pifia (1)!' : ''
      }`,
      tone: isMax ? 'crit' : isMin ? 'fail' : 'neutral',
    });
  };

  const latest = history[0];

  return (
    <div className="bg-surface-900 border border-surface-700/80 rounded-2xl p-4 space-y-3.5">
      {/* Header + Mode Switch */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <h3 className="text-xs font-black uppercase tracking-wider text-sky-400 flex items-center gap-1.5">
            <Dices className="w-4 h-4" /> Lanzador de Dados
          </h3>
          <div className="flex bg-surface-950 border border-surface-700 rounded-lg p-0.5 text-[11px] font-bold">
            <button
              type="button"
              onClick={() => setMode('heroclix')}
              className={`px-2 py-0.5 rounded-md transition ${
                mode === 'heroclix' ? 'bg-sky-500 text-slate-950' : 'text-slate-400 hover:text-white'
              }`}
            >
              HeroClix
            </button>
            <button
              type="button"
              onClick={() => setMode('poly')}
              className={`px-2 py-0.5 rounded-md transition ${
                mode === 'poly' ? 'bg-amber-500 text-slate-950' : 'text-slate-400 hover:text-white'
              }`}
            >
              d6–d100 · Moneda
            </button>
          </div>
          <button
            type="button"
            onClick={handleCoinFlip}
            className="px-2 py-1 rounded-lg bg-amber-500/15 hover:bg-amber-500/30 border border-amber-400/50 text-amber-200 text-[11px] font-bold flex items-center gap-1 transition"
            title="Lanzar moneda (Cara / Cruz)"
          >
            <Coins className="w-3.5 h-3.5" /> Moneda
          </button>
        </div>

        {mode === 'heroclix' && (
          <div className="flex items-center gap-2 text-xs">
            <span className="text-slate-400">Def. objetivo:</span>
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => setTargetDefense((v) => Math.max(10, v - 1))}
                className="w-6 h-6 rounded bg-surface-800 border border-surface-700 text-slate-200 font-bold"
              >
                -
              </button>
              <span className="font-mono font-black text-white w-6 text-center">{targetDefense}</span>
              <button
                type="button"
                onClick={() => setTargetDefense((v) => Math.min(25, v + 1))}
                className="w-6 h-6 rounded bg-surface-800 border border-surface-700 text-slate-200 font-bold"
              >
                +
              </button>
            </div>
          </div>
        )}
      </div>

      {mode === 'heroclix' ? (
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
          <button
            type="button"
            onClick={rollAttack}
            className="col-span-2 sm:col-span-1 py-2.5 px-3 rounded-xl bg-sky-500 hover:bg-sky-400 text-slate-950 font-black text-xs flex items-center justify-center gap-1.5 transition shadow-lg shadow-sky-500/15"
          >
            <Swords className="w-4 h-4" />
            Atacar 2d6 ({typeof attackValue === 'number' ? `+${attackValue}` : '+10'})
          </button>

          <button
            type="button"
            onClick={() => rollCheck56('Super Senses / Impervious / Shape Change')}
            className="py-2 px-2.5 rounded-xl bg-amber-500/15 hover:bg-amber-500/25 border border-amber-500/40 text-amber-200 font-bold text-xs flex items-center justify-center gap-1.5 transition"
          >
            <Shield className="w-3.5 h-3.5" /> 5-6 (SS/Imp/SC)
          </button>

          <button
            type="button"
            onClick={() => rollCheck56('Willpower / Leadership')}
            className="py-2 px-2.5 rounded-xl bg-purple-500/15 hover:bg-purple-500/25 border border-purple-500/40 text-purple-200 font-bold text-xs flex items-center justify-center gap-1.5 transition"
          >
            <Sparkles className="w-3.5 h-3.5" /> 5-6 (WP/Lead)
          </button>

          <button
            type="button"
            onClick={rollBreakAway}
            className="py-2 px-2.5 rounded-xl bg-surface-800 hover:bg-surface-700 border border-surface-700 text-slate-200 font-bold text-xs flex items-center justify-center gap-1.5 transition"
          >
            Break Away {hasAutoBreakAway ? '(Auto)' : hasPlasticity ? '(2-6)' : '(4-6)'}
          </button>

          <button
            type="button"
            onClick={rollBlades}
            className="py-2 px-2.5 rounded-xl bg-rose-500/15 hover:bg-rose-500/25 border border-rose-500/40 text-rose-200 font-bold text-xs flex items-center justify-center gap-1.5 transition"
          >
            <Flame className="w-3.5 h-3.5" /> Blades (1d6)
          </button>

          <button
            type="button"
            onClick={rollRegen}
            className="py-2 px-2.5 rounded-xl bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-500/40 text-emerald-200 font-bold text-xs flex items-center justify-center gap-1.5 transition"
          >
            <Heart className="w-3.5 h-3.5" /> Regen (1d6-2)
          </button>

          <button
            type="button"
            onClick={rollInitiative}
            className="col-span-2 sm:col-span-3 py-1.5 px-3 rounded-xl bg-indigo-500/15 hover:bg-indigo-500/25 border border-indigo-500/40 text-indigo-200 font-bold text-xs flex items-center justify-center gap-1.5 transition"
          >
            <Trophy className="w-3.5 h-3.5" /> Tirada de Iniciativa (2d6{themeBonus > 0 ? ` + ${themeBonus} Theme` : ''})
          </button>
        </div>
      ) : (
        <div className="space-y-3">
          {/* Die Size Selector (d6, d8, d10, d12, d20, d100) + Coin */}
          <div className="grid grid-cols-7 gap-1.5">
            {DIE_SIZES.map((die) => {
              const active = selectedSides === die.sides;
              return (
                <button
                  key={die.sides}
                  type="button"
                  onClick={() => setSelectedSides(die.sides)}
                  onDoubleClick={() => handlePolyRoll(die.sides, 1, 0)}
                  className={`py-2 rounded-xl border font-mono font-black text-xs transition ${
                    active
                      ? `${die.accent} ring-2 ring-white/50 scale-[1.03]`
                      : 'bg-surface-950 border-surface-700 text-slate-300 hover:border-slate-500'
                  }`}
                  title={`Seleccionar ${die.label} (doble clic para tirar 1${die.label})`}
                >
                  {die.label}
                </button>
              );
            })}
            <button
              type="button"
              onClick={handleCoinFlip}
              className="py-2 rounded-xl border border-amber-400/60 bg-amber-500/15 hover:bg-amber-500/30 text-amber-200 font-black text-xs flex items-center justify-center gap-1 transition"
              title="Lanzar moneda (Cara / Cruz)"
            >
              <Coins className="w-3.5 h-3.5" />
            </button>
          </div>

          {/* Count + Modifier + Roll Action */}
          <div className="flex flex-wrap items-center justify-between gap-2 bg-surface-950 border border-surface-800 rounded-xl p-2.5">
            <div className="flex items-center gap-3 text-xs">
              <div className="flex items-center gap-1.5">
                <span className="text-slate-400 font-bold">Cant:</span>
                <button
                  type="button"
                  onClick={() => setDiceCount((c) => Math.max(1, c - 1))}
                  className="w-6 h-6 rounded bg-surface-800 border border-surface-700 text-slate-200 flex items-center justify-center"
                >
                  <Minus className="w-3 h-3" />
                </button>
                <span className="font-mono font-black text-white w-5 text-center">{diceCount}</span>
                <button
                  type="button"
                  onClick={() => setDiceCount((c) => Math.min(10, c + 1))}
                  className="w-6 h-6 rounded bg-surface-800 border border-surface-700 text-slate-200 flex items-center justify-center"
                >
                  <Plus className="w-3 h-3" />
                </button>
              </div>

              <div className="flex items-center gap-1.5">
                <span className="text-slate-400 font-bold">Mod:</span>
                <button
                  type="button"
                  onClick={() => setDiceModifier((m) => Math.max(-20, m - 1))}
                  className="w-6 h-6 rounded bg-surface-800 border border-surface-700 text-slate-200 flex items-center justify-center"
                >
                  <Minus className="w-3 h-3" />
                </button>
                <span className="font-mono font-black text-sky-300 w-7 text-center">
                  {diceModifier >= 0 ? `+${diceModifier}` : diceModifier}
                </span>
                <button
                  type="button"
                  onClick={() => setDiceModifier((m) => Math.min(20, m + 1))}
                  className="w-6 h-6 rounded bg-surface-800 border border-surface-700 text-slate-200 flex items-center justify-center"
                >
                  <Plus className="w-3 h-3" />
                </button>
              </div>
            </div>

            <button
              type="button"
              onClick={() => handlePolyRoll()}
              className="px-4 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-black text-xs flex items-center gap-1.5 transition"
            >
              <Dices className="w-4 h-4" />
              Lanzar {diceCount}d{selectedSides}
              {diceModifier !== 0
                ? diceModifier > 0
                  ? `+${diceModifier}`
                  : diceModifier
                : ''}
            </button>
          </div>

          {/* Quick 1-Tap Polyhedral Rolls + Coin */}
          <div className="flex flex-wrap gap-1.5">
            {([6, 8, 10, 12, 20, 100] as DieSides[]).map((s) => (
              <button
                key={`q-${s}`}
                type="button"
                onClick={() => handlePolyRoll(s, 1, 0)}
                className="px-2.5 py-1 rounded-lg bg-surface-800 hover:bg-surface-700 border border-surface-700 text-[11px] font-mono font-bold text-slate-200 transition"
              >
                1d{s}
              </button>
            ))}
            <button
              type="button"
              onClick={handleCoinFlip}
              className="px-2.5 py-1 rounded-lg bg-amber-500/20 hover:bg-amber-500/35 border border-amber-400/50 text-[11px] font-bold text-amber-200 flex items-center gap-1 transition"
            >
              <Coins className="w-3 h-3" /> Cara / Cruz
            </button>
          </div>
        </div>
      )}

      {/* Latest Result Banner */}
      {latest && (
        <div
          className={`p-3 rounded-xl border flex flex-wrap items-center justify-between gap-2 ${
            latest.tone === 'crit'
              ? 'bg-amber-500/15 border-amber-400/60 text-amber-200'
              : latest.tone === 'success'
              ? 'bg-emerald-500/15 border-emerald-500/50 text-emerald-200'
              : latest.tone === 'fail'
              ? 'bg-rose-950/50 border-rose-700/60 text-rose-200'
              : 'bg-surface-950 border-surface-700 text-slate-200'
          }`}
        >
          <div className="space-y-0.5">
            <p className="text-[11px] font-bold opacity-80">{latest.label}</p>
            <p className="text-sm font-black flex items-center gap-1.5">
              {latest.tone === 'fail' && <Skull className="w-4 h-4 shrink-0" />}
              {latest.summary}
            </p>
          </div>
          {latest.coinSide && (
            <span
              className={`px-3 h-9 rounded-full border-2 font-black text-xs uppercase tracking-wider flex items-center justify-center shadow ${
                latest.coinSide === 'Cara'
                  ? 'bg-amber-500/25 border-amber-400 text-amber-200'
                  : 'bg-slate-800 border-slate-400 text-slate-200'
              }`}
            >
              {latest.coinSide}
            </span>
          )}
          {latest.dice.length > 0 && (
            <div className="flex flex-wrap items-center gap-1.5">
              {latest.dice.map((val, i) => {
                const isMax = val === latest.sides;
                const isOne = val === 1;
                return (
                  <span
                    key={i}
                    className={`min-w-[2.25rem] h-9 px-1.5 rounded-lg bg-surface-950 border-2 font-mono font-black text-base flex items-center justify-center shadow ${
                      isMax
                        ? 'border-amber-400 text-amber-300'
                        : isOne
                        ? 'border-rose-500 text-rose-300'
                        : 'border-white/30 text-white'
                    }`}
                  >
                    {val}
                  </span>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* Compact Roll History */}
      {history.length > 1 && (
        <div className="space-y-1 pt-1 border-t border-surface-800">
          {history.slice(1, 5).map((r) => (
            <div
              key={r.id}
              className="flex items-center justify-between gap-2 text-[11px] text-slate-400"
            >
              <span className="truncate">
                <strong className="text-slate-300">{r.label}:</strong> {r.summary}
              </span>
              {r.dice.length > 0 && (
                <span className="font-mono text-slate-300 shrink-0">[{r.dice.join(', ')}]</span>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
