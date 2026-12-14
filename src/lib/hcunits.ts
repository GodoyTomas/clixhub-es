import fs from 'fs';
import path from 'path';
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
const globalIndexCache: { entry: CacheEntry<Unit[]> | null; inflight: Promise<Unit[]> | null } = {
  entry: null,
  inflight: null,
};

const GLOBAL_INDEX_PATH = path.join(process.cwd(), 'data', 'global-units-index.json');
const GLOBAL_INDEX_TTL_MS = 24 * 60 * 60 * 1000;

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
  specialPowers: UnitSpecialPower[],
  specialBlockIndex = 0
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

  const normalized = rawPower.toLowerCase();
  const specialMatch = normalized.match(/^special(?:_?(\d+))?$/);
  if (specialMatch) {
    const slotSpecials = specialPowers.filter((p) => p.slot === slot);
    const explicitIdx = specialMatch[1] ? Math.max(0, Number(specialMatch[1]) - 1) : null;
    const targetIdx =
      explicitIdx !== null
        ? Math.min(explicitIdx, Math.max(0, slotSpecials.length - 1))
        : Math.min(specialBlockIndex, Math.max(0, slotSpecials.length - 1));
    const sp = slotSpecials[targetIdx] ?? slotSpecials[0];
    return {
      value,
      color: 'white',
      special_power_id: sp?.id,
    };
  }

  const pac = PAC_BY_ID[normalized] ?? PAC_BY_ID[rawPower];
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
  const allPowers = Array.from(new Set(pvs.flatMap((p) => p.powers ?? []))).filter((id) =>
    Boolean(PAC_BY_ID[id])
  );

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
    dial: [],
    dial_length: firstPv?.num_clicks ?? undefined,
    powers_summary: allPowers,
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

  const specialBlockTracker: Record<PowerSlot, { inSpecial: boolean; blockIndex: number }> = {
    speed: { inSpecial: false, blockIndex: -1 },
    attack: { inSpecial: false, blockIndex: -1 },
    defense: { inSpecial: false, blockIndex: -1 },
    damage: { inSpecial: false, blockIndex: -1 },
  };

  const nextBlockIndex = (slot: PowerSlot, rawPower?: string): number => {
    const isSpec = Boolean(rawPower && /^special(?:_?\d+)?$/i.test(rawPower));
    const state = specialBlockTracker[slot];
    if (isSpec) {
      if (!state.inSpecial) {
        state.blockIndex += 1;
        state.inSpecial = true;
      }
      return Math.max(0, state.blockIndex);
    }
    state.inSpecial = false;
    return 0;
  };

  const dial: DialClick[] = (detail.dial ?? []).map((d) => {
    const speedCell = resolveStatCell(
      'speed',
      d.speed_value,
      d.speed_power,
      specialPowers,
      nextBlockIndex('speed', d.speed_power)
    );
    const attackCell = resolveStatCell(
      'attack',
      d.attack_value,
      d.attack_power,
      specialPowers,
      nextBlockIndex('attack', d.attack_power)
    );
    const defCell = resolveStatCell(
      'defense',
      d.defense_value,
      d.defense_power,
      specialPowers,
      nextBlockIndex('defense', d.defense_power)
    );
    const damageCell = resolveStatCell(
      'damage',
      d.damage_value,
      d.damage_power,
      specialPowers,
      nextBlockIndex('damage', d.damage_power)
    );

    const activeSpecialIds = [
      speedCell.special_power_id,
      attackCell.special_power_id,
      defCell.special_power_id,
      damageCell.special_power_id,
    ].filter(Boolean);

    const isStop = activeSpecialIds.some((spId) => {
      const sp = specialPowers.find((s) => s.id === spId);
      return Boolean(sp && /\bSTOP\b/.test(sp.description_en));
    });

    return {
      click: d.click_number,
      starting_line: d.starting_line ? 'green' : undefined,
      is_stop_click: isStop,
      speed: speedCell,
      attack: attackCell,
      defense: defCell,
      damage: damageCell,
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

/**
 * Construye o lee desde caché el índice completo de TODAS las expansiones (339+ sets)
 * para que las búsquedas por nombre muestren el 100% de las coincidencias históricas.
 */
export async function fetchAllHcUnitsIndex(forceRefresh = false): Promise<Unit[]> {
  const now = Date.now();
  if (!forceRefresh && globalIndexCache.entry && globalIndexCache.entry.expiresAt > now) {
    return globalIndexCache.entry.value;
  }

  if (!forceRefresh) {
    try {
      if (fs.existsSync(GLOBAL_INDEX_PATH)) {
        const stat = fs.statSync(GLOBAL_INDEX_PATH);
        if (now - stat.mtimeMs < GLOBAL_INDEX_TTL_MS) {
          const parsed: Unit[] = JSON.parse(fs.readFileSync(GLOBAL_INDEX_PATH, 'utf-8'));
          if (Array.isArray(parsed) && parsed.length > 0) {
            globalIndexCache.entry = { value: parsed, expiresAt: now + GLOBAL_INDEX_TTL_MS };
            return parsed;
          }
        }
      }
    } catch {
      // ignore corrupt cache file and rebuild
    }
  }

  if (globalIndexCache.inflight) {
    return globalIndexCache.inflight;
  }

  globalIndexCache.inflight = (async () => {
    try {
      const expansions = await fetchHcUnitsExpansions();
      if (!expansions || expansions.length === 0) return [];

      const allUnits: Unit[] = [];
      const BATCH_SIZE = 16;

      for (let i = 0; i < expansions.length; i += BATCH_SIZE) {
        const batch = expansions.slice(i, i + BATCH_SIZE);
        const batchResults = await Promise.all(
          batch.map((exp) => fetchHcUnitsBySet(exp.id).catch(() => null))
        );
        for (const list of batchResults) {
          if (list) allUnits.push(...list);
        }
      }

      if (allUnits.length > 0) {
        globalIndexCache.entry = { value: allUnits, expiresAt: Date.now() + GLOBAL_INDEX_TTL_MS };
        try {
          const dir = path.dirname(GLOBAL_INDEX_PATH);
          if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
          fs.writeFileSync(GLOBAL_INDEX_PATH, JSON.stringify(allUnits));
        } catch {
          // non-fatal on read-only serverless fs
        }
      }

      return allUnits;
    } finally {
      globalIndexCache.inflight = null;
    }
  })();

  return globalIndexCache.inflight;
}
