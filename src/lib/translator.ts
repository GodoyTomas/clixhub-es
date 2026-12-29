import { PAC_POWERS } from '@/data/pac-powers';

export interface TranslationResult {
  original: string;
  translated: string;
  provider: 'glossary-offline' | 'ai-enhanced';
  glossaryMatches: string[];
}

const TEAM_ABILITY_LABELS: Record<string, string> = {
  avengers: 'Avengers',
  batman_ally: 'Batman Ally',
  batman_enemy: 'Batman Enemy',
  justice_league: 'Justice League',
  mystics: 'Mystics',
  power_cosmic: 'Power Cosmic',
  quintessence: 'Quintessence',
  shield: 'S.H.I.E.L.D.',
  spider_man: 'Spider-Man',
  superman_ally: 'Superman Ally',
  x_men: 'X-Men',
};

const IMPROVED_CODE_ES: Record<string, string> = {
  elevated: 'terreno elevado',
  hindering: 'terreno difícil (Hindering)',
  blocking: 'terreno bloqueante',
  outdoor_blocking: 'terreno bloqueante exterior',
  indoor_blocking: 'terreno bloqueante interior',
  water: 'terreno de agua',
  characters: 'personajes',
  move_through: 'atravesar personajes',
  adjacent: 'personajes adyacentes',
  destroy_blocking: 'destruir terreno bloqueante',
  green_lines: 'líneas verdes',
  friendly: 'personajes aliados',
  opposing: 'personajes rivales',
};

export function translateImprovedCode(code: string): string {
  const key = code.trim().toLowerCase().replace(/\s+/g, '_');
  return IMPROVED_CODE_ES[key] ?? code.replace(/_/g, ' ');
}

function cleanHcUnitsMarkup(raw: string): string {
  let out = raw;
  // [set:mot] #012 -> (Set MOT #012)
  out = out.replace(/\[set:([a-z0-9_-]+)\]\s*#([a-z0-9._-]+)/gi, (_, s: string, n: string) => {
    return `${s.toUpperCase()} #${n}`;
  });
  out = out.replace(/\[set:([a-z0-9_-]+)\]/gi, (_, s: string) => `Set ${s.toUpperCase()}`);
  // [ta:spider_man] -> Team Ability Spider-Man
  out = out.replace(/\[ta:([a-z0-9_-]+)\]/gi, (_, ta: string) => {
    const label = TEAM_ABILITY_LABELS[ta.toLowerCase()] ?? ta.replace(/_/g, ' ');
    return `Team Ability ${label}`;
  });
  // [im:...] / [it:...] / [cs:...]
  out = out.replace(/\[im:([a-z0-9_,-]+)\]/gi, (_, c: string) => {
    return `Movimiento Mejorado (${c.split(',').map(translateImprovedCode).join(', ')})`;
  });
  out = out.replace(/\[it:([a-z0-9_,-]+)\]/gi, (_, c: string) => {
    return `Puntería Mejorada (${c.split(',').map(translateImprovedCode).join(', ')})`;
  });
  out = out.replace(/\[cs:([a-z0-9_-]+)\]/gi, (_, s: string) => `[Símbolo: ${s.replace(/_/g, ' ')}]`);
  // [MAX 1] -> (MÁX. 1)
  out = out.replace(/\[MAX\s*(\d+)\]/gi, '(MÁX. $1)');
  // Clause separator "//" -> clean newline
  out = out.replace(/\s*\/\/\s*/g, '\n• ');
  // Bullet choices "*Replace..." or "*Heal..." -> newline bullet
  out = out.replace(/\s*\*([A-ZÁÉÍÓÚÑa-z])/g, '\n• $1');
  return out;
}

const HEROCLIX_GLOSSARY_RULES: Array<[RegExp, string]> = [
  // Action & keyphrase headers
  [/\bFREE:/g, 'FREE (Acción Gratis):'],
  [/\bPOWER:/g, 'POWER (Acción de Poder):'],
  [/\bCLOSE:/g, 'CLOSE (Ataque Cuerpo a Cuerpo):'],
  [/\bRANGE:/g, 'RANGE (Ataque a Distancia):'],
  [/\bMOVE:/g, 'MOVE (Acción de Movimiento):'],
  [/\bEFFECT:/gi, 'EFECTO:'],
  [/\bSTOP([.,:—-]?)/g, 'STOP (detén el giro del dial)$1'],
  [/\bSAFEGUARD:/gi, 'SAFEGUARD (Inmune a):'],
  [/\bPROTECTED:/gi, 'PROTECTED (Protegido contra):'],
  [/\bAUTONOMOUS\b/g, 'AUTONOMOUS (no cuenta para tu total de acciones)'],
  [/\bPASSENGER:(\d+)/g, 'PASSENGER:$1 (puede transportar hasta $1 aliado(s))'],
  [/\bIMPROVED MOVEMENT:/gi, 'Movimiento Mejorado:'],
  [/\bIMPROVED TARGETING:/gi, 'Puntería Mejorada:'],

  // High-frequency full clauses (ordered longest -> shortest to keep grammar natural)
  [/\bAt the beginning of your turn, you may choose one:/gi, 'Al inicio de tu turno, podés elegir una opción:'],
  [/\bAt the beginning of your turn,?/gi, 'Al inicio de tu turno,'],
  [/\bAt the beginning of the game,?/gi, 'Al inicio de la partida,'],
  [/\bAt the end of your turn,?/gi, 'Al final de tu turno,'],
  [/\bOnce per turn,?/gi, 'Una vez por turno,'],
  [/\bOnce per game,?/gi, 'Una vez por partida,'],
  [/\buntil your next turn/gi, 'hasta tu próximo turno'],
  [/\bfor the rest of the game/gi, 'por el resto de la partida'],
  [/\bThis game, those characters aren['’]t scored when KO['’]d\.?/gi, 'En esta partida, esos personajes no otorgan puntos de victoria al quedar KO.'],
  [/\bThis game that character can use any ([^.;\n]+?) on this card\.?/gi, 'En esta partida, ese personaje puede usar cualquier $1 de esta carta.'],
  [/\bThis game,?/gi, 'En esta partida,'],
  [/\bfor this action/gi, 'durante esta acción'],
  [/\bduring your first action this turn/gi, 'durante tu primera acción de este turno'],
  [/\bthis turn/gi, 'este turno'],
  [/\bafter resolutions/gi, 'después de resolver la acción'],
  [/\bfrom outside the game/gi, 'desde fuera de la partida (Sideline / reserva)'],
  [/\bwithout scoring it/gi, 'sin otorgar puntos de victoria'],
  [/\bremove this ([^.;,\n]+?) from the game/gi, 'retira este $1 de la partida'],
  [/\bchoose one:/gi, 'elige una opción:'],

  // Sideline Replace / Return of Bruce Wayne / Shifting Focus
  [
    /\bReplace ([^.;\n]+?) with another character with this trait on the same click number\.?/gi,
    'Reemplaza a $1 por otro personaje con este mismo trait en el mismo número de clic.',
  ],
  [
    /\bReplace ([^.;\n]+?) with another character ([^.;\n]+?) on the same click number\.?/gi,
    'Reemplaza a $1 por otro personaje $2 en el mismo número de clic.',
  ],
  [/\bon the same click number/gi, 'en el mismo número de clic'],
  [/\bdidn['’]t begin the turn on the map/gi, 'no comenzó el turno en el mapa'],

  // Generators & Bystanders (Sgt. Rock, Morlun, etc.)
  [
    /\bBystanders printed on (?:his|her|their|its) card are ([^.;\n]+?) and each one has\b/gi,
    'Los bystanders impresos en su carta son $1 y cada uno tiene',
  ],
  [/\bmay instead generate (?:a|an)\b/gi, 'puede en su lugar generar un(a)'],
  [/\bGenerate (?:a|an)\b/gi, 'Genera un(a)'],
  [/\bon click #?(\d+)/gi, 'en el clic #$1'],
  [/\badjacent to the first ([^.;,\n]+?) generated this way/gi, 'adyacente al primer $1 generado de esta forma'],
  [/\bgenerated this way/gi, 'generado(s) de esta forma'],
  [/\bwhen ([^.;,\n]+?) would heal,/gi, 'cuando $1 fuera a curarse,'],
  [/\binstead heal ([^.;,\n]+?) that amount/gi, 'en su lugar cura a $1 esa misma cantidad'],
  [/\bscore (\d+) Victory Points/gi, 'suma $1 Puntos de Victoria'],

  // Inherited Technique & KO Inheritance / Formidable Resolve
  [
    /\byou may attach (?:his|her|their|its) card to an unequipped friendly character with the ([^.;,\n]+?) keyword\.?/gi,
    'podés adjuntar su carta a un personaje aliado sin equipar que tenga la keyword $1.',
  ],
  [/\bby an opposing effect/gi, 'por un efecto rival'],
  [
    /\bthe first time (?:he|she|they|it) would be KO['’]d instead remove all of (?:his|her|their|its) ([^.;,\n]+?) tokens and turn (?:him|her|them|it) to (?:his|her|their|its) last non-KO click,?/gi,
    'la primera vez que fuera a quedar KO, en su lugar retira todos sus tokens $1 y gíralo a su último clic antes de KO,',
  ],
  [
    /\bthen heal (?:him|her|them|it) one click for every token removed this way/gi,
    'luego cúralo 1 clic por cada token retirado de esta forma',
  ],
  [
    /\bthen you may remove any number of ([^.;,\n]+?) tokens from ([^.;,\n]+)/gi,
    'luego podés retirar cualquier cantidad de tokens $1 de $2',
  ],
  [/\bIf you do, for every (\d+) tokens? removed,?/gi, 'Si lo haces, por cada $1 token(s) retirado(s),'],
  [/\bRemove (?:a|an) ([^.;,\n]+?) token to\b/gi, 'Retira 1 token $1 para'],
  [/\bgive ([^.;,\n]{1,45}?) (?:a|an) ([^.;,\n]{2,35}?) token\b/gi, 'otorga a $1 un token $2'],
  [/\bIf ([^.;,\n]{1,40}?) has (?:a|an) ([^.;,\n]{2,35}?) token,?/gi, 'Si $1 tiene un token $2,'],
  [/\bwhen ([^.;,\n]{1,60}?) is KO['’]d/gi, 'cuando $1 queda KO'],
  [/\bKO['’]s an opposing character/gi, 'deja KO a un personaje rival'],
  [/\bwith the ([^.;,\n]+?) keyword/gi, 'con la keyword $1'],

  // Equipment & Range / LOF
  [/\bDestroy an equipment equipped to a hit character/gi, 'Destruye un equipamiento equipado a un personaje golpeado'],
  [/\bstill deals normal damage to hit targets/gi, 'aún inflige daño normal a los objetivos golpeados'],
  [/\bmay count range and draw line of fire for the attack from a square within (\d+) squares? and line of fire instead/gi, 'puede medir alcance y trazar línea de visión para el ataque desde una casilla a hasta $1 casillas y línea de visión en su lugar'],
  [/\bmay equip (?:a|an)\b/gi, 'puede equipar un(a)'],
  [/\bequipped to\b/gi, 'equipado a'],
  [/\bunequipped\b/gi, 'sin equipar'],
  [/\bequipment\b/gi, 'equipamiento'],

  // Standard HeroClix triggers
  [/\bWhen this click is revealed,?/gi, 'Cuando este clic se revela,'],
  [/\bthis click is revealed/gi, 'este clic se revela'],
  [/\bWhen this character hits/gi, 'Cuando este personaje golpea'],
  [/\bWhen this character would be hit/gi, 'Cuando este personaje vaya a ser golpeado'],
  [/\bWhen this character takes damage/gi, 'Cuando este personaje recibe daño'],
  [/\bWhen this character is KO['’]d/gi, 'Cuando este personaje queda KO'],
  [/\bWhen this character uses\b/gi, 'Cuando este personaje usa'],
  [/\bWhen this character makes a range attack/gi, 'Cuando este personaje realiza un ataque a distancia'],
  [/\bWhen this character makes a close attack/gi, 'Cuando este personaje realiza un ataque cuerpo a cuerpo'],
  [/\bWhen ([^.;,\n]{1,40}?) hits with a range attack/gi, 'Cuando $1 impacta con un ataque a distancia'],
  [/\bWhen ([^.;,\n]{1,40}?) hits with a close attack/gi, 'Cuando $1 impacta con un ataque cuerpo a cuerpo'],
  [/\bWhen ([^.;,\n]{1,40}?) hits,?/gi, 'Cuando $1 impacta,'],
  [/\bWhen ([^.;,\n]{1,40}?) uses it,?/gi, 'Cuando $1 lo usa,'],
  [/\bWhen an adjacent friendly character/gi, 'Cuando un personaje aliado adyacente'],

  // Line of fire & range
  [/\bMinimum range value (\d+)\.?/gi, 'Rango mínimo $1.'],
  [/\band line of fire/gi, 'y línea de visión'],
  [/\bwithin range and line of fire/gi, 'dentro de alcance y línea de visión'],
  [/\bline of fire/gi, 'línea de visión'],
  [/\blines of fire/gi, 'líneas de visión'],
  [/\bwithin (\d+) squares?/gi, 'dentro de $1 casillas'],
  [/\bup to (\d+) squares?/gi, 'hasta $1 casillas'],
  [/\bfrom a square\b/gi, 'desde una casilla'],
  [/\bsquares?\b/gi, 'casillas'],

  // Characters
  [/\ban adjacent friendly character\b/gi, 'un personaje aliado adyacente'],
  [/\badjacent friendly characters\b/gi, 'personajes aliados adyacentes'],
  [/\ba friendly character\b/gi, 'un personaje aliado'],
  [/\ball friendly characters\b/gi, 'todos los personajes aliados'],
  [/\bother friendly characters\b/gi, 'otros personajes aliados'],
  [/\bfriendly characters\b/gi, 'personajes aliados'],
  [/\bfriendly character\b/gi, 'personaje aliado'],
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
  [/\bhit targets\b/gi, 'objetivos golpeados'],

  // Damage & tokens
  [/\bHit characters are dealt (\d+) penetrating damage/gi, 'Los personajes golpeados reciben $1 de daño penetrante'],
  [/\bHit characters are dealt (\d+) damage/gi, 'Los personajes golpeados reciben $1 de daño'],
  [/\binstead of normal damage/gi, 'en lugar de daño normal'],
  [/\band given an action token/gi, 'y reciben 1 ficha de acción'],
  [/\bremove an action token from (?:him|her|them|it)\b/gi, 'retírale 1 ficha de acción'],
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
  [/\bHeal ([^.;,\n]{1,35}?) (\d+) clicks?/gi, 'Cura a $1 $2 clic(s)'],
  [/\bheal (\d+) clicks?/gi, 'cura $1 clic(s)'],
  [/\bclicks?\b/gi, 'clic(s)'],

  // Combat & modifiers
  [/\bmodify ([^.;,\n]{1,35}?)'s combat values by ([+-]\d+)/gi, 'modifica todos los valores de combate de $1 en $2'],
  [/\bmodify combat values by ([+-]\d+)/gi, 'modifica los valores de combate en $1'],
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
  [/\bbut only for\b/gi, 'pero solo para'],
  [/\bthat have\b/gi, 'que tengan'],
  [/\bif it was\b/gi, 'si fue'],
  [/\byou may\b/gi, 'podés'],
  [/\bthey may\b/gi, 'puede'],
  [/\bhe may\b/gi, 'puede'],
  [/\bshe may\b/gi, 'puede'],
  [/\bIt can't use\b/gi, 'No puede usar'],
  [/\bIt cannot use\b/gi, 'No puede usar'],
  [/\bcan't use\b/gi, 'no puede usar'],
  [/\bcannot use\b/gi, 'no puede usar'],
  [/\bcan use\b/gi, 'puede usar'],
  [/\bcan't be targeted\b/gi, 'no puede ser elegido como objetivo'],
  [/\bcannot be targeted\b/gi, 'no puede ser elegido como objetivo'],
  [/\bspecial powers?\b/gi, 'poder(es) especial(es)'],
  [/\bstandard powers?\b/gi, 'poder(es) estándar'],
  [/\bteam ability\b/gi, 'habilidad de equipo (Team Ability)'],
  [/\bhindering terrain\b/gi, 'terreno difícil (Hindering)'],
  [/\bblocking terrain\b/gi, 'terreno bloqueante'],
  [/\belevated terrain\b/gi, 'terreno elevado'],
  [/\bknocked back\b/gi, 'empujado (Knockback)'],
  [/\binstead\b/gi, 'en su lugar'],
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
  let out = cleanHcUnitsMarkup(text.trim());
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

  // Clean up redundant spaces / double punctuation while preserving newlines
  out = out
    .replace(/[ \t]{2,}/g, ' ')
    .replace(/\n[ \t]+/g, '\n')
    .replace(/\.{2,}/g, '.')
    .trim();

  return out;
}

/**
 * Returns the best readable Spanish text for any trait / special power.
 * Automatically re-translates stale cached HCUnits text or raw English strings
 * using the latest glossary while preserving curated Spanish seed translations.
 */
export function getReadableSpanishText(
  descriptionEn?: string,
  descriptionEs?: string,
  forceRefreshFromEn = false
): string {
  const en = (descriptionEn ?? '').trim();
  const es = (descriptionEs ?? '').trim();
  if (!en) return es;
  if (!es || forceRefreshFromEn) {
    return translateWithGlossary(en);
  }
  // Detect stale/raw HCUnits markup or untranslated common English words in cached description_es
  const looksIncomplete =
    /\[(?:set|ta|im|it|cs):/i.test(es) ||
    /\/\/|\*[A-Z]/.test(es) ||
    /\b(?:with the|would be KO|another character|same click number|unequipped|printed on|aren't scored|from outside the game)\b/i.test(
      es
    );
  return looksIncomplete ? translateWithGlossary(en) : es;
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
