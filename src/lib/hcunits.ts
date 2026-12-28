import fs from 'fs';
import path from 'path';
import {
  FEATURED_SET_IDS,
  HCUNITS_BASE,
  HcUnitsDetail,
  HcUnitsListItem,
  HcUnitsSetSummary,
  normalizeHcDetail,
  normalizeHcListItem,
  normalizeHcSet,
} from './hcunits-normalize';
import { Expansion, Unit } from '@/types/heroclix';

export { FEATURED_SET_IDS };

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

async function fetchWithTimeout(url: string, timeoutMs = 15000): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, {
      headers: { Accept: 'application/json' },
      next: { revalidate: 3600 },
      signal: controller.signal,
    });
  } finally {
    clearTimeout(timer);
  }
}

export async function fetchHcUnitsExpansions(): Promise<Expansion[] | null> {
  const now = Date.now();
  if (setsCache.entry && setsCache.entry.expiresAt > now) {
    return setsCache.entry.value;
  }

  try {
    const res = await fetchWithTimeout(`${HCUNITS_BASE}/sets/`, 15000);
    if (!res.ok) return null;
    const raw: HcUnitsSetSummary[] = await res.json();
    const expansions = raw.map(normalizeHcSet);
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
    const res = await fetchWithTimeout(`${HCUNITS_BASE}/sets/${encodeURIComponent(key)}/`, 15000);
    if (!res.ok) return null;
    const data: { id: string; name: string; unit_list?: HcUnitsListItem[] } = await res.json();
    const items = (data.unit_list ?? []).filter((u) => !u.type || u.type === 'character');
    const units = items.map((item) => normalizeHcListItem(item, data.name ?? key.toUpperCase()));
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
    // Fetch unit detail and expansions metadata in parallel (cuts cold latency in ~half)
    const [res, expansions] = await Promise.all([
      fetchWithTimeout(`${HCUNITS_BASE}/units/${encodeURIComponent(key)}/`, 15000),
      fetchHcUnitsExpansions(),
    ]);
    if (!res.ok) return null;
    const detail: HcUnitsDetail = await res.json();
    const setName =
      expansions?.find((e) => e.id.toLowerCase() === detail.set_id?.toLowerCase())?.name ??
      detail.set_id?.toUpperCase() ??
      'HeroClix';

    const unit = normalizeHcDetail(detail, setName);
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
      const BATCH_SIZE = 32;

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
