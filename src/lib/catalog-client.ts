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
let memFeaturedUnits: Unit[] | null = null;
const memSetUnits = new Map<string, Unit[]>();
const memUnitDetails = new Map<string, Unit>();
let memGlobalUnits: Unit[] | null = null;
let memAllWebUnits: Unit[] | null = null;
let inflightGlobal: Promise<Unit[]> | null = null;
let inflightWebCatalog: Promise<{ expansions: Expansion[]; units: Unit[] } | null> | null = null;

const IDB_NAME = 'clixhub_es_cache_v1';
const IDB_STORE = 'kv';
const IDB_GLOBAL_KEY = 'global_units_index_v3';
const IDB_CATALOG_KEY = 'web_featured_catalog_v3';
const IDB_TTL_MS = 12 * 60 * 60 * 1000;
let inflightWebAll: Promise<Unit[]> | null = null;

export function isNativeMobileRuntime(): boolean {
  if (process.env.NEXT_PUBLIC_MOBILE_BUILD === '1') return true;
  if (typeof window === 'undefined') return false;
  const cap = (window as unknown as { Capacitor?: { isNativePlatform?: () => boolean } }).Capacitor;
  return Boolean(cap?.isNativePlatform?.());
}

async function idbGet<T>(key: string): Promise<T | null> {
  if (typeof indexedDB === 'undefined') return null;
  return new Promise((resolve) => {
    try {
      const req = indexedDB.open(IDB_NAME, 1);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(IDB_STORE)) {
          db.createObjectStore(IDB_STORE);
        }
      };
      req.onsuccess = () => {
        const db = req.result;
        const tx = db.transaction(IDB_STORE, 'readonly');
        const getReq = tx.objectStore(IDB_STORE).get(key);
        getReq.onsuccess = () => {
          db.close();
          resolve((getReq.result as T) ?? null);
        };
        getReq.onerror = () => {
          db.close();
          resolve(null);
        };
      };
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

async function idbSet(key: string, value: unknown): Promise<void> {
  if (typeof indexedDB === 'undefined') return;
  return new Promise((resolve) => {
    try {
      const req = indexedDB.open(IDB_NAME, 1);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(IDB_STORE)) {
          db.createObjectStore(IDB_STORE);
        }
      };
      req.onsuccess = () => {
        const db = req.result;
        const tx = db.transaction(IDB_STORE, 'readwrite');
        tx.objectStore(IDB_STORE).put(value, key);
        tx.oncomplete = () => {
          db.close();
          resolve();
        };
        tx.onerror = () => {
          db.close();
          resolve();
        };
      };
      req.onerror = () => resolve();
    } catch {
      resolve();
    }
  });
}

async function fetchJsonDirect<T>(
  url: string,
  signal?: AbortSignal,
  timeoutMs = 20000
): Promise<T | null> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  const onExternalAbort = () => controller.abort();
  signal?.addEventListener('abort', onExternalAbort, { once: true });

  try {
    const res = await fetch(url, {
      headers: { Accept: 'application/json' },
      signal: controller.signal,
    });
    if (!res.ok) return null;
    return (await res.json()) as T;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
    signal?.removeEventListener('abort', onExternalAbort);
  }
}

async function fetchWebCatalogOnce(): Promise<{ expansions: Expansion[]; units: Unit[] } | null> {
  if (memSets && memFeaturedUnits) {
    return { expansions: memSets, units: memFeaturedUnits };
  }
  if (inflightWebCatalog) return inflightWebCatalog;

  inflightWebCatalog = (async () => {
    try {
      // Serve instantly from IndexedDB if fresh, and refresh silently in background
      const cached = await idbGet<{ savedAt: number; expansions: Expansion[]; units: Unit[] }>(
        IDB_CATALOG_KEY
      );
      if (
        cached &&
        Array.isArray(cached.expansions) &&
        cached.expansions.length > 0 &&
        Array.isArray(cached.units) &&
        cached.units.length > 0 &&
        Date.now() - cached.savedAt < IDB_TTL_MS
      ) {
        memSets = cached.expansions;
        memFeaturedUnits = cached.units;
        return { expansions: cached.expansions, units: cached.units };
      }

      const data = await fetchJsonDirect<{ expansions?: Expansion[]; units?: Unit[] }>('/api/units');
      if (!data) return null;
      const expansions = data.expansions && data.expansions.length > 0 ? data.expansions : SEED_EXPANSIONS;
      const units = data.units && data.units.length > 0 ? data.units : SEED_UNITS;
      if (data.expansions && data.expansions.length > 0) memSets = data.expansions;
      if (data.units && data.units.length > 0) memFeaturedUnits = data.units;
      if (data.expansions?.length && data.units?.length) {
        void idbSet(IDB_CATALOG_KEY, { savedAt: Date.now(), expansions: data.expansions, units: data.units });
      }
      return { expansions, units };
    } finally {
      inflightWebCatalog = null;
    }
  })();

  return inflightWebCatalog;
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

  const catalog = await fetchWebCatalogOnce();
  return catalog?.expansions ?? SEED_EXPANSIONS;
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
        .filter(
          (u) =>
            !u.type ||
            u.type === 'character' ||
            u.type === 'alternate_card' ||
            u.type === 'legacy_card'
        )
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
  if (memFeaturedUnits && memFeaturedUnits.length > 0) return memFeaturedUnits;

  if (isNativeMobileRuntime()) {
    const lists = await Promise.all(FEATURED_SET_IDS.map((id) => clientFetchUnitsByExpansion(id)));
    const combined = lists.flat();
    if (combined.length > 0) {
      memFeaturedUnits = combined;
      return combined;
    }
    return SEED_UNITS;
  }

  const catalog = await fetchWebCatalogOnce();
  return catalog?.units ?? SEED_UNITS;
}

async function loadAllNativeUnits(): Promise<Unit[]> {
  if (memGlobalUnits && memGlobalUnits.length > 0) return memGlobalUnits;
  if (inflightGlobal) return inflightGlobal;

  inflightGlobal = (async () => {
    try {
      const cached = await idbGet<{ savedAt: number; units: Unit[] }>(IDB_GLOBAL_KEY);
      if (cached && Array.isArray(cached.units) && cached.units.length > 0) {
        if (Date.now() - cached.savedAt < IDB_TTL_MS) {
          memGlobalUnits = cached.units;
          return cached.units;
        }
      }

      const sets = await clientFetchExpansions();
      const all: Unit[] = [];
      let succeededSets = 0;
      const BATCH = 10;
      for (let i = 0; i < sets.length; i += BATCH) {
        const batch = sets.slice(i, i + BATCH);
        const results = await Promise.all(
          batch.map((s) =>
            clientFetchUnitsByExpansion(s.id)
              .then((list) => {
                if (list.length > 0) succeededSets += 1;
                return list;
              })
              .catch(() => [] as Unit[])
          )
        );
        for (const list of results) all.push(...list);
      }

      const mostlyComplete = sets.length > 0 && succeededSets / sets.length >= 0.7;
      if (all.length > 0 && mostlyComplete) {
        memGlobalUnits = all;
        void idbSet(IDB_GLOBAL_KEY, { savedAt: Date.now(), units: all });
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
  if (signal?.aborted) {
    return { units: [], searchedAllExpansions: false };
  }

  if (!isNativeMobileRuntime()) {
    const isUnfilteredAll =
      !params.q &&
      !params.keyword &&
      typeof params.maxPoints !== 'number' &&
      (!params.format || params.format === 'all');

    if (isUnfilteredAll && memAllWebUnits && memAllWebUnits.length > 0) {
      return { units: memAllWebUnits, searchedAllExpansions: true };
    }

    if (isUnfilteredAll) {
      // Check IndexedDB cache first (instant reload of all 339 expansions!)
      const idbCached = await idbGet<{ savedAt: number; units: Unit[] }>(IDB_GLOBAL_KEY);
      if (
        idbCached &&
        Array.isArray(idbCached.units) &&
        idbCached.units.length > 500 &&
        Date.now() - idbCached.savedAt < IDB_TTL_MS
      ) {
        memAllWebUnits = idbCached.units;
        return { units: idbCached.units, searchedAllExpansions: true };
      }

      // Deduplicate concurrent global catalog loads
      if (!inflightWebAll) {
        inflightWebAll = (async () => {
          try {
            const data = await fetchJsonDirect<{ units?: Unit[] }>(
              '/api/units?scope=all&includeExpansions=0',
              undefined,
              60000
            );
            const list = data?.units ?? [];
            if (list.length > 0) {
              memAllWebUnits = list;
              void idbSet(IDB_GLOBAL_KEY, { savedAt: Date.now(), units: list });
            }
            return list;
          } finally {
            inflightWebAll = null;
          }
        })();
      }
      const list = await inflightWebAll;
      return { units: list, searchedAllExpansions: list.length > 0 };
    }

    const sp = new URLSearchParams();
    sp.set('scope', 'all');
    sp.set('includeExpansions', '0');
    if (params.q) sp.set('q', params.q);
    if (params.keyword) sp.set('keyword', params.keyword);
    if (typeof params.maxPoints === 'number') sp.set('maxPoints', String(params.maxPoints));
    if (params.format && params.format !== 'all') sp.set('format', params.format);

    const data = await fetchJsonDirect<{ units?: Unit[]; searchedAllExpansions?: boolean }>(
      `/api/units?${sp.toString()}`,
      signal,
      60000
    );
    return {
      units: data?.units ?? [],
      searchedAllExpansions: Boolean(data?.searchedAllExpansions),
    };
  }

  const all = await loadAllNativeUnits();
  if (signal?.aborted) {
    return { units: [], searchedAllExpansions: false };
  }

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
      memUnitDetails.set(normalized.id.toLowerCase(), normalized);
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
    memUnitDetails.set(data.unit.id.toLowerCase(), data.unit);
    return data.unit;
  }
  return (
    SEED_UNITS.find((u) => u.id.toLowerCase() === key || u.unit_code.toLowerCase() === key) ?? null
  );
}

let memEquipmentList: Unit[] | null = null;

export async function clientSearchEquipment(
  q?: string,
  expansion?: string,
  signal?: AbortSignal
): Promise<Unit[]> {
  if (signal?.aborted) return [];
  const query = (q ?? '').trim().toLowerCase();

  if (!isNativeMobileRuntime()) {
    if (!query && (!expansion || expansion === 'all') && memEquipmentList) {
      return memEquipmentList;
    }
    const sp = new URLSearchParams();
    sp.set('type', 'equipment');
    if (query) sp.set('q', query);
    if (expansion && expansion !== 'all') sp.set('expansion', expansion);
    const data = await fetchJsonDirect<{ units?: Unit[] }>(
      `/api/units?${sp.toString()}`,
      signal,
      60000
    );
    const list = data?.units ?? [];
    if (!query && (!expansion || expansion === 'all') && list.length > 0) {
      memEquipmentList = list;
    }
    return list;
  }

  // Native mobile fallback: fetch directly from popular sets including btu (Batman Team-Up) & ffgc
  const setIds =
    expansion && expansion !== 'all'
      ? [expansion]
      : ['ffgc', 'btu', 'mot', 'spv', 'av60', 'xm97', 'smba', 'not', 'svc', 'm25a'];
  const equipTypes = new Set(['equipment', 'object', 'special_object', 'relic']);
  const lists = await Promise.all(
    setIds.map(async (sid) => {
      const data = await fetchJsonDirect<{ name?: string; unit_list?: HcUnitsListItem[] }>(
        `${HCUNITS_BASE}/sets/${encodeURIComponent(sid)}/`,
        signal
      );
      return (data?.unit_list ?? [])
        .filter((u) => u.type && equipTypes.has(u.type.toLowerCase()))
        .map((item) => normalizeHcListItem(item, data?.name ?? sid.toUpperCase()));
    })
  );
  const combined = lists.flat();
  if (!query) return combined;
  return combined.filter(
    (u) =>
      u.name.toLowerCase().includes(query) ||
      u.unit_code.toLowerCase().includes(query) ||
      u.expansion_name.toLowerCase().includes(query)
  );
}
