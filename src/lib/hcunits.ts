import { PAC_BY_ID } from '@/data/pac-powers';
import { translateWithGlossary } from './translator';
import {
  BaseSize,
  CombatStatCell,
  DialClick,
  Expansion,
  FormatLegality,
  ImprovedAbility,
  PowerColor,
  PowerSlot,
  Unit,
  UnitRarity,
  UnitSpecialPower,
  UnitTrait,
  Universe,
} from '@/types/heroclix';

const HCUNITS_BASE = 'https://hcunits.net/api/v1';
const CACHE_TTL_MS = 15 * 60 * 1000;

interface CacheEntry<T> {
  value: T;
  expiresAt: number;
}

const setsCache: { entry: CacheEntry<Expansion[]> | null } = { entry: null };
const setUnitsCache = new Map<string, CacheEntry<Unit[]>>();
const unitDetailCache = new Map<string, CacheEntry<Unit>>();

export const FEATURED_SET_IDS = ['av60', 'ffgc', 'xm97', 've', 'm25a'];

interface HcUnitsSetSummary {
  id: string;
  name: string;
  unit_count?: number;
}

interface HcUnitsPointValue {
  point_value: number;
  click_number?: number;
  num_clicks?: number;
  powers?: string[];
  combat_symbols?: string[];
  improved_movement?: string[];
  improved_targeting?: string[];
}

interface HcUnitsListItem {
  id: string;
  set_id: string;
  name: string;
  real_name?: string;
  type?: string;
  dimensions?: string;
  collector_number?: string;
  release_date?: string;
  point_values?: HcUnitsPointValue[];
  rarity?: string;
  img_url?: string;
  keywords?: string[];
  team_abilities?: string[];
  unit_range?: number;
  targets?: number;
  combat_symbols?: string[];
}

interface HcUnitsSpecialPower {
  name?: string;
  type?: string;
  description?: string;
  powers?: string[];
}

interface HcUnitsDialClick {
  click_number: number;
  starting_line?: string;
  speed_power?: string;
  speed_value?: number | string;
  attack_power?: string;
  attack_value?: number | string;
  defense_power?: string;
  defense_value?: number | string;
  damage_power?: string;
  damage_value?: number | string;
}

interface HcUnitsDetail extends HcUnitsListItem {
  special_powers?: HcUnitsSpecialPower[];
  dial?: HcUnitsDialClick[];
}

function inferUniverse(setId: string, name: string): Universe {
  const s = `${setId} ${name}`.toLowerCase();
  if (
    s.includes('dc') ||
    s.includes('batman') ||
    s.includes('gotham') ||
    s.includes('superman') ||
    s.includes('justice') ||
    s.includes('lantern') ||
    s.includes('flash') ||
    s.includes('joker') ||
    s.includes('harley') ||
    s.includes('halloween') ||
    s.includes('wonder woman')
  ) {
    return 'DC';
  }
  if (
    s.includes('marvel') ||
    s.includes('avengers') ||
    s.includes('x-men') ||
    s.includes('spider') ||
    s.includes('venom') ||
    s.includes('deadpool') ||
    s.includes('thunderbolts') ||
    s.includes('strange') ||
    s.includes('secret wars') ||
    s.includes('thor') ||
    s.includes('hulk') ||
    s.includes('fantastic') ||
    s.includes('wkm')
  ) {
    return 'Marvel';
  }
  return 'Indy';
}

function mapRarity(raw?: string): UnitRarity {
  switch ((raw ?? '').toLowerCase()) {
    case 'common':
      return 'Common';
    case 'uncommon':
      return 'Uncommon';
    case 'rare':
      return 'Rare';
    case 'super_rare':
      return 'Super Rare';
    case 'chase':
      return 'Chase';
    case 'prime':
      return 'Prime';
    case 'legacy':
      return 'Legacy';
    case 'limited_edition':
    case 'le':
      return 'LE';
    default:
      return 'Common';
  }
}

function mapBaseSize(dimensions?: string): BaseSize {
  if (dimensions === '1x2' || dimensions === '2x1') return 'peanut';
  if (dimensions === '2x2') return '2x2';
  if (dimensions === '3x3') return '3x3';
  if (dimensions === '2x4' || dimensions === '3x6') return 'colossal';
  return 'single';
}

function inferFormats(releaseDate?: string, rarity?: UnitRarity): FormatLegality[] {
  const formats: FormatLegality[] = ['Golden'];
  const year = releaseDate ? Number(releaseDate.slice(0, 4)) : 0;
  if (year >= 2017) formats.push('Silver');
  if (year >= 2023) formats.push('Modern');
  if (rarity === 'Common' || rarity === 'Uncommon' || rarity === 'Rare') {
    formats.push('Pulp');
  }
  return formats;
}

function mapCombatSymbols(symbols: string[] = []): Unit['combat_symbols'] {
  const set = new Set(symbols.map((s) => s.toLowerCase()));
  return {
    speed: set.has('wing')
      ? 'wing'
      : set.has('dolphin')
      ? 'dolphin'
      : set.has('transporter')
      ? 'transporter'
      : 'boot',
    attack: set.has('sharpshooter') ? 'sharpshooter' : set.has('duo') ? 'duo' : 'fist',
    defense: set.has('colossal')
      ? 'colossal'
      : set.has('giant')
      ? 'giant'
      : set.has('indomitable')
      ? 'indomitable'
      : 'shield',
    damage: set.has('colossal')
      ? 'colossal'
      : set.has('giant')
      ? 'giant'
      : set.has('tiny')
      ? 'tiny'
      : 'starburst',
  };
}

function resolveStatCell(
  slot: PowerSlot,
  rawValue: number | string | undefined,
  rawPower: string | undefined,
  specialPowers: UnitSpecialPower[]
): CombatStatCell {
  const value: number | '★' | null =
    rawValue === undefined || rawValue === null || rawValue === ''
      ? null
      : typeof rawValue === 'number'
      ? rawValue
      : /^\d+$/.test(String(rawValue))
      ? Number(rawValue)
      : '★';

  if (!rawPower || rawPower === 'none') {
    return { value, color: 'none' };
  }

  if (rawPower === 'special') {
    const sp = specialPowers.find((p) => p.slot === slot);
    return {
      value,
      color: 'white',
      special_power_id: sp?.id,
    };
  }

  const pac = PAC_BY_ID[rawPower];
  if (pac) {
    return {
      value,
      color: pac.color as PowerColor,
      power_id: pac.id,
    };
  }

  return { value, color: 'none' };
}

function buildImgUrl(item: HcUnitsListItem): string {
  if (item.img_url && item.img_url.startsWith('http')) {
    return item.img_url;
  }
  if (item.set_id && item.collector_number) {
    return `https://storage.googleapis.com/static.hcunits.net/images/set/${item.set_id}/${item.collector_number}.png`;
  }
  return `/api/figure-image/${item.id}`;
}

function normalizeListItem(item: HcUnitsListItem, setName: string): Unit {
  const rarity = mapRarity(item.rarity);
  const pvs = Array.isArray(item.point_values) && item.point_values.length > 0
    ? item.point_values
    : [{ point_value: 50, click_number: 1, powers: [], combat_symbols: [] }];

  const pointValues = pvs.map((p) => Number(p.point_value) || 0).filter((n) => n > 0);
  const startingLines = pvs.map((p) => Number(p.click_number) || 1);
  const firstPv = pvs[0];
  const allPowers = Array.from(new Set(pvs.flatMap((p) => p.powers ?? [])));

  // Build a lightweight synthetic click-1 preview for power filtering on list items
  const speedPowerId = allPowers.find((id) => PAC_BY_ID[id]?.slot === 'speed');
  const attackPowerId = allPowers.find((id) => PAC_BY_ID[id]?.slot === 'attack');
  const defensePowerId = allPowers.find((id) => PAC_BY_ID[id]?.slot === 'defense');
  const damagePowerId = allPowers.find((id) => PAC_BY_ID[id]?.slot === 'damage');

  const previewDial: DialClick[] = allPowers.length > 0
    ? [
        {
          click: 1,
          starting_line: 'green',
          speed: speedPowerId
            ? { value: null, color: PAC_BY_ID[speedPowerId].color, power_id: speedPowerId }
            : { value: null, color: 'none' },
          attack: attackPowerId
            ? { value: null, color: PAC_BY_ID[attackPowerId].color, power_id: attackPowerId }
            : { value: null, color: 'none' },
          defense: defensePowerId
            ? { value: null, color: PAC_BY_ID[defensePowerId].color, power_id: defensePowerId }
            : { value: null, color: 'none' },
          damage: damagePowerId
            ? { value: null, color: PAC_BY_ID[damagePowerId].color, power_id: damagePowerId }
            : { value: null, color: 'none' },
        },
        // Include extra hidden power tokens so power filter matches any power on the dial
        ...allPowers.slice(0, 12).map((pid, idx): DialClick => {
          const pac = PAC_BY_ID[pid];
          return {
            click: idx + 2,
            speed: pac?.slot === 'speed' ? { value: null, color: pac.color, power_id: pac.id } : { value: null, color: 'none' },
            attack: pac?.slot === 'attack' ? { value: null, color: pac.color, power_id: pac.id } : { value: null, color: 'none' },
            defense: pac?.slot === 'defense' ? { value: null, color: pac.color, power_id: pac.id } : { value: null, color: 'none' },
            damage: pac?.slot === 'damage' ? { value: null, color: pac.color, power_id: pac.id } : { value: null, color: 'none' },
          };
        }),
      ]
    : [];

  return {
    id: item.id,
    unit_code: `${item.set_id.toUpperCase()}-${item.collector_number ?? item.id}`,
    expansion_id: item.set_id,
    expansion_code: item.set_id.toUpperCase(),
    expansion_name: setName,
    collector_number: item.collector_number ?? '',
    name: item.name,
    real_name: item.real_name,
    universe: inferUniverse(item.set_id, setName),
    rarity,
    point_values: pointValues.length > 0 ? pointValues : [50],
    starting_lines: startingLines.length > 0 ? startingLines : [1],
    range: item.unit_range ?? 0,
    targets: item.targets ?? 1,
    base_size: mapBaseSize(item.dimensions),
    combat_symbols: mapCombatSymbols(firstPv?.combat_symbols ?? item.combat_symbols ?? []),
    keywords: item.keywords ?? [],
    team_abilities: (item.team_abilities ?? []).map((t) => t.replace(/_/g, '-')),
    traits: [],
    special_powers: [],
    dial: previewDial,
    formats: inferFormats(item.release_date, rarity),
    image_url: buildImgUrl(item),
    source_url: `https://hcunits.net/units/${item.id}/`,
    updated_at: item.release_date ?? '2026-01-01',
  };
}

function normalizeDetail(detail: HcUnitsDetail, setName: string): Unit {
  const base = normalizeListItem(detail, setName);

  const traits: UnitTrait[] = [];
  const specialPowers: UnitSpecialPower[] = [];

  (detail.special_powers ?? []).forEach((sp, idx) => {
    const descEn = sp.description ?? '';
    const descEs = descEn ? translateWithGlossary(descEn) : '';
    if (sp.type === 'trait' || !sp.type) {
      traits.push({
        id: `${detail.id}-trait-${idx}`,
        name_en: sp.name ?? 'TRAIT',
        description_en: descEn,
        description_es: descEs,
        icon: 'star',
      });
    } else if (
      sp.type === 'speed' ||
      sp.type === 'attack' ||
      sp.type === 'defense' ||
      sp.type === 'damage'
    ) {
      specialPowers.push({
        id: `${detail.id}-sp-${sp.type}-${idx}`,
        slot: sp.type,
        name_en: sp.name ?? 'SPECIAL POWER',
        description_en: descEn,
        description_es: descEs,
      });
    }
  });

  const improvedAbilities: ImprovedAbility[] = [];
  const firstPv = detail.point_values?.[0];
  if (firstPv?.improved_movement && firstPv.improved_movement.length > 0) {
    const codes = firstPv.improved_movement.map((c) => c.replace(/_/g, ' '));
    improvedAbilities.push({
      type: 'movement',
      codes,
      description_en: `Improved Movement: ${codes.join(', ')}.`,
      description_es: `Movimiento Mejorado: ignora ${codes.join(', ')} al moverse.`,
    });
  }
  if (firstPv?.improved_targeting && firstPv.improved_targeting.length > 0) {
    const codes = firstPv.improved_targeting.map((c) => c.replace(/_/g, ' '));
    improvedAbilities.push({
      type: 'targeting',
      codes,
      description_en: `Improved Targeting: ${codes.join(', ')}.`,
      description_es: `Puntería Mejorada: ignora ${codes.join(', ')} al trazar línea de visión.`,
    });
  }

  const dial: DialClick[] = (detail.dial ?? []).map((d) => {
    const defCell = resolveStatCell('defense', d.defense_value, d.defense_power, specialPowers);
    const spDef = defCell.special_power_id
      ? specialPowers.find((s) => s.id === defCell.special_power_id)
      : undefined;
    const isStop = Boolean(spDef && /\bSTOP\b/.test(spDef.description_en));

    return {
      click: d.click_number,
      starting_line: d.starting_line ? 'green' : undefined,
      is_stop_click: isStop,
      speed: resolveStatCell('speed', d.speed_value, d.speed_power, specialPowers),
      attack: resolveStatCell('attack', d.attack_value, d.attack_power, specialPowers),
      defense: defCell,
      damage: resolveStatCell('damage', d.damage_value, d.damage_power, specialPowers),
    };
  });

  return {
    ...base,
    real_name: detail.real_name,
    range: detail.unit_range ?? 0,
    targets: detail.targets ?? 1,
    combat_symbols: mapCombatSymbols(detail.combat_symbols ?? firstPv?.combat_symbols ?? []),
    keywords: detail.keywords ?? [],
    team_abilities: (detail.team_abilities ?? []).map((t) => t.replace(/_/g, '-')),
    improved_abilities: improvedAbilities,
    traits,
    special_powers: specialPowers,
    dial: dial.length > 0 ? dial : base.dial,
  };
}

export async function fetchHcUnitsExpansions(): Promise<Expansion[] | null> {
  const now = Date.now();
  if (setsCache.entry && setsCache.entry.expiresAt > now) {
    return setsCache.entry.value;
  }

  try {
    const res = await fetch(`${HCUNITS_BASE}/sets/`, {
      headers: { Accept: 'application/json' },
      next: { revalidate: 3600 },
    });
    if (!res.ok) return null;
    const raw: HcUnitsSetSummary[] = await res.json();
    const expansions: Expansion[] = raw.map((s) => {
      const universe = inferUniverse(s.id, s.name);
      return {
        id: s.id,
        code: s.id.toUpperCase(),
        name: s.name,
        universe,
        release_date: '',
        formats: ['Modern', 'Silver', 'Golden', 'Pulp'],
        unit_count: s.unit_count ?? 0,
        accent_color: universe === 'DC' ? '#f59e0b' : universe === 'Marvel' ? '#ef4444' : '#38bdf8',
      };
    });
    setsCache.entry = { value: expansions, expiresAt: now + CACHE_TTL_MS };
    return expansions;
  } catch {
    return null;
  }
}

export async function fetchHcUnitsBySet(setId: string): Promise<Unit[] | null> {
  const key = setId.toLowerCase();
  const now = Date.now();
  const cached = setUnitsCache.get(key);
  if (cached && cached.expiresAt > now) {
    return cached.value;
  }

  try {
    const res = await fetch(`${HCUNITS_BASE}/sets/${encodeURIComponent(key)}/`, {
      headers: { Accept: 'application/json' },
      next: { revalidate: 3600 },
    });
    if (!res.ok) return null;
    const data: { id: string; name: string; unit_list?: HcUnitsListItem[] } = await res.json();
    const items = (data.unit_list ?? []).filter((u) => !u.type || u.type === 'character');
    const units = items.map((item) => normalizeListItem(item, data.name ?? key.toUpperCase()));
    setUnitsCache.set(key, { value: units, expiresAt: now + CACHE_TTL_MS });
    return units;
  } catch {
    return null;
  }
}

export async function fetchHcUnitDetail(unitId: string): Promise<Unit | null> {
  const key = unitId.toLowerCase();
  const now = Date.now();
  const cached = unitDetailCache.get(key);
  if (cached && cached.expiresAt > now) {
    return cached.value;
  }

  try {
    const res = await fetch(`${HCUNITS_BASE}/units/${encodeURIComponent(key)}/`, {
      headers: { Accept: 'application/json' },
      next: { revalidate: 3600 },
    });
    if (!res.ok) return null;
    const detail: HcUnitsDetail = await res.json();
    const expansions = await fetchHcUnitsExpansions();
    const setName =
      expansions?.find((e) => e.id.toLowerCase() === detail.set_id?.toLowerCase())?.name ??
      detail.set_id?.toUpperCase() ??
      'HeroClix';

    const unit = normalizeDetail(detail, setName);
    unitDetailCache.set(key, { value: unit, expiresAt: now + CACHE_TTL_MS });
    return unit;
  } catch {
    return null;
  }
}

export async function fetchFeaturedHcUnits(): Promise<Unit[]> {
  const results = await Promise.all(FEATURED_SET_IDS.map((id) => fetchHcUnitsBySet(id)));
  const combined: Unit[] = [];
  for (const list of results) {
    if (list) combined.push(...list);
  }
  return combined;
}
