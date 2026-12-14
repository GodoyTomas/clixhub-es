'use client';

import React, { useState } from 'react';
import { Dices, Flame, Heart, Shield, Skull, Sparkles, Swords } from 'lucide-react';

interface DiceRollerProps {
  unitName?: string;
  attackValue?: number | null;
  damageValue?: number | null;
  hasPlasticity?: boolean;
  hasAutoBreakAway?: boolean;
}

interface RollRecord {
  id: number;
  label: string;
  dice: number[];
  summary: string;
  tone: 'success' | 'crit' | 'fail' | 'neutral';
}

function rollDie(): number {
  return Math.floor(Math.random() * 6) + 1;
}

export function DiceRoller({
  unitName,
  attackValue,
  damageValue,
  hasPlasticity = false,
  hasAutoBreakAway = false,
}: DiceRollerProps) {
  const [targetDefense, setTargetDefense] = useState<number>(17);
  const [history, setHistory] = useState<RollRecord[]>([]);

  const pushRoll = (entry: Omit<RollRecord, 'id'>) => {
    setHistory((prev) => [{ ...entry, id: Date.now() + Math.random() }, ...prev].slice(0, 6));
  };

  const rollAttack = () => {
    const d1 = rollDie();
    const d2 = rollDie();
    const sum = d1 + d2;
    const atk = typeof attackValue === 'number' ? attackValue : 10;
    const total = sum + atk;

    if (d1 === 6 && d2 === 6) {
      const critDmg = typeof damageValue === 'number' ? `${damageValue + 1} daño (+1 crítico)` : '+1 daño';
      pushRoll({
        label: `Ataque${unitName ? ` (${unitName})` : ''}`,
        dice: [d1, d2],
        summary: `¡GOLPE CRÍTICO! (Doble 6) · Total ${total} · ${critDmg}`,
        tone: 'crit',
      });
      return;
    }

    if (d1 === 1 && d2 === 1) {
      pushRoll({
        label: `Ataque${unitName ? ` (${unitName})` : ''}`,
        dice: [d1, d2],
        summary: `¡FALLO CRÍTICO! (Doble 1) · 1 daño inevitable al atacante`,
        tone: 'fail',
      });
      return;
    }

    const hit = total >= targetDefense;
    pushRoll({
      label: `Ataque (${atk} + ${sum}) vs Def ${targetDefense}`,
      dice: [d1, d2],
      summary: hit
        ? `¡IMPACTO! Total ${total} ≥ ${targetDefense}${
            typeof damageValue === 'number' ? ` (${damageValue} daño)` : ''
          }`
        : `Falló · Total ${total} < ${targetDefense}`,
      tone: hit ? 'success' : 'fail',
    });
  };

  const rollCheck56 = (powerLabel: string) => {
    const d = rollDie();
    const ok = d >= 5;
    pushRoll({
      label: powerLabel,
      dice: [d],
      summary: ok ? `¡ÉXITO con ${d}! (necesitaba 5-6)` : `Falló con ${d} (necesitaba 5-6)`,
      tone: ok ? 'success' : 'fail',
    });
  };

  const rollBreakAway = () => {
    if (hasAutoBreakAway) {
      pushRoll({
        label: 'Break Away',
        dice: [],
        summary: '¡Separación AUTOMÁTICA por poder de movimiento!',
        tone: 'success',
      });
      return;
    }
    const d = rollDie();
    const bonus = hasPlasticity ? 2 : 0;
    const total = d + bonus;
    const ok = total >= 4;
    pushRoll({
      label: hasPlasticity ? 'Break Away (+2 Plasticity)' : 'Break Away',
      dice: [d],
      summary: ok
        ? `¡Se separa! (${d}${bonus ? '+2' : ''} = ${total} ≥ 4)`
        : `Atrapado (${d}${bonus ? '+2' : ''} = ${total} < 4)`,
      tone: ok ? 'success' : 'fail',
    });
  };

  const rollBlades = () => {
    const d = rollDie();
    pushRoll({
      label: 'Blades/Claws/Fangs',
      dice: [d],
      summary: `Inflige ${d} de daño con Cuchillas/Garras`,
      tone: d >= 4 ? 'crit' : 'neutral',
    });
  };

  const rollRegen = () => {
    const d = rollDie();
    const healed = Math.max(0, d - 2);
    pushRoll({
      label: 'Regeneración / Support',
      dice: [d],
      summary: healed > 0 ? `Cura ${healed} clic(s) (${d} - 2)` : `Sin curación (${d} - 2 = 0)`,
      tone: healed > 0 ? 'success' : 'fail',
    });
  };

  const latest = history[0];

  return (
    <div className="bg-surface-900 border border-surface-700/80 rounded-2xl p-4 space-y-3.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-xs font-black uppercase tracking-wider text-sky-400 flex items-center gap-1.5">
          <Dices className="w-4 h-4" /> Lanzador de Dados HeroClix
        </h3>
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
      </div>

      {/* Primary Attack 2d6 + Quick 1d6 Buttons */}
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
      </div>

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
          {latest.dice.length > 0 && (
            <div className="flex items-center gap-1.5">
              {latest.dice.map((val, i) => (
                <span
                  key={i}
                  className="w-9 h-9 rounded-lg bg-surface-950 border-2 border-white/30 font-mono font-black text-lg text-white flex items-center justify-center shadow"
                >
                  {val}
                </span>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Compact Roll History */}
      {history.length > 1 && (
        <div className="space-y-1 pt-1 border-t border-surface-800">
          {history.slice(1, 4).map((r) => (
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
