import { getPacPower } from '@/data/pac-powers';
import {
  DialClick,
  MatchUnitState,
  PowerSlot,
  TeamMember,
  Unit,
} from '@/types/heroclix';

export type DieSides = 6 | 8 | 10 | 12 | 20 | 100;

export const POINT_LIMIT_OPTIONS = [300, 400, 500, 600, 700, 800, 900, 1000] as const;

export interface CoinFlipResult {
  side: 'Cara' | 'Cruz';
  isHeads: boolean;
}

export function flipCoin(): CoinFlipResult {
  const isHeads = Math.random() < 0.5;
  return { side: isHeads ? 'Cara' : 'Cruz', isHeads };
}

export interface MultiDiceResult {
  sides: DieSides;
  count: number;
  modifier: number;
  rolls: number[];
  rawTotal: number;
  total: number;
}

export function rollDie(sides: number = 6): number {
  const safeSides = Math.max(2, Math.floor(sides));
  return Math.floor(Math.random() * safeSides) + 1;
}

export function rollMultiDice(
  sides: DieSides,
  count: number,
  modifier = 0
): MultiDiceResult {
  const safeCount = Math.max(1, Math.min(20, Math.floor(count)));
  const rolls: number[] = [];
  for (let i = 0; i < safeCount; i++) {
    rolls.push(rollDie(sides));
  }
  const rawTotal = rolls.reduce((acc, r) => acc + r, 0);
  return {
    sides,
    count: safeCount,
    modifier,
    rolls,
    rawTotal,
    total: rawTotal + modifier,
  };
}

export function applyDamageWithStopRule(
  dial: Pick<DialClick, 'click' | 'is_stop_click'>[],
  currentClick: number,
  damageAmount: number
): { nextClick: number; hitStopClick: number | null; isKO: boolean } {
  const maxClicks = dial.length;
  if (currentClick > maxClicks || damageAmount <= 0) {
    return {
      nextClick: Math.min(maxClicks + 1, Math.max(1, currentClick)),
      hitStopClick: null,
      isKO: currentClick > maxClicks,
    };
  }

  let next = currentClick;
  let hitStopClick: number | null = null;

  for (let step = 0; step < damageAmount; step++) {
    next += 1;
    if (next > maxClicks) {
      next = maxClicks + 1;
      break;
    }
    const revealed = dial.find((d) => d.click === next);
    if (revealed?.is_stop_click) {
      hitStopClick = next;
      break;
    }
  }

  return {
    nextClick: next,
    hitStopClick,
    isKO: next > maxClicks,
  };
}

export function applyClearingPhase(units: MatchUnitState[]): {
  units: MatchUnitState[];
  clearedCount: number;
  clearedNames: string[];
} {
  let clearedCount = 0;
  const clearedNames: string[] = [];
  const nextUnits = units.map((u) => {
    if (u.isKO) {
      return {
        ...u,
        actedThisTurn: false,
        usedFreePowersThisTurn: [],
      };
    }
    const shouldClear = !u.actedThisTurn && u.actionTokens > 0;
    if (shouldClear) {
      clearedCount += 1;
      clearedNames.push(u.name);
    }
    return {
      ...u,
      actionTokens: (shouldClear ? 0 : u.actionTokens) as 0 | 1 | 2,
      actedThisTurn: false,
      usedFreePowersThisTurn: [],
    };
  });
  return { units: nextUnits, clearedCount, clearedNames };
}

export function calculateThemeTeam(
  members: Pick<TeamMember, 'keywords'>[],
  pointLimit: number
): {
  sharedKeywords: string[];
  initiativeBonus: number;
  ttpcUses: number;
} {
  if (members.length < 2) {
    return { sharedKeywords: [], initiativeBonus: 0, ttpcUses: 0 };
  }
  const firstSet = new Set(members[0].keywords);
  const sharedKeywords = Array.from(firstSet).filter((kw) =>
    members.every((m) => m.keywords.includes(kw))
  );
  if (sharedKeywords.length === 0) {
    return { sharedKeywords: [], initiativeBonus: 0, ttpcUses: 0 };
  }
  return {
    sharedKeywords,
    initiativeBonus: members.length,
    ttpcUses: Math.max(1, Math.floor(pointLimit / 100)),
  };
}

export interface ActiveDialPowerIds {
  speed?: string;
  attack?: string;
  defense?: string;
  damage?: string;
}

export function getActivePowerIds(
  clickData: DialClick | null,
  outwittedSlots: PowerSlot[] = []
): ActiveDialPowerIds {
  if (!clickData) return {};
  const result: ActiveDialPowerIds = {};
  for (const slot of ['speed', 'attack', 'defense', 'damage'] as const) {
    if (outwittedSlots.includes(slot)) continue;
    const cell = clickData[slot];
    if (cell.color === 'white') continue;
    const pac = getPacPower(slot, cell.color, cell.power_id);
    if (pac) {
      result[slot] = pac.id;
    }
  }
  return result;
}

export interface EffectiveCombatStats {
  speed: number;
  attack: number;
  defense: number;
  damage: number;
  range: number;
  targets: number;
}

export function getEffectiveCombatStats(
  unit: Unit,
  matchUnit: MatchUnitState
): EffectiveCombatStats {
  const click = unit.dial.find((d) => d.click === matchUnit.currentClick) ?? unit.dial[0];
  const mods = matchUnit.modifiers ?? { speed: 0, attack: 0, defense: 0, damage: 0 };
  const val = (raw: number | '★' | null | undefined, mod: number) =>
    typeof raw === 'number' ? Math.max(0, raw + mod) : 0;

  return {
    speed: val(click?.speed.value, mods.speed),
    attack: val(click?.attack.value, mods.attack),
    defense: val(click?.defense.value, mods.defense),
    damage: val(click?.damage.value, mods.damage),
    range: unit.range ?? 0,
    targets: Math.max(1, unit.targets ?? 1),
  };
}

export function calculateDefenderEffectiveDefense(
  defenderUnit: Unit,
  defenderState: MatchUnitState,
  attackKind: 'close' | 'range'
): { defense: number; bonuses: string[] } {
  const stats = getEffectiveCombatStats(defenderUnit, defenderState);
  const click =
    defenderUnit.dial.find((d) => d.click === defenderState.currentClick) ?? null;
  const active = getActivePowerIds(click, defenderState.outwittedSlots);

  let defense = stats.defense;
  const bonuses: string[] = [];

  if (attackKind === 'range' && defenderState.inHindering) {
    defense += 1;
    bonuses.push('+1 Terreno Difícil');
  }
  if (attackKind === 'range' && active.defense === 'energy_shield_deflection') {
    defense += 2;
    bonuses.push('+2 Escudo de Energía');
  }
  if (attackKind === 'close' && active.defense === 'combat_reflexes') {
    defense += 2;
    bonuses.push('+2 Reflejos de Combate');
  }

  return { defense, bonuses };
}

export function calculateDamageAfterReducers(
  rawDamage: number,
  isPenetrating: boolean,
  defenderClick: DialClick | null,
  defenderOutwittedSlots: PowerSlot[] = [],
  imperviousEvaded = false
): { finalDamage: number; reducerNote: string | null } {
  const dmg = Math.max(0, rawDamage);
  if (dmg === 0) return { finalDamage: 0, reducerNote: null };

  const active = getActivePowerIds(defenderClick, defenderOutwittedSlots);
  const defPower = active.defense;

  if (defPower === 'invincible') {
    const reduced = Math.max(0, Math.min(3, dmg) - 2);
    return {
      finalDamage: reduced,
      reducerNote: isPenetrating
        ? 'Invencible reduce daño penetrante en 2 (máx. 3 antes de reducir)'
        : 'Invencible reduce daño en 2 (máx. 3 antes de reducir)',
    };
  }

  if (isPenetrating) {
    return {
      finalDamage: dmg,
      reducerNote: defPower ? 'Daño penetrante ignora reductores normales' : null,
    };
  }

  if (defPower === 'impervious') {
    if (imperviousEvaded) {
      return { finalDamage: 0, reducerNote: 'Impenetrable (5-6): daño reducido a 0' };
    }
    return {
      finalDamage: Math.max(0, dmg - 2),
      reducerNote: 'Impenetrable reduce el daño en 2',
    };
  }

  if (defPower === 'invulnerability') {
    return {
      finalDamage: Math.max(0, dmg - 2),
      reducerNote: 'Invulnerabilidad reduce el daño en 2',
    };
  }

  if (defPower === 'toughness') {
    return {
      finalDamage: Math.max(0, dmg - 1),
      reducerNote: 'Dureza reduce el daño en 1',
    };
  }

  return { finalDamage: dmg, reducerNote: null };
}

export type ContextualActionKind = 'FREE' | 'MOVE' | 'CLOSE' | 'RANGE' | 'POWER' | 'TRAIT' | 'SPECIAL';

export type ActionRollHint = 'none' | 'd6' | '2d6' | 'coin' | 'break_away';

export interface ContextualUnitAction {
  id: string;
  kind: ContextualActionKind;
  label: string;
  description: string;
  costsActionToken: boolean;
  canExecute: boolean;
  disabledReason?: string;
  requiresTarget: 'none' | 'enemy' | 'ally' | 'any';
  attackKind?: 'close' | 'range';
  isPenetrating?: boolean;
  powerId?: string;
  rollHint?: ActionRollHint;
  hasAutoBreakAway?: boolean;
  hasPlasticity?: boolean;
}

export function detectTextRollHint(text: string): ActionRollHint {
  const lower = text.toLowerCase();
  if (/\b(flip a coin|coin flip|moneda|cara o cruz|50%)\b/.test(lower)) {
    return 'coin';
  }
  if (/\b2d6\b/.test(lower)) {
    return '2d6';
  }
  if (/\b(roll a d6|roll d6|1d6|d6|on a [1-6]-[1-6]|con [45]-6|con 5 o 6|con 4, 5 o 6)\b/.test(lower)) {
    return 'd6';
  }
  return 'none';
}

export function getAvailableUnitActions(
  unit: Unit,
  matchUnit: MatchUnitState
): ContextualUnitAction[] {
  const actions: ContextualUnitAction[] = [];
  if (matchUnit.isKO) return actions;

  const click = unit.dial.find((d) => d.click === matchUnit.currentClick) ?? null;
  const active = getActivePowerIds(click, matchUnit.outwittedSlots);
  const stats = getEffectiveCombatStats(unit, matchUnit);
  const usedFree = new Set(matchUnit.usedFreePowersThisTurn ?? []);
  const canTakeCosted = matchUnit.actionTokens < 2;
  const exhaustedReason = 'Agotada (2 fichas de acción)';

  const halfSpeed = Math.ceil(stats.speed / 2);
  const hasMoveThrough = Boolean(
    unit.improved_abilities?.some(
      (ia) =>
        ia.type === 'movement' &&
        ia.codes.some((c) => c.toLowerCase().includes('character') || c.toLowerCase().includes('move through'))
    )
  );
  const hasAutoBreakAway =
    active.speed === 'leap_climb' ||
    active.speed === 'phasing_teleport' ||
    active.speed === 'hypersonic_speed' ||
    hasMoveThrough;
  const hasPlasticity = active.speed === 'plasticity';

  // Beginning / FREE powers from current click
  if (active.damage === 'leadership') {
    const used = usedFree.has('leadership');
    actions.push({
      id: 'leadership',
      kind: 'FREE',
      label: 'Ejecutar Liderazgo (1d6)',
      description: 'Inicio de turno: +1 acción total. Con 5-6 retira 1 ficha a un aliado adyacente de menor costo.',
      costsActionToken: false,
      canExecute: !used,
      disabledReason: used ? 'Ya ejecutado este turno' : undefined,
      requiresTarget: 'ally',
      powerId: 'leadership',
    });
  }

  if (active.defense === 'willpower' && matchUnit.actionTokens > 0) {
    const used = usedFree.has('willpower');
    actions.push({
      id: 'willpower',
      kind: 'FREE',
      label: 'Fuerza de Voluntad (1d6)',
      description: 'Inicio de turno: lanza 1d6; con 5-6 retira 1 ficha de acción de esta figura.',
      costsActionToken: false,
      canExecute: !used,
      disabledReason: used ? 'Ya lanzada este turno' : undefined,
      requiresTarget: 'none',
      powerId: 'willpower',
    });
  }

  if (active.attack === 'poison') {
    const used = usedFree.has('poison');
    actions.push({
      id: 'poison',
      kind: 'FREE',
      label: 'Veneno (Poison)',
      description: 'FREE: Inflige 1 de daño a cada personaje rival adyacente.',
      costsActionToken: false,
      canExecute: !used,
      disabledReason: used ? 'Ya usado este turno' : undefined,
      requiresTarget: 'enemy',
      powerId: 'poison',
    });
  }

  if (active.speed === 'sidestep') {
    const used = usedFree.has('sidestep');
    actions.push({
      id: 'sidestep',
      kind: 'FREE',
      label: 'Paso Lateral (Sidestep)',
      description: 'FREE: Mueve hasta 2 casillas sin recibir ficha de acción.',
      costsActionToken: false,
      canExecute: !used,
      disabledReason: used ? 'Ya usado este turno' : undefined,
      requiresTarget: 'none',
      powerId: 'sidestep',
    });
  }

  if (active.damage === 'outwit') {
    const used = usedFree.has('outwit');
    actions.push({
      id: 'outwit',
      kind: 'FREE',
      label: 'Anular (Outwit · Rango mín. 4)',
      description: 'FREE (Rango mínimo 4): Elige un rival en alcance y LOF para anular un poder hasta tu próximo turno.',
      costsActionToken: false,
      canExecute: !used,
      disabledReason: used ? 'Ya usado este turno' : undefined,
      requiresTarget: 'enemy',
      powerId: 'outwit',
    });
  }

  if (active.damage === 'perplex') {
    const used = usedFree.has('perplex');
    actions.push({
      id: 'perplex',
      kind: 'FREE',
      label: 'Perplejidad (Perplex · Rango mín. 4)',
      description: 'FREE (Rango mínimo 4): Modifica +1 o -1 un valor de combate (Daño solo +1) en alcance y LOF.',
      costsActionToken: false,
      canExecute: !used,
      disabledReason: used ? 'Ya usado este turno' : undefined,
      requiresTarget: 'any',
      powerId: 'perplex',
    });
  }

  // Standard & Speed-Power Movement / Attack combos
  actions.push({
    id: 'break_away',
    kind: 'FREE',
    label: hasAutoBreakAway
      ? 'Break Away (Automático)'
      : hasPlasticity
      ? 'Break Away (1d6 +2 Plasticity)'
      : 'Break Away (1d6 · 4-6)',
    description: hasAutoBreakAway
      ? 'Se separa automáticamente de rivales adyacentes gracias a su poder/movimiento mejorado.'
      : hasPlasticity
      ? 'Lanza 1d6 + 2 (éxito con 2-6) para separarse de un rival adyacente.'
      : 'Si está adyacente a un rival, lanza 1d6 (éxito con 4-6) antes de moverse.',
    costsActionToken: false,
    canExecute: true,
    requiresTarget: 'none',
    rollHint: 'break_away',
    hasAutoBreakAway,
    hasPlasticity,
  });

  actions.push({
    id: 'move',
    kind: 'MOVE',
    label: `Mover (${stats.speed} cas.)`,
    description: `MOVE: Desplaza la figura hasta ${stats.speed} casillas y añade 1 ficha de acción.`,
    costsActionToken: true,
    canExecute: canTakeCosted,
    disabledReason: !canTakeCosted ? exhaustedReason : undefined,
    requiresTarget: 'none',
  });

  if (active.speed === 'charge') {
    actions.push({
      id: 'charge',
      kind: 'POWER',
      label: `Carga (${halfSpeed} cas. + Ataque CLOSE)`,
      description: `POWER: Mueve hasta ${halfSpeed} casillas (½ Vel) y realiza un ataque cuerpo a cuerpo.`,
      costsActionToken: true,
      canExecute: canTakeCosted,
      disabledReason: !canTakeCosted ? exhaustedReason : undefined,
      requiresTarget: 'enemy',
      attackKind: 'close',
      powerId: 'charge',
    });
  }

  if (active.speed === 'running_shot' && stats.range > 0) {
    actions.push({
      id: 'running_shot',
      kind: 'POWER',
      label: `Disparo en Carrera (${halfSpeed} cas. + RANGE)`,
      description: `POWER: Mueve hasta ${halfSpeed} casillas (½ Vel) y realiza un ataque a distancia (Rango ${stats.range}).`,
      costsActionToken: true,
      canExecute: canTakeCosted,
      disabledReason: !canTakeCosted ? exhaustedReason : undefined,
      requiresTarget: 'enemy',
      attackKind: 'range',
      powerId: 'running_shot',
    });
  }

  if (active.speed === 'hypersonic_speed') {
    actions.push({
      id: 'hypersonic_speed',
      kind: 'POWER',
      label: `Velocidad Hipersónica (${stats.speed} cas. + Ataque)`,
      description: `POWER: Mueve hasta ${stats.speed} casillas, ataca (cuerpo a cuerpo o distancia) y completa movimiento.`,
      costsActionToken: true,
      canExecute: canTakeCosted,
      disabledReason: !canTakeCosted ? exhaustedReason : undefined,
      requiresTarget: 'enemy',
      attackKind: stats.range > 0 ? 'range' : 'close',
      powerId: 'hypersonic_speed',
    });
  }

  if (active.speed === 'flurry') {
    actions.push({
      id: 'flurry',
      kind: 'CLOSE',
      label: 'Ráfaga (Flurry · 2 Ataques CLOSE)',
      description: 'CLOSE: Realiza hasta dos ataques cuerpo a cuerpo consecutivos.',
      costsActionToken: true,
      canExecute: canTakeCosted,
      disabledReason: !canTakeCosted ? exhaustedReason : undefined,
      requiresTarget: 'enemy',
      attackKind: 'close',
      powerId: 'flurry',
    });
  }

  if (active.speed === 'phasing_teleport') {
    actions.push({
      id: 'phasing_teleport',
      kind: 'MOVE',
      label: `Fase / Teletransporte (${stats.speed} cas.)`,
      description: `MOVE: Mueve hasta ${stats.speed} casillas ignorando terreno y personajes (Break Away auto).`,
      costsActionToken: true,
      canExecute: canTakeCosted,
      disabledReason: !canTakeCosted ? exhaustedReason : undefined,
      requiresTarget: 'none',
      powerId: 'phasing_teleport',
    });
  }

  // Standard CLOSE Attack (with Exploit Weakness / Close Combat Expert / Blades awareness)
  const hasExploit = active.damage === 'exploit_weakness';
  const hasCCE = active.damage === 'close_combat_expert';
  actions.push({
    id: 'close_attack',
    kind: 'CLOSE',
    label: hasExploit
      ? `Ataque CLOSE + Explotar Debilidad (Penetrante)`
      : hasCCE
      ? `Ataque CLOSE (+1 ATQ / +1 DAÑ CCE)`
      : `Ataque Cuerpo a Cuerpo (ATQ ${stats.attack} · DAÑ ${stats.damage})`,
    description: hasExploit
      ? 'CLOSE: El daño de este ataque es penetrante (ignora reductores estándar).'
      : 'CLOSE: Lanza 2d6 + Ataque contra Defensa de un rival adyacente.',
    costsActionToken: true,
    canExecute: canTakeCosted,
    disabledReason: !canTakeCosted ? exhaustedReason : undefined,
    requiresTarget: 'enemy',
    attackKind: 'close',
    isPenetrating: hasExploit,
    powerId: hasExploit ? 'exploit_weakness' : hasCCE ? 'close_combat_expert' : undefined,
  });

  // Standard RANGE Attack (if unit has range > 0)
  if (stats.range > 0) {
    const hasPenBlast = active.attack === 'penetrating_psychic_blast';
    const hasRCE = active.damage === 'ranged_combat_expert';
    actions.push({
      id: 'range_attack',
      kind: 'RANGE',
      label: hasPenBlast
        ? `Rayo Psíquico Penetrante (Rango ${stats.range})`
        : hasRCE
        ? `Ataque RANGE (+1 ATQ / +1 DAÑ RCE)`
        : `Ataque a Distancia (Rango ${stats.range} · ${stats.targets} obj.)`,
      description: hasPenBlast
        ? 'RANGE: Ataque a distancia con daño penetrante (ignora reductores estándar).'
        : `RANGE: Lanza 2d6 + Ataque (${stats.attack}) hasta ${stats.range} casillas.`,
      costsActionToken: true,
      canExecute: canTakeCosted,
      disabledReason: !canTakeCosted ? exhaustedReason : undefined,
      requiresTarget: 'enemy',
      attackKind: 'range',
      isPenetrating: hasPenBlast,
      powerId: hasPenBlast ? 'penetrating_psychic_blast' : hasRCE ? 'ranged_combat_expert' : undefined,
    });
  }

  // Special Attack / Defense / Damage POWER actions
  if (active.attack === 'pulse_wave') {
    actions.push({
      id: 'pulse_wave',
      kind: 'RANGE',
      label: 'Onda de Pulso (Pulse Wave · Rango fijo 4)',
      description: 'RANGE (Rango fijo 4): Ignora poderes de los demás en alcance. Inflige 1 de daño a cada objetivo (o impreso si es 1 solo).',
      costsActionToken: true,
      canExecute: canTakeCosted,
      disabledReason: !canTakeCosted ? exhaustedReason : undefined,
      requiresTarget: 'enemy',
      attackKind: 'range',
      isPenetrating: true,
      powerId: 'pulse_wave',
    });
  }

  if (active.attack === 'quake') {
    actions.push({
      id: 'quake',
      kind: 'CLOSE',
      label: 'Terremoto (Quake)',
      description: 'CLOSE: Ataca a todos los rivales adyacentes (2 daño + Knockback) y destruye todo el terreno destructible adyacente.',
      costsActionToken: true,
      canExecute: canTakeCosted,
      disabledReason: !canTakeCosted ? exhaustedReason : undefined,
      requiresTarget: 'enemy',
      attackKind: 'close',
      powerId: 'quake',
    });
  }

  if (active.attack === 'incapacitate') {
    actions.push({
      id: 'incapacitate',
      kind: stats.range > 0 ? 'RANGE' : 'CLOSE',
      label: 'Incapacitar (Incapacitate)',
      description: 'Coloca 1 ficha de acción al objetivo golpeado (o 1 daño penetrante si ya tiene 2 fichas).',
      costsActionToken: true,
      canExecute: canTakeCosted,
      disabledReason: !canTakeCosted ? exhaustedReason : undefined,
      requiresTarget: 'enemy',
      attackKind: stats.range > 0 ? 'range' : 'close',
      powerId: 'incapacitate',
    });
  }

  if (active.attack === 'mind_control') {
    actions.push({
      id: 'mind_control',
      kind: stats.range > 0 ? 'RANGE' : 'CLOSE',
      label: 'Control Mental (Mind Control)',
      description: 'Si impacta, el objetivo se vuelve aliado temporal para mover o atacar.',
      costsActionToken: true,
      canExecute: canTakeCosted,
      disabledReason: !canTakeCosted ? exhaustedReason : undefined,
      requiresTarget: 'enemy',
      attackKind: stats.range > 0 ? 'range' : 'close',
      powerId: 'mind_control',
    });
  }

  if (active.attack === 'telekinesis') {
    actions.push({
      id: 'telekinesis',
      kind: 'POWER',
      label: 'Telequinesis (TK · Rango mín. 4)',
      description: 'POWER (Rango mínimo 4): Coloca un aliado u objeto en alcance y línea de visión en otra casilla en rango.',
      costsActionToken: true,
      canExecute: canTakeCosted,
      disabledReason: !canTakeCosted ? exhaustedReason : undefined,
      requiresTarget: 'ally',
      powerId: 'telekinesis',
    });
  }

  if (active.speed === 'force_blast') {
    actions.push({
      id: 'force_blast',
      kind: 'POWER',
      label: 'Onda de Fuerza (Force Blast · Rango mín. 4)',
      description: 'POWER (Rango mínimo 4): Empuja (Knockback) 1d6 casillas a un rival en alcance y LOF.',
      costsActionToken: true,
      canExecute: canTakeCosted,
      disabledReason: !canTakeCosted ? exhaustedReason : undefined,
      requiresTarget: 'enemy',
      powerId: 'force_blast',
    });
  }

  if (active.defense === 'regeneration') {
    actions.push({
      id: 'regeneration',
      kind: 'POWER',
      label: 'Regeneración (1d6 - 2 clics)',
      description: 'POWER: Lanza 1d6, resta 2 (mín. 0) y cura automáticamente esa cantidad de clics.',
      costsActionToken: true,
      canExecute: canTakeCosted && matchUnit.currentClick > 1,
      disabledReason: !canTakeCosted
        ? exhaustedReason
        : matchUnit.currentClick <= 1
        ? 'Ya está en clic 1'
        : undefined,
      requiresTarget: 'none',
      powerId: 'regeneration',
    });
  }

  if (active.damage === 'support') {
    actions.push({
      id: 'support',
      kind: 'POWER',
      label: 'Apoyo / Curar Aliado (1d6 - 2)',
      description: 'POWER: Lanza 1d6 y cura a un aliado adyacente (resultado - 2, mín. 1 si nadie está trabado).',
      costsActionToken: true,
      canExecute: canTakeCosted,
      disabledReason: !canTakeCosted ? exhaustedReason : undefined,
      requiresTarget: 'ally',
      powerId: 'support',
    });
  }

  if (active.defense === 'barrier') {
    actions.push({
      id: 'barrier',
      kind: 'POWER',
      label: 'Barrera (Barrier)',
      description: 'POWER: Coloca hasta 4 marcadores de terreno bloqueante hasta tu próximo turno.',
      costsActionToken: true,
      canExecute: canTakeCosted,
      disabledReason: !canTakeCosted ? exhaustedReason : undefined,
      requiresTarget: 'none',
      powerId: 'barrier',
    });
  }

  if (active.attack === 'smoke_cloud') {
    const used = usedFree.has('smoke_cloud');
    actions.push({
      id: 'smoke_cloud',
      kind: 'FREE',
      label: 'Nube de Humo (Smoke Cloud · Rango mín. 4)',
      description: 'FREE (Rango mínimo 4): Coloca hasta 6 marcadores de terreno difícil (-1 ATQ a rivales dentro).',
      costsActionToken: false,
      canExecute: !used,
      disabledReason: used ? 'Ya usado este turno' : undefined,
      requiresTarget: 'none',
      powerId: 'smoke_cloud',
    });
  }

  // Active Special Powers (white boxes on THIS current click, if not outwitted)
  if (click) {
    const outwitted = new Set(matchUnit.outwittedSlots ?? []);
    const seenSp = new Set<string>();
    for (const slot of ['speed', 'attack', 'defense', 'damage'] as const) {
      if (outwitted.has(slot)) continue;
      const cell = click[slot];
      if (cell.color === 'white' && cell.special_power_id && !seenSp.has(cell.special_power_id)) {
        seenSp.add(cell.special_power_id);
        const sp = unit.special_powers.find((s) => s.id === cell.special_power_id);
        if (sp) {
          const textForHint = `${sp.description_en} ${sp.description_es ?? ''}`;
          const isFreeOrPassive = /\bFREE:/i.test(textForHint) || !/\b(POWER|CLOSE|RANGE|MOVE):/i.test(textForHint);
          actions.push({
            id: `special:${sp.id}`,
            kind: 'SPECIAL',
            label: `✦ ${sp.name_es ?? sp.name_en}`,
            description: sp.description_es ?? sp.description_en,
            costsActionToken: !isFreeOrPassive,
            canExecute: isFreeOrPassive || canTakeCosted,
            disabledReason: !isFreeOrPassive && !canTakeCosted ? exhaustedReason : undefined,
            requiresTarget: 'none',
            rollHint: detectTextRollHint(textForHint),
          });
        }
      }
    }
  }

  // Unit Traits (always active across the dial)
  for (const trait of unit.traits) {
    const textForHint = `${trait.description_en} ${trait.description_es ?? ''}`;
    const isCosted = /\b(POWER|CLOSE|RANGE|MOVE):/i.test(textForHint) && !/\bFREE:/i.test(textForHint);
    actions.push({
      id: `trait:${trait.id}`,
      kind: 'TRAIT',
      label: `★ ${trait.name_es ?? trait.name_en}`,
      description: trait.description_es ?? trait.description_en,
      costsActionToken: isCosted,
      canExecute: !isCosted || canTakeCosted,
      disabledReason: isCosted && !canTakeCosted ? exhaustedReason : undefined,
      requiresTarget: 'none',
      rollHint: detectTextRollHint(textForHint),
    });
  }

  return actions;
}
