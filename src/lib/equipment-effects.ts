import { PAC_BY_ID, PAC_POWERS } from '@/data/pac-powers';
import { getReadableSpanishText } from '@/lib/translator';
import {
  EquipmentActionEffect,
  EquipmentCardDeck,
  EquipmentCardOption,
  EquipmentConstructOption,
  EquipmentModeOption,
  EquipmentSwapOption,
  EquippedItem,
  MatchStatModifiers,
  Unit,
} from '@/types/heroclix';

export interface ParsedEquipmentSpec {
  effect: string;
  modifiers: Partial<MatchStatModifiers>;
  grantedPowers: string[];
  minRange?: number;
  giantReach?: number;
  modes?: EquipmentModeOption[];
  activeModeId?: string;
  hasWheelRoll: boolean;
  wheelType?: 'clockwise' | 'd6_random' | 'dial';
  beginningTrigger?: string;
  actionEffect?: EquipmentActionEffect;
  onHitEffect?: string;
  healsOnClear?: boolean;
  allowMultipleEquip?: boolean;
  sidelineEquipMinRoll?: number;
  cardDeck?: EquipmentCardDeck;
  swapEquipmentOptions?: EquipmentSwapOption[];
  swapEquipmentTiming?: 'beginning' | 'free';
  constructPool?: EquipmentConstructOption[];
  constructFreeWithKeyword?: boolean;
  powerBoostNotes?: string[];
}

function extractModifiersFromText(text: string): Partial<MatchStatModifiers> {
  const mods: Partial<MatchStatModifiers> = {};
  if (!text) return mods;

  // Exclude conditional modifiers like "if they have [ta:...] modify..." or "when using Mind Control modify..."
  const unconditional = text
    .split(/\/\/|\n/)
    .filter((chunk) => !/^\s*(?:if\b|when\b)/i.test(chunk.trim()))
    .join(' ');
  const scan = unconditional || text;

  const allCombatMatch = scan.match(/modify\s+(?:all\s+)?combat values\s+by\s+([+-]\d+)/i);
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
    const m = scan.match(regex);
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

function extractGiantReach(text: string): number | undefined {
  const m = text.match(/giant\s+reach:?\s*(\d+)/i);
  if (m) return Number(m[1]);
  return undefined;
}

function parseD6TableModes(text: string): EquipmentModeOption[] | undefined {
  const lines = text.split(/\r?\n/);
  const modes: EquipmentModeOption[] = [];
  for (const rawLine of lines) {
    const m = rawLine.trim().match(/^\[d:(\d)\]\s*(.+)$/i);
    if (!m) continue;
    const dieNumber = Number(m[1]);
    const rest = m[2].trim();
    if (dieNumber === 6 && /choose any/i.test(rest)) continue;
    const colonIdx = rest.indexOf(':');
    const name =
      colonIdx > 0 ? rest.slice(0, colonIdx).trim() : `Resultado ${dieNumber}`;
    const bodyEn = colonIdx > 0 ? rest.slice(colonIdx + 1).trim() : rest;
    modes.push({
      id: `d6-mode-${dieNumber}`,
      dieNumber,
      name: `[${dieNumber}] ${name}`,
      description: getReadableSpanishText(bodyEn, undefined, true),
      grantedPowers: extractPacPowersFromText(bodyEn),
      minRange: extractMinRange(bodyEn),
      modifiers: extractModifiersFromText(bodyEn),
    });
  }
  return modes.length >= 2 ? modes : undefined;
}

function parseDialModes(unit: Unit): EquipmentModeOption[] | undefined {
  if (!unit.dial || unit.dial.length < 2) return undefined;
  return unit.dial.map((clk) => {
    const granted: string[] = [];
    const mods: Partial<MatchStatModifiers> = {};
    const parts: string[] = [];

    for (const slot of ['speed', 'attack', 'defense', 'damage'] as const) {
      const cell = clk[slot];
      if (cell.power_id && PAC_BY_ID[cell.power_id]) {
        granted.push(cell.power_id);
        parts.push(PAC_BY_ID[cell.power_id].name_es.split(' (')[0]);
      }
      if (typeof cell.value === 'number' && cell.value > 0) {
        mods[slot] = cell.value;
        const tag =
          slot === 'speed' ? 'VEL' : slot === 'attack' ? 'ATQ' : slot === 'defense' ? 'DEF' : 'DAÑ';
        parts.unshift(`+${cell.value} ${tag}`);
      }
      if (cell.color === 'white' && cell.special_power_id) {
        const sp = unit.special_powers.find((s) => s.id === cell.special_power_id);
        if (sp) parts.push(`✦ ${sp.name_es ?? sp.name_en}`);
      }
    }

    return {
      id: `dial-click-${clk.click}`,
      name: `Clic #${clk.click}`,
      description: parts.length > 0 ? parts.join(' · ') : `Clic #${clk.click} del dial del equipamiento`,
      grantedPowers: Array.from(new Set(granted)),
      modifiers: mods,
    };
  });
}

function buildCardOption(card: Unit, defaultFaceUp: boolean): EquipmentCardOption {
  const rawDesc =
    card.traits[0]?.description_en ||
    card.special_powers[0]?.description_en ||
    '';
  const descEs = rawDesc
    ? getReadableSpanishText(rawDesc, card.traits[0]?.description_es, true)
    : card.name;
  return {
    id: card.id,
    name: card.name.replace(/^Trick Arrow\s*\((.+)\)$/i, '$1'),
    description: descEs,
    imageUrl: card.image_url,
    faceUp: defaultFaceUp,
    used: false,
  };
}

/**
 * Parses an official HCUnits Equipment unit into full executable game mechanics:
 * - Multi-mode wheel (Utility Belt BTU)
 * - Random d6 roll modes (Peacemaker's Helmet)
 * - Dial-based equipment modes (Batcycle, Motorcycle, Pegasus)
 * - Trick Arrow deck (mot007 / msnp015 / mvxMVX-s002 -> 3 face-down cards flipped on hit!)
 * - Utility Belt One-Shot deck (ffgc531 -> face-up / face-down One-Shot cards!)
 * - Swappable equipment from outside the game (ffgc026 / ffgc536 / ffgc538 Batarangs!)
 * - Lantern Ring Construct generators (lls001-010, btus002-003)
 * - Infinity Quest Sideline Active, Clearing Auto-Heal (Soul Gem), Multi-Equip, Giant Reach (Mjolnir), Markers (Yaka Arrow)
 */
export function parseEquipmentFromUnit(unit: Unit): ParsedEquipmentSpec {
  const traits = unit.traits ?? [];
  const allTextEn = traits.map((t) => `${t.name_en}: ${t.description_en}`).join('\n');
  const primaryTrait =
    traits.find((t) => /^effect:?$/i.test(t.name_en.trim())) ?? traits[0] ?? null;

  const primaryEn = primaryTrait?.description_en ?? '';
  const primaryEs = primaryTrait
    ? getReadableSpanishText(primaryTrait.description_en, primaryTrait.description_es)
    : `Equipamiento oficial (${unit.expansion_name})`;

  // 1. Multi-mode detection: (a) Named mode traits (Utility Belt BTU), (b) [d:1]..[d:6] table (Peacemaker's Helmet), (c) Equipment dial (Batcycle)
  const modeTraits = traits.filter(
    (t) =>
      t !== primaryTrait &&
      !/^(effect:?|dual sculpt|infinity quest|large object|smoke darts)$/i.test(t.name_en.trim())
  );

  let modes: EquipmentModeOption[] | undefined;
  let wheelType: 'clockwise' | 'd6_random' | 'dial' | undefined;
  let hasWheelRoll = false;

  if (modeTraits.length >= 2) {
    modes = modeTraits.map((mt, idx) => ({
      id: `mode-${idx}-${mt.name_en.toLowerCase().replace(/[^a-z0-9]+/g, '_')}`,
      name: mt.name_es || mt.name_en,
      description: getReadableSpanishText(mt.description_en, mt.description_es),
      grantedPowers: extractPacPowersFromText(mt.description_en, mt.powers),
      minRange: extractMinRange(mt.description_en),
      modifiers: extractModifiersFromText(mt.description_en),
    }));
    hasWheelRoll = /roll a d6.*turn|clockwise|arrow indicator/i.test(primaryEn);
    wheelType = hasWheelRoll ? 'clockwise' : undefined;
  } else {
    const d6Modes = parseD6TableModes(primaryEn);
    if (d6Modes) {
      modes = d6Modes;
      hasWheelRoll = true;
      wheelType = 'd6_random';
    } else if (unit.dial && unit.dial.length >= 2 && /dial/i.test(allTextEn)) {
      modes = parseDialModes(unit);
      hasWheelRoll = false;
      wheelType = 'dial';
    }
  }

  // If equipment has modes, passive powers come from the ACTIVE mode only (not all modes at once!)
  const grantedPowers = modes
    ? []
    : extractPacPowersFromText(
        primaryEn,
        primaryTrait?.powers ?? unit.powers_summary ?? []
      );

  const modifiers = modes ? {} : extractModifiersFromText(primaryEn);
  const minRange = modes ? undefined : extractMinRange(primaryEn);
  const giantReach = extractGiantReach(allTextEn);

  // 2. Beginning-of-turn trigger (Utility Belt FFGC One-Shot flip, Batarang swap, etc.)
  let beginningTrigger: string | undefined;
  const begMatch = allTextEn.match(/At the beginning of your turn[^/\n]*/i);
  if (begMatch) {
    beginningTrigger = getReadableSpanishText(begMatch[0], undefined, true);
  }

  // 3. Direct FREE or POWER action on the equipment itself (excluding wheel roll and construct generation handled separately)
  let actionEffect: EquipmentActionEffect | undefined;
  const isConstructGen = /generate a [a-z\s]+ construct/i.test(allTextEn);
  const hasConstructPool = isConstructGen && (unit.associated_cards?.length ?? 0) > 0;
  if (!hasWheelRoll && !hasConstructPool) {
    const freeMatch = primaryEn.match(/\bFREE:\s*([^/\n]+)/i);
    const powerMatch = primaryEn.match(/\bPOWER:\s*([^/\n]+)/i);
    const rangeMatch = primaryEn.match(/\bRANGE:\s*([^/\n]+)/i);
    const closeMatch = primaryEn.match(/\bCLOSE:\s*([^/\n]+)/i);
    const rawAct = freeMatch?.[0] ?? powerMatch?.[0] ?? rangeMatch?.[0] ?? closeMatch?.[0];
    if (rawAct) {
      const dmgMatch = rawAct.match(/deal\s+(\d+)\s+(penetrating\s+)?damage/i);
      let attackKind: 'close' | 'range' | undefined;
      if (/\bmake a range attack\b|\bmake a ranged (?:combat )?attack\b|\bRANGE:/i.test(rawAct)) {
        attackKind = 'range';
      } else if (/\bmake a close attack\b|\bCLOSE:/i.test(rawAct)) {
        attackKind = 'close';
      } else if (/\bmake an attack\b/i.test(rawAct)) {
        attackKind = 'range';
      }
      actionEffect = {
        kind: freeMatch ? 'FREE' : 'POWER',
        label: `${unit.name} (${freeMatch ? 'FREE' : 'POWER'})`,
        description: getReadableSpanishText(rawAct, undefined, true),
        attackKind,
        dealsDamage: !attackKind && dmgMatch ? Number(dmgMatch[1]) : undefined,
        penetrating: Boolean(dmgMatch?.[2] || /penetrating damage/i.test(rawAct)),
      };
    }
  }

  // 4. On-Hit trigger (Bat-Cuffs +1 token, Batarang #536 Smoke Cloud, Batarang #538 +1 token, Trick Arrow reveal!)
  let onHitEffect: string | undefined;
  const onHitMatch = allTextEn.match(
    /(?:Once per turn )?when this character (?:hits|makes a range attack,\s*give an action token)[^/\n]*/i
  );
  if (onHitMatch) {
    onHitEffect = getReadableSpanishText(onHitMatch[0], undefined, true);
  }

  // 5. Card Decks: Trick Arrow (3 face-down cards flipped on hit) & Utility Belt FFGC One-Shots (face-up/face-down)
  let cardDeck: EquipmentCardDeck | undefined;
  const assocCards = unit.associated_cards ?? [];
  if (/trick arrow card/i.test(allTextEn) && assocCards.length > 0) {
    // Prioritize cards from the same expansion first (e.g. mot007a..f for mot007!), then the rest
    const ownSet = unit.expansion_id.toLowerCase();
    const sortedCards = [...assocCards].sort((a, b) => {
      const aOwn = a.expansion_id.toLowerCase() === ownSet ? 0 : 1;
      const bOwn = b.expansion_id.toLowerCase() === ownSet ? 0 : 1;
      return aOwn - bOwn || a.id.localeCompare(b.id);
    });
    const pool = sortedCards.map((c) => buildCardOption(c, false));
    cardDeck = {
      kind: 'trick_arrow',
      maxCards: 3,
      pool,
      selected: pool.slice(0, 3).map((c) => ({ ...c, faceUp: false })),
      swapTiming: 'on_hit',
    };
  } else if (/utility belt one-shot/i.test(allTextEn) && assocCards.length > 0) {
    const pool = assocCards.map((c) => buildCardOption(c, true));
    cardDeck = {
      kind: 'one_shot',
      maxCards: 1,
      pool,
      selected: pool.slice(0, 1).map((c) => ({ ...c, faceUp: true })),
      swapTiming: 'beginning',
    };
  }

  // 6. Swappable Equipment from outside the game (e.g. ffgc026 / ffgc536 / ffgc538 Batarangs!)
  let swapEquipmentOptions: EquipmentSwapOption[] | undefined;
  let swapEquipmentTiming: 'beginning' | 'free' | undefined;
  if (/equip a .* from outside the game/i.test(allTextEn) && assocCards.length > 0) {
    swapEquipmentOptions = assocCards.map((c) => ({
      id: c.id,
      name: `${c.name} [${c.unit_code}]`,
      unitCode: c.unit_code,
      imageUrl: c.image_url,
      summary: c.traits[0]
        ? getReadableSpanishText(c.traits[0].description_en, c.traits[0].description_es, true)
        : undefined,
    }));
    swapEquipmentTiming = /at the beginning of your turn.*equip/i.test(allTextEn)
      ? 'beginning'
      : 'free';
  }

  // 7. Lantern Ring Construct Generators (lls001-010, btus002, btus003)
  let constructPool: EquipmentConstructOption[] | undefined;
  let constructFreeWithKeyword = false;
  if (isConstructGen && assocCards.length > 0) {
    constructPool = assocCards.map((c) => ({
      id: c.id,
      name: c.name,
      unitCode: c.unit_code,
      imageUrl: c.image_url,
    }));
    constructFreeWithKeyword = /listed keyword.*FREE instead/i.test(allTextEn);
  }

  // 8. Infinity Gems & Special Lifecycle Mechanics
  const healsOnClear = /when this character clears,\s*heal/i.test(allTextEn);
  const allowMultipleEquip = /may be equipped with any number of/i.test(allTextEn);
  const sidelineMatch = allTextEn.match(
    /SIDELINE ACTIVE.*attack roll of\s+(\d+)\s+or higher.*equip/i
  );
  const sidelineEquipMinRoll = sidelineMatch ? Number(sidelineMatch[1]) : undefined;

  // 9. Conditional Power Boost Notes (so player sees exact enhanced effects in-match!)
  const powerBoostNotes: string[] = [];
  const boostPatterns = [
    /If this character can already use[^/\n]+/gi,
    /When this character uses [A-Za-z/\s]+,\s*(?:after resolutions|if|until)[^/\n]+/gi,
    /If the equipped character has[^/\n]+/gi,
  ];
  for (const pat of boostPatterns) {
    const matches = allTextEn.match(pat);
    if (matches) {
      for (const m of matches) {
        const es = getReadableSpanishText(m.trim(), undefined, true);
        if (!powerBoostNotes.includes(es)) powerBoostNotes.push(es);
      }
    }
  }

  return {
    effect: primaryEs,
    modifiers,
    grantedPowers,
    minRange,
    giantReach,
    modes,
    activeModeId: modes?.[0]?.id,
    hasWheelRoll,
    wheelType,
    beginningTrigger,
    actionEffect,
    onHitEffect,
    healsOnClear: healsOnClear || undefined,
    allowMultipleEquip: allowMultipleEquip || undefined,
    sidelineEquipMinRoll,
    cardDeck,
    swapEquipmentOptions,
    swapEquipmentTiming,
    constructPool,
    constructFreeWithKeyword: constructFreeWithKeyword || undefined,
    powerBoostNotes: powerBoostNotes.length > 0 ? powerBoostNotes : undefined,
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
    giantReach: extractGiantReach(effectText),
    hasWheelRoll: false,
  };
}

/**
 * Resolve ALL currently active PAC power IDs, stat modifiers, minimum range,
 * Giant Reach, and special bonuses contributed by every equipped item on a character.
 */
export function getActiveEquipmentBonuses(equippedItems: EquippedItem[] = []): {
  grantedPowerIds: string[];
  modifiers: MatchStatModifiers;
  minRange: number;
  giantReach: number;
  hasWillpowerBoost: boolean;
  hasMoveThroughCharacters: boolean;
  healsOnClear: boolean;
} {
  const powerSet = new Set<string>();
  const modifiers: MatchStatModifiers = { speed: 0, attack: 0, defense: 0, damage: 0 };
  let minRange = 0;
  let giantReach = 0;
  let hasWillpowerBoost = false;
  let hasMoveThroughCharacters = false;
  let healsOnClear = false;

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
    if (item.giantReach && item.giantReach > giantReach) {
      giantReach = item.giantReach;
    }
    if (item.healsOnClear) {
      healsOnClear = true;
    }
    if (
      /(?:willpower|fuerza de voluntad).*(?:\+1|increase the result|aumenta el resultado)/i.test(
        item.effect
      )
    ) {
      hasWillpowerBoost = true;
    }
    if (
      /\[im:characters\]|movimiento mejorado \(personajes\)|ignora personajes|atraviesa personajes|move through characters/i.test(
        item.effect
      )
    ) {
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
        if (
          /\[im:characters\]|movimiento mejorado \(personajes\)|ignora personajes|atraviesa personajes|move through characters/i.test(
            activeMode.description
          )
        ) {
          hasMoveThroughCharacters = true;
        }
      }
    }
  }

  return {
    grantedPowerIds: Array.from(powerSet),
    modifiers,
    minRange,
    giantReach,
    hasWillpowerBoost,
    hasMoveThroughCharacters,
    healsOnClear,
  };
}
