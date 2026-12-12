import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import { PAC_POWERS } from '@/data/pac-powers';
import { getSupabaseAdminClient, getSupabaseClient } from './supabase';

export interface TranslationResult {
  original: string;
  translated: string;
  provider: 'cache' | 'gemini' | 'glossary-local';
  glossaryMatches: string[];
}

const LOCAL_CACHE_PATH = path.join(process.cwd(), 'data', 'cache', 'translations.json');
const memoryCache = new Map<string, string>();

const HEROCLIX_GLOSSARY_RULES: Array<[RegExp, string]> = [
  [/\bFREE:/g, 'FREE (Acción Gratis):'],
  [/\bPOWER:/g, 'POWER (Acción de Poder):'],
  [/\bCLOSE:/g, 'CLOSE (Ataque Cuerpo a Cuerpo):'],
  [/\bRANGE:/g, 'RANGE (Ataque a Distancia):'],
  [/\bMOVE:/g, 'MOVE (Acción de Movimiento):'],
  [/\bSTOP\./g, 'STOP (detén el giro del dial).'],
  [/\bSAFEGUARD:/g, 'SAFEGUARD (Inmune a):'],
  [/\bPROTECTED:/g, 'PROTECTED (Protegido contra):'],
  [/\bAt the beginning of your turn,/gi, 'Al inicio de tu turno,'],
  [/\bOnce per turn,/gi, 'Una vez por turno,'],
  [/\bOnce per game,/gi, 'Una vez por partida,'],
  [/\buntil your next turn/gi, 'hasta tu próximo turno'],
  [/\bthis turn/gi, 'este turno'],
  [/\bafter resolutions/gi, 'después de resolver la acción'],
  [/\band line of fire/gi, 'y línea de visión'],
  [/\bline of fire/gi, 'línea de visión'],
  [/\blines of fire/gi, 'líneas de visión'],
  [/\ban adjacent friendly character\b/gi, 'un personaje aliado adyacente'],
  [/\badjacent friendly characters\b/gi, 'personajes aliados adyacentes'],
  [/\ba friendly character\b/gi, 'un personaje aliado'],
  [/\bfriendly characters\b/gi, 'personajes aliados'],
  [/\ban adjacent opposing character\b/gi, 'un personaje rival adyacente'],
  [/\badjacent opposing characters\b/gi, 'personajes rivales adyacentes'],
  [/\ban opposing character\b/gi, 'un personaje rival'],
  [/\ball opposing characters\b/gi, 'todos los personajes rivales'],
  [/\bopposing characters\b/gi, 'personajes rivales'],
  [/\bopposing character\b/gi, 'personaje rival'],
  [/\bthat character\b/gi, 'ese personaje'],
  [/\btarget character\b/gi, 'personaje objetivo'],
  [/\bthis character\b/gi, 'este personaje'],
  [/\bthis click is revealed/gi, 'este clic se revela'],
  [/\bIt can't use\b/gi, 'No puede usar'],
  [/\bIt cannot use\b/gi, 'No puede usar'],
  [/\bHit characters are dealt (\d+) penetrating damage/gi, 'Los personajes golpeados reciben $1 de daño penetrante'],
  [/\bHit characters are dealt (\d+) damage/gi, 'Los personajes golpeados reciben $1 de daño'],
  [/\band given an action token/gi, 'y reciben 1 ficha de acción'],
  [/\bpenetrating damage/gi, 'daño penetrante'],
  [/\bunavoidable damage/gi, 'daño inevitable'],
  [/\bnormal damage/gi, 'daño normal'],
  [/\ban action token\b/gi, 'una ficha de acción'],
  [/\baction tokens?\b/gi, 'ficha(s) de acción'],
  [/\bwithin (\d+) squares?/gi, 'dentro de $1 casillas'],
  [/\bup to (\d+) squares?/gi, 'hasta $1 casillas'],
  [/\bsquares?\b/gi, 'casillas'],
  [/\bmodify attack\b/gi, 'modifica el Ataque'],
  [/\bmodify defense\b/gi, 'modifica la Defensa'],
  [/\bmodify damage\b/gi, 'modifica el Daño'],
  [/\bmodify speed\b/gi, 'modifica la Velocidad'],
  [/\bmodify range\b/gi, 'modifica el Rango'],
  [/\bcombat values?\b/gi, 'valor(es) de combate'],
  [/\bmake a close attack\b/gi, 'realiza un ataque cuerpo a cuerpo'],
  [/\bmake a range attack\b/gi, 'realiza un ataque a distancia'],
  [/\btargeting\b/gi, 'eligiendo como objetivo a'],
  [/\bclose attack/gi, 'ataque cuerpo a cuerpo'],
  [/\brange attack/gi, 'ataque a distancia'],
  [/\broll a d6/gi, 'lanza 1d6'],
  [/\bheal (\d+) clicks?/gi, 'cura $1 clic(s)'],
  [/\bdeal (\d+) damage/gi, 'inflige $1 de daño'],
  [/\breduce damage taken by (\d+)/gi, 'reduce el daño recibido en $1'],
  [/\bcan use\b/gi, 'puede usar'],
  [/\bcan't use\b/gi, 'no puede usar'],
  [/\bcannot use\b/gi, 'no puede usar'],
  [/\bstandard power\b/gi, 'poder estándar'],
  [/\bspecial power\b/gi, 'poder especial'],
  [/\bhindering terrain\b/gi, 'terreno difícil (Hindering)'],
  [/\bblocking terrain\b/gi, 'terreno bloqueante'],
  [/\belevated terrain\b/gi, 'terreno elevado'],
  [/\bknocked back\b/gi, 'empujado (Knockback)'],
  [/\bkeyword\b/gi, 'keyword'],
  [/\bChoose\b/g, 'Elige'],
  [/\bWhen\b/g, 'Cuando'],
  [/\bIf\b/g, 'Si'],
  [/\bor\b/g, 'o'],
  [/\band\b/g, 'y'],
];

function hashText(text: string): string {
  return crypto.createHash('sha256').update(text.trim()).digest('hex');
}

function readLocalCache(): Record<string, string> {
  try {
    if (fs.existsSync(LOCAL_CACHE_PATH)) {
      return JSON.parse(fs.readFileSync(LOCAL_CACHE_PATH, 'utf-8'));
    }
  } catch {
    // ignore
  }
  return {};
}

function writeLocalCache(key: string, value: string): void {
  try {
    const dir = path.dirname(LOCAL_CACHE_PATH);
    if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
    const current = readLocalCache();
    current[key] = value;
    fs.writeFileSync(LOCAL_CACHE_PATH, JSON.stringify(current, null, 2), 'utf-8');
  } catch {
    // non-fatal on read-only serverless fs
  }
}

export function detectPacTerms(text: string): string[] {
  const matches: string[] = [];
  const lower = text.toLowerCase();
  for (const power of PAC_POWERS) {
    if (lower.includes(power.name_en.toLowerCase())) {
      matches.push(`${power.name_en} → ${power.name_es}`);
    }
  }
  return matches;
}

export function translateWithGlossary(text: string): string {
  let out = text.trim();

  // Replace standard PAC names with clear Spanish (preserving English in parentheses)
  for (const power of PAC_POWERS) {
    const escaped = power.name_en.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const regex = new RegExp(`\\b${escaped}\\b`, 'gi');
    out = out.replace(regex, power.name_es);
  }

  for (const [pattern, replacement] of HEROCLIX_GLOSSARY_RULES) {
    out = out.replace(pattern, replacement);
  }

  return out;
}

async function translateWithGemini(text: string, contextType: string): Promise<string | null> {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) return null;

  const model = process.env.GEMINI_MODEL || 'gemini-2.0-flash';
  const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(
    apiKey
  )}`;

  const systemPrompt = [
    'Eres un juez experto y traductor oficial de HeroClix al español (Latinoamérica / neutro).',
    'Traduce la siguiente habilidad o regla de HeroClix manteniendo precisión estricta de reglas de juego.',
    'Reglas de glosario obligatorias:',
    '- Conserva las etiquetas de acción en mayúsculas con aclaración si ayuda: FREE, POWER, MOVE, CLOSE, RANGE, STOP, SAFEGUARD, PROTECTED.',
    '- square -> casilla | line of fire -> línea de visión | action token -> ficha de acción | click -> clic | penetrating damage -> daño penetrante | unavoidable damage -> daño inevitable | hindering terrain -> terreno difícil | blocking terrain -> terreno bloqueante | elevated terrain -> terreno elevado.',
    '- Para poderes estándar de la PAC (Charge, Running Shot, Outwit, Perplex, Probability Control, Super Senses, Impervious, Invincible, etc.), escribe el nombre en español y entre paréntesis el nombre original en inglés la primera vez si ayuda a la claridad en torneo.',
    '- Responde SOLO con la traducción final en español, sin explicaciones extra ni comillas.',
  ].join('\n');

  try {
    const res = await fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        contents: [
          {
            role: 'user',
            parts: [{ text: `${systemPrompt}\n\nTipo: ${contextType}\nTexto original:\n${text}` }],
          },
        ],
        generationConfig: {
          temperature: 0.15,
          maxOutputTokens: 600,
        },
      }),
    });

    if (!res.ok) return null;
    const json = await res.json();
    const candidate = json?.candidates?.[0]?.content?.parts?.[0]?.text;
    if (typeof candidate === 'string' && candidate.trim().length > 0) {
      return candidate.trim();
    }
    return null;
  } catch {
    return null;
  }
}

export async function translateHeroClixText(
  text: string,
  contextType: 'trait' | 'special_power' | 'rule' | 'ability' = 'ability'
): Promise<TranslationResult> {
  const clean = text.trim();
  const glossaryMatches = detectPacTerms(clean);
  if (!clean) {
    return { original: clean, translated: '', provider: 'glossary-local', glossaryMatches: [] };
  }

  const hash = hashText(clean);

  // 1. Check in-memory cache
  if (memoryCache.has(hash)) {
    return {
      original: clean,
      translated: memoryCache.get(hash)!,
      provider: 'cache',
      glossaryMatches,
    };
  }

  // 2. Check Supabase translations_cache
  const sb = getSupabaseClient();
  if (sb) {
    const { data } = await sb
      .from('translations_cache')
      .select('translated_text')
      .eq('text_hash', hash)
      .maybeSingle();
    if (data?.translated_text) {
      memoryCache.set(hash, data.translated_text);
      return {
        original: clean,
        translated: data.translated_text,
        provider: 'cache',
        glossaryMatches,
      };
    }
  }

  // 3. Check local disk cache
  const localCache = readLocalCache();
  if (localCache[hash]) {
    memoryCache.set(hash, localCache[hash]);
    return {
      original: clean,
      translated: localCache[hash],
      provider: 'cache',
      glossaryMatches,
    };
  }

  // 4. Try Gemini AI with HeroClix glossary prompt
  const aiTranslated = await translateWithGemini(clean, contextType);
  if (aiTranslated) {
    memoryCache.set(hash, aiTranslated);
    writeLocalCache(hash, aiTranslated);

    const sbAdmin = getSupabaseAdminClient();
    if (sbAdmin) {
      await sbAdmin.from('translations_cache').upsert({
        text_hash: hash,
        source_text: clean,
        translated_text: aiTranslated,
        context_type: contextType,
        provider: 'gemini',
      });
    }

    return {
      original: clean,
      translated: aiTranslated,
      provider: 'gemini',
      glossaryMatches,
    };
  }

  // 5. Fallback: deterministic HeroClix glossary translator (works offline & without API key)
  const localTranslated = translateWithGlossary(clean);
  return {
    original: clean,
    translated: localTranslated,
    provider: 'glossary-local',
    glossaryMatches,
  };
}
