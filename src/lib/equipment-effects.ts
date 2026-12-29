import { PAC_BY_ID, PAC_POWERS } from '@/data/pac-powers';
import { getReadableSpanishText } from '@/lib/translator';
import {
  EquipmentActionEffect,
  EquipmentModeOption,
  EquippedItem,
  MatchStatModifiers,
  Unit,
} from '@/types/heroclix';

export interface ParsedEquipmentSpec {
  effect: string;
  modifiers: Partial<MatchStatModifiers>;
  grantedPowers: string[];
  minRange?: number;
  modes?: EquipmentModeOption[];
  activeModeId?: string;
  hasWheelRoll: boolean;
  beginningTrigger?: string;
  actionEffect?: EquipmentActionEffect;
  onHitEffect?: string;
}

function extractModifiersFromText(text: string): Partial<MatchStatModifiers> {
  const mods: Partial<MatchStatModifiers> = {};
  if (!text) return mods;

  const allCombatMatch = text.match(/modify\s+(?:all\s+)?combat values\s+by\s+([+-]\d+)/i);
  if (allCombatMatch) {
    const d = Number(allCombatMatch[1]);
    mods.speed = (mods.speed ?? 0) + d;
    mods.attack = (mods.attack ?? 0) + d;
    mods.defense = (mods.defense ?? 0) + d;
    mods.damage = (mods.damage ?? 0) + d;
  }

  const slotPatterns: Array<[keyof MatchStatModifiers, RegExp]> = [
    ['speed', /(?:modify\s+speed\s+(?:by\s+)?([+-]\d+)|([+-]\d+)\s+(?:to\s+)?(?:speed|velocidad|vel\b))/i],
    ['attack', /(?:modify\s+attack\s+(?:by\s+)?([+-]\d+)|([+-]\d+)\s+(?:to\s+)?(?:attack|ataque|atq\b))/i],
    ['defense', /(?:modify\s+defense\s+(?:by\s+)?([+-]\d+)|([+-]\d+)\s+(?:to\s+)?(?:defense|defensa|def\b))/i],
    ['damage', /(?:modify\s+damage\s+(?:by\s+)?([+-]\d+)|([+-]\d+)\s+(?:to\s+)?(?:damage|daño|dañ\b))/i],
  ];

  for (const [slot, regex] of slotPatterns) {
    const m = text.match(regex);
    if (m) {
      const val = Number(m[1] ?? m[2]);
      if (!Number.isNaN(val) && val !== 0) {
        mods[slot] = (mods[slot] ?? 0) + val;
      }
    }
  }
  return mods;
}

function extractPacPowersFromText(text: string, explicitPowers?: string[]): string[] {
  const set = new Set<string>();
  for (const pid of explicitPowers ?? []) {
    const norm = pid.toLowerCase();
    if (PAC_BY_ID[norm]) set.add(PAC_BY_ID[norm].id);
  }
  if (!text) return Array.from(set);

  // Exclude negated mentions like "cannot use Outwit" or "Protected: Pulse Wave"
  const cleaned = text
    .replace(/(?:cannot|can['’]t)\s+use\s+[A-Za-z/\s-]+/gi, '')
    .replace(/(?:protected|safeguard):\s*[A-Za-z/\s-]+/gi, '');

  for (const pac of PAC_POWERS) {
    const escaped = pac.name_en.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    if (new RegExp(`\\b${escaped}\\b`, 'i').test(cleaned)) {
      set.add(pac.id);
    }
  }
  return Array.from(set);
}

function extractMinRange(text: string): number | undefined {
  const m = text.match(/minimum\s+range(?:\s+value)?\s+(?:of\s+)?(\d+)/i);
  if (m) return Number(m[1]);
  const mEs = text.match(/rango\s+m[ií]nimo\s+(?:de\s+)?(\d+)/i);
  if (mEs) return Number(mEs[1]);
  return undefined;
}

/**
 * Parses an official HCUnits Equipment unit (including multi-mode wheel equipment
 * like btu's Utility Belt, ffgc's Utility Belt, Lantern Rings, Batarangs, etc.)
 * into executable game data: granted PAC powers, stat modifiers, modes, and triggers!
 */
export function parseEquipmentFromUnit(unit: Unit): ParsedEquipmentSpec {
  const traits = unit.traits ?? [];
  const primaryTrait =
    traits.find((t) => /^effect:?$/i.test(t.name_en.trim())) ?? traits[0] ?? null;

  // Multi-mode equipment (like btus001 Utility Belt with 6 named options: Smoke Grenades, Handcuffs, Grapnel Gun, Batarangs, Disguise Kit, First Aid Kit!)
  const modeTraits = traits.filter(
    (t) => t !== primaryTrait && !/^effect:?$/i.test(t.name_en.trim())
  );

  const modes: EquipmentModeOption[] | undefined =
    modeTraits.length >= 2
      ? modeTraits.map((mt, idx) => ({
          id: `mode-${idx}-${mt.name_en.toLowerCase().replace(/[^a-z0-9]+/g, '_')}`,
          name: mt.name_es || mt.name_en,
          description: getReadableSpanishText(mt.description_en, mt.description_es),
          grantedPowers: extractPacPowersFromText(mt.description_en, mt.powers),
          minRange: extractMinRange(mt.description_en),
          modifiers: extractModifiersFromText(mt.description_en),
        }))
      : undefined;

  const primaryEn = primaryTrait?.description_en ?? '';
  const primaryEs = primaryTrait
    ? getReadableSpanishText(primaryTrait.description_en, primaryTrait.description_es)
    : `Equipamiento oficial (${unit.expansion_name})`;

  const hasWheelRoll =
    Boolean(modes && modes.length >= 2) &&
    /roll a d6.*turn|clockwise|arrow indicator/i.test(primaryEn);

  // If equipment has modes, its passive powers come from the ACTIVE mode (not all 6 at once!)
  const grantedPowers = modes
    ? []
    : extractPacPowersFromText(
        primaryEn,
        primaryTrait?.powers ?? unit.powers_summary ?? []
      );

  const modifiers = modes ? {} : extractModifiersFromText(primaryEn);
  const minRange = modes ? undefined : extractMinRange(primaryEn);

  // Beginning-of-turn trigger (e.g., ffgc531 Utility Belt One-Shot flip, Batarang swap)
  let beginningTrigger: string | undefined;
  const begMatch = primaryEn.match(
    /(?:At the beginning of your turn[^/\n]*)/i
  );
  if (begMatch) {
    beginningTrigger = getReadableSpanishText(begMatch[0], undefined, true);
  }

  // Direct FREE or POWER action on the equipment itself (e.g., Grapnel Launcher FREE place, Lantern Ring POWER construct)
  let actionEffect: EquipmentActionEffect | undefined;
  if (!hasWheelRoll) {
    const freeMatch = primaryEn.match(/\bFREE:\s*([^/\n]+)/i);
    const powerMatch = primaryEn.match(/\bPOWER:\s*([^/\n]+)/i);
    if (freeMatch) {
      actionEffect = {
        kind: 'FREE',
        label: `${unit.name} (FREE)`,
        description: getReadableSpanishText(freeMatch[0], undefined, true),
      };
    } else if (powerMatch) {
      actionEffect = {
        kind: 'POWER',
        label: `${unit.name} (POWER)`,
        description: getReadableSpanishText(powerMatch[0], undefined, true),
      };
    }
  }

  // On-Hit trigger (e.g., Bat-Cuffs +1 action token, Batarang #536 Smoke Cloud FREE, Trick Arrow flip)
  let onHitEffect: string | undefined;
  const onHitMatch = primaryEn.match(
    /(?:Once per turn )?when this character hits[^/\n]*/i
  );
  if (onHitMatch) {
    onHitEffect = getReadableSpanishText(onHitMatch[0], undefined, true);
  }

  return {
    effect: primaryEs,
    modifiers,
    grantedPowers,
    minRange,
    modes,
    activeModeId: modes?.[0]?.id,
    hasWheelRoll,
    beginningTrigger,
    actionEffect,
    onHitEffect,
  };
}

/**
 * Parse custom user-typed equipment text so even custom weapons grant PAC powers & modifiers!
 */
export function parseEquipmentFromCustomText(
  name: string,
  effectText: string,
  explicitMods?: Partial<MatchStatModifiers>
): ParsedEquipmentSpec {
  const autoMods = extractModifiersFromText(effectText);
  const mergedMods: Partial<MatchStatModifiers> = {
    ...(autoMods.speed || explicitMods?.speed
      ? { speed: (autoMods.speed ?? 0) + (explicitMods?.speed ?? 0) }
      : {}),
    ...(autoMods.attack || explicitMods?.attack
      ? { attack: (autoMods.attack ?? 0) + (explicitMods?.attack ?? 0) }
      : {}),
    ...(autoMods.defense || explicitMods?.defense
      ? { defense: (autoMods.defense ?? 0) + (explicitMods?.defense ?? 0) }
      : {}),
    ...(autoMods.damage || explicitMods?.damage
      ? { damage: (autoMods.damage ?? 0) + (explicitMods?.damage ?? 0) }
      : {}),
  };

  return {
    effect: effectText.trim() || `Equipamiento: ${name}`,
    modifiers: mergedMods,
    grantedPowers: extractPacPowersFromText(effectText),
    minRange: extractMinRange(effectText),
    hasWheelRoll: false,
  };
}

/**
 * Resolve ALL currently active PAC power IDs, stat modifiers, and minimum range
 * contributed by every equipped item on a character (respecting each item's activeModeId!).
 */
export function getActiveEquipmentBonuses(equippedItems: EquippedItem[] = []): {
  grantedPowerIds: string[];
  modifiers: MatchStatModifiers;
  minRange: number;
  hasWillpowerBoost: boolean;
  hasMoveThroughCharacters: boolean;
} {
  const powerSet = new Set<string>();
  const modifiers: MatchStatModifiers = { speed: 0, attack: 0, defense: 0, damage: 0 };
  let minRange = 0;
  let hasWillpowerBoost = false;
  let hasMoveThroughCharacters = false;

  for (const item of equippedItems) {
    for (const pid of item.grantedPowers ?? []) {
      powerSet.add(pid);
    }
    if (item.modifiers) {
      modifiers.speed += item.modifiers.speed ?? 0;
      modifiers.attack += item.modifiers.attack ?? 0;
      modifiers.defense += item.modifiers.defense ?? 0;
      modifiers.damage += item.modifiers.damage ?? 0;
    }
    if (item.minRange && item.minRange > minRange) {
      minRange = item.minRange;
    }
    if (/(?:willpower|fuerza de voluntad).*(?:\+1|increase the result|aumenta el resultado)/i.test(item.effect)) {
      hasWillpowerBoost = true;
    }
    if (/\[im:characters\]|movimiento mejorado \(personajes\)|ignora personajes|atraviesa personajes|move through characters/i.test(item.effect)) {
      hasMoveThroughCharacters = true;
    }

    if (item.modes && item.modes.length > 0) {
      const activeMode =
        item.modes.find((m) => m.id === item.activeModeId) ?? item.modes[0];
      if (activeMode) {
        for (const pid of activeMode.grantedPowers) {
          powerSet.add(pid);
        }
        if (activeMode.minRange && activeMode.minRange > minRange) {
          minRange = activeMode.minRange;
        }
        if (activeMode.modifiers) {
          modifiers.speed += activeMode.modifiers.speed ?? 0;
          modifiers.attack += activeMode.modifiers.attack ?? 0;
          modifiers.defense += activeMode.modifiers.defense ?? 0;
          modifiers.damage += activeMode.modifiers.damage ?? 0;
        }
        if (/\[im:characters\]|movimiento mejorado \(personajes\)|ignora personajes|atraviesa personajes|move through characters/i.test(activeMode.description)) {
          hasMoveThroughCharacters = true;
        }
      }
    }
  }

  return {
    grantedPowerIds: Array.from(powerSet),
    modifiers,
    minRange,
    hasWillpowerBoost,
    hasMoveThroughCharacters,
  };
}
