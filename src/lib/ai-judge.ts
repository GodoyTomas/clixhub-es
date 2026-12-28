import { PAC_POWERS } from '@/data/pac-powers';
import { RULE_SECTIONS, TEAM_ABILITIES } from '@/data/rules-data';

export interface AiChatMessage {
  role: 'user' | 'assistant';
  content: string;
}

export interface AiJudgeRequest {
  question: string;
  history?: AiChatMessage[];
  matchContext?: string;
  unitContext?: string;
}

export interface AiJudgeResponse {
  answer: string;
  provider: 'groq' | 'gemini' | 'offline-rules';
  model: string;
  keySlot: string;
  matchedRules: string[];
}

export interface AiKeyPoolStatus {
  configured: boolean;
  groqKeys: number;
  geminiKeys: number;
  totalKeys: number;
}

const keyCooldownUntil = new Map<string, number>();
let groqCursor = 0;
let geminiCursor = 0;

function parseKeyList(single?: string, multi?: string): string[] {
  const raw = [single ?? '', ...(multi ?? '').split(',')]
    .map((k) => k.trim().replace(/^["']|["']$/g, ''))
    .filter((k) => k.length >= 12 && !k.includes('PegarAqui'));
  return Array.from(new Set(raw));
}

function getGroqKeys(): string[] {
  return parseKeyList(process.env.GROQ_API_KEY, process.env.GROQ_API_KEYS);
}

function getGeminiKeys(): string[] {
  return parseKeyList(process.env.GEMINI_API_KEY, process.env.GEMINI_API_KEYS);
}

export function getAiKeyPoolStatus(): AiKeyPoolStatus {
  const groqKeys = getGroqKeys().length;
  const geminiKeys = getGeminiKeys().length;
  const totalKeys = groqKeys + geminiKeys;
  return {
    configured: totalKeys > 0,
    groqKeys,
    geminiKeys,
    totalKeys,
  };
}

function orderAvailableKeys(keys: string[], cursor: number): Array<{ key: string; index: number }> {
  if (keys.length === 0) return [];
  const now = Date.now();
  const rotated: Array<{ key: string; index: number }> = [];
  for (let i = 0; i < keys.length; i++) {
    const idx = (cursor + i) % keys.length;
    rotated.push({ key: keys[idx], index: idx });
  }
  const ready = rotated.filter((item) => (keyCooldownUntil.get(item.key) ?? 0) <= now);
  return ready.length > 0 ? ready : rotated;
}

function stripReasoningTags(text: string): string {
  return text.replace(/<think>[\s\S]*?<\/think>/gi, '').trim();
}

const STOP_WORDS = new Set([
  'como',
  'cómo',
  'para',
  'pero',
  'porque',
  'puede',
  'puedo',
  'pueden',
  'hago',
  'hacer',
  'tiene',
  'tengo',
  'cuanto',
  'cuánto',
  'sobre',
  'cuando',
  'cuándo',
  'esta',
  'este',
  'esto',
  'esas',
  'esos',
  'unos',
  'unas',
  'entre',
  'desde',
  'hasta',
  'todo',
  'todos',
  'cada',
  'solo',
  'también',
  'tambien',
  'figura',
  'figuras',
  'personaje',
  'personajes',
  'turno',
  'poder',
  'poderes',
  'daño',
  'dano',
  'ataque',
  'defensa',
  'velocidad',
  'regla',
  'reglas',
  'recibe',
  'clic',
  'clics',
  'heroclix',
]);

const PREINDEXED_PAC = PAC_POWERS.map((p) => {
  const enLower = p.name_en.toLowerCase();
  const esShort = p.name_es.split(' (')[0].toLowerCase();
  const idSpaced = p.id.replace(/_/g, ' ');
  return {
    p,
    enLower,
    esShort,
    idSpaced,
    hay: `${enLower} ${esShort} ${p.summary_es.toLowerCase()}`,
  };
});

const PREINDEXED_RULES = RULE_SECTIONS.map((sec) => ({
  sec,
  keywordsLower: sec.keywords.filter((k) => k.length >= 3).map((k) => k.toLowerCase()),
  hay: `${sec.title_es} ${sec.title_en} ${sec.keywords.join(' ')} ${sec.summary_es}`.toLowerCase(),
}));

const PREINDEXED_TEAMS = TEAM_ABILITIES.map((ta) => ({
  ta,
  enLower: ta.name_en.toLowerCase(),
  esLower: ta.name_es.toLowerCase(),
}));

/**
 * Lightweight local RAG: scores pre-indexed exact PAC power names, Rulebook sections and Team Abilities
 * FIRST so the AI always receives exact PAC 2026 definitions with O(1) string prep cost.
 */
export function findRelevantHeroClixContext(question: string): {
  contextText: string;
  matchedRules: string[];
} {
  const q = question.toLowerCase();
  const tokens = q
    .replace(/[^a-z0-9áéíóúñü\s/-]/gi, ' ')
    .split(/\s+/)
    .filter((t) => t.length >= 4 && !STOP_WORDS.has(t));

  const scoredPac = PREINDEXED_PAC.map((item) => {
    let score = 0;
    if (q.includes(item.enLower) || q.includes(item.esShort) || q.includes(item.idSpaced)) {
      score += 100;
    } else {
      for (const t of tokens) {
        if (item.hay.includes(t)) score += 10;
      }
    }
    return { p: item.p, score };
  })
    .filter((x) => x.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, 6);

  const scoredRules = PREINDEXED_RULES.map((item) => {
    let score = 0;
    for (const kw of item.keywordsLower) {
      if (q.includes(kw)) score += 40;
    }
    for (const t of tokens) {
      if (item.hay.includes(t)) score += 10;
    }
    return { sec: item.sec, score };
  })
    .filter((x) => x.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, 4);

  const scoredTeam = PREINDEXED_TEAMS.filter(
    (item) => q.includes(item.enLower) || q.includes(item.esLower)
  )
    .slice(0, 3)
    .map((item) => ({ ta: item.ta }));

  const matchedRules: string[] = [];
  const chunks: string[] = [];

  for (const { p } of scoredPac) {
    matchedRules.push(`PAC: ${p.name_es}`);
    chunks.push(
      `- [PAC ${p.slot.toUpperCase()} / ${p.action_type ?? 'ESTÁNDAR'}] ${p.name_es}: ${p.description_es}`
    );
  }
  for (const { sec } of scoredRules) {
    matchedRules.push(`Regla ${sec.section_number}: ${sec.title_es}`);
    chunks.push(`- [REGLA ${sec.section_number}] ${sec.title_es}: ${sec.content_es}`);
  }
  for (const { ta } of scoredTeam) {
    matchedRules.push(`Team Ability: ${ta.name_es}`);
    chunks.push(`- [TEAM ABILITY] ${ta.name_es}: ${ta.description_es}`);
  }

  return {
    contextText: chunks.join('\n'),
    matchedRules: matchedRules.slice(0, 8),
  };
}

function buildSystemPrompt(ragContext: string, matchContext?: string, unitContext?: string): string {
  return [
    'Eres el Juez Oficial y Asistente Táctico de ClixHub ES, experto en HeroClix con el Reglamento Comprensivo 2026 (Actualización Julio 2026, vigente hacia 2027) y la PAC 2026.',
    'Responde siempre en español claro, directo y práctico para jugadores en plena mesa.',
    'REGLAS VIGENTES 2026–2027 QUE DEBES RESPETAR SIEMPRE (no uses reglas antiguas pre-2023):',
    '- NO existe Pushing Damage: la 2da ficha de acción NO inflige daño.',
    '- Rango mínimo 4 (NO 6) para Outwit, Perplex, Probability Control, Telekinesis, Force Blast, Barrier, Mind Control y Smoke Cloud (Smoke Cloud es FREE).',
    '- Pulse Wave tiene Rango fijo de 4 (no divide rango a la mitad) y apaga poderes/habilidades de los demás en alcance durante la resolución.',
    '- Quake ataca a todos los rivales adyacentes (2 daño + Knockback) y destruye todo el terreno destructible adyacente.',
    '- Knockback NO ocurre por sacar dobles: solo si un efecto otorga KNOCKBACK.',
    '- Outwit (FREE, rango mín. 4) anula completamente un poder estándar o especial del objetivo hasta tu próximo turno (si anulas Invincible, el objetivo NO reduce daño y recibe el daño completo).',
    '- Equipamiento 2026: se retiraron "Equip: Friendly" y "Unequip: KO"; cualquier personaje elegible puede equipar y todo equipo se suelta al desequipar.',
    '- Bystanders 2026: heredan automáticamente las keywords del personaje que los generó.',
    '- Aclaraciones Julio 2026: (a) "Doubles" solo aplica al resultado definitivo final de la tirada de ataque tras re-tiradas; (b) efectos "End the Turn" pasan al paso de fin de turno permitiendo resolver efectos pendientes de cierre/Clearing; (c) Sideline solo puntúa si se pagaron puntos explícitamente por agregarlos a la Sideline.',
    '- Formatos y 2027: Modern Age ahora dura 3 años (no 2), con 300 pts / 3 acciones / Sideline de 6 / 3 mapas. WizKids no anunció un reinicio de reglas para 2027; continúa el Reglamento Comprensivo Julio 2026 con Watch Lists trimestrales (cada ~3 meses para Modern, Silver y Pulp) y rotación Modern en otoño tras el Mundial.',
    'Estructura tu respuesta de forma ordenada y concisa:',
    '1. **Respuesta directa** (Sí / No / Paso a paso exacto).',
    '2. **Regla / Poder PAC 2026 aplicable** (indicando si es FREE, MOVE, CLOSE, RANGE, POWER o PASIVO, si lleva ficha de acción, qué dado o moneda se tira, y cómo interactúa con STOP, Outwit, Perplex, reductores o Clearing).',
    '3. **Tip rápido en mesa** (si el jugador está consultando una jugada o combo).',
    ragContext ? `\n=== REFERENCIA PAC 2026 Y REGLAS RELEVANTES ===\n${ragContext}` : '',
    unitContext ? `\n=== FIGURA EN CONSULTA ===\n${unitContext.slice(0, 2200)}` : '',
    matchContext ? `\n=== ESTADO ACTUAL DE LA PARTIDA ===\n${matchContext.slice(0, 2500)}` : '',
  ]
    .filter(Boolean)
    .join('\n');
}

async function callGroq(
  apiKey: string,
  model: string,
  systemPrompt: string,
  history: AiChatMessage[],
  question: string
): Promise<{ ok: true; text: string } | { ok: false; status: number; retryKey: boolean }> {
  const messages = [
    { role: 'system', content: systemPrompt },
    ...history.slice(-6).map((m) => ({ role: m.role, content: m.content })),
    { role: 'user', content: question },
  ];

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 16000);
  try {
    const res = await fetch('https://api.groq.com/openai/v1/chat/completions', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        model,
        messages,
        temperature: 0.3,
        max_tokens: 900,
      }),
      signal: controller.signal,
    });

    if (!res.ok) {
      return { ok: false, status: res.status, retryKey: res.status === 429 || res.status === 401 || res.status === 403 };
    }
    const data = (await res.json()) as {
      choices?: Array<{ message?: { content?: string } }>;
    };
    const raw = data.choices?.[0]?.message?.content ?? '';
    const cleaned = stripReasoningTags(raw);
    if (!cleaned) return { ok: false, status: 500, retryKey: false };
    return { ok: true, text: cleaned };
  } catch {
    return { ok: false, status: 0, retryKey: false };
  } finally {
    clearTimeout(timeout);
  }
}

async function callGemini(
  apiKey: string,
  model: string,
  systemPrompt: string,
  history: AiChatMessage[],
  question: string
): Promise<{ ok: true; text: string } | { ok: false; status: number; retryKey: boolean }> {
  const contents = [
    ...history.slice(-6).map((m) => ({
      role: m.role === 'assistant' ? 'model' : 'user',
      parts: [{ text: m.content }],
    })),
    { role: 'user', parts: [{ text: question }] },
  ];

  const isVertexExpressKey = apiKey.startsWith('AQ.');
  const endpoint = isVertexExpressKey
    ? `https://aiplatform.googleapis.com/v1/publishers/google/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(apiKey)}`
    : `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(apiKey)}`;

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 16000);
  try {
    const res = await fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: systemPrompt }] },
        contents,
        generationConfig: {
          temperature: 0.3,
          maxOutputTokens: 900,
        },
      }),
      signal: controller.signal,
    });

    if (!res.ok) {
      return { ok: false, status: res.status, retryKey: res.status === 429 || res.status === 401 || res.status === 403 };
    }
    const data = (await res.json()) as {
      candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
    };
    const text = (data.candidates?.[0]?.content?.parts ?? [])
      .map((p) => p.text ?? '')
      .join('')
      .trim();
    if (!text) return { ok: false, status: 500, retryKey: false };
    return { ok: true, text: stripReasoningTags(text) };
  } catch {
    return { ok: false, status: 0, retryKey: false };
  } finally {
    clearTimeout(timeout);
  }
}

export async function askHeroClixAiJudge(req: AiJudgeRequest): Promise<AiJudgeResponse> {
  const question = req.question.trim();
  const history = Array.isArray(req.history) ? req.history : [];
  const { contextText, matchedRules } = findRelevantHeroClixContext(question);
  const systemPrompt = buildSystemPrompt(contextText, req.matchContext, req.unitContext);

  const groqKeys = getGroqKeys();
  const geminiKeys = getGeminiKeys();

  const groqModels = Array.from(
    new Set(
      [
        process.env.GROQ_MODEL_MAIN,
        process.env.GROQ_MODEL_FAST,
        'llama-3.3-70b-versatile',
        'llama-3.1-8b-instant',
      ]
        .map((m) => (m ?? '').trim().replace(/^["']|["']$/g, ''))
        .filter(Boolean)
    )
  );

  const geminiModels = Array.from(
    new Set(
      [
        process.env.GEMINI_MODEL_FAST,
        process.env.GEMINI_MODEL_PRO,
        'gemini-2.5-flash',
        'gemini-2.0-flash',
      ]
        .map((m) => (m ?? '').trim().replace(/^["']|["']$/g, ''))
        .filter(Boolean)
    )
  );

  // 1. Try Groq pool (fast responses, rotating across all configured Groq keys)
  if (groqKeys.length > 0) {
    const orderedGroq = orderAvailableKeys(groqKeys, groqCursor);
    for (const model of groqModels) {
      let modelNotFound = false;
      for (const { key, index } of orderedGroq) {
        const res = await callGroq(key, model, systemPrompt, history, question);
        if (res.ok) {
          groqCursor = (index + 1) % groqKeys.length;
          return {
            answer: res.text,
            provider: 'groq',
            model,
            keySlot: `Groq #${index + 1}/${groqKeys.length}`,
            matchedRules,
          };
        }
        if (res.status === 404 || res.status === 400) {
          modelNotFound = true;
          break;
        }
        if (res.retryKey) {
          keyCooldownUntil.set(key, Date.now() + 60_000);
        }
      }
      if (modelNotFound) continue;
    }
  }

  // 2. Automatic failover to Gemini pool (rotating across all configured Gemini keys)
  if (geminiKeys.length > 0) {
    const orderedGemini = orderAvailableKeys(geminiKeys, geminiCursor);
    for (const model of geminiModels) {
      let modelNotFound = false;
      for (const { key, index } of orderedGemini) {
        const res = await callGemini(key, model, systemPrompt, history, question);
        if (res.ok) {
          geminiCursor = (index + 1) % geminiKeys.length;
          return {
            answer: res.text,
            provider: 'gemini',
            model,
            keySlot: `Gemini #${index + 1}/${geminiKeys.length}`,
            matchedRules,
          };
        }
        if (res.status === 404 || res.status === 400) {
          modelNotFound = true;
          break;
        }
        if (res.retryKey) {
          keyCooldownUntil.set(key, Date.now() + 60_000);
        }
      }
      if (modelNotFound) continue;
    }
  }

  // 3. Offline / no-keys fallback using built-in PAC 2025 & Rulebook index
  const fallbackAnswer = contextText
    ? `No se pudo contactar a la IA en este momento, pero encontré estas reglas oficiales en el motor offline de ClixHub ES:\n\n${contextText}`
    : 'No hay conexión con las APIs de IA en este momento. Verificá tu conexión o revisá la PAC completa en la sección Reglas & PAC.';

  return {
    answer: fallbackAnswer,
    provider: 'offline-rules',
    model: 'PAC-2026-Offline',
    keySlot: 'Local',
    matchedRules,
  };
}
