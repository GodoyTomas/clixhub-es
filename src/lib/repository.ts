import fs from 'fs';
import path from 'path';
import {
  Expansion,
  FormatLegality,
  PacPower,
  RuleSection,
  SyncStatusInfo,
  TeamAbility,
  Unit,
  UnitRarity,
  Universe,
} from '@/types/heroclix';
import { PAC_POWERS } from '@/data/pac-powers';
import { RULES_UPDATED_AT, RULES_VERSION, RULE_SECTIONS, TEAM_ABILITIES } from '@/data/rules-data';
import { SEED_EXPANSIONS, SEED_UNITS } from '@/data/seed-units';
import {
  fetchAllHcUnitsIndex,
  fetchFeaturedHcUnits,
  fetchHcUnitDetail,
  fetchHcUnitsBySet,
  fetchHcUnitsExpansions,
} from './hcunits';
import { getSupabaseClient, isSupabaseConfigured } from './supabase';

export interface UnitSearchFilters {
  q?: string;
  expansion?: string;
  scope?: 'featured' | 'all';
  universe?: Universe | 'all';
  format?: FormatLegality | 'all';
  rarity?: UnitRarity | 'all';
  minPoints?: number;
  maxPoints?: number;
  power?: string;
  keyword?: string;
  sort?: 'name' | 'points_asc' | 'points_desc' | 'newest';
}

function loadLocalImportedData(): { expansions: Expansion[]; units: Unit[]; rules?: RuleSection[] } {
  const customUnitsPath = path.join(process.cwd(), 'data', 'units.json');
  const customExpansionsPath = path.join(process.cwd(), 'data', 'expansions.json');
  const customRulesPath = path.join(process.cwd(), 'data', 'rules.json');

  let expansions = [...SEED_EXPANSIONS];
  let units = [...SEED_UNITS];
  let rules: RuleSection[] | undefined;

  try {
    if (fs.existsSync(customExpansionsPath)) {
      const imported: Expansion[] = JSON.parse(fs.readFileSync(customExpansionsPath, 'utf-8'));
      const map = new Map<string, Expansion>();
      for (const e of expansions) map.set(e.id, e);
      for (const e of imported) map.set(e.id, e);
      expansions = Array.from(map.values());
    }
  } catch {
    // Fallback silently
  }

  try {
    if (fs.existsSync(customUnitsPath)) {
      const imported: Unit[] = JSON.parse(fs.readFileSync(customUnitsPath, 'utf-8'));
      const map = new Map<string, Unit>();
      for (const u of units) map.set(u.id, u);
      for (const u of imported) map.set(u.id, u);
      units = Array.from(map.values());
    }
  } catch {
    // Fallback silently
  }

  try {
    if (fs.existsSync(customRulesPath)) {
      rules = JSON.parse(fs.readFileSync(customRulesPath, 'utf-8'));
    }
  } catch {
    // Fallback silently
  }

  return { expansions, units, rules };
}

export async function getExpansions(): Promise<Expansion[]> {
  const sb = getSupabaseClient();
  if (sb) {
    const { data, error } = await sb
      .from('expansions')
      .select('*')
      .order('release_date', { ascending: false });
    if (!error && data && data.length > 0) {
      return data as Expansion[];
    }
  }

  const liveSets = await fetchHcUnitsExpansions();
  if (liveSets && liveSets.length > 0) {
    return liveSets;
  }

  return loadLocalImportedData().expansions;
}

export async function getAllUnits(expansionId?: string): Promise<Unit[]> {
  // If user requested a specific expansion from the 339 live sets, load it directly!
  if (expansionId && expansionId !== 'all') {
    const sb = getSupabaseClient();
    if (sb) {
      const { data, error } = await sb
        .from('units')
        .select('*')
        .eq('expansion_id', expansionId)
        .limit(500);
      if (!error && data && data.length > 0) return data as Unit[];
    }
    const liveSetUnits = await fetchHcUnitsBySet(expansionId);
    if (liveSetUnits && liveSetUnits.length > 0) {
      return liveSetUnits;
    }
  }

  const sb = getSupabaseClient();
  if (sb) {
    const { data, error } = await sb
      .from('units')
      .select('*')
      .order('updated_at', { ascending: false })
      .limit(1000);
    if (!error && data && data.length > 0) {
      return data as Unit[];
    }
  }

  // Live real HeroClix catalog with real miniature photos!
  const featuredLive = await fetchFeaturedHcUnits();
  if (featuredLive.length > 0) {
    return featuredLive;
  }

  return loadLocalImportedData().units;
}

export async function searchUnits(filters: UnitSearchFilters = {}): Promise<Unit[]> {
  const hasSpecificExpansion = Boolean(filters.expansion && filters.expansion !== 'all');
  const shouldSearchAllSets =
    !hasSpecificExpansion &&
    (filters.scope === 'all' || Boolean((filters.q ?? '').trim().length >= 2));

  let all: Unit[];
  const sb = getSupabaseClient();
  if (shouldSearchAllSets && sb) {
    // Fast Postgres query using GIN/trigram indexes when Supabase is configured
    let queryBuilder = sb.from('units').select('*').limit(500);
    const trimmedQ = (filters.q ?? '').trim();
    if (trimmedQ) {
      if (/\d/.test(trimmedQ)) {
        const escaped = trimmedQ.replace(/[%_,()]/g, '');
        queryBuilder = queryBuilder.or(`name.ilike.%${escaped}%,unit_code.ilike.%${escaped}%`);
      } else {
        queryBuilder = queryBuilder.ilike('name', `%${trimmedQ}%`);
      }
    }
    if (filters.keyword && filters.keyword !== 'all') {
      queryBuilder = queryBuilder.contains('keywords', [filters.keyword]);
    }
    if (filters.universe && filters.universe !== 'all') {
      queryBuilder = queryBuilder.eq('universe', filters.universe);
    }
    if (filters.format && filters.format !== 'all') {
      queryBuilder = queryBuilder.contains('formats', [filters.format]);
    }
    const { data, error } = await queryBuilder;
    if (!error && data && data.length > 0) {
      all = data as Unit[];
    } else {
      const fullIndex = await fetchAllHcUnitsIndex();
      all = fullIndex.length > 0 ? fullIndex : await getAllUnits();
    }
  } else if (shouldSearchAllSets) {
    const fullIndex = await fetchAllHcUnitsIndex();
    all = fullIndex.length > 0 ? fullIndex : await getAllUnits();
  } else {
    all = await getAllUnits(filters.expansion);
  }
  const q = (filters.q ?? '').trim().toLowerCase();

  let result = all.filter((u) => {
    if (filters.expansion && filters.expansion !== 'all') {
      if (
        u.expansion_id.toLowerCase() !== filters.expansion.toLowerCase() &&
        u.expansion_code.toLowerCase() !== filters.expansion.toLowerCase()
      ) {
        return false;
      }
    }

    if (filters.universe && filters.universe !== 'all' && u.universe !== filters.universe) {
      return false;
    }

    if (filters.format && filters.format !== 'all' && !u.formats.includes(filters.format)) {
      return false;
    }

    if (filters.rarity && filters.rarity !== 'all' && u.rarity !== filters.rarity) {
      return false;
    }

    if (typeof filters.minPoints === 'number' && !Number.isNaN(filters.minPoints)) {
      const hasMatch = u.point_values.some((p) => p >= filters.minPoints!);
      if (!hasMatch) return false;
    }

    if (typeof filters.maxPoints === 'number' && !Number.isNaN(filters.maxPoints)) {
      const hasMatch = u.point_values.some((p) => p <= filters.maxPoints!);
      if (!hasMatch) return false;
    }

    if (filters.power && filters.power !== 'all') {
      const hasInSummary = u.powers_summary?.includes(filters.power) ?? false;
      const hasPower =
        hasInSummary ||
        u.dial.some(
          (c) =>
            c.speed.power_id === filters.power ||
            c.attack.power_id === filters.power ||
            c.defense.power_id === filters.power ||
            c.damage.power_id === filters.power
        );
      if (!hasPower) return false;
    }

    if (filters.keyword && filters.keyword !== 'all') {
      const kwLower = filters.keyword.toLowerCase();
      if (!u.keywords.some((k) => k.toLowerCase() === kwLower)) return false;
    }

    if (q) {
      const nameLower = u.name.toLowerCase();
      const codeLower = u.unit_code.toLowerCase();
      const looksLikeCode = /\d/.test(q);
      if (looksLikeCode) {
        if (!nameLower.includes(q) && !codeLower.includes(q)) return false;
      } else {
        if (!nameLower.includes(q)) return false;
      }
    }

    return true;
  });

  if (q && (!filters.sort || filters.sort === 'name')) {
    // Prioritize exact name matches first, then startsWith, then contains
    result = result.sort((a, b) => {
      const an = a.name.toLowerCase();
      const bn = b.name.toLowerCase();
      const aExact = an === q ? 0 : an.startsWith(q) ? 1 : 2;
      const bExact = bn === q ? 0 : bn.startsWith(q) ? 1 : 2;
      if (aExact !== bExact) return aExact - bExact;
      return a.name.localeCompare(b.name);
    });
    return result;
  }

  switch (filters.sort) {
    case 'points_asc':
      result = result.sort((a, b) => Math.min(...a.point_values) - Math.min(...b.point_values));
      break;
    case 'points_desc':
      result = result.sort((a, b) => Math.max(...b.point_values) - Math.max(...a.point_values));
      break;
    case 'newest':
      result = result.sort((a, b) => b.updated_at.localeCompare(a.updated_at));
      break;
    case 'name':
    default:
      result = result.sort((a, b) => a.name.localeCompare(b.name));
      break;
  }

  return result;
}

export async function getUnitById(id: string): Promise<Unit | null> {
  const sb = getSupabaseClient();
  if (sb) {
    const byId = await sb.from('units').select('*').eq('id', id).limit(1).maybeSingle();
    if (!byId.error && byId.data) return byId.data as Unit;

    const byCode = await sb
      .from('units')
      .select('*')
      .ilike('unit_code', id)
      .limit(1)
      .maybeSingle();
    if (!byCode.error && byCode.data) return byCode.data as Unit;
  }

  // Try real live HCUnits detail API first (works for ALL 339 expansions!)
  const liveDetail = await fetchHcUnitDetail(id);
  if (liveDetail) return liveDetail;

  // Fallback to local seed data
  const local = loadLocalImportedData().units;
  return (
    local.find(
      (u) => u.id.toLowerCase() === id.toLowerCase() || u.unit_code.toLowerCase() === id.toLowerCase()
    ) ?? null
  );
}

export async function getPacPowers(): Promise<PacPower[]> {
  const sb = getSupabaseClient();
  if (sb) {
    const { data, error } = await sb.from('pac_powers').select('*');
    if (!error && data && data.length > 0) return data as PacPower[];
  }
  return PAC_POWERS;
}

export async function getRulesData(): Promise<{
  sections: RuleSection[];
  teamAbilities: TeamAbility[];
  pac: PacPower[];
  version: string;
  updatedAt: string;
}> {
  const sb = getSupabaseClient();
  let sections = RULE_SECTIONS;

  if (sb) {
    const { data, error } = await sb
      .from('rules_sections')
      .select('*')
      .order('section_number', { ascending: true });
    if (!error && data && data.length > 0) {
      sections = data as RuleSection[];
    }
  } else {
    const local = loadLocalImportedData();
    if (local.rules && local.rules.length > 0) sections = local.rules;
  }

  const pac = await getPacPowers();
  return {
    sections,
    teamAbilities: TEAM_ABILITIES,
    pac,
    version: sections[0]?.version ?? RULES_VERSION,
    updatedAt: sections[0]?.updated_at ?? RULES_UPDATED_AT,
  };
}

export async function getSyncStatus(preloaded?: {
  expansions?: Expansion[];
  units?: Unit[];
}): Promise<SyncStatusInfo> {
  const [expansions, units] = await Promise.all([
    preloaded?.expansions ? Promise.resolve(preloaded.expansions) : getExpansions(),
    preloaded?.units ? Promise.resolve(preloaded.units) : getAllUnits(),
  ]);
  const mode = isSupabaseConfigured() ? 'supabase' : 'local';
  const translatorMode = 'glossary-offline' as const;

  let lastRulesSync = RULES_UPDATED_AT;
  let lastUnitsSync = units[0]?.updated_at ?? RULES_UPDATED_AT;

  const sb = getSupabaseClient();
  if (sb) {
    const { data: logs } = await sb
      .from('sync_logs')
      .select('job_type, executed_at')
      .eq('status', 'success')
      .order('executed_at', { ascending: false })
      .limit(10);
    if (logs) {
      const ruleLog = logs.find((l) => l.job_type === 'rules' || l.job_type === 'pac');
      const unitLog = logs.find((l) => l.job_type === 'units');
      if (ruleLog?.executed_at) lastRulesSync = ruleLog.executed_at;
      if (unitLog?.executed_at) lastUnitsSync = unitLog.executed_at;
    }
  }

  return {
    mode,
    lastRulesSync,
    rulesVersion: RULES_VERSION,
    lastUnitsSync,
    totalExpansions: expansions.length,
    totalUnits: units.length,
    translatorMode,
  };
}
