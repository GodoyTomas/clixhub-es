'use client';

import React, { useState } from 'react';
import { Bot, Copy, Languages, Loader2, Sparkles, Wand2, WifiOff } from 'lucide-react';
import { useApp } from '@/context/AppContext';
import { translateHeroClixOffline, TranslationResult } from '@/lib/translator';

const SAMPLE_ABILITIES = [
  {
    label: 'Trait (FREE + Outwit)',
    text: 'FREE: Once per turn, choose an opposing character within 6 squares and line of fire. Until your next turn, that character cannot use Outwit or Probability Control.',
  },
  {
    label: 'Special Power (STOP + Heal)',
    text: 'STOP. Invincible, Regeneration. When this click is revealed, heal 1 click after resolutions and modify defense +1 until your next turn.',
  },
  {
    label: 'Ataque (Pulse Wave + Penetrating)',
    text: 'POWER: Make a range attack targeting all opposing characters within 4 squares. Hit characters are dealt 2 penetrating damage and given an action token.',
  },
];

export function HeroClixTranslator() {
  const { showToast } = useApp();
  const [input, setInput] = useState(SAMPLE_ABILITIES[0].text);
  const [result, setResult] = useState<TranslationResult>(() =>
    translateHeroClixOffline(SAMPLE_ABILITIES[0].text)
  );
  const [aiLoading, setAiLoading] = useState(false);

  const handleTranslate = (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!input.trim()) return;
    setResult(translateHeroClixOffline(input));
  };

  const handleTranslateWithAi = async () => {
    if (!input.trim()) return;
    setAiLoading(true);
    try {
      const res = await fetch('/api/translate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text: input, useAi: true }),
      });
      if (res.ok) {
        const data: TranslationResult = await res.json();
        setResult(data);
        showToast(
          data.provider === 'ai-enhanced'
            ? '✨ Traducción natural generada con IA'
            : 'Traducido con glosario offline'
        );
      }
    } catch {
      setResult(translateHeroClixOffline(input));
    } finally {
      setAiLoading(false);
    }
  };

  return (
    <div className="max-w-4xl mx-auto space-y-5">
      <section className="rounded-2xl bg-surface-900 border border-surface-700/80 p-5 space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h1 className="text-2xl font-black text-white flex items-center gap-2">
            <Languages className="w-6 h-6 text-sky-400" />
            Traductor Glosario HeroClix (EN → ES)
          </h1>
          <span className="inline-flex items-center gap-1.5 text-[11px] font-bold px-2.5 py-1 rounded-full bg-emerald-500/15 border border-emerald-500/40 text-emerald-300">
            <WifiOff className="w-3.5 h-3.5" /> 100% Offline · Sin API externa
          </span>
        </div>
        <p className="text-sm text-slate-400">
          Pegá el texto en inglés de cualquier carta física, Trait, Special Power o regla. El
          glosario offline traduce instantáneamente los 48 poderes PAC y la terminología oficial de
          mesa (<em>casillas</em>, <em>línea de visión</em>, <em>fichas de acción</em>,{' '}
          <em>daño penetrante</em>) sin necesitar internet.
        </p>
      </section>

      <form
        onSubmit={handleTranslate}
        className="rounded-2xl bg-surface-900 border border-surface-700/80 p-5 space-y-4"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="text-xs font-bold uppercase text-slate-400">Ejemplos rápidos:</span>
          <div className="flex flex-wrap gap-1.5">
            {SAMPLE_ABILITIES.map((sample) => (
              <button
                key={sample.label}
                type="button"
                onClick={() => {
                  setInput(sample.text);
                  setResult(translateHeroClixOffline(sample.text));
                }}
                className="text-xs px-2.5 py-1 rounded-lg bg-surface-800 hover:bg-surface-700 text-sky-300 border border-surface-700 transition"
              >
                {sample.label}
              </button>
            ))}
          </div>
        </div>

        <textarea
          rows={5}
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder="Pegá acá el texto en inglés de la carta de HeroClix..."
          className="w-full rounded-xl bg-surface-950 border border-surface-700 p-3.5 text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-sky-400"
        />

        <div className="flex flex-wrap items-center justify-end gap-2.5">
          <button
            type="button"
            disabled={!input.trim() || aiLoading}
            onClick={handleTranslateWithAi}
            className="px-4 py-2.5 rounded-xl bg-purple-500/20 hover:bg-purple-500/35 disabled:opacity-50 border border-purple-400/50 text-purple-200 font-black text-sm flex items-center gap-2 transition"
          >
            {aiLoading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Bot className="w-4 h-4" />}
            Traducción Natural (IA)
          </button>
          <button
            type="submit"
            disabled={!input.trim()}
            className="px-5 py-2.5 rounded-xl bg-sky-500 hover:bg-sky-400 disabled:opacity-50 text-slate-950 font-black text-sm flex items-center gap-2 transition"
          >
            <Wand2 className="w-4 h-4" />
            Traducir Offline (Instantáneo)
          </button>
        </div>
      </form>

      {result && result.translated && (
        <section className="rounded-2xl bg-surface-900 border border-sky-500/40 p-5 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="font-black text-base text-sky-300 flex items-center gap-2">
              <Sparkles className="w-4 h-4" /> Traducción en Español (Glosario HeroClix)
            </h2>
            <div className="flex items-center gap-2">
              <span className="text-[11px] font-mono px-2.5 py-1 rounded-lg bg-surface-950 border border-surface-700 text-emerald-300">
                Motor: {result.provider === 'ai-enhanced' ? 'IA Natural' : 'glosario offline'}
              </span>
              <button
                type="button"
                onClick={() => {
                  navigator.clipboard?.writeText(result.translated);
                  showToast('Traducción copiada');
                }}
                className="p-2 rounded-lg bg-surface-800 hover:bg-surface-700 text-slate-200"
                title="Copiar traducción"
              >
                <Copy className="w-4 h-4" />
              </button>
            </div>
          </div>

          <p className="text-base text-white leading-relaxed whitespace-pre-line break-words bg-surface-950 border border-surface-800 rounded-xl p-4">
            {result.translated}
          </p>

          {result.glossaryMatches.length > 0 && (
            <div className="space-y-1.5">
              <p className="text-xs font-bold uppercase text-slate-400">
                Poderes estándar PAC detectados:
              </p>
              <div className="flex flex-wrap gap-1.5">
                {result.glossaryMatches.map((m) => (
                  <span
                    key={m}
                    className="text-xs px-2.5 py-1 rounded-lg bg-indigo-500/15 border border-indigo-500/40 text-indigo-200 font-semibold"
                  >
                    {m}
                  </span>
                ))}
              </div>
            </div>
          )}
        </section>
      )}
    </div>
  );
}
