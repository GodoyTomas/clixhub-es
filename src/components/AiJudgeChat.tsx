'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Bot,
  Loader2,
  Send,
  Sparkles,
  Trash2,
  WifiOff,
  Zap,
} from 'lucide-react';
import { useApp } from '@/context/AppContext';
import { PAC_POWERS } from '@/data/pac-powers';
import { RULE_SECTIONS } from '@/data/rules-data';
import { isNativeMobileRuntime } from '@/lib/catalog-client';

interface ChatItem {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  meta?: {
    provider: string;
    model: string;
    keySlot: string;
    matchedRules: string[];
  };
}

interface AiJudgeChatProps {
  compact?: boolean;
  matchContextOverride?: string;
  unitContextOverride?: string;
}

const QUICK_PROMPTS = [
  '¿Qué cambios traen las reglas 2026 y qué se sabe de 2027 (rotación 3 años, Watch List, Rango 4)?',
  '¿Puedo usar Outwit (Rango mín. 4) sobre Invincible y después hacer Charge + Blades/Claws/Fangs?',
  '¿Cómo funciona el freno en STOP si recibo 4 de daño penetrante?',
  '¿Cómo funcionan ahora Equipamiento, Bystanders y la puntuación de Sideline en las reglas Julio 2026?',
  '¿Cómo interactúan Mystics, Invincible y Mastermind en un mismo ataque?',
  '¿Qué figuras se limpian en el Clearing y qué pasa si usé una acción FREE?',
];

function localOfflineLookup(question: string): { answer: string; matchedRules: string[] } {
  const q = question.toLowerCase();
  const hits: string[] = [];
  const matchedRules: string[] = [];

  for (const p of PAC_POWERS) {
    if (
      q.includes(p.name_en.toLowerCase()) ||
      q.includes(p.name_es.split(' (')[0].toLowerCase())
    ) {
      matchedRules.push(`PAC: ${p.name_es}`);
      hits.push(`• **${p.name_es}** (${p.action_type ?? 'PAC'}): ${p.description_es}`);
    }
  }
  for (const r of RULE_SECTIONS) {
    if (r.keywords.some((k) => q.includes(k.toLowerCase()))) {
      matchedRules.push(`Regla ${r.section_number}: ${r.title_es}`);
      hits.push(`• **${r.title_es}**: ${r.summary_es}`);
    }
  }

  return {
    answer:
      hits.length > 0
        ? `Modo Offline (referencia PAC 2026 / Reglamento Julio 2026):\n\n${hits.slice(0, 6).join('\n\n')}`
        : 'Sin conexión al servidor de IA. Consultá la pestaña Reglas & PAC o conectá la app a tu servidor local para usar las 6 keys de Jarvis.',
    matchedRules: matchedRules.slice(0, 6),
  };
}

export function AiJudgeChat({
  compact = false,
  matchContextOverride,
  unitContextOverride,
}: AiJudgeChatProps) {
  const { matchSession } = useApp();
  const [messages, setMessages] = useState<ChatItem[]>([]);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [includeMatchContext, setIncludeMatchContext] = useState(true);
  const [poolStatus, setPoolStatus] = useState<{
    configured: boolean;
    groqKeys: number;
    geminiKeys: number;
    totalKeys: number;
  } | null>(null);
  const endRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (isNativeMobileRuntime()) return;
    fetch('/api/ai-judge')
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (d && typeof d.totalKeys === 'number') setPoolStatus(d);
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, loading]);

  const autoMatchContext = useMemo(() => {
    if (matchContextOverride) return matchContextOverride;
    if (!matchSession?.players) return undefined;
    const [p1, p2] = matchSession.players;
    const activeName = matchSession.activePlayerId === 'p2' ? p2.name : p1.name;
    const formatRoster = (p: typeof p1) =>
      `${p.name} (${p.pointLimit} pts): ` +
      p.units
        .map(
          (u) =>
            `${u.name} [${u.isKO ? 'KO' : `C${u.currentClick}`} · ${u.actionTokens}T${
              u.outwittedSlots?.length ? ` · Outwit:${u.outwittedSlots.join(',')}` : ''
            }]`
        )
        .join(', ');
    return `Turno #${matchSession.turnNumber}, fase: ${matchSession.phase ?? 'actions'}, jugador activo: ${activeName}, acciones usadas: ${matchSession.actionsUsedThisTurn ?? 0}.\n${formatRoster(p1)}\n${formatRoster(p2)}`;
  }, [matchContextOverride, matchSession]);

  const sendQuestion = async (rawQuestion: string) => {
    const q = rawQuestion.trim();
    if (!q || loading) return;

    const userMsg: ChatItem = {
      id: `u-${Date.now()}`,
      role: 'user',
      content: q,
    };
    const nextHistory = [...messages, userMsg];
    setMessages(nextHistory);
    setInput('');
    setLoading(true);

    try {
      if (isNativeMobileRuntime()) {
        const local = localOfflineLookup(q);
        setMessages((prev) => [
          ...prev,
          {
            id: `a-${Date.now()}`,
            role: 'assistant',
            content: local.answer,
            meta: {
              provider: 'offline-rules',
              model: 'PAC-2025-Offline',
              keySlot: 'Local',
              matchedRules: local.matchedRules,
            },
          },
        ]);
        return;
      }

      const res = await fetch('/api/ai-judge', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          question: q,
          history: messages.slice(-6).map((m) => ({ role: m.role, content: m.content })),
          matchContext: includeMatchContext ? autoMatchContext : undefined,
          unitContext: unitContextOverride,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data?.error || 'No se pudo consultar a la IA');
      }

      setMessages((prev) => [
        ...prev,
        {
          id: `a-${Date.now()}`,
          role: 'assistant',
          content: data.answer,
          meta: {
            provider: data.provider,
            model: data.model,
            keySlot: data.keySlot,
            matchedRules: data.matchedRules ?? [],
          },
        },
      ]);
    } catch {
      const local = localOfflineLookup(q);
      setMessages((prev) => [
        ...prev,
        {
          id: `a-${Date.now()}`,
          role: 'assistant',
          content: local.answer,
          meta: {
            provider: 'offline-rules',
            model: 'PAC-2025-Offline',
            keySlot: 'Fallback',
            matchedRules: local.matchedRules,
          },
        },
      ]);
    } finally {
      setLoading(false);
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    void sendQuestion(input);
  };

  return (
    <div className={compact ? 'space-y-3' : 'max-w-4xl mx-auto space-y-5'}>
      {!compact && (
        <section className="rounded-2xl bg-gradient-to-br from-surface-900 via-surface-900 to-sky-950/40 border border-sky-500/30 p-5 space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h1 className="text-2xl font-black text-white flex items-center gap-2">
              <Bot className="w-6 h-6 text-sky-400" />
              Juez IA HeroClix (Motor Jarvis Dual-Brain)
            </h1>
            {poolStatus ? (
              <span
                className={`inline-flex items-center gap-1.5 text-[11px] font-bold px-3 py-1 rounded-full border ${
                  poolStatus.configured
                    ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-300'
                    : 'bg-amber-500/15 border-amber-500/40 text-amber-200'
                }`}
              >
                <Zap className="w-3.5 h-3.5" />
                {poolStatus.configured
                  ? `${poolStatus.totalKeys} keys activas (${poolStatus.groqKeys} Groq + ${poolStatus.geminiKeys} Gemini)`
                  : 'Sin keys en .env.local (modo PAC local)'}
              </span>
            ) : (
              <span className="inline-flex items-center gap-1.5 text-[11px] font-bold px-2.5 py-1 rounded-full bg-surface-800 border border-surface-700 text-slate-300">
                <WifiOff className="w-3.5 h-3.5" /> PAC 2026
              </span>
            )}
          </div>
          <p className="text-sm text-slate-400">
            Preguntá cualquier duda de reglas, interacciones de poderes PAC, jugadas que quieras
            hacer en tu turno, combos o resoluciones de mesa. Rota automáticamente entre las 6 keys
            de Groq y Gemini.
          </p>
        </section>
      )}

      {/* Quick Context Toggle + Prompt Chips */}
      <div className="space-y-2">
        {autoMatchContext && (
          <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 rounded-xl bg-sky-500/10 border border-sky-500/30 text-xs">
            <label className="flex items-center gap-2 text-sky-200 font-semibold cursor-pointer">
              <input
                type="checkbox"
                checked={includeMatchContext}
                onChange={(e) => setIncludeMatchContext(e.target.checked)}
                className="rounded"
              />
              Enviar estado actual de la partida en mesa (turno, diales y tokens) al Juez IA
            </label>
            {messages.length > 0 && (
              <button
                type="button"
                onClick={() => setMessages([])}
                className="text-slate-400 hover:text-rose-300 flex items-center gap-1 text-[11px] font-bold"
              >
                <Trash2 className="w-3 h-3" /> Limpiar chat
              </button>
            )}
          </div>
        )}

        {messages.length === 0 && (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            {QUICK_PROMPTS.slice(0, compact ? 4 : 6).map((prompt) => (
              <button
                key={prompt}
                type="button"
                onClick={() => void sendQuestion(prompt)}
                className="p-2.5 rounded-xl bg-surface-900 hover:bg-surface-800 border border-surface-700/80 hover:border-sky-500/50 text-left text-xs text-slate-200 transition flex items-start gap-2"
              >
                <Sparkles className="w-3.5 h-3.5 text-sky-400 shrink-0 mt-0.5" />
                <span>{prompt}</span>
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Chat Messages */}
      {messages.length > 0 && (
        <div
          className={`space-y-3 overflow-y-auto pr-1 ${
            compact ? 'max-h-[45vh]' : 'max-h-[55vh]'
          }`}
        >
          {messages.map((m) => (
            <div
              key={m.id}
              className={`rounded-2xl p-3.5 text-sm space-y-2 ${
                m.role === 'user'
                  ? 'bg-sky-500/15 border border-sky-500/40 text-white ml-6'
                  : 'bg-surface-900 border border-surface-700/80 text-slate-100 mr-4'
              }`}
            >
              <div className="flex flex-wrap items-center justify-between gap-2 text-[10px] font-bold uppercase tracking-wider opacity-75">
                <span className="flex items-center gap-1">
                  {m.role === 'assistant' && <Bot className="w-3.5 h-3.5 text-sky-400" />}
                  {m.role === 'user' ? 'Tu consulta' : 'Juez IA HeroClix'}
                </span>
                {m.meta && (
                  <span className="font-mono text-[10px] text-emerald-300">
                    {m.meta.keySlot} · {m.meta.model}
                  </span>
                )}
              </div>
              <div className="whitespace-pre-line leading-relaxed text-xs sm:text-sm">
                {m.content}
              </div>
              {m.meta && m.meta.matchedRules.length > 0 && (
                <div className="flex flex-wrap gap-1 pt-1 border-t border-surface-800">
                  {m.meta.matchedRules.map((r) => (
                    <span
                      key={r}
                      className="text-[10px] px-2 py-0.5 rounded bg-indigo-500/15 border border-indigo-500/35 text-indigo-200 font-semibold"
                    >
                      {r}
                    </span>
                  ))}
                </div>
              )}
            </div>
          ))}

          {loading && (
            <div className="p-3.5 rounded-2xl bg-surface-900 border border-surface-700/80 flex items-center gap-2 text-xs text-sky-300">
              <Loader2 className="w-4 h-4 animate-spin" />
              Consultando Reglamento Julio 2026 / PAC 2026 y razonando jugada...
            </div>
          )}
          <div ref={endRef} />
        </div>
      )}

      {/* Input Bar */}
      <form onSubmit={handleSubmit} className="flex gap-2">
        <input
          type="text"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder="Preguntá una regla o qué querés hacer en tu turno..."
          className="flex-1 bg-surface-950 border border-surface-700 rounded-xl px-3.5 py-2.5 text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-sky-400"
        />
        <button
          type="submit"
          disabled={loading || !input.trim()}
          className="px-4 py-2.5 rounded-xl bg-sky-500 hover:bg-sky-400 disabled:opacity-40 text-slate-950 font-black text-xs flex items-center gap-1.5 transition shrink-0"
        >
          {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
          Preguntar
        </button>
      </form>
    </div>
  );
}
