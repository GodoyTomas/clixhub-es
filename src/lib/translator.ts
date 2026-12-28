import { PAC_POWERS } from '@/data/pac-powers';

export interface TranslationResult {
  original: string;
  translated: string;
  provider: 'glossary-offline';
  glossaryMatches: string[];
}

const HEROCLIX_GLOSSARY_RULES: Array<[RegExp, string]> = [
  // Action & keyphrase headers
  [/\bFREE:/g, 'FREE (Acción Gratis):'],
  [/\bPOWER:/g, 'POWER (Acción de Poder):'],
  [/\bCLOSE:/g, 'CLOSE (Ataque Cuerpo a Cuerpo):'],
  [/\bRANGE:/g, 'RANGE (Ataque a Distancia):'],
  [/\bMOVE:/g, 'MOVE (Acción de Movimiento):'],
  [/\bSTOP([.,:—-]?)/g, 'STOP (detén el giro del dial)$1'],
  [/\bSAFEGUARD:/g, 'SAFEGUARD (Inmune a):'],
  [/\bPROTECTED:/g, 'PROTECTED (Protegido contra):'],
  [/\bAUTONOMOUS\b/g, 'AUTONOMOUS (no cuenta para tu total de acciones)'],
  [/\bPASSENGER:(\d+)/g, 'PASSENGER:$1 (puede transportar hasta $1 aliado(s))'],
  [/\bIMPROVED MOVEMENT:/gi, 'Movimiento Mejorado:'],
  [/\bIMPROVED TARGETING:/gi, 'Puntería Mejorada:'],

  // Timing phrases
  [/\bAt the beginning of your turn,/gi, 'Al inicio de tu turno,'],
  [/\bAt the beginning of the game,/gi, 'Al inicio de la partida,'],
  [/\bAt the end of your turn,/gi, 'Al final de tu turno,'],
  [/\bOnce per turn,/gi, 'Una vez por turno,'],
  [/\bOnce per game,/gi, 'Una vez por partida,'],
  [/\buntil your next turn/gi, 'hasta tu próximo turno'],
  [/\bfor the rest of the game/gi, 'por el resto de la partida'],
  [/\bfor this action/gi, 'durante esta acción'],
  [/\bthis turn/gi, 'este turno'],
  [/\bafter resolutions/gi, 'después de resolver la acción'],
  [/\bWhen this click is revealed,/gi, 'Cuando este clic se revela,'],
  [/\bthis click is revealed/gi, 'este clic se revela'],
  [/\bWhen this character hits/gi, 'Cuando este personaje golpea'],
  [/\bWhen this character would be hit/gi, 'Cuando este personaje vaya a ser golpeado'],
  [/\bWhen this character takes damage/gi, 'Cuando este personaje recibe daño'],
  [/\bWhen this character is KO'd/gi, 'Cuando este personaje queda KO'],
  [/\bWhen this character uses\b/gi, 'Cuando este personaje usa'],
  [/\bWhen an adjacent friendly character/gi, 'Cuando un personaje aliado adyacente'],

  // Line of fire & range
  [/\bMinimum range value (\d+)\.?/gi, 'Rango mínimo $1.'],
  [/\band line of fire/gi, 'y línea de visión'],
  [/\bwithin range and line of fire/gi, 'dentro de alcance y línea de visión'],
  [/\bline of fire/gi, 'línea de visión'],
  [/\blines of fire/gi, 'líneas de visión'],
  [/\bwithin (\d+) squares?/gi, 'dentro de $1 casillas'],
  [/\bup to (\d+) squares?/gi, 'hasta $1 casillas'],
  [/\bsquares?\b/gi, 'casillas'],

  // Characters
  [/\ban adjacent friendly character\b/gi, 'un personaje aliado adyacente'],
  [/\badjacent friendly characters\b/gi, 'personajes aliados adyacentes'],
  [/\ba friendly character\b/gi, 'un personaje aliado'],
  [/\ball friendly characters\b/gi, 'todos los personajes aliados'],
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
  [/\beach hit character\b/gi, 'cada personaje golpeado'],
  [/\bhit characters\b/gi, 'los personajes golpeados'],

  // Damage & tokens
  [/\bHit characters are dealt (\d+) penetrating damage/gi, 'Los personajes golpeados reciben $1 de daño penetrante'],
  [/\bHit characters are dealt (\d+) damage/gi, 'Los personajes golpeados reciben $1 de daño'],
  [/\binstead of normal damage/gi, 'en lugar de daño normal'],
  [/\band given an action token/gi, 'y reciben 1 ficha de acción'],
  [/\bremove an action token from\b/gi, 'retira 1 ficha de acción de'],
  [/\bgive ([^.;,\n]{1,60}?) an action token\b/gi, 'coloca 1 ficha de acción a $1'],
  [/\bpenetrating damage/gi, 'daño penetrante'],
  [/\bunavoidable damage/gi, 'daño inevitable'],
  [/\bnormal damage/gi, 'daño normal'],
  [/\ban action token\b/gi, 'una ficha de acción'],
  [/\baction tokens?\b/gi, 'ficha(s) de acción'],
  [/\bdeal (\d+) penetrating damage/gi, 'inflige $1 de daño penetrante'],
  [/\bdeal (\d+) unavoidable damage/gi, 'inflige $1 de daño inevitable'],
  [/\bdeal (\d+) damage/gi, 'inflige $1 de daño'],
  [/\breduce damage taken by (\d+)/gi, 'reduce el daño recibido en $1'],
  [/\bheal (\d+) clicks?/gi, 'cura $1 clic(s)'],
  [/\bclicks?\b/gi, 'clic(s)'],

  // Combat & modifiers
  [/\bmodify attack\b/gi, 'modifica el Ataque'],
  [/\bmodify defense\b/gi, 'modifica la Defensa'],
  [/\bmodify damage\b/gi, 'modifica el Daño'],
  [/\bmodify speed\b/gi, 'modifica la Velocidad'],
  [/\bmodify range\b/gi, 'modifica el Rango'],
  [/\bcombat values?\b/gi, 'valor(es) de combate'],
  [/\bmake a close attack\b/gi, 'realiza un ataque cuerpo a cuerpo'],
  [/\bmake a range attack\b/gi, 'realiza un ataque a distancia'],
  [/\bmake an attack\b/gi, 'realiza un ataque'],
  [/\btargeting\b/gi, 'eligiendo como objetivo a'],
  [/\bclose attack/gi, 'ataque cuerpo a cuerpo'],
  [/\brange attack/gi, 'ataque a distancia'],
  [/\battack roll/gi, 'tirada de ataque'],
  [/\bbreak away roll/gi, 'tirada de separación (Break Away)'],
  [/\broll a d6/gi, 'lanza 1d6'],
  [/\bOn a 5-6,/gi, 'Con 5 o 6,'],
  [/\bOn a 4-6,/gi, 'Con 4, 5 o 6,'],
  [/\byou may\b/gi, 'puedes'],
  [/\bIt can't use\b/gi, 'No puede usar'],
  [/\bIt cannot use\b/gi, 'No puede usar'],
  [/\bcan't use\b/gi, 'no puede usar'],
  [/\bcannot use\b/gi, 'no puede usar'],
  [/\bcan use\b/gi, 'puede usar'],
  [/\bcan't be targeted\b/gi, 'no puede ser elegido como objetivo'],
  [/\bcannot be targeted\b/gi, 'no puede ser elegido como objetivo'],
  [/\bstandard power\b/gi, 'poder estándar'],
  [/\bspecial power\b/gi, 'poder especial'],
  [/\bteam ability\b/gi, 'habilidad de equipo (Team Ability)'],
  [/\bhindering terrain\b/gi, 'terreno difícil (Hindering)'],
  [/\bblocking terrain\b/gi, 'terreno bloqueante'],
  [/\belevated terrain\b/gi, 'terreno elevado'],
  [/\bknocked back\b/gi, 'empujado (Knockback)'],
  [/\bkeyword\b/gi, 'keyword'],
  [/\bChoose\b/g, 'Elige'],
  [/\bchoose\b/g, 'elige'],
  [/\bWhen\b/g, 'Cuando'],
  [/\bwhen\b/g, 'cuando'],
  [/\bIf\b/g, 'Si'],
  [/\bif\b/g, 'si'],
  [/\bor\b/gi, 'o'],
  [/\band\b/gi, 'y'],
];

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
  if (!out) return '';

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

export function translateHeroClixOffline(text: string): TranslationResult {
  const clean = text.trim();
  const glossaryMatches = detectPacTerms(clean);
  if (!clean) {
    return {
      original: clean,
      translated: '',
      provider: 'glossary-offline',
      glossaryMatches: [],
    };
  }

  return {
    original: clean,
    translated: translateWithGlossary(clean),
    provider: 'glossary-offline',
    glossaryMatches,
  };
}

export async function translateHeroClixText(
  text: string,
  _contextType: 'trait' | 'special_power' | 'rule' | 'ability' = 'ability'
): Promise<TranslationResult> {
  return translateHeroClixOffline(text);
}
