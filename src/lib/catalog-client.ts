'use client';

import { SEED_EXPANSIONS, SEED_UNITS } from '@/data/seed-units';
import {
  FEATURED_SET_IDS,
  HCUNITS_BASE,
  HcUnitsDetail,
  HcUnitsListItem,
  HcUnitsSetSummary,
  normalizeHcDetail,
  normalizeHcListItem,
  normalizeHcSet,
} from '@/lib/hcunits-normalize';
import { Expansion, FormatLegality, Unit } from '@/types/heroclix';

let memSets: Expansion[] | null = null;
const memSetUnits = new Map<string, Unit[]>();
const memUnitDetails = new Map<string, Unit>();
let memGlobalUnits: Unit[] | null = null;
let inflightGlobal: Promise<Unit[]> | null = null;

export function isNativeMobileRuntime(): boolean {
  if (process.env.NEXT_PUBLIC_MOBILE_BUILD === '1') return true;
  if (typeof window === 'undefined') return false;
  const cap = (window as unknown as { Capacitor?: { isNativePlatform?: () => boolean } }).Capacitor;
  return Boolean(cap?.isNativePlatform?.());
}

async function fetchJsonDirect<T>(url: string, signal?: AbortSignal): Promise<T | null> {
  try {
    const res = await fetch(url, {
      headers: { Accept: 'application/json' },
      signal,
    });
    if (!res.ok) return null;
    return (await res.json()) as T;
  } catch {
    return null;
  }
}

export async function clientFetchExpansions(): Promise<Expansion[]> {
  if (memSets && memSets.length > 0) return memSets;

  if (isNativeMobileRuntime()) {
    const raw = await fetchJsonDirect<HcUnitsSetSummary[]>(`${HCUNITS_BASE}/sets/`);
    if (raw && Array.isArray(raw) && raw.length > 0) {
      memSets = raw.map(normalizeHcSet);
      return memSets;
    }
    return SEED_EXPANSIONS;
  }

  const data = await fetchJsonDirect<{ expansions?: Expansion[] }>('/api/units');
  if (data?.expansions && data.expansions.length > 0) {
    memSets = data.expansions;
    return memSets;
  }
  return SEED_EXPANSIONS;
}

export async function clientFetchUnitsByExpansion(setId: string): Promise<Unit[]> {
  const key = setId.toLowerCase();
  if (memSetUnits.has(key)) return memSetUnits.get(key)!;

  if (isNativeMobileRuntime()) {
    const data = await fetchJsonDirect<{ id: string; name?: string; unit_list?: HcUnitsListItem[] }>(
      `${HCUNITS_BASE}/sets/${encodeURIComponent(key)}/`
    );
    if (data?.unit_list) {
      const units = data.unit_list
        .filter((u) => !u.type || u.type === 'character')
        .map((item) => normalizeHcListItem(item, data.name ?? key.toUpperCase()));
      memSetUnits.set(key, units);
      return units;
    }
    return SEED_UNITS.filter((u) => u.expansion_id.toLowerCase() === key);
  }

  const data = await fetchJsonDirect<{ units?: Unit[] }>(
    `/api/units?expansion=${encodeURIComponent(setId)}`
  );
  if (data?.units) {
    memSetUnits.set(key, data.units);
    return data.units;
  }
  return SEED_UNITS.filter((u) => u.expansion_id.toLowerCase() === key);
}

export async function clientFetchFeaturedUnits(): Promise<Unit[]> {
  if (isNativeMobileRuntime()) {
    const lists = await Promise.all(FEATURED_SET_IDS.map((id) => clientFetchUnitsByExpansion(id)));
    const combined = lists.flat();
    return combined.length > 0 ? combined : SEED_UNITS;
  }

  const data = await fetchJsonDirect<{ units?: Unit[] }>('/api/units');
  return data?.units && data.units.length > 0 ? data.units : SEED_UNITS;
}

async function loadAllNativeUnits(): Promise<Unit[]> {
  if (memGlobalUnits && memGlobalUnits.length > 0) return memGlobalUnits;
  if (inflightGlobal) return inflightGlobal;

  inflightGlobal = (async () => {
    try {
      const sets = await clientFetchExpansions();
      const all: Unit[] = [];
      const BATCH = 12;
      for (let i = 0; i < sets.length; i += BATCH) {
        const batch = sets.slice(i, i + BATCH);
        const results = await Promise.all(
          batch.map((s) => clientFetchUnitsByExpansion(s.id).catch(() => []))
        );
        for (const list of results) all.push(...list);
      }
      if (all.length > 0) {
        memGlobalUnits = all;
      }
      return all.length > 0 ? all : SEED_UNITS;
    } finally {
      inflightGlobal = null;
    }
  })();

  return inflightGlobal;
}

export async function clientSearchGlobalUnits(
  params: {
    q?: string;
    keyword?: string;
    maxPoints?: number;
    format?: FormatLegality | 'all';
  },
  signal?: AbortSignal
): Promise<{ units: Unit[]; searchedAllExpansions: boolean }> {
  if (!isNativeMobileRuntime()) {
    const sp = new URLSearchParams();
    sp.set('scope', 'all');
    if (params.q) sp.set('q', params.q);
    if (params.keyword) sp.set('keyword', params.keyword);
    if (typeof params.maxPoints === 'number') sp.set('maxPoints', String(params.maxPoints));
    if (params.format && params.format !== 'all') sp.set('format', params.format);

    const data = await fetchJsonDirect<{ units?: Unit[]; searchedAllExpansions?: boolean }>(
      `/api/units?${sp.toString()}`,
      signal
    );
    return {
      units: data?.units ?? [],
      searchedAllExpansions: Boolean(data?.searchedAllExpansions),
    };
  }

  const all = await loadAllNativeUnits();
  const q = (params.q ?? '').trim().toLowerCase();
  const kwLower = (params.keyword ?? '').trim().toLowerCase();

  const filtered = all.filter((u) => {
    if (params.format && params.format !== 'all' && !u.formats.includes(params.format)) {
      return false;
    }
    if (typeof params.maxPoints === 'number' && !Number.isNaN(params.maxPoints)) {
      if (!u.point_values.some((p) => p <= params.maxPoints!)) return false;
    }
    if (kwLower && kwLower !== 'all') {
      if (!u.keywords.some((k) => k.toLowerCase() === kwLower)) return false;
    }
    if (q) {
      const nameLower = u.name.toLowerCase();
      const codeLower = u.unit_code.toLowerCase();
      if (/\d/.test(q)) {
        if (!nameLower.includes(q) && !codeLower.includes(q)) return false;
      } else {
        if (!nameLower.includes(q)) return false;
      }
    }
    return true;
  });

  if (q) {
    filtered.sort((a, b) => {
      const an = a.name.toLowerCase();
      const bn = b.name.toLowerCase();
      const ar = an === q ? 0 : an.startsWith(q) ? 1 : 2;
      const br = bn === q ? 0 : bn.startsWith(q) ? 1 : 2;
      if (ar !== br) return ar - br;
      return a.name.localeCompare(b.name);
    });
  }

  return { units: filtered, searchedAllExpansions: true };
}

export async function clientFetchUnitDetail(unitId: string): Promise<Unit | null> {
  const key = unitId.toLowerCase();
  if (memUnitDetails.has(key)) return memUnitDetails.get(key)!;

  if (isNativeMobileRuntime()) {
    const detail = await fetchJsonDirect<HcUnitsDetail>(
      `${HCUNITS_BASE}/units/${encodeURIComponent(key)}/`
    );
    if (detail) {
      const sets = await clientFetchExpansions();
      const setName =
        sets.find((e) => e.id.toLowerCase() === detail.set_id?.toLowerCase())?.name ??
        detail.set_id?.toUpperCase() ??
        'HeroClix';
      const normalized = normalizeHcDetail(detail, setName);
      memUnitDetails.set(key, normalized);
      return normalized;
    }
    return (
      SEED_UNITS.find(
        (u) => u.id.toLowerCase() === key || u.unit_code.toLowerCase() === key
      ) ?? null
    );
  }

  const data = await fetchJsonDirect<{ unit?: Unit }>(`/api/units/${encodeURIComponent(unitId)}`);
  if (data?.unit) {
    memUnitDetails.set(key, data.unit);
    return data.unit;
  }
  return (
    SEED_UNITS.find((u) => u.id.toLowerCase() === key || u.unit_code.toLowerCase() === key) ?? null
  );
}
