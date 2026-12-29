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
const setRawListCache = new Map<string, CacheEntry<{ name: string; items: HcUnitsListItem[] }>>();
const equipmentCatalogCache: { entry: CacheEntry<Unit[]> | null; inflight: Promise<Unit[]> | null } =
  { entry: null, inflight: null };
const unitDetailCache = new Map<string, CacheEntry<Unit>>();
const EQUIPABLE_TYPES = new Set(['equipment', 'object', 'special_object', 'relic']);
const GLOBAL_EQUIPMENT_PATH = path.join(process.cwd(), 'data', 'global-equipment-index.json');
const globalIndexCache: { entry: CacheEntry<Unit[]> | null; inflight: Promise<Unit[]> | null } = {
  entry: null,
  inflight: null,
};

const GLOBAL_INDEX_PATH = path.join(process.cwd(), 'data', 'global-units-index-v3.json');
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

async function fetchRawSetList(
  setId: string
): Promise<{ name: string; items: HcUnitsListItem[] } | null> {
  const key = setId.toLowerCase();
  const now = Date.now();
  const cached = setRawListCache.get(key);
  if (cached && cached.expiresAt > now) return cached.value;

  try {
    const res = await fetchWithTimeout(`${HCUNITS_BASE}/sets/${encodeURIComponent(key)}/`, 15000);
    if (!res.ok) return null;
    const data: { id: string; name?: string; unit_list?: HcUnitsListItem[] } = await res.json();
    const val = { name: data.name ?? key.toUpperCase(), items: data.unit_list ?? [] };
    setRawListCache.set(key, { value: val, expiresAt: now + CACHE_TTL_MS });
    return val;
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

  const raw = await fetchRawSetList(key);
  if (!raw) return null;
  const items = raw.items.filter(
    (u) =>
      !u.type ||
      u.type === 'character' ||
      u.type === 'alternate_card' ||
      u.type === 'legacy_card'
  );
  const units = items.map((item) => normalizeHcListItem(item, raw.name));
  setUnitsCache.set(key, { value: units, expiresAt: now + CACHE_TTL_MS });
  return units;
}

export async function fetchAllHcEquipmentIndex(forceRefresh = false): Promise<Unit[]> {
  const now = Date.now();
  if (!forceRefresh && equipmentCatalogCache.entry && equipmentCatalogCache.entry.expiresAt > now) {
    return equipmentCatalogCache.entry.value;
  }

  if (!forceRefresh) {
    try {
      if (fs.existsSync(GLOBAL_EQUIPMENT_PATH)) {
        const stat = fs.statSync(GLOBAL_EQUIPMENT_PATH);
        if (now - stat.mtimeMs < GLOBAL_INDEX_TTL_MS) {
          const parsed: Unit[] = JSON.parse(fs.readFileSync(GLOBAL_EQUIPMENT_PATH, 'utf-8'));
          if (Array.isArray(parsed) && parsed.length > 0) {
            equipmentCatalogCache.entry = { value: parsed, expiresAt: now + GLOBAL_INDEX_TTL_MS };
            return parsed;
          }
        }
      }
    } catch {
      // ignore corrupt cache file and rebuild
    }
  }

  if (equipmentCatalogCache.inflight) return equipmentCatalogCache.inflight;

  equipmentCatalogCache.inflight = (async () => {
    try {
      const expansions = await fetchHcUnitsExpansions();
      if (!expansions || expansions.length === 0) return [];

      const all: Unit[] = [];
      const BATCH_SIZE = 32;
      for (let i = 0; i < expansions.length; i += BATCH_SIZE) {
        const batch = expansions.slice(i, i + BATCH_SIZE);
        const results = await Promise.all(
          batch.map(async (exp) => {
            const raw = await fetchRawSetList(exp.id);
            if (!raw) return [] as Unit[];
            return raw.items
              .filter((item) => item.type && EQUIPABLE_TYPES.has(item.type.toLowerCase()))
              .map((item) => normalizeHcListItem(item, raw.name));
          })
        );
        for (const list of results) all.push(...list);
      }

      if (all.length > 0) {
        equipmentCatalogCache.entry = { value: all, expiresAt: Date.now() + GLOBAL_INDEX_TTL_MS };
        try {
          fs.mkdirSync(path.dirname(GLOBAL_EQUIPMENT_PATH), { recursive: true });
          fs.writeFileSync(GLOBAL_EQUIPMENT_PATH, JSON.stringify(all), 'utf-8');
        } catch {
          // ignore read-only fs
        }
      }
      return all;
    } finally {
      equipmentCatalogCache.inflight = null;
    }
  })();

  return equipmentCatalogCache.inflight;
}

export async function fetchHcEquipmentCatalog(q?: string, setId?: string): Promise<Unit[]> {
  let all: Unit[];

  if (setId && setId !== 'all') {
    const raw = await fetchRawSetList(setId);
    all = (raw?.items ?? [])
      .filter((u) => u.type && EQUIPABLE_TYPES.has(u.type.toLowerCase()))
      .map((item) => normalizeHcListItem(item, raw?.name ?? setId.toUpperCase()));
  } else {
    all = await fetchAllHcEquipmentIndex();
  }

  const query = (q ?? '').trim().toLowerCase();
  if (!query) return all;
  return all
    .filter(
      (eq) =>
        eq.name.toLowerCase().includes(query) ||
        eq.unit_code.toLowerCase().includes(query) ||
        eq.expansion_id.toLowerCase().includes(query) ||
        eq.expansion_name.toLowerCase().includes(query)
    )
    .sort((a, b) => {
      const aExact = a.name.toLowerCase() === query ? 0 : a.name.toLowerCase().startsWith(query) ? 1 : 2;
      const bExact = b.name.toLowerCase() === query ? 0 : b.name.toLowerCase().startsWith(query) ? 1 : 2;
      if (aExact !== bExact) return aExact - bExact;
      return a.name.localeCompare(b.name);
    });
}

export async function fetchHcUnitDetail(unitId: string): Promise<Unit | null> {
  const exactId = unitId.trim();
  const key = exactId.toLowerCase();
  const now = Date.now();
  const cached = unitDetailCache.get(key);
  if (cached && cached.expiresAt > now) {
    return cached.value;
  }

  try {
    // Preserve exact case first (HCUnits uses case-sensitive IDs like dcxDCX-s001, m25aLS101, ffgcOS001, mvxMVX-s002a!)
    const [primaryRes, expansions] = await Promise.all([
      fetchWithTimeout(`${HCUNITS_BASE}/units/${encodeURIComponent(exactId)}/`, 15000),
      fetchHcUnitsExpansions(),
    ]);
    let res = primaryRes;
    if (!res.ok && exactId !== key) {
      res = await fetchWithTimeout(`${HCUNITS_BASE}/units/${encodeURIComponent(key)}/`, 15000);
    }
    if (!res.ok) return null;
    const detail: HcUnitsDetail = await res.json();
    const setName =
      expansions?.find((e) => e.id.toLowerCase() === detail.set_id?.toLowerCase())?.name ??
      detail.set_id?.toUpperCase() ??
      'HeroClix';

    const unit = normalizeHcDetail(detail, setName);

    const fetchAssociatedById = async (assocId: string): Promise<Unit | null> => {
      try {
        const aRes = await fetchWithTimeout(
          `${HCUNITS_BASE}/units/${encodeURIComponent(assocId)}/`,
          10000
        );
        if (!aRes.ok) return null;
        const aDetail: HcUnitsDetail = await aRes.json();
        const aSetName =
          expansions?.find((e) => e.id.toLowerCase() === aDetail.set_id?.toLowerCase())?.name ??
          aDetail.set_id?.toUpperCase() ??
          setName;
        return normalizeHcDetail(aDetail, aSetName);
      } catch {
        return null;
      }
    };

    // Automatically attach printed card bystanders & matching Team-Up / Alternate Cards in the same set!
    if (
      (!detail.type ||
        detail.type === 'character' ||
        detail.type === 'alternate_card' ||
        detail.type === 'legacy_card') &&
      detail.set_id
    ) {
      const rawSet = await fetchRawSetList(detail.set_id);
      const prefix = `${detail.id.toLowerCase()}bt`;
      const matchingBystanders = (rawSet?.items ?? []).filter(
        (item) => item.type === 'bystander' && item.id.toLowerCase().startsWith(prefix)
      );
      if (matchingBystanders.length > 0) {
        const bystanderDetails = await Promise.all(
          matchingBystanders.slice(0, 6).map(async (bt) => {
            const loaded = await fetchAssociatedById(bt.id);
            return loaded ?? normalizeHcListItem(bt, setName);
          })
        );
        unit.associated_bystanders = bystanderDetails;
      }

      // Attach matching Team-Up / Alternate Cards (e.g. btu014 -> btu014.1, mot028 -> mot028.01, ffgc509 -> ffgc509.1)
      const baseColNum = (detail.collector_number ?? '').split('.')[0];
      if (baseColNum) {
        const relatedAlts = (rawSet?.items ?? [])
          .filter(
            (item) =>
              item.id.toLowerCase() !== detail.id.toLowerCase() &&
              (item.type === 'alternate_card' ||
                (detail.type === 'alternate_card' && (!item.type || item.type === 'character'))) &&
              (item.collector_number ?? '').split('.')[0] === baseColNum
          )
          .map((item) => {
            const norm = normalizeHcListItem(item, setName);
            return {
              id: norm.id,
              unit_code: norm.unit_code,
              name: norm.name,
              image_url: norm.image_url,
            };
          });
        if (relatedAlts.length > 0) {
          unit.team_up_cards = relatedAlts;
        }
      }
    }

    // Automatically attach associated equipment sub-cards (Trick Arrow cards, Batarang swaps, Lantern Constructs, FFGC Utility Belt One-Shots!)
    if (EQUIPABLE_TYPES.has(detail.type ?? '')) {
      let assocIds = [...(detail.associated_units ?? [])];
      // Utility Belt FFGC (#531) links to the 6 official FFGC Utility Belt One-Shots!
      if (
        assocIds.length === 0 &&
        detail.id.toLowerCase() === 'ffgc531'
      ) {
        assocIds = [
          'ffgcOS001',
          'ffgcOS002',
          'ffgcOS003',
          'ffgcOS004',
          'ffgcOS005',
          'ffgcOS006',
        ];
        unit.associated_unit_ids = assocIds;
      }
      if (assocIds.length > 0) {
        const loadedCards = await Promise.all(
          assocIds.slice(0, 20).map((aid) => fetchAssociatedById(aid))
        );
        const validCards = loadedCards.filter((c): c is Unit => Boolean(c));
        if (validCards.length > 0) {
          unit.associated_cards = validCards;
        }
      }
    }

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
