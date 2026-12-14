/**
 * Sincronizador modular de expansiones, unidades y fotos reales de HeroClix.
 * Fuentes soportadas:
 *  1) API pública de HCUnits (todas las expansiones + fotos PNG reales de figuras)
 *  2) Feed JSON remoto configurable (UNITS_FEED_URL)
 *  3) Archivo local data/import-units.json (para cargas masivas personalizadas)
 */
import fs from 'fs';
import path from 'path';
import {
  fetchAllHcUnitsIndex,
  fetchHcUnitsExpansions,
} from '../../src/lib/hcunits';
import { SEED_EXPANSIONS, SEED_UNITS } from '../../src/data/seed-units';
import { getSupabaseAdminClient } from '../../src/lib/supabase';
import { translateHeroClixText } from '../../src/lib/translator';
import { Expansion, Unit } from '../../src/types/heroclix';

interface UnitsFeedPayload {
  expansions?: Expansion[];
  units?: Unit[];
}

async function loadExternalFeed(): Promise<UnitsFeedPayload> {
  const feedUrl = process.env.UNITS_FEED_URL;
  if (feedUrl) {
    console.log(`[sync-units] Descargando feed remoto: ${feedUrl}`);
    const res = await fetch(feedUrl, { headers: { 'User-Agent': 'ClixHubES-UnitsSync/1.0' } });
    if (!res.ok) throw new Error(`HTTP ${res.status} al leer UNITS_FEED_URL`);
    return (await res.json()) as UnitsFeedPayload;
  }

  const localImportPath = path.join(process.cwd(), 'data', 'import-units.json');
  if (fs.existsSync(localImportPath)) {
    console.log(`[sync-units] Leyendo archivo de importación local: ${localImportPath}`);
    return JSON.parse(fs.readFileSync(localImportPath, 'utf-8')) as UnitsFeedPayload;
  }

  // Pull ALL expansions and build complete global index with real PNG photos from HCUnits API
  console.log('[sync-units] Indexando TODAS las expansiones y fotos reales en HCUnits...');
  const [liveSets, liveUnits] = await Promise.all([
    fetchHcUnitsExpansions(),
    fetchAllHcUnitsIndex(true),
  ]);

  if (liveSets && liveUnits.length > 0) {
    return { expansions: liveSets, units: liveUnits };
  }

  return {};
}

async function enrichSpanishTranslations(units: Unit[]): Promise<Unit[]> {
  const enriched: Unit[] = [];

  for (const unit of units) {
    const traits = await Promise.all(
      unit.traits.map(async (t) => {
        if (t.description_es) return t;
        const tr = await translateHeroClixText(t.description_en, 'trait');
        return { ...t, description_es: tr.translated };
      })
    );

    const special_powers = await Promise.all(
      unit.special_powers.map(async (sp) => {
        if (sp.description_es) return sp;
        const tr = await translateHeroClixText(sp.description_en, 'special_power');
        return { ...sp, description_es: tr.translated };
      })
    );

    enriched.push({ ...unit, traits, special_powers });
  }

  return enriched;
}

export async function runUnitsSync() {
  const external = await loadExternalFeed();

  const expansions =
    external.expansions && external.expansions.length > 0
      ? external.expansions
      : SEED_EXPANSIONS;

  const baseUnits =
    external.units && external.units.length > 0 ? external.units : SEED_UNITS;

  const units = await enrichSpanishTranslations(baseUnits);

  console.log(
    `[sync-units] Preparadas ${expansions.length} expansiones y ${units.length} unidades con fotos reales.`
  );

  const sb = getSupabaseAdminClient();
  if (sb) {
    console.log('[sync-units] Guardando catálogo en Supabase...');
    const expansionRows = expansions.map((e) => ({
      ...e,
      release_date: e.release_date && /^\d{4}-\d{2}-\d{2}$/.test(e.release_date) ? e.release_date : null,
    }));
    const { error: expErr } = await sb
      .from('expansions')
      .upsert(expansionRows, { onConflict: 'id' });
    if (expErr) throw expErr;

    const unitRows = units.map(({ dial_length: _dl, powers_summary: _ps, ...row }) => row);
    const CHUNK_SIZE = 500;
    for (let i = 0; i < unitRows.length; i += CHUNK_SIZE) {
      const chunk = unitRows.slice(i, i + CHUNK_SIZE);
      const { error: unitErr } = await sb.from('units').upsert(chunk, { onConflict: 'id' });
      if (unitErr) throw unitErr;
    }

    await sb.from('sync_logs').insert({
      job_type: 'units',
      status: 'success',
      source_url: process.env.UNITS_FEED_URL || 'hcunits-api',
      source_version: new Date().toISOString().slice(0, 10),
      items_added: expansions.length,
      items_updated: units.length,
      details: { mode: 'upsert' },
    });
    console.log('[sync-units] Supabase actualizado con éxito.');
  } else {
    const outDir = path.join(process.cwd(), 'data');
    if (!fs.existsSync(outDir)) fs.mkdirSync(outDir, { recursive: true });
    fs.writeFileSync(path.join(outDir, 'expansions.json'), JSON.stringify(expansions, null, 2));
    fs.writeFileSync(path.join(outDir, 'units.json'), JSON.stringify(units, null, 2));
    console.log('[sync-units] Modo local: catálogo escrito en data/expansions.json y data/units.json');
  }
}

if (require.main === module) {
  runUnitsSync().catch((err) => {
    console.error('[sync-units] Error:', err);
    process.exit(1);
  });
}
