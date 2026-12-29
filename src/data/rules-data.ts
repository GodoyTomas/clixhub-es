import { RuleSection, TeamAbility } from '@/types/heroclix';

export const RULES_VERSION = 'Reglamento 2026 (Jul 2026 · Vigente 2027)';
export const RULES_UPDATED_AT = '2026-12-28';

export const RULE_SECTIONS: RuleSection[] = [
  {
    id: 'core-turn-sequence',
    category: 'core',
    section_number: '1.1',
    title_en: 'Turn Sequence & Action Total',
    title_es: 'Secuencia de Turno y Total de Acciones',
    summary_es: 'Cada jugador recibe 1 acción por cada 100 puntos de partida (3 acciones en 300 pts).',
    content_en:
      'A turn consists of: (1) Beginning of Turn effects (Leadership, Willpower, Poison, etc.), (2) Action Phase where you assign Costed Actions up to your Action Total (1 per 100 build points) and any number of FREE actions, and (3) Clearing Phase where you remove all action tokens from characters that were not given an action token this turn.',
    content_es:
      'Cada turno tiene tres fases:\n1) Inicio del Turno: se resuelven efectos automáticos como Liderazgo (Leadership), Fuerza de Voluntad (Willpower) y Veneno (Poison).\n2) Fase de Acciones: asignás acciones con costo (MOVE, CLOSE, RANGE, POWER) hasta tu Total de Acciones (1 por cada 100 pts de construcción, ej. 3 acciones en partidas de 300 pts) y acciones FREE.\n3) Fase de Limpieza (Clearing): retirá todas las fichas de acción de las figuras que NO recibieron ninguna ficha de acción durante este turno.',
    keywords: ['turno', 'acciones', 'clearing', 'fichas', 'action token', 'inicio'],
    version: RULES_VERSION,
    updated_at: RULES_UPDATED_AT,
  },
  {
    id: 'core-action-tokens',
    category: 'core',
    section_number: '1.2',
    title_en: 'Action Tokens & Pushing',
    title_es: 'Fichas de Acción y Regla Moderna (Sin Pushing Damage)',
    summary_es: 'Un personaje puede tener hasta 2 fichas de acción; ya no existe el daño por empuje (Pushing).',
    content_en:
      'When a character is given a Costed Action (MOVE, CLOSE, RANGE, POWER), place 1 action token on it after resolutions. A character with 2 action tokens cannot be given Costed Actions. Under modern HeroClix rules, giving a second action token does NOT deal pushing damage.',
    content_es:
      'Cuando una figura realiza una acción con costo (MOVE, CLOSE, RANGE o POWER), recibe 1 ficha de acción al resolverla.\n• Una figura puede actuar con 0 o 1 ficha de acción.\n• Con 2 fichas de acción la figura queda agotada y NO puede recibir acciones con costo (sí puede recibir acciones FREE).\n• En las reglas modernas de HeroClix ya NO existe el Pushing Damage (no recibe daño por ponerse la segunda ficha).',
    keywords: ['fichas', 'action token', 'pushing', 'agotado', 'free'],
    version: RULES_VERSION,
    updated_at: RULES_UPDATED_AT,
  },
  {
    id: 'core-2026-clarifications',
    category: 'core',
    section_number: '1.3',
    title_en: 'July 2026 Rulebook Clarifications: Doubles, End the Turn & Sideline Scoring',
    title_es: 'Aclaraciones Julio 2026: Dobles, "Fin de Turno" y Puntuación de Sideline',
    summary_es: 'Los dobles cuentan solo sobre el resultado final; "End the Turn" aún resuelve efectos de cierre; Sideline solo puntúa los puntos pagados.',
    content_en:
      'Updated July 1, 2026 Comprehensive Rulebook clarifications:\n- Doubles: Strictly applies to a finalized attack roll showing two matching dice (after all rerolls such as Probability Control).\n- "End the Turn" Effects: Immediately route play to the end-of-turn step while still allowing pending end-of-turn triggers and Clearing to resolve.\n- Sideline Scoring: Elements placed on your Sideline only score victory points if points were explicitly paid to add them to the Sideline, restricted to the points paid.',
    content_es:
      'Aclaraciones oficiales del Reglamento Comprensivo (actualización 1 de julio de 2026, vigente hacia 2027):\n• Dobles ("Doubles"): aplica exclusivamente al resultado definitivo final de la tirada de ataque con dos dados iguales (después de cualquier re-tirada como Probability Control).\n• Efectos de "Fin de Turno" (End the Turn): saltan inmediatamente a la etapa de fin de turno, pero permiten que se resuelvan los disparos pendientes de fin de turno y el Clearing.\n• Puntuación de Sideline: las figuras o elementos de la Sideline solo otorgan puntos de victoria si pagaste puntos explícitamente para incluirlos en la Sideline, y únicamente por el costo pagado.',
    keywords: ['2026', '2027', 'dobles', 'doubles', 'end the turn', 'fin de turno', 'sideline', 'puntaje'],
    version: RULES_VERSION,
    updated_at: RULES_UPDATED_AT,
  },
  {
    id: 'combat-attacks',
    category: 'combat',
    section_number: '2.1',
    title_en: 'Making an Attack & Critical Hit/Miss',
    title_es: 'Resolución de Ataques, Crítico y Fallo Crítico',
    summary_es: 'Tirá 2d6 + Ataque >= Defensa rival. Doble 6 es Crítico (+1 daño); doble 1 es Fallo Crítico (1 daño inevitable al atacante).',
    content_en:
      'Roll 2d6 and add the attacker\'s modified Attack value. If the total equals or exceeds the target\'s modified Defense value, the attack hits.\n- Critical Hit (natural 12 / double 6): Automatically hits and increases damage dealt by +1.\n- Critical Miss (natural 2 / double 1): Automatically misses and the attacker is dealt 1 unavoidable damage after resolutions.',
    content_es:
      'Para atacar, tirá 2d6 y sumá el valor de Ataque modificado de tu figura. Si iguala o supera la Defensa modificada del objetivo, el ataque impacta.\n• Golpe Crítico (doble 6 natural): siempre impacta e inflige +1 de daño adicional.\n• Fallo Crítico (doble 1 natural): siempre falla y el atacante recibe 1 de daño inevitable después de resolver la acción.',
    keywords: ['ataque', 'critico', 'critical hit', 'critical miss', '2d6', 'defensa'],
    version: RULES_VERSION,
    updated_at: RULES_UPDATED_AT,
  },
  {
    id: 'combat-damage-types',
    category: 'combat',
    section_number: '2.2',
    title_en: 'Normal, Penetrating & Unavoidable Damage',
    title_es: 'Tipos de Daño: Normal, Penetrante e Inevitable',
    summary_es: 'El daño penetrante ignora reductores (salvo Invincible); el daño inevitable no puede reducirse ni evitarse.',
    content_en:
      '- Normal Damage: Can be reduced by reducers (Toughness, Invulnerability, Impervious, Invincible).\n- Penetrating Damage: Cannot be reduced by standard reducers (except Invincible).\n- Unavoidable Damage: Cannot be reduced, transferred, or prevented.',
    content_es:
      '• Daño Normal: puede reducirse con Dureza (-1), Invulnerabilidad (-2), Impenetrable (-2 o 0 con 5-6) o Invencible (-2, máx 3).\n• Daño Penetrante: ignora todos los reductores de daño excepto Invencible (Invincible).\n• Daño Inevitable: no puede ser reducido, evitado ni transferido (ni siquiera por Invencible o Mente Maestra).',
    keywords: ['daño', 'penetrante', 'inevitable', 'reductor', 'invincible', 'toughness'],
    version: RULES_VERSION,
    updated_at: RULES_UPDATED_AT,
  },
  {
    id: 'combat-knockback',
    category: 'combat',
    section_number: '2.3',
    title_en: 'Knockback',
    title_es: 'Empuje (Knockback)',
    summary_es: 'Solo se aplica si un efecto otorga KNOCKBACK. Chocar contra paredes o caer de elevado inflige +1 de daño.',
    content_en:
      'Under current rules, Knockback only occurs when an attack or effect specifically grants KNOCKBACK (such as Force Blast, Quake, or Super Strength). The hit character is pushed back along a straight path; hitting Blocking terrain or falling off Elevated terrain deals 1 knockback damage.',
    content_es:
      'En las reglas actuales, el Empuje (Knockback) NO ocurre automáticamente al sacar dobles: solo ocurre si un poder o habilidad dice explícitamente KNOCKBACK (como Quake, Force Blast o Super Strength).\nSi la figura empujada choca contra terreno bloqueante o cae desde terreno elevado, recibe 1 de daño adicional por Knockback.',
    keywords: ['knockback', 'empuje', 'pared', 'bloqueante', 'elevado'],
    version: RULES_VERSION,
    updated_at: RULES_UPDATED_AT,
  },
  {
    id: 'movement-breakaway',
    category: 'movement',
    section_number: '3.1',
    title_en: 'Break Away & Flight (Carry)',
    title_es: 'Separarse (Break Away), Vuelo y Transporte (Carry)',
    summary_es: 'Para moverte estando adyacente a un rival necesitás 4-6 en 1d6. Las figuras con Vuelo pueden transportar aliados.',
    content_en:
      'If a character begins moving while adjacent to an opposing character, it must roll 1d6 to Break Away (succeeds on 4-6). Characters with the Wing (Flight) symbol have Improved Movement: Elevated, Hindering, Outdoor Blocking, Characters, and may Carry 1 adjacent friendly character of smaller or equal base size.',
    content_es:
      '• Break Away: si empezás a moverte adyacente a un personaje rival, tirá 1d6. Con 4, 5 o 6 te separás y movés normalmente; con 1-3 tu movimiento termina inmediatamente.\n• Vuelo (Ala): otorga Movimiento Mejorado (ignora terreno elevado, difícil, bloqueante exterior y personajes) y permite Transportar (Carry) 1 aliado adyacente que no sea más grande.',
    keywords: ['break away', 'vuelo', 'flight', 'carry', 'transportar', 'movimiento'],
    version: RULES_VERSION,
    updated_at: RULES_UPDATED_AT,
  },
  {
    id: 'terrain-types',
    category: 'terrain',
    section_number: '4.1',
    title_en: 'Terrain Types & Line of Fire',
    title_es: 'Tipos de Terreno y Línea de Visión (Line of Fire)',
    summary_es: 'Verde = Difícil (+1 Def a distancia), Marrón = Bloqueante, Rojo = Elevado, Naranja = Interior/Exterior.',
    content_en:
      '- Hindering (Green): Stops movement upon entering; grants +1 Defense against range attacks.\n- Blocking (Brown): Cannot be entered and blocks Line of Fire.\n- Elevated (Red): Higher level; blocks Line of Fire between different elevations unless on the rim.\n- Water (Blue): Treated as Hindering unless the character has the Dolphin symbol.',
    content_es:
      '• Terreno Difícil / Hindering (Borde Verde): detiene el movimiento al entrar (salvo Movimiento Mejorado) y otorga +1 a la Defensa contra ataques a distancia.\n• Terreno Bloqueante (Borde Marrón): no se puede atravesar y bloquea la línea de visión.\n• Terreno Elevado (Borde Rojo): bloquea línea de visión hacia arriba/abajo salvo que el personaje esté en el borde (rim).\n• Agua (Borde Azul): funciona como terreno difícil salvo para personajes con símbolo Delfín.',
    keywords: ['terreno', 'hindering', 'blocking', 'elevated', 'linea de vision', 'line of fire'],
    version: RULES_VERSION,
    updated_at: RULES_UPDATED_AT,
  },
  {
    id: 'team-theme-teams',
    category: 'team',
    section_number: '5.1',
    title_en: 'Theme Teams & Initiative Bonus',
    title_es: 'Theme Teams (Equipos Temáticos) y Bono de Iniciativa',
    summary_es: 'Con 2+ figuras que compartan keyword ganás bono fijo de +3 en la tirada 2d6 de iniciativa; el ganador elige ir 1ro (zona de inicio) o 2do (mapa).',
    content_en:
      'Comprehensive Rules 2023-2026 (§23.2): If every non-bystander character on your starting force (at least 2 characters) shares a keyword, your force is a Themed Team (the Named vs Generic distinction was retired). When rolling 2d6 for First Player / Initiative, a Themed Team adds a flat +3 bonus regardless of team size (ties are re-rolled). The winner chooses to be First Player (chooses starting area) or Second Player (chooses the map). Note: Themed Team Probability Control (TTPC) was permanently eliminated in 2023 — Probability Control only comes from characters, traits, or equipment that explicitly have it (§21.3b: on a Hit the defender may force a reroll; on a Miss the attacker may reroll their own roll, repeating if both sides have unused Prob users).',
    content_es:
      'Reglamento Oficial 2023–2026 (§23.2): Si todas las figuras de tu fuerza inicial (mínimo 2, sin contar bystanders) comparten al menos 1 keyword (ej. Avengers, X-Men, Gotham City, Batman Family), formás un Equipo Temático (ya no existe diferencia entre Named y Generic):\n• Bono de Iniciativa 2d6: sumás un bono fijo de +3 a tu tirada inicial de 2d6 para definir quién gana la iniciativa (sin importar cuántas figuras tengas; los empates se vuelven a tirar).\n• Elección del Ganador: quien gana la tirada elige si quiere ser 1er Jugador (juega primero y elige su zona de inicio) o 2do Jugador (elige el Mapa).\n• TTPC Eliminado (2023–2026): El antiguo Theme Team Probability Control fue eliminado oficialmente por WizKids; solo podés usar Probability Control con figuras/equipos que tengan el poder (1 vez por turno por figura, Rango mín. 4 y LOF, únicamente en tiradas de ataque 2d6 y Break Away · Regla §21.3b: si el ataque impacta decide el defensor si obliga a re-tirar; si falla decide el atacante si re-tira su propio dado).',
    keywords: ['theme team', 'keyword', 'iniciativa', 'mapa', 'ttpc'],
    version: RULES_VERSION,
    updated_at: RULES_UPDATED_AT,
  },
  {
    id: 'keyphrase-stop-protected',
    category: 'keyphrase',
    section_number: '6.1',
    title_en: 'STOP, PROTECTED & SAFEGUARD',
    title_es: 'Frases Clave: STOP, PROTECTED y SAFEGUARD',
    summary_es: 'STOP detiene el giro del dial al revelarse; PROTECTED evita ser elegido/afectado; SAFEGUARD protege contra poderes específicos.',
    content_en:
      '- STOP: When this click is revealed due to damage from an opponent\'s attack, stop turning the dial.\n- PROTECTED: [Effect]: This character cannot be targeted or affected by that effect (e.g. PROTECTED: Outwit).\n- SAFEGUARD: [Power]: This character cannot be targeted by the listed power and ignores its effects.',
    content_es:
      '• STOP: cuando este clic se revela al recibir daño de un ataque rival, detené inmediatamente el giro del dial (no pierde más clics de ese ataque).\n• PROTECTED: [Efecto]: este personaje no puede ser afectado ni elegido por ese efecto (ej. PROTECTED: Outwit significa que no le pueden anular ese poder).\n• SAFEGUARD: [Poder]: inmunidad total contra el poder indicado.',
    keywords: ['stop', 'protected', 'safeguard', 'keyphrase', 'inmune'],
    version: RULES_VERSION,
    updated_at: RULES_UPDATED_AT,
  },
  {
    id: 'keyphrase-equipment-bystanders-2026',
    category: 'keyphrase',
    section_number: '6.2',
    title_en: 'Streamlined Equipment, Bystander Keywords & One-Shot Cards (2026)',
    title_es: 'Equipamiento Simplificado, Keywords en Bystanders y Cartas One-Shot (2026)',
    summary_es: 'Se retiraron Equip: Friendly / Unequip: KO; todo equipo se suelta al desequipar; los Bystanders heredan las keywords de quien los genera.',
    content_en:
      'Modern Comprehensive Rulebook structural updates:\n- Equipment: Legacy keyphrases "Equip: Friendly" and "Unequip: KO" are retired. Any eligible character can pick up/equip standard equipment, and all equipment is dropped on the map when unequipped.\n- Bystanders: Generated bystanders automatically inherit all keywords of the character that generated them.\n- Minimum Range 4 & Pulse Wave: Outwit, Perplex, Probability Control, Telekinesis, Force Blast, Barrier, Mind Control and Smoke Cloud use Minimum Range 4; Pulse Wave uses a fixed Range of 4; Quake destroys adjacent destructible terrain.',
    content_es:
      'Cambios estructurales vigentes en el Reglamento Comprensivo 2026:\n• Equipamiento simplificado: se eliminaron las frases clave viejas "Equip: Friendly" y "Unequip: KO". Cualquier personaje que cumpla el requisito estándar puede equiparlo, y todo equipamiento cae al mapa al desequiparse.\n• Sinergia de Bystanders: los Bystanders generados heredan automáticamente todas las keywords del personaje que los creó.\n• Rango Mínimo 4 y PAC moderna: Outwit, Perplex, Probability Control, Telekinesis, Force Blast, Barrier, Mind Control y Smoke Cloud usan Rango mínimo 4; Pulse Wave tiene Rango fijo de 4; Quake destruye todo el terreno destructible adyacente.',
    keywords: ['equipamiento', 'equipment', 'bystander', 'one-shot', 'rango 4', 'pulse wave', 'quake', '2026'],
    version: RULES_VERSION,
    updated_at: RULES_UPDATED_AT,
  },
  {
    id: 'formats-overview',
    category: 'formats',
    section_number: '7.1',
    title_en: 'HeroClix Constructed Formats (3-Year Modern Rule)',
    title_es: 'Formatos de Juego: Modern (3 Años), Silver, Golden y Pulp',
    summary_es: 'Modern ahora dura 3 años (300 pts, 3 acc, Sideline de 6, 3 mapas), Silver (era moderna extendida), Golden (todo) y Pulp (C/U/R).',
    content_en:
      '- Modern Age (3-Year Rotation): Main booster sets remain legal for 3 full years (extended from 2 years). Standard competitive parameters: 300 pts, 3 actions, up to 6 Sideline pieces, up to 3 Modern maps.\n- Silver Age: Expanded modern-era card pool with active quarterly Watch List bans.\n- Golden Age: All HeroClix sets ever released.\n- Pulp: Accessible format allowing only Common, Uncommon, and Rare figures, managed with anti-loop Watch List bans.',
    content_es:
      '• Modern Age (Regla de 3 Años): WizKids extendió la vigencia de las expansiones principales de 2 a 3 años completos. Parámetros oficiales de torneo: 300 pts, 3 acciones, hasta 6 elementos en Sideline y hasta 3 mapas legales.\n• Silver Age: formato extendido de la era moderna con Watch List activa.\n• Golden Age: todas las expansiones históricas de HeroClix.\n• Pulp: formato accesible únicamente con figuras Common, Uncommon y Rare, regulado contra bucles infinitos.',
    keywords: ['modern', 'silver', 'golden', 'pulp', 'formato', 'torneo', '3 años', 'sideline'],
    version: RULES_VERSION,
    updated_at: RULES_UPDATED_AT,
  },
  {
    id: 'formats-2027-roadmap',
    category: 'formats',
    section_number: '7.2',
    title_en: 'Quarterly Watch Lists & 2027 Rules Outlook',
    title_es: 'Watch Lists Trimestrales y Panorama Oficial de Reglas 2027',
    summary_es: 'No hay reinicio de reglas anunciado para 2027: rige el Reglamento Comprensivo Julio 2026 + Watch Lists cada 3 meses + rotación Modern de 3 años.',
    content_en:
      'WizKids Organized Play cadence heading into 2027:\n- Living Comprehensive Rulebook: No complete rules overhaul has been announced for 2027; the July 1, 2026 Comprehensive Rulebook and modern PAC remain the official living baseline.\n- Quarterly Watch Lists: Every ~3 months the HeroClix Rules Team issues balance updates, erratas, and targeted bans (e.g., infinite-loop bans in Pulp or competitive search limits such as 5-element Wish Lists).\n- Fall Rotation: Modern Age rotation occurs annually following the HeroClix World Championship under the 3-year legality window.',
    content_es:
      'Estado oficial rumbo a 2027 según WizKids Organized Play:\n• Continuidad del Reglamento 2026: al cierre de 2026 WizKids NO anunció un cambio total o reinicio de reglas para 2027; el Reglamento Comprensivo de julio 2026 y la PAC moderna siguen siendo la base oficial viva.\n• Watch Lists Trimestrales: cada ~3 meses el equipo de reglas publica ajustes de balance, erratas y baneos puntuales para Modern, Silver y Pulp (por ejemplo, baneos contra bucles infinitos en Pulp y límites de 5 elementos declarados para efectos de búsqueda externa en torneo).\n• Rotación 2027: bajo la regla de 3 años de vigencia, la rotación anual de Modern Age se ejecuta después del Mundial de HeroClix en otoño (hemisferio norte).',
    keywords: ['2027', '2026', 'watchlist', 'watch list', 'rotacion', 'rotación', 'mundial', 'errata', 'baneo'],
    version: RULES_VERSION,
    updated_at: RULES_UPDATED_AT,
  },
  {
    id: 'keyphrase-special-mechanics',
    category: 'keyphrase',
    section_number: '6.3',
    title_en: 'Sideline Swaps, Generated Characters/Bystanders, Inherited Technique & Counters',
    title_es: 'Sideline (Return of Bruce Wayne / Shifting Focus), Generadores, Bystanders y Herencia al KO',
    summary_es: 'Reglas prácticas para reemplazos desde Sideline (0 pts), generación de bystanders/reservas sin puntuar (Sgt. Rock, Morlun) y herencia al KO (Inherited Technique en Fight for Gotham City).',
    content_en:
      '- Sideline & Replacement (Return of Bruce Wayne / Shifting Focus / Alter Ego): Sideline characters cost 0 team points (up to 3 per 100 pts, max 15). Replacing puts the new character on the exact same click number and keeps action tokens, while equipped items unequip and drop into the square (Rule 25.2d) and the replaced figure returns to the Sideline.\n- Team-Up Cards (Alternate Character Cards): Blue-header alternate cards that replace a figure\'s standard character card during Force Construction, granting a TEAM-UP trait (often requiring a listed Themed Team). Official Rule: "To use a Team-Up card, no characters on your starting force can share a name." Sideline characters do NOT count as starting force.\n- Legacy Cards: Official companion cards that upgrade older vintage HeroClix miniatures with updated modern point values, keywords, traits, and powers, making that classic figure legal in Modern Age (banned in Pulp). Always follow the Legacy Card over the original card/dial; Legacy Cards are NOT Team-Up cards so they do not enforce the no-duplicate-name rule.\n- Generated Characters & Bystanders (Sgt. Rock Easy Company Soldier / Morlun Inheritors): Generated bystanders and reserve figures spawned by powers normally score 0 Victory Points when KO\'d, inherit the generator\'s keywords where applicable, and obey limits like [MAX 1].\n- Inherited Technique (Fight for Gotham City): When a character with Inherited Technique is KO\'d, its card may be attached to an unequipped friendly character sharing the required keyword (e.g. Martial Artist), granting its Technique special powers for the rest of the game.\n- Named Counter Tokens (Formidable Resolve / Slash / Rally / Bystander KO Tokens): Track special tokens granted when allies or bystanders are KO\'d or on hits; passive token modifiers automatically apply to combat stats, and spendable tokens like Formidable Resolve let Sgt. Rock survive his first KO or grant +1 to all combat values.',
    content_es:
      '• Sideline y Reemplazos (Return of Bruce Wayne / Shifting Focus / Alter Ego): Las figuras en Sideline NO consumen puntos de equipo (hasta 3 cada 100 pts, tope 15). Al reemplazar, la figura entrante se coloca exactamente en el mismo número de clic y conserva sus fichas de acción; por Regla 25.2d cualquier equipamiento equipado se desequipa y cae en esa casilla (se puede re-equipar con POWER +1 ficha), y la figura saliente vuelve a la Sideline.\n• Cartas Team-Up (Team-Up Cards / Cartas Alternativas): Cartas oficiales de borde azul que reemplazan la carta estándar de una figura al armar equipo, otorgando un trait TEAM-UP (generalmente ligado a un Equipo Temático específico). Regla oficial: "Para usar una Carta Team-Up, ningún personaje de tu fuerza inicial puede compartir el mismo nombre exacto." La Sideline NO cuenta como fuerza inicial.\n• Cartas Legacy (Legacy Cards): Cartas oficiales que actualizan miniaturas clásicas antiguas con puntajes, keywords, traits y poderes modernos, volviéndolas legales en Modern Age mientras la expansión Legacy esté vigente (no son legales en Pulp). Sus valores reemplazan los de la carta/dial original y NO imponen la restricción de nombres únicos de las Team-Up Cards.\n• Generación de Personajes y Bystanders (Sgt. Rock → Easy Company Soldier clic #5 · Morlun → Bora & Brix, Daemos, Solus): Los bystanders y reservas generados durante la partida normalmente valen 0 PV al quedar KO y respetan límites como [MAX 1].\n• Inherited Technique (Fight for Gotham City): Al quedar KO una figura con Inherited Technique (ej. Lady Shiva), podés adjuntar su carta a un aliado sin equipar con la keyword indicada (ej. Martial Artist) para que herede y use sus poderes Technique toda la partida.\n• Contadores y Tokens Pasivos al KO (Formidable Resolve / Bystanders / Vengeance): Los tokens generados cuando cae KO un aliado o bystander aplican automáticamente sus modificadores pasivos a los valores de combate o habilitan efectos especiales (como salvar el 1er KO de Sgt. Rock o +1 a todo).',
    keywords: [
      'sideline',
      'team-up',
      'team up',
      'legacy',
      'legacy card',
      'alternate card',
      'return of bruce wayne',
      'shifting focus',
      'bystander',
      'sgt rock',
      'easy company',
      'morlun',
      'inheritor',
      'inherited technique',
      'fight for gotham',
      'formidable resolve',
      'herencia',
    ],
    version: RULES_VERSION,
    updated_at: RULES_UPDATED_AT,
  },
  {
    id: 'core-first-turn-immunity',
    category: 'core',
    section_number: '1.4',
    title_en: 'First Turn Immunity (14.1), One Non-FREE Action Per Character & Effect Durations',
    title_es: 'Inmunidad de Primer Turno (Regla 14.1), 1 Acción por Figura y Duración de Efectos',
    summary_es: 'En los Turnos 1 y 2 las figuras que siguen en su zona de inicio son INMUNES a ataques y efectos; cada figura solo puede hacer 1 acción no-FREE por turno; Poison requiere no haberse movido; Outwit y Perplex duran hasta tu próximo turno.',
    content_en:
      '- First Turn Immunity (Section 14.1): Until both players have completed their first turn (Turns 1 and 2), every character has Immune (cannot be targeted by attacks, opposing effects, or even unavoidable damage) unless it leaves its starting area.\n- One Non-FREE Action Per Character: Each character may be given at most one non-FREE action (MOVE, POWER, CLOSE, RANGE) per turn, regardless of whether it started with 0 or 1 action token.\n- Poison (27.2j): FREE action usable only if the character has not moved or been placed this turn; deals 1 normal damage (reduced by Toughness/Invulnerability/etc.) to adjacent opposing characters.\n- Until Your Next Turn (20.3): Temporary effects like Outwit and Perplex remain active through the opponent\'s turn and expire automatically at the beginning of your next turn.',
    content_es:
      '• Inmunidad de Primer Turno (Regla 14.1): Hasta que ambos jugadores completen su primer turno (Turnos 1 y 2), cada figura que permanezca en su zona de inicio tiene Inmunidad total (no puede ser objetivo de ataques, Outwit, Poison, Force Blast ni daño inevitable). En el Turno 1 el primer jugador solo se posiciona; en el Turno 2 el segundo jugador solo puede atacar figuras del J1 que hayan salido de su zona de inicio. Desde el Turno 3 la inmunidad expira para todos.\n• 1 Acción No-FREE por Personaje por Turno (Regla 1.1): Cada figura puede realizar como máximo UNA acción no-FREE por turno (MOVE, POWER, CLOSE o RANGE), aunque haya empezado con 0 fichas; luego solo puede usar acciones FREE.\n• Veneno (Poison · Regla 27.2j): Solo puede activarse como acción FREE si la figura NO se movió ni fue colocada en este turno, e inflige 1 de daño normal (reducido por Dureza/Invulnerabilidad).\n• Duración "hasta tu próximo turno" (Regla 20.3): Outwit y Perplex se mantienen durante el turno rival y expiran automáticamente al comenzar tu próximo turno.',
    keywords: [
      'first turn immunity',
      'inmunidad de primer turno',
      'turno 1',
      'zona de inicio',
      '1 accion',
      'poison',
      'veneno',
      'outwit',
      'perplex',
      'duracion',
    ],
    version: RULES_VERSION,
    updated_at: RULES_UPDATED_AT,
  },
  {
    id: 'combat-size-giant-colossal-tiny',
    category: 'combat',
    section_number: '2.4',
    title_en: 'Giant, Colossal & Tiny Size Rules (Great Size, Giant Reach, Willpower 3-6, Colossal Stamina & Retaliation)',
    title_es: 'Reglas de Tamaño: Gigantes, Colosales y Diminutos (Great Size, Giant Reach, Willpower 3–6 y Colossal Stamina)',
    summary_es: 'Gigantes y Colosales tienen Great Size (línea de visión mutua sobre terreno y figuras más chicas, Willpower 3–6, Protected: Pulse Wave) y Giant Reach 2/3; Colossal Stamina es regla Legacy/en carta (actuar con 2 fichas recibiendo 1 daño inevitable); Diminutos ganan +1 Defensa a distancia.',
    content_en:
      '- Size Hierarchy: Tiny (0) < Standard (1) < Giant (2) < Colossal (3).\n- Great Size (Giant & Colossal): Lines of fire drawn TO or FROM a Giant or Colossal are NOT blocked by elevated terrain, outdoor blocking terrain, or smaller characters (hindering only applies if the target occupies hindering terrain). Grants Improved Movement over hindering/elevated/outdoor blocking, Protected: Pulse Wave, and built-in Willpower succeeding on 3–6 (1d6) at Beginning of Turn.\n- Giant Reach: Giant characters have Giant Reach: 2 and Colossal characters have Giant Reach: 3 — they can make close attacks up to 2 or 3 squares away ignoring Stealth and elevation differences.\n- Break Away by Size: +1 to Break Away against only smaller characters; AUTOMATIC Break Away (ignoring Plasticity) against characters 2+ sizes smaller (e.g. Colossal vs Standard/Tiny, Giant vs Tiny).\n- Colossal Stamina (Retired / Legacy Trait): Modern Colossal symbols replaced automatic Colossal Stamina with Great Size Willpower (3–6). On legacy figures with Colossal Stamina printed, the character can be given a costed action even with 2 action tokens (no 3rd token placed; after resolutions deal 1 unavoidable damage and do not clear tokens this turn).\n- Colossal Retaliation & Colossal Indifference: Low-point Colossal lines often grant a FREE Colossal Retaliation attack against an opponent that damaged a friendly character since your last turn, paired with Colossal Indifference preventing normal attacks on smaller figures.\n- Tiny Size: +1 Defense against range attacks and can be carried by any larger friendly character.',
    content_es:
      '• Jerarquía de Tamaño: Diminuto (Tiny) < Estándar < Gigante (Giant) < Colosal (Colossal).\n• Great Size (Gigantes y Colosales): Las líneas de visión HACIA o DESDE un Gigante o Colosal NO son bloqueadas por terreno elevado, terreno bloqueante exterior ni personajes más pequeños (el terreno difícil solo da +1 Def si el objetivo está parado adentro). Además tienen Protected: Pulse Wave y Willpower integrada al inicio de turno con éxito de 3–6 en 1d6.\n• Giant Reach (Alcance Cuerpo a Cuerpo): Gigantes tienen Giant Reach: 2 y Colosales tienen Giant Reach: 3 (atacan cuerpo a cuerpo hasta a 2 o 3 casillas, ignorando Stealth y diferencias de elevación).\n• Break Away por Tamaño: +1 a Break Away si todos los rivales adyacentes son 1 tamaño más chicos (Gigante vs Estándar); Break Away AUTOMÁTICO (incluso ignorando Plasticity) si son 2+ tamaños más chicos (Colosal vs Estándar/Tiny, Gigante vs Tiny).\n• Colossal Stamina (Regla Legacy / en carta): En reglas modernas 2021–2026 fue retirada del símbolo Colosal y reemplazada por la Willpower 3–6 de Great Size (que les permite sacarse fichas casi todos los turnos). Si la figura tiene el trait Colossal Stamina impreso (o en partidas Golden/casuales), puede ejecutar una acción con costo incluso teniendo 2 fichas: no recibe 3ra ficha, pero al resolver sufre 1 de daño inevitable y no limpia fichas ese turno.\n• Colossal Retaliation e Indifference: Muchos Colosales en su línea barata tienen un contraataque FREE (Colossal Retaliation) si un rival dañó a un aliado desde tu último turno, y Colossal Indifference que impide ataques normales a figuras más chicas.\n• Tamaño Diminuto (Tiny): +1 a la Defensa contra ataques a distancia y puede ser transportado (Carry) por cualquier aliado más grande.',
    keywords: [
      'colosal',
      'colossal',
      'gigante',
      'giant',
      'great size',
      'giant reach',
      'colossal stamina',
      'colossal retaliation',
      'colossal indifference',
      'tiny',
      'diminuto',
      'tamaño',
      'linea de vision',
      'willpower 3-6',
    ],
    version: RULES_VERSION,
    updated_at: RULES_UPDATED_AT,
  },
];

export const TEAM_ABILITIES: TeamAbility[] = [
  {
    id: 'avengers',
    name_en: 'Avengers',
    name_es: 'Avengers (Vengadores)',
    universe: 'Marvel',
    description_en: 'When this character is given a MOVE action, modify speed +1.',
    description_es: 'Cuando este personaje realiza una acción MOVE, modifica su Velocidad +1.',
  },
  {
    id: 'x-men',
    name_en: 'X-Men',
    name_es: 'X-Men',
    universe: 'Marvel',
    description_en:
      'POWER: Choose an adjacent friendly character with the X-Men team ability. Heal that character 1 click and deal this character 1 unavoidable damage.',
    description_es:
      'POWER: Elige un personaje aliado adyacente con la Team Ability X-Men. Cura 1 clic a ese aliado e inflige 1 de daño inevitable a este personaje.',
  },
  {
    id: 'spider-man',
    name_en: 'Spider-Man',
    name_es: 'Spider-Man',
    universe: 'Marvel',
    description_en: 'Wild Card: This character can copy a copiable team ability possessed by a friendly character.',
    description_es:
      'Wild Card: este personaje puede copiar una Team Ability copiable que posea otro personaje aliado.',
  },
  {
    id: 'mystics',
    name_en: 'Mystics',
    name_es: 'Mystics (Místicos)',
    universe: 'Generic',
    uncopyable: true,
    description_en:
      'Each time this character takes damage from an opposing character\'s attack, after resolutions deal the attacker 1 penetrating damage.',
    description_es:
      'Cada vez que este personaje recibe daño de un ataque rival, después de resolver la acción inflige 1 de daño penetrante al atacante.',
  },
  {
    id: 'power-cosmic',
    name_en: 'Power Cosmic',
    name_es: 'Power Cosmic (Poder Cósmico)',
    universe: 'Marvel',
    uncopyable: true,
    description_en: 'Willpower. SAFEGUARD: Outwit.',
    description_es: 'Otorga Fuerza de Voluntad (Willpower) y SAFEGUARD: Outwit (no le pueden anular poderes).',
  },
  {
    id: 'quintessence',
    name_en: 'Quintessence',
    name_es: 'Quintessence (Quintaesencia)',
    universe: 'DC',
    uncopyable: true,
    description_en: 'Willpower. SAFEGUARD: Outwit.',
    description_es: 'Otorga Fuerza de Voluntad (Willpower) y SAFEGUARD: Outwit.',
  },
  {
    id: 'batman-ally',
    name_en: 'Batman Ally',
    name_es: 'Batman Ally (Aliado de Batman)',
    universe: 'DC',
    description_en: 'This character can use Stealth.',
    description_es: 'Este personaje puede usar Sigilo (Stealth).',
  },
  {
    id: 'batman-enemy',
    name_en: 'Batman Enemy',
    name_es: 'Batman Enemy (Enemigo de Batman)',
    universe: 'DC',
    description_en:
      'When making an attack, this character may replace its attack value with the unmodified attack value of an adjacent friendly character.',
    description_es:
      'Al atacar, puede reemplazar su valor de Ataque por el valor de Ataque sin modificar de un aliado adyacente.',
  },
  {
    id: 'justice-league',
    name_en: 'Justice League',
    name_es: 'Justice League (Liga de la Justicia)',
    universe: 'DC',
    description_en: 'When this character is given a MOVE action, modify speed +1.',
    description_es: 'Cuando este personaje realiza una acción MOVE, modifica su Velocidad +1.',
  },
  {
    id: 'superman-ally',
    name_en: 'Superman Ally',
    name_es: 'Superman Ally (Aliado de Superman)',
    universe: 'DC',
    description_en: 'Improved Targeting: Hindering.',
    description_es: 'Puntería Mejorada: ignora terreno difícil (Hindering) al trazar línea de visión.',
  },
  {
    id: 'shield',
    name_en: 'S.H.I.E.L.D.',
    name_es: 'S.H.I.E.L.D.',
    universe: 'Marvel',
    description_en:
      'Adjacent friendly characters modify range +1. POWER: Choose an adjacent friendly character; it modifies damage +1 for range attacks this turn.',
    description_es:
      'Los aliados adyacentes tienen +1 Rango. POWER: un aliado adyacente modifica +1 su Daño en ataques a distancia este turno.',
  },
  {
    id: 'hydra',
    name_en: 'Hydra',
    name_es: 'Hydra',
    universe: 'Marvel',
    description_en:
      'When an adjacent friendly character makes a range attack, modify the target\'s defense -1.',
    description_es:
      'Cuando un personaje aliado adyacente realiza un ataque a distancia, reduce en -1 la Defensa del objetivo.',
  },
  {
    id: 'police',
    name_en: 'Police',
    name_es: 'Police (Policía)',
    universe: 'Generic',
    description_en:
      'When an adjacent friendly character makes a range attack, modify the target\'s defense -1.',
    description_es:
      'Cuando un personaje aliado adyacente realiza un ataque a distancia, reduce en -1 la Defensa del objetivo.',
  },
  {
    id: 'underworld',
    name_en: 'Underworld',
    name_es: 'Underworld (Inframundo)',
    universe: 'Generic',
    description_en:
      'This character may carry 1 friendly character of equal or fewer points that also has the Underworld team ability.',
    description_es:
      'Puede transportar (Carry) 1 personaje aliado de igual o menor puntaje que también tenga la Team Ability Underworld.',
  },
  {
    id: 'masters-of-evil',
    name_en: 'Masters of Evil',
    name_es: 'Masters of Evil (Amos del Mal)',
    universe: 'Marvel',
    description_en: 'When this character hits with a close attack, after resolutions deal 1 penetrating damage if the target has an action token.',
    description_es: 'Al impactar en cuerpo a cuerpo contra un objetivo con fichas de acción, inflige presión adicional según la versión del set.',
  },
  {
    id: 'sinister-syndicate',
    name_en: 'Sinister Syndicate',
    name_es: 'Sinister Syndicate (Sindicato Siniestro)',
    universe: 'Marvel',
    description_en:
      'This character may replace its attack value with the unmodified attack value of an adjacent friendly character with this team ability.',
    description_es:
      'Puede reemplazar su valor de Ataque por el Ataque impreso de un aliado adyacente con esta misma Team Ability.',
  },
  {
    id: 'fantastic-four',
    name_en: 'Fantastic Four',
    name_es: 'Fantastic Four (Cuatro Fantásticos)',
    universe: 'Marvel',
    description_en:
      'When a friendly character with this team ability is KO\'d, heal all other friendly characters with this team ability 1 click.',
    description_es:
      'Cuando un personaje aliado con esta Team Ability queda KO, cura 1 clic a todos los demás aliados con Fantastic Four.',
  },
  {
    id: 'guardians-of-the-galaxy',
    name_en: 'Guardians of the Galaxy',
    name_es: 'Guardians of the Galaxy (Guardianes de la Galaxia)',
    universe: 'Marvel',
    description_en: 'Improved Targeting: Hindering.',
    description_es: 'Puntería Mejorada: ignora terreno difícil (Hindering) al trazar línea de visión.',
  },
  {
    id: 'defenders',
    name_en: 'Defenders',
    name_es: 'Defenders (Defensores)',
    universe: 'Marvel',
    description_en:
      'When this character is attacked, you may replace its defense value with the printed defense value of an adjacent friendly character that can use this team ability.',
    description_es:
      'Pasivo al ser atacado: puede reemplazar su valor de Defensa impreso por la Defensa impresa de un personaje aliado adyacente que también pueda usar Defenders (luego se aplican modificadores).',
  },
  {
    id: 'justice-society',
    name_en: 'Justice Society',
    name_es: 'Justice Society (Sociedad de la Justicia)',
    universe: 'DC',
    description_en:
      'When this character is attacked, you may replace its defense value with the printed defense value of an adjacent friendly character that can use this team ability.',
    description_es:
      'Pasivo al ser atacado: puede reemplazar su valor de Defensa impreso por la Defensa impresa de un personaje aliado adyacente que también pueda usar Justice Society.',
  },
  {
    id: 'team-player',
    name_en: 'Team Player',
    name_es: 'Team Player (Jugador de Equipo)',
    universe: 'Generic',
    description_en: 'Wild Card: Can copy any copiable team ability on your force.',
    description_es: 'Wild Card: puede copiar cualquier Team Ability copiable de un personaje aliado.',
  },
];
