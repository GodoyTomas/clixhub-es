import { PAC_BY_ID } from '@/data/pac-powers';
import { translateImprovedCode, translateWithGlossary } from './translator';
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

export const HCUNITS_BASE = 'https://hcunits.net/api/v1';
export const FEATURED_SET_IDS = ['av60', 'ffgc', 'xm97', 've', 'm25a'];

export interface HcUnitsSetSummary {
  id: string;
  name: string;
  unit_count?: number;
}

export interface HcUnitsPointValue {
  point_value: number;
  click_number?: number;
  num_clicks?: number;
  powers?: string[];
  combat_symbols?: string[];
  improved_movement?: string[];
  improved_targeting?: string[];
}

export interface HcUnitsListItem {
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

export interface HcUnitsSpecialPower {
  name?: string;
  type?: string;
  description?: string;
  powers?: string[];
}

export interface HcUnitsDialClick {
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

export interface HcUnitsDetail extends HcUnitsListItem {
  special_powers?: HcUnitsSpecialPower[];
  dial?: HcUnitsDialClick[];
  associated_units?: string[];
}

export function buildFigureFallbackDataUri(name: string, code = ''): string {
  const esc = (s: string) =>
    s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 400"><defs><radialGradient id="bg" cx="50%" cy="40%" r="60%"><stop offset="0%" stop-color="#1e293b"/><stop offset="100%" stop-color="#090b10"/></radialGradient></defs><rect width="400" height="400" fill="url(#bg)"/><ellipse cx="200" cy="310" rx="108" ry="26" fill="#0f172a" stroke="#38bdf8" stroke-width="2"/><circle cx="200" cy="175" r="56" fill="#1e293b" stroke="#475569" stroke-width="2"/><text x="200" y="185" text-anchor="middle" fill="#38bdf8" font-family="system-ui,sans-serif" font-weight="900" font-size="28">CLIX</text><text x="200" y="355" text-anchor="middle" fill="#f8fafc" font-family="system-ui,sans-serif" font-weight="800" font-size="18">${esc(
    name.slice(0, 28)
  )}</text><text x="200" y="378" text-anchor="middle" fill="#94a3b8" font-family="monospace" font-size="12">${esc(
    code
  )}</text></svg>`;
  return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
}

export function inferUniverse(setId: string, name: string): Universe {
  const s = `${setId} ${name}`.toLowerCase();
  if (
    s.includes('dc') ||
    s.includes('wkd') ||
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

function inferFormats(
  releaseDate?: string,
  rarity?: UnitRarity,
  isLegacyCard = false
): FormatLegality[] {
  const formats: FormatLegality[] = ['Golden'];
  const year = releaseDate ? Number(releaseDate.slice(0, 4)) : 0;
  // Modern Age 3-year rolling legality window (WizKids 3-year policy)
  const modernCutoffYear = new Date().getFullYear() - 2;
  if (year >= 2017) formats.push('Silver');
  if (year >= modernCutoffYear) formats.push('Modern');
  if (!isLegacyCard && (rarity === 'Common' || rarity === 'Uncommon' || rarity === 'Rare')) {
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
  return buildFigureFallbackDataUri(item.name, item.id);
}

export function normalizeHcSet(s: HcUnitsSetSummary): Expansion {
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
}

export function normalizeHcListItem(item: HcUnitsListItem, setName: string): Unit {
  const rarity = mapRarity(item.rarity);
  const rawType = (item.type ?? 'character').toLowerCase();
  const isTeamUpCard = rawType === 'alternate_card';
  const isLegacyCard = rawType === 'legacy_card';
  const unitType: Unit['unit_type'] =
    rawType === 'bystander' ? 'bystander' : rawType === 'equipment' ? 'equipment' : 'character';
  const defaultFallbackPts = unitType === 'bystander' || unitType === 'equipment' ? 0 : 50;
  const pvs =
    Array.isArray(item.point_values) && item.point_values.length > 0
      ? item.point_values
      : [{ point_value: defaultFallbackPts, click_number: 1, powers: [], combat_symbols: [] }];

  const paired = pvs
    .map((p) => ({
      pts: Number(p.point_value) || 0,
      click: Math.max(1, Number(p.click_number) || 1),
    }))
    .filter((entry) => (unitType === 'character' ? entry.pts > 0 : entry.pts >= 0));
  const pointValues = paired.length > 0 ? paired.map((e) => e.pts) : [defaultFallbackPts];
  const startingLines = paired.length > 0 ? paired.map((e) => e.click) : [1];
  const firstPv = pvs[0];
  const allPowers = Array.from(new Set(pvs.flatMap((p) => p.powers ?? []))).filter((id) =>
    Boolean(PAC_BY_ID[id])
  );

  return {
    id: item.id,
    unit_code: `${item.set_id.toUpperCase()}-${item.collector_number ?? item.id}`,
    unit_type: unitType,
    is_team_up_card: isTeamUpCard || undefined,
    is_legacy_card: isLegacyCard || undefined,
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
    formats: inferFormats(item.release_date, rarity, isLegacyCard),
    image_url: buildImgUrl(item),
    source_url: `https://hcunits.net/units/${item.id}/`,
    updated_at: item.release_date ?? '2026-01-01',
  };
}

function parseStartingLineColor(raw?: string): DialClick['starting_line'] {
  if (!raw) return undefined;
  const v = raw.toLowerCase();
  if (v === 'green' || v === 'orange' || v === 'blue' || v === 'red') {
    return v;
  }
  return 'green';
}

export function normalizeHcDetail(detail: HcUnitsDetail, setName: string): Unit {
  const base = normalizeHcListItem(detail, setName);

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
        powers: Array.isArray(sp.powers) ? sp.powers : undefined,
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
        powers: Array.isArray(sp.powers) ? sp.powers : undefined,
      });
    }
  });

  const improvedAbilities: ImprovedAbility[] = [];
  const firstPv = detail.point_values?.[0];
  if (firstPv?.improved_movement && firstPv.improved_movement.length > 0) {
    const codes = firstPv.improved_movement.map((c) => c.replace(/_/g, ' '));
    const codesEs = firstPv.improved_movement.map(translateImprovedCode);
    improvedAbilities.push({
      type: 'movement',
      codes,
      description_en: `Improved Movement: ${codes.join(', ')}.`,
      description_es: `Movimiento Mejorado: ignora ${codesEs.join(', ')} al moverse.`,
    });
  }
  if (firstPv?.improved_targeting && firstPv.improved_targeting.length > 0) {
    const codes = firstPv.improved_targeting.map((c) => c.replace(/_/g, ' '));
    const codesEs = firstPv.improved_targeting.map(translateImprovedCode);
    improvedAbilities.push({
      type: 'targeting',
      codes,
      description_en: `Improved Targeting: ${codes.join(', ')}.`,
      description_es: `Puntería Mejorada: ignora ${codesEs.join(', ')} al trazar línea de visión.`,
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
      starting_line: parseStartingLineColor(d.starting_line),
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
    associated_unit_ids: detail.associated_units ?? [],
    dial: dial.length > 0 ? dial : base.dial,
  };
}
