import { getActiveEquipmentBonuses } from '@/lib/equipment-effects';
import { getActivePowerIds } from '@/lib/match-rules';
import { MapObject, MapObjectKind, MatchUnitState, Unit } from '@/types/heroclix';

export interface MapObjectPreset {
  kind: MapObjectKind;
  name: string;
  description: string;
  requiresSuperStrength: boolean;
  closeDamageBonus: number;
  throwRange: number;
  throwDamage: number;
  destroyOnUse: boolean;
  turnsIntoDebris?: boolean;
  indestructible?: boolean;
  consumeHealClicks?: number;
  consumeBuffNote?: string;
}

export const MAP_OBJECT_PRESETS: MapObjectPreset[] = [
  {
    kind: 'light',
    name: 'Objeto Ligero',
    description:
      'Cualquier figura puede levantarlo al moverse o usar Sidestep. +1 daño en ataque CLOSE o arrojable a Rango 8 (2 daño). Se destruye al usarse en ataque.',
    requiresSuperStrength: false,
    closeDamageBonus: 1,
    throwRange: 8,
    throwDamage: 2,
    destroyOnUse: true,
  },
  {
    kind: 'heavy',
    name: 'Objeto Pesado',
    description:
      'Requiere Super Strength (Super Fuerza) para levantarlo y sostenerlo. +2 daño en ataque CLOSE o arrojable a Rango 6 (3 daño). Se destruye al usarse.',
    requiresSuperStrength: true,
    closeDamageBonus: 2,
    throwRange: 6,
    throwDamage: 3,
    destroyOnUse: true,
  },
  {
    kind: 'terrain_marker',
    name: 'Terreno Bloqueante (Marcador)',
    description:
      'Regla Moderna 2026: requiere Super Strength. +2 daño en ataque CLOSE de terreno o arrojable a Rango 6 (3 daño). Al destruirse deja un marcador de Escombros (Debris / Terreno Difícil).',
    requiresSuperStrength: true,
    closeDamageBonus: 2,
    throwRange: 6,
    throwDamage: 3,
    destroyOnUse: true,
    turnsIntoDebris: true,
  },
  {
    kind: 'consumable',
    name: 'Botiquín / Suero del Mapa',
    description:
      'Objeto consumible del mapa: cualquier figura puede recogerlo y consumirlo (FREE) para curar 1 clic. Se destruye al consumirse.',
    requiresSuperStrength: false,
    closeDamageBonus: 0,
    throwRange: 0,
    throwDamage: 0,
    destroyOnUse: true,
    consumeHealClicks: 1,
  },
  {
    kind: 'consumable',
    name: 'Celda de Energía (Consumible)',
    description:
      'Objeto consumible del mapa: al consumirlo (FREE) otorga +1 Ataque y +1 Daño hasta tu próximo turno. Se destruye al usarse.',
    requiresSuperStrength: false,
    closeDamageBonus: 0,
    throwRange: 0,
    throwDamage: 0,
    destroyOnUse: true,
    consumeBuffNote: '+1 ATQ y +1 DAÑ hasta tu próximo turno',
  },
  {
    kind: 'light',
    name: 'Objeto Especial (Indestructible)',
    description:
      'Objeto especial del mapa con palabra clave Indestructible: no puede ser destruido por acciones de Destruir terreno/objetos (solo al usarse en ataque o por su propio efecto).',
    requiresSuperStrength: false,
    closeDamageBonus: 1,
    throwRange: 8,
    throwDamage: 2,
    destroyOnUse: true,
    indestructible: true,
  },
];

export function createDefaultMatchMapObjects(): MapObject[] {
  const make = (preset: MapObjectPreset, suffix: string, label?: string): MapObject => ({
    id: `mapobj-${preset.kind}-${suffix}`,
    kind: preset.kind,
    name: label ?? preset.name,
    description: preset.description,
    requiresSuperStrength: preset.requiresSuperStrength,
    closeDamageBonus: preset.closeDamageBonus,
    throwRange: preset.throwRange,
    throwDamage: preset.throwDamage,
    destroyOnUse: preset.destroyOnUse,
    turnsIntoDebris: preset.turnsIntoDebris,
    indestructible: preset.indestructible,
    consumeHealClicks: preset.consumeHealClicks,
    consumeBuffNote: preset.consumeBuffNote,
    status: 'on_map',
  });

  return [
    make(MAP_OBJECT_PRESETS[0], 'l1', 'Objeto Ligero #1'),
    make(MAP_OBJECT_PRESETS[0], 'l2', 'Objeto Ligero #2'),
    make(MAP_OBJECT_PRESETS[1], 'h1', 'Objeto Pesado #1'),
    make(MAP_OBJECT_PRESETS[2], 't1', 'Terreno Bloqueante #1'),
    make(MAP_OBJECT_PRESETS[3], 'c1', 'Botiquín del Mapa'),
  ];
}

/**
 * Checks whether a character currently has Super Strength (from current click OR equipped item, respecting Outwit).
 */
export function unitHasSuperStrength(unit: Unit | null | undefined, mu: MatchUnitState): boolean {
  if (!unit || mu.isKO) return false;
  const click = unit.dial.find((d) => d.click === mu.currentClick) ?? null;
  const active = getActivePowerIds(click, mu.outwittedSlots);
  if (active.attack === 'super_strength') return true;
  const eqPowers = getActiveEquipmentBonuses(mu.equippedItems).grantedPowerIds;
  return eqPowers.includes('super_strength');
}

/**
 * Checks whether a character can legally pick up a specific MapObject right now.
 */
export function canUnitPickUpMapObject(
  unit: Unit | null | undefined,
  mu: MatchUnitState,
  obj: MapObject
): { allowed: boolean; reason?: string } {
  if (mu.isKO) {
    return { allowed: false, reason: 'La figura está KO y no puede recoger objetos.' };
  }
  if (obj.status !== 'on_map') {
    return { allowed: false, reason: 'Este objeto no está disponible en el mapa.' };
  }
  if (mu.heldObject) {
    return {
      allowed: false,
      reason: `Regla 2026: ${mu.name} ya sostiene "${mu.heldObject.name}" (máximo 1 objeto en mano a la vez).`,
    };
  }
  if (obj.requiresSuperStrength && !unitHasSuperStrength(unit, mu)) {
    return {
      allowed: false,
      reason: `Bloqueado (Regla 2026): "${obj.name}" requiere Super Strength (Super Fuerza) para levantarlo.`,
    };
  }
  return { allowed: true };
}

/**
 * Checks whether changing a unit's click causes it to lose Super Strength while holding a Heavy/Terrain object
 * (State-Based Rule: must immediately drop it adjacent on the map!).
 */
export function shouldAutoDropHeldObjectOnClick(
  unit: Unit | null | undefined,
  mu: MatchUnitState,
  nextClick: number,
  isKO: boolean
): { mustDrop: boolean; reason: 'ko' | 'lost_super_strength' | null } {
  if (!mu.heldObject) return { mustDrop: false, reason: null };
  if (isKO) return { mustDrop: true, reason: 'ko' };
  if (!mu.heldObject.requiresSuperStrength) return { mustDrop: false, reason: null };
  const simulated: MatchUnitState = { ...mu, currentClick: nextClick, isKO: false };
  if (!unitHasSuperStrength(unit, simulated)) {
    return { mustDrop: true, reason: 'lost_super_strength' };
  }
  return { mustDrop: false, reason: null };
}

export function getMapObjectKindBadge(kind: MapObjectKind): {
  icon: string;
  label: string;
  colorClass: string;
} {
  switch (kind) {
    case 'light':
      return {
        icon: '📦',
        label: 'Ligero',
        colorClass: 'bg-sky-500/20 border-sky-400/50 text-sky-200',
      };
    case 'heavy':
      return {
        icon: '🪨',
        label: 'Pesado (Super Fuerza)',
        colorClass: 'bg-orange-500/20 border-orange-400/50 text-orange-200',
      };
    case 'terrain_marker':
      return {
        icon: '🧱',
        label: 'Terreno (Super Fuerza)',
        colorClass: 'bg-amber-500/20 border-amber-400/50 text-amber-200',
      };
    case 'consumable':
      return {
        icon: '🧪',
        label: 'Consumible',
        colorClass: 'bg-emerald-500/20 border-emerald-400/50 text-emerald-200',
      };
  }
}
