import { PacPower, PowerColor, PowerSlot } from '@/types/heroclix';

export const SLOT_LABELS_ES: Record<PowerSlot, string> = {
  speed: 'Velocidad',
  attack: 'Ataque',
  defense: 'Defensa',
  damage: 'Daño',
};

export interface PowerColorStyle {
  bg: string;
  text: string;
  border: string;
  ring: string;
  labelEs: string;
}

export const POWER_COLOR_STYLES: Record<PowerColor, PowerColorStyle> = {
  red: {
    bg: 'bg-clix-red',
    text: 'text-white',
    border: 'border-red-400',
    ring: 'ring-red-500/40',
    labelEs: 'Rojo',
  },
  orange: {
    bg: 'bg-clix-orange',
    text: 'text-white',
    border: 'border-orange-400',
    ring: 'ring-orange-500/40',
    labelEs: 'Naranja',
  },
  yellow: {
    bg: 'bg-clix-yellow',
    text: 'text-slate-950',
    border: 'border-yellow-300',
    ring: 'ring-yellow-400/40',
    labelEs: 'Amarillo',
  },
  lightgreen: {
    bg: 'bg-clix-lightgreen',
    text: 'text-slate-950',
    border: 'border-lime-300',
    ring: 'ring-lime-400/40',
    labelEs: 'Verde Claro',
  },
  darkgreen: {
    bg: 'bg-clix-darkgreen',
    text: 'text-white',
    border: 'border-green-500',
    ring: 'ring-green-500/40',
    labelEs: 'Verde Oscuro',
  },
  lightblue: {
    bg: 'bg-clix-lightblue',
    text: 'text-slate-950',
    border: 'border-sky-300',
    ring: 'ring-sky-400/40',
    labelEs: 'Celeste',
  },
  darkblue: {
    bg: 'bg-clix-darkblue',
    text: 'text-white',
    border: 'border-blue-400',
    ring: 'ring-blue-500/40',
    labelEs: 'Azul Oscuro',
  },
  purple: {
    bg: 'bg-clix-purple',
    text: 'text-white',
    border: 'border-purple-400',
    ring: 'ring-purple-500/40',
    labelEs: 'Violeta',
  },
  pink: {
    bg: 'bg-clix-pink',
    text: 'text-white',
    border: 'border-pink-400',
    ring: 'ring-pink-500/40',
    labelEs: 'Rosa',
  },
  brown: {
    bg: 'bg-clix-brown',
    text: 'text-white',
    border: 'border-amber-600',
    ring: 'ring-amber-600/40',
    labelEs: 'Marrón',
  },
  black: {
    bg: 'bg-clix-black',
    text: 'text-white',
    border: 'border-slate-500',
    ring: 'ring-slate-400/40',
    labelEs: 'Negro',
  },
  gray: {
    bg: 'bg-clix-gray',
    text: 'text-white',
    border: 'border-slate-400',
    ring: 'ring-slate-400/40',
    labelEs: 'Gris',
  },
  white: {
    bg: 'bg-clix-white',
    text: 'text-slate-950',
    border: 'border-sky-400',
    ring: 'ring-sky-400/50',
    labelEs: 'Blanco (Especial)',
  },
  none: {
    bg: 'bg-surface-800',
    text: 'text-slate-200',
    border: 'border-surface-600',
    ring: 'ring-slate-500/30',
    labelEs: 'Sin poder',
  },
};

const PAC_VERSION = 'PAC 2026';

export const PAC_POWERS: PacPower[] = [
  // ===================== SPEED (12) =====================
  {
    id: 'flurry',
    slot: 'speed',
    color: 'red',
    name_en: 'Flurry',
    name_es: 'Ráfaga (Flurry)',
    action_type: 'CLOSE',
    summary_es: 'Realiza hasta 2 ataques cuerpo a cuerpo.',
    description_en: 'CLOSE: Make up to two close attacks.',
    description_es: 'CLOSE: Realiza hasta dos ataques cuerpo a cuerpo.',
    version: PAC_VERSION,
  },
  {
    id: 'leap_climb',
    slot: 'speed',
    color: 'orange',
    name_en: 'Leap/Climb',
    name_es: 'Saltar/Trepar (Leap/Climb)',
    action_type: 'PASIVO',
    summary_es: 'Ignora terreno elevado, difícil y personajes al moverse.',
    description_en:
      'Improved Movement: Elevated, Hindering, Outdoor Blocking, Characters. When this character uses MOVE, it breaks away automatically and can move through squares adjacent to or occupied by opposing characters.',
    description_es:
      'Movimiento Mejorado: ignora terreno elevado, difícil, bloqueante exterior y personajes. Se separa (Break Away) automáticamente al moverse y puede atravesar casillas ocupadas o adyacentes a rivales.',
    version: PAC_VERSION,
  },
  {
    id: 'phasing_teleport',
    slot: 'speed',
    color: 'yellow',
    name_en: 'Phasing/Teleport',
    name_es: 'Intangibilidad/Teletransporte (Phasing/Teleport)',
    action_type: 'MOVE',
    summary_es: 'Mueve ignorando todo terreno y personajes; se separa automáticamente.',
    description_en:
      'MOVE: Improved Movement: Elevated, Blocking, Hindering, Characters. Automatically breaks away and can carry characters.',
    description_es:
      'MOVE: Movimiento Mejorado: ignora terreno elevado, bloqueante, difícil y personajes. Se separa automáticamente y puede transportar aliados.',
    version: PAC_VERSION,
  },
  {
    id: 'earthbound_neutralized',
    slot: 'speed',
    color: 'lightgreen',
    name_en: 'Earthbound/Neutralized',
    name_es: 'Anclado/Neutralizado (Earthbound/Neutralized)',
    action_type: 'PASIVO',
    summary_es: 'Pierde símbolos de movimiento mejorado y habilidades de equipo copiables.',
    description_en:
      'This character loses Improved Movement, Improved Targeting, Flight, and all Team Abilities (except uncopyable ones).',
    description_es:
      'Este personaje pierde Movimiento Mejorado, Puntería Mejorada, Vuelo y todas las Team Abilities copiables.',
    version: PAC_VERSION,
  },
  {
    id: 'charge',
    slot: 'speed',
    color: 'darkgreen',
    name_en: 'Charge',
    name_es: 'Carga (Charge)',
    action_type: 'POWER',
    summary_es: 'Mueve hasta la mitad de su Velocidad y realiza un ataque cuerpo a cuerpo.',
    description_en:
      'POWER: Halve speed. Move, then CLOSE as FREE. This character cannot be knocked back.',
    description_es:
      'POWER: Divide tu Velocidad a la mitad (redondeando hacia arriba), muévete y luego realiza una acción CLOSE como FREE. Inmune a Knockback.',
    version: PAC_VERSION,
  },
  {
    id: 'mind_control',
    slot: 'speed',
    color: 'lightblue',
    name_en: 'Mind Control',
    name_es: 'Control Mental (Mind Control)',
    action_type: 'CLOSE / RANGE',
    summary_es: 'Toma el control de un rival golpeado para moverlo o atacar a sus aliados.',
    description_en:
      'CLOSE/RANGE: Minimum range value 4. Make a close/range attack. Instead of normal damage, a hit character becomes friendly to your force, may move up to half its speed and/or make an attack, then reverts to its original force.',
    description_es:
      'CLOSE/RANGE (Rango mínimo 4): Realiza un ataque. En lugar de infligir daño normal, cada rival golpeado pasa a ser aliado temporalmente: puedes moverlo hasta la mitad de su Velocidad y/o realizar un ataque, y luego vuelve a su fuerza original.',
    version: PAC_VERSION,
  },
  {
    id: 'plasticity',
    slot: 'speed',
    color: 'darkblue',
    name_en: 'Plasticity',
    name_es: 'Plasticidad (Plasticity)',
    action_type: 'PASIVO',
    summary_es: 'Dificulta que rivales se separen (-2) y facilita tu propio Break Away (+2).',
    description_en:
      'This character adds +2 to break away rolls. Opposing characters adjacent to this character subtract -2 from break away rolls and automatically stop moving when moving adjacent to this character.',
    description_es:
      'Suma +2 a tus tiradas de separación (Break Away). Los rivales adyacentes restan -2 a sus tiradas de Break Away y detienen su movimiento automáticamente al quedar adyacentes a este personaje.',
    version: PAC_VERSION,
  },
  {
    id: 'force_blast',
    slot: 'speed',
    color: 'purple',
    name_en: 'Force Blast',
    name_es: 'Onda de Fuerza (Force Blast)',
    action_type: 'POWER / PASIVO',
    summary_es: 'Empuja (Knockback) a un rival en rango mínimo 4 o en ataques.',
    description_en:
      'POWER: Minimum range value 4. Roll a d6 and knock back a target opposing character within range and line of fire equal to the result. Also, KNOCKBACK on attacks.',
    description_es:
      'POWER (Rango mínimo 4): Lanza 1d6 y empuja (Knockback) a un personaje rival objetivo dentro de alcance y línea de visión tantas casillas como el resultado. Además, otorga Knockback en tus ataques.',
    version: PAC_VERSION,
  },
  {
    id: 'sidestep',
    slot: 'speed',
    color: 'pink',
    name_en: 'Sidestep',
    name_es: 'Paso Lateral (Sidestep)',
    action_type: 'FREE',
    summary_es: 'Muévete hasta 2 casillas como acción gratuita.',
    description_en: 'FREE: Move up to 2 squares.',
    description_es: 'FREE: Muévete hasta 2 casillas.',
    version: PAC_VERSION,
  },
  {
    id: 'hypersonic_speed',
    slot: 'speed',
    color: 'brown',
    name_en: 'Hypersonic Speed',
    name_es: 'Velocidad Hipersónica (Hypersonic Speed)',
    action_type: 'POWER',
    summary_es: 'Mueve, ataca a mitad de camino y termina de moverte.',
    description_en:
      'POWER: Move, then make an attack, then move up to your remaining speed value. Automatically breaks away and can move through squares adjacent to opposing characters.',
    description_es:
      'POWER: Muévete, realiza un ataque (cuerpo a cuerpo o a distancia) durante el recorrido y termina de moverte con las casillas restantes. Se separa automáticamente.',
    version: PAC_VERSION,
  },
  {
    id: 'stealth',
    slot: 'speed',
    color: 'black',
    name_en: 'Stealth',
    name_es: 'Sigilo (Stealth)',
    action_type: 'PASIVO',
    summary_es: 'Bloquea líneas de visión si ocupa terreno difícil (Hindering).',
    description_en:
      'When it is not your turn, hindered lines of fire drawn to this character are blocked.',
    description_es:
      'Cuando no es tu turno, las líneas de visión obstaculizadas (Hindering) trazadas hacia este personaje quedan bloqueadas.',
    version: PAC_VERSION,
  },
  {
    id: 'running_shot',
    slot: 'speed',
    color: 'gray',
    name_en: 'Running Shot',
    name_es: 'Disparo en Carrera (Running Shot)',
    action_type: 'POWER',
    summary_es: 'Mueve hasta la mitad de su Velocidad y realiza un ataque a distancia.',
    description_en: 'POWER: Halve speed. Move, then RANGE as FREE.',
    description_es:
      'POWER: Divide tu Velocidad a la mitad (redondeando hacia arriba), muévete y luego realiza una acción RANGE como FREE.',
    version: PAC_VERSION,
  },

  // ===================== ATTACK (12) =====================
  {
    id: 'blades_claws_fangs',
    slot: 'attack',
    color: 'red',
    name_en: 'Blades/Claws/Fangs',
    name_es: 'Cuchillas/Garras/Colmillos (Blades/Claws/Fangs)',
    action_type: 'ATAQUE',
    summary_es: 'En ataque cuerpo a cuerpo, lanza 1d6 para reemplazar el daño base.',
    description_en:
      'When this character hits and would deal normal damage during a CLOSE action, you may roll a d6. Deal damage equal to the result instead of normal damage (minimum 1).',
    description_es:
      'Cuando golpees con una acción CLOSE y vayas a infligir daño normal, puedes lanzar 1d6 y reemplazar el daño por el resultado obtenido.',
    version: PAC_VERSION,
  },
  {
    id: 'energy_explosion',
    slot: 'attack',
    color: 'orange',
    name_en: 'Energy Explosion',
    name_es: 'Explosión de Energía (Energy Explosion)',
    action_type: 'RANGE',
    summary_es: 'Ataque a distancia que golpea también a rivales adyacentes al objetivo.',
    description_en:
      'RANGE: Make a range attack, and all other characters adjacent to an original target also become targets. Hit characters are dealt 2 damage instead of normal damage.',
    description_es:
      'RANGE: Realiza un ataque a distancia; todos los personajes rivales adyacentes a un objetivo original también son atacados. Los personajes golpeados reciben 2 de daño en lugar del daño normal.',
    version: PAC_VERSION,
  },
  {
    id: 'pulse_wave',
    slot: 'attack',
    color: 'yellow',
    name_en: 'Pulse Wave',
    name_es: 'Onda de Pulso (Pulse Wave)',
    action_type: 'RANGE',
    summary_es: 'Rango fijo de 4; ignora poderes y habilidades en área e inflige daño fijo.',
    description_en:
      'RANGE: Range value becomes 4. Other characters within range can\'t use powers or abilities for this action. Make a range attack targeting all characters within range (1 damage to each hit) or a single target for printed damage.',
    description_es:
      'RANGE (Rango fijo 4): El rango pasa a ser 4. Los demás personajes dentro de ese alcance no pueden usar poderes ni habilidades durante esta acción. Ataca a todos los personajes en alcance (1 de daño a cada golpeado) o a un único objetivo por daño impreso.',
    version: PAC_VERSION,
  },
  {
    id: 'quake',
    slot: 'attack',
    color: 'lightgreen',
    name_en: 'Quake',
    name_es: 'Terremoto (Quake)',
    action_type: 'CLOSE',
    summary_es: 'Ataca a todos los rivales adyacentes (2 daño + Knockback) y destruye terreno destructible adyacente.',
    description_en:
      'CLOSE: Make a close attack targeting all opposing characters this character can target. Each hit character is dealt 2 damage instead of normal damage and knocked back. Also destroys all adjacent destructible terrain.',
    description_es:
      'CLOSE: Realiza un ataque cuerpo a cuerpo contra todos los personajes rivales adyacentes. Cada rival golpeado recibe 2 de daño y es empujado (Knockback). Además, destruye automáticamente todo el terreno destructible adyacente.',
    version: PAC_VERSION,
  },
  {
    id: 'super_strength',
    slot: 'attack',
    color: 'darkgreen',
    name_en: 'Super Strength',
    name_es: 'Súper Fuerza (Super Strength)',
    action_type: 'PASIVO',
    summary_es: 'Puede recoger y usar objetos pesados (Heavy) y terreno destructible.',
    description_en:
      'This character can pick up and hold heavy objects and gains KNOCKBACK during close attacks.',
    description_es:
      'Este personaje puede levantar y sostener objetos pesados y gana Knockback en sus ataques cuerpo a cuerpo.',
    version: PAC_VERSION,
  },
  {
    id: 'incapacitate',
    slot: 'attack',
    color: 'lightblue',
    name_en: 'Incapacitate',
    name_es: 'Incapacitar (Incapacitate)',
    action_type: 'CLOSE / RANGE',
    summary_es: 'En lugar de daño, coloca 1 ficha de acción al rival (o 1 daño penetrante si ya tiene 2).',
    description_en:
      'CLOSE/RANGE: Make an attack. Instead of normal damage, give each hit character an action token; if it already has 2 action tokens, deal it 1 penetrating damage instead.',
    description_es:
      'CLOSE/RANGE: Realiza un ataque. En lugar de daño normal, dale 1 ficha de acción a cada rival golpeado (si ya tiene 2 fichas de acción, inflige 1 de daño penetrante).',
    version: PAC_VERSION,
  },
  {
    id: 'penetrating_psychic_blast',
    slot: 'attack',
    color: 'darkblue',
    name_en: 'Penetrating/Psychic Blast',
    name_es: 'Rayo Penetrante/Psíquico (Penetrating/Psychic Blast)',
    action_type: 'RANGE',
    summary_es: 'Ataque a distancia que inflige daño penetrante (ignora reductores).',
    description_en:
      'RANGE: Make a range attack. Damage dealt by this attack is penetrating damage.',
    description_es:
      'RANGE: Realiza un ataque a distancia. El daño infligido por este ataque es daño penetrante (no puede ser reducido).',
    version: PAC_VERSION,
  },
  {
    id: 'smoke_cloud',
    slot: 'attack',
    color: 'purple',
    name_en: 'Smoke Cloud',
    name_es: 'Nube de Humo (Smoke Cloud)',
    action_type: 'FREE',
    summary_es: 'Coloca hasta 6 marcadores de terreno difícil que restan -1 al Ataque rival.',
    description_en:
      'FREE: Minimum range value 4. Place up to 6 Hindering terrain markers in distinct squares within range. Opposing characters occupying these markers modify attack -1.',
    description_es:
      'FREE (Rango mínimo 4): Coloca hasta 6 marcadores de terreno difícil en casillas dentro de alcance hasta tu próximo turno. Los rivales sobre esos marcadores tienen -1 al Ataque.',
    version: PAC_VERSION,
  },
  {
    id: 'precision_strike',
    slot: 'attack',
    color: 'pink',
    name_en: 'Precision Strike',
    name_es: 'Golpe de Precisión (Precision Strike)',
    action_type: 'PASIVO',
    summary_es: 'Tu daño no puede reducirse por debajo de 1 y penaliza Super Senses (-1).',
    description_en:
      'Damage from this character\'s attacks can\'t be reduced below 1. When this character attacks a single target, opposing characters subtract -1 from their Super Senses rolls.',
    description_es:
      'El daño de los ataques de este personaje no puede reducirse por debajo de 1. Al atacar un único objetivo, los rivales restan -1 a sus tiradas de Super Senses.',
    version: PAC_VERSION,
  },
  {
    id: 'poison',
    slot: 'attack',
    color: 'brown',
    name_en: 'Poison',
    name_es: 'Veneno (Poison)',
    action_type: 'FREE',
    summary_es: 'Al inicio de tu turno, inflige 1 de daño a todos los rivales adyacentes.',
    description_en:
      'FREE: If this character hasn\'t moved or been placed this turn, deal 1 damage to all adjacent opposing characters.',
    description_es:
      'FREE: Si este personaje no se ha movido ni ha sido colocado este turno, inflige 1 de daño a todos los personajes rivales adyacentes.',
    version: PAC_VERSION,
  },
  {
    id: 'steal_energy',
    slot: 'attack',
    color: 'black',
    name_en: 'Steal Energy',
    name_es: 'Robar Energía (Steal Energy)',
    action_type: 'PASIVO',
    summary_es: 'Cuando infliges daño en cuerpo a cuerpo, curas 1 clic.',
    description_en:
      'When this character hits and damages an opposing character with a close attack, after resolutions heal this character 1 click.',
    description_es:
      'Cuando este personaje golpee e inflija daño a un rival con un ataque cuerpo a cuerpo, después de resolver la acción cura 1 clic a este personaje.',
    version: PAC_VERSION,
  },
  {
    id: 'telekinesis',
    slot: 'attack',
    color: 'gray',
    name_en: 'Telekinesis',
    name_es: 'Telequinesis (Telekinesis)',
    action_type: 'POWER',
    summary_es: 'Recoloca un personaje aliado u objeto en rango mínimo 4.',
    description_en:
      'POWER: Minimum range value 4. Place one target friendly character or object within range and line of fire into another square within range (min. 4) and line of fire.',
    description_es:
      'POWER (Rango mínimo 4): Elige un personaje aliado u objeto dentro de alcance y línea de visión, y colócalo en otra casilla dentro de alcance (mín. 4 casillas) y línea de visión.',
    version: PAC_VERSION,
  },

  // ===================== DEFENSE (12) =====================
  {
    id: 'super_senses',
    slot: 'defense',
    color: 'red',
    name_en: 'Super Senses',
    name_es: 'Súper Sentidos (Super Senses)',
    action_type: 'DEFENSA',
    summary_es: 'Al ser golpeado, lanza 1d6: con 5-6 evades el ataque por completo.',
    description_en:
      'When this character would be hit by an attack, roll a d6. On a 5-6, this character evades the attack.',
    description_es:
      'Cuando este personaje vaya a ser golpeado por un ataque, lanza 1d6. Con un resultado de 5 o 6, evade el ataque por completo.',
    version: PAC_VERSION,
  },
  {
    id: 'toughness',
    slot: 'defense',
    color: 'orange',
    name_en: 'Toughness',
    name_es: 'Dureza (Toughness)',
    action_type: 'PASIVO',
    summary_es: 'Reduce el daño recibido en 1.',
    description_en: 'Reduce damage taken by 1.',
    description_es: 'Reduce el daño recibido en 1.',
    version: PAC_VERSION,
  },
  {
    id: 'defend',
    slot: 'defense',
    color: 'yellow',
    name_en: 'Defend',
    name_es: 'Defender (Defend)',
    action_type: 'PASIVO',
    summary_es: 'Los aliados adyacentes pueden usar el valor de Defensa impreso de este personaje.',
    description_en:
      'Adjacent friendly characters may replace their defense value with this character\'s unmodified defense value.',
    description_es:
      'Los personajes aliados adyacentes pueden reemplazar su valor de Defensa por el valor de Defensa sin modificar de este personaje.',
    version: PAC_VERSION,
  },
  {
    id: 'combat_reflexes',
    slot: 'defense',
    color: 'lightgreen',
    name_en: 'Combat Reflexes',
    name_es: 'Reflejos de Combate (Combat Reflexes)',
    action_type: 'PASIVO',
    summary_es: '+2 a la Defensa contra ataques cuerpo a cuerpo e inmune a Knockback.',
    description_en:
      'Modify defense +2 against close attacks. This character cannot be knocked back.',
    description_es:
      'Modifica la Defensa +2 contra ataques cuerpo a cuerpo. Este personaje no puede ser empujado (Knockback).',
    version: PAC_VERSION,
  },
  {
    id: 'energy_shield_deflection',
    slot: 'defense',
    color: 'darkgreen',
    name_en: 'Energy Shield/Deflection',
    name_es: 'Escudo de Energía/Desvío (Energy Shield/Deflection)',
    action_type: 'PASIVO',
    summary_es: '+2 a la Defensa contra ataques a distancia.',
    description_en: 'Modify defense +2 against range attacks.',
    description_es: 'Modifica la Defensa +2 contra ataques a distancia.',
    version: PAC_VERSION,
  },
  {
    id: 'barrier',
    slot: 'defense',
    color: 'lightblue',
    name_en: 'Barrier',
    name_es: 'Barrera (Barrier)',
    action_type: 'POWER',
    summary_es: 'Coloca hasta 4 marcadores de terreno bloqueante dentro de alcance.',
    description_en:
      'POWER: Minimum range value 4. Place up to 4 Blocking terrain markers in distinct squares within range until your next turn.',
    description_es:
      'POWER (Rango mínimo 4): Coloca hasta 4 marcadores de terreno bloqueante en casillas distintas dentro de alcance hasta tu próximo turno.',
    version: PAC_VERSION,
  },
  {
    id: 'mastermind',
    slot: 'defense',
    color: 'darkblue',
    name_en: 'Mastermind',
    name_es: 'Mente Maestra (Mastermind)',
    action_type: 'DEFENSA',
    summary_es: 'Transfiere el daño recibido a un aliado adyacente de igual o menor costo.',
    description_en:
      'When this character would be hit by an opponent\'s attack that deals damage, you may choose an adjacent friendly character of equal or fewer points (that wouldn\'t be hit). That character is hit instead.',
    description_es:
      'Cuando este personaje vaya a ser golpeado por un ataque rival que inflija daño, puedes transferir el golpe a un personaje aliado adyacente de igual o menor costo en puntos.',
    version: PAC_VERSION,
  },
  {
    id: 'willpower',
    slot: 'defense',
    color: 'purple',
    name_en: 'Willpower',
    name_es: 'Fuerza de Voluntad (Willpower)',
    action_type: 'INICIO DE TURNO',
    summary_es: 'Al inicio de tu turno, lanza 1d6: con 5-6 retiras 1 ficha de acción.',
    description_en:
      'At the beginning of your turn, you may roll a d6. On a 5-6, remove an action token from this character.',
    description_es:
      'Al inicio de tu turno, puedes lanzar 1d6. Con un resultado de 5 o 6, retira 1 ficha de acción de este personaje.',
    version: PAC_VERSION,
  },
  {
    id: 'invincible',
    slot: 'defense',
    color: 'pink',
    name_en: 'Invincible',
    name_es: 'Invencible (Invincible)',
    action_type: 'PASIVO',
    summary_es: 'Reduce el daño en 2 (incluye penetrante) y recibe máximo 3 de daño por ataque.',
    description_en:
      'Reduce damage taken by 2 (including penetrating damage). This character can take a maximum of 3 damage from any single attack.',
    description_es:
      'Reduce el daño recibido en 2 (incluso daño penetrante). Además, este personaje solo puede recibir un máximo de 3 de daño de un mismo ataque.',
    version: PAC_VERSION,
  },
  {
    id: 'impervious',
    slot: 'defense',
    color: 'brown',
    name_en: 'Impervious',
    name_es: 'Impenetrable (Impervious)',
    action_type: 'PASIVO',
    summary_es: 'Reduce daño en 2; además lanza 1d6 y con 5-6 reduce el daño a 0.',
    description_en:
      'Reduce damage taken by 2. Also, when this character would take damage from an attack, roll a d6: on a 5-6, reduce damage taken to 0.',
    description_es:
      'Reduce el daño recibido en 2. Además, al recibir daño de un ataque lanza 1d6: con 5 o 6, reduces todo el daño a 0.',
    version: PAC_VERSION,
  },
  {
    id: 'regeneration',
    slot: 'defense',
    color: 'black',
    name_en: 'Regeneration',
    name_es: 'Regeneración (Regeneration)',
    action_type: 'POWER',
    summary_es: 'Lanza 1d6, resta 2 (mínimo 0) y cura esa cantidad de clics.',
    description_en: 'POWER: Roll a d6. Heal a number of clicks equal to the result minus 2.',
    description_es:
      'POWER: Lanza 1d6 y cura a este personaje tantos clics como el resultado menos 2 (mínimo 0).',
    version: PAC_VERSION,
  },
  {
    id: 'invulnerability',
    slot: 'defense',
    color: 'gray',
    name_en: 'Invulnerability',
    name_es: 'Invulnerabilidad (Invulnerability)',
    action_type: 'PASIVO',
    summary_es: 'Reduce el daño recibido en 2.',
    description_en: 'Reduce damage taken by 2.',
    description_es: 'Reduce el daño recibido en 2.',
    version: PAC_VERSION,
  },

  // ===================== DAMAGE (12) =====================
  {
    id: 'ranged_combat_expert',
    slot: 'damage',
    color: 'red',
    name_en: 'Ranged Combat Expert',
    name_es: 'Experto en Combate a Distancia (Ranged Combat Expert)',
    action_type: 'PASIVO',
    summary_es: '+1 Ataque y +1 Daño en ataques a distancia.',
    description_en: 'Modify attack +1 and damage +1 during range attacks.',
    description_es: 'Modifica el Ataque +1 y el Daño +1 durante ataques a distancia.',
    version: PAC_VERSION,
  },
  {
    id: 'battle_fury',
    slot: 'damage',
    color: 'orange',
    name_en: 'Battle Fury',
    name_es: 'Furia de Batalla (Battle Fury)',
    action_type: 'PASIVO',
    summary_es: 'Ignora Shape Change y Mind Control; no puede realizar ataques a distancia.',
    description_en:
      'This character can\'t make range attacks or be given Incapacitate tokens, ignores Shape Change, and is SAFEGUARD: Mind Control.',
    description_es:
      'Este personaje no puede realizar ataques a distancia, ignora Shape Change, no puede ser transportado y tiene SAFEGUARD: Control Mental.',
    version: PAC_VERSION,
  },
  {
    id: 'support',
    slot: 'damage',
    color: 'yellow',
    name_en: 'Support',
    name_es: 'Apoyo (Support)',
    action_type: 'POWER',
    summary_es: 'Cura a un personaje aliado adyacente (1d6 - 2 clics).',
    description_en:
      'POWER: Choose an adjacent friendly character. Roll a d6 and heal that character equal to the result minus 2 (minimum 1 if neither character is adjacent to an opposing character).',
    description_es:
      'POWER: Elige un personaje aliado adyacente. Lanza 1d6 y cura a ese aliado tantos clics como el resultado menos 2 (si ninguno está adyacente a un rival, cura al menos 1 clic).',
    version: PAC_VERSION,
  },
  {
    id: 'exploit_weakness',
    slot: 'damage',
    color: 'lightgreen',
    name_en: 'Exploit Weakness',
    name_es: 'Explotar Debilidad (Exploit Weakness)',
    action_type: 'CLOSE',
    summary_es: 'Ataque cuerpo a cuerpo que inflige daño penetrante.',
    description_en:
      'CLOSE: Make a close attack. Damage dealt by this attack is penetrating damage.',
    description_es:
      'CLOSE: Realiza un ataque cuerpo a cuerpo. El daño infligido por este ataque es daño penetrante.',
    version: PAC_VERSION,
  },
  {
    id: 'enhancement',
    slot: 'damage',
    color: 'darkgreen',
    name_en: 'Enhancement',
    name_es: 'Potenciar (Enhancement)',
    action_type: 'PASIVO',
    summary_es: 'Los aliados adyacentes reciben +1 Daño en ataques a distancia.',
    description_en: 'Adjacent friendly characters modify damage +1 while making a range attack.',
    description_es:
      'Los personajes aliados adyacentes modifican su Daño +1 cuando realizan un ataque a distancia.',
    version: PAC_VERSION,
  },
  {
    id: 'probability_control',
    slot: 'damage',
    color: 'lightblue',
    name_en: 'Probability Control',
    name_es: 'Control de Probabilidad (Probability Control)',
    action_type: 'REACCION',
    summary_es: 'Una vez por turno, obliga a repetir una tirada de dados (Rango mínimo 4).',
    description_en:
      'Once per turn, Minimum range value 4. You may reroll a target character\'s attack roll or break away roll within range and line of fire.',
    description_es:
      'Una vez por turno (Rango mínimo 4): puedes obligar a repetir una tirada de ataque o Break Away de un personaje objetivo dentro de alcance y línea de visión.',
    version: PAC_VERSION,
  },
  {
    id: 'shape_change',
    slot: 'damage',
    color: 'darkblue',
    name_en: 'Shape Change',
    name_es: 'Cambio de Forma (Shape Change)',
    action_type: 'DEFENSA',
    summary_es: 'Al ser elegido objetivo de un ataque, lanza 1d6: con 5-6 no puede elegirte.',
    description_en:
      'When this character would be targeted by an attack, roll a d6. On a 5-6, the attacker can\'t target this character for this attack and may choose another target.',
    description_es:
      'Cuando este personaje vaya a ser elegido como objetivo de un ataque, lanza 1d6. Con 5 o 6, el atacante no puede elegirte como objetivo y debe elegir otro si es posible.',
    version: PAC_VERSION,
  },
  {
    id: 'close_combat_expert',
    slot: 'damage',
    color: 'purple',
    name_en: 'Close Combat Expert',
    name_es: 'Experto en Combate Cuerpo a Cuerpo (Close Combat Expert)',
    action_type: 'PASIVO',
    summary_es: '+1 Ataque y +1 Daño en ataques cuerpo a cuerpo.',
    description_en: 'Modify attack +1 and damage +1 during close attacks.',
    description_es: 'Modifica el Ataque +1 y el Daño +1 durante ataques cuerpo a cuerpo.',
    version: PAC_VERSION,
  },
  {
    id: 'empower',
    slot: 'damage',
    color: 'pink',
    name_en: 'Empower',
    name_es: 'Fortalecer (Empower)',
    action_type: 'PASIVO',
    summary_es: 'Los aliados adyacentes reciben +1 Daño en ataques cuerpo a cuerpo.',
    description_en: 'Adjacent friendly characters modify damage +1 while making a close attack.',
    description_es:
      'Los personajes aliados adyacentes modifican su Daño +1 cuando realizan un ataque cuerpo a cuerpo.',
    version: PAC_VERSION,
  },
  {
    id: 'perplex',
    slot: 'damage',
    color: 'brown',
    name_en: 'Perplex',
    name_es: 'Perplejidad (Perplex)',
    action_type: 'FREE',
    summary_es: 'Modifica +1 o -1 un valor de combate (Daño solo +1) con Rango mínimo 4.',
    description_en:
      'FREE: Minimum range value 4. Choose a target character within range and line of fire. Modify one of its combat values +1 or -1 (damage can only be modified +1) until your next turn.',
    description_es:
      'FREE (Rango mínimo 4): Elige un personaje dentro de alcance y línea de visión. Modifica uno de sus valores de combate +1 o -1 (el Daño solo puede modificarse +1) hasta tu próximo turno.',
    version: PAC_VERSION,
  },
  {
    id: 'outwit',
    slot: 'damage',
    color: 'black',
    name_en: 'Outwit',
    name_es: 'Anular (Outwit)',
    action_type: 'FREE',
    summary_es: 'Cancela un poder estándar o especial de un rival (Rango mínimo 4).',
    description_en:
      'FREE: Minimum range value 4. Choose a target opposing character within range and line of fire and a standard or special power it can use. That character can\'t use that power until your next turn.',
    description_es:
      'FREE (Rango mínimo 4): Elige un personaje rival dentro de alcance y línea de visión y un poder estándar o especial que pueda usar. No podrá usar ese poder hasta tu próximo turno.',
    version: PAC_VERSION,
  },
  {
    id: 'leadership',
    slot: 'damage',
    color: 'gray',
    name_en: 'Leadership',
    name_es: 'Liderazgo (Leadership)',
    action_type: 'INICIO DE TURNO',
    summary_es: '+1 acción por turno y al inicio de tu turno (5-6) quita 1 ficha a un aliado adyacente.',
    description_en:
      'Increase your Action Total by +1 (max +1 from Leadership). At the beginning of your turn, roll a d6: on a 5-6, remove an action token from an adjacent friendly character of equal or fewer points.',
    description_es:
      'Aumenta tu total de acciones por turno en +1 (no acumulable). Al inicio de tu turno lanza 1d6: con 5 o 6, retira 1 ficha de acción de un personaje aliado adyacente de igual o menor puntaje.',
    version: PAC_VERSION,
  },
];

export const PAC_BY_ID: Record<string, PacPower> = PAC_POWERS.reduce<Record<string, PacPower>>(
  (acc, power) => {
    acc[power.id] = power;
    return acc;
  },
  {}
);

// Compatibility alias used by some HCUnits datasets
if (PAC_BY_ID.energy_shield_deflection) {
  PAC_BY_ID.energy_shield = PAC_BY_ID.energy_shield_deflection;
}

export function getPacPower(
  slot: PowerSlot,
  color: PowerColor,
  powerId?: string
): PacPower | undefined {
  if (powerId && PAC_BY_ID[powerId]) {
    return PAC_BY_ID[powerId];
  }
  if (color === 'white' || color === 'none') {
    return undefined;
  }
  return PAC_POWERS.find((p) => p.slot === slot && p.color === color);
}
