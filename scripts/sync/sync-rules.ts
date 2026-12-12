/**
 * Sincronizador oficial de reglas de HeroClix (WizKids Rules Portal)
 * - Detecta nuevas versiones de PDFs (Comprehensive Rulebook & PAC)
 * - Sincroniza PAC (48 poderes) y secciones del reglamento a Supabase o caché local
 */
import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import { PAC_POWERS } from '../../src/data/pac-powers';
import { RULES_VERSION, RULE_SECTIONS } from '../../src/data/rules-data';
import { getSupabaseAdminClient } from '../../src/lib/supabase';

const WIZKIDS_URL = process.env.WIZKIDS_RULES_URL || 'https://wizkids.com/heroclix/rules/';

async function detectOfficialPdfs(): Promise<{
  pdfLinks: string[];
  fingerprint: string;
  reachable: boolean;
}> {
  try {
    const res = await fetch(WIZKIDS_URL, {
      headers: { 'User-Agent': 'ClixHubES-RulesSync/1.0' },
    });
    if (!res.ok) {
      return { pdfLinks: [], fingerprint: '', reachable: false };
    }
    const html = await res.text();
    const matches = Array.from(html.matchAll(/https?:\/\/[^"'\s>]+\.pdf/gi)).map((m) => m[0]);
    const unique = Array.from(new Set(matches)).sort();
    const fingerprint = crypto.createHash('sha256').update(unique.join('|')).digest('hex');
    return { pdfLinks: unique, fingerprint, reachable: true };
  } catch {
    return { pdfLinks: [], fingerprint: '', reachable: false };
  }
}

export async function runRulesSync() {
  console.log(`[sync-rules] Consultando portal oficial: ${WIZKIDS_URL}`);
  const detected = await detectOfficialPdfs();

  if (detected.reachable) {
    console.log(`[sync-rules] PDFs oficiales detectados: ${detected.pdfLinks.length}`);
    for (const link of detected.pdfLinks.slice(0, 6)) {
      console.log(`  - ${link}`);
    }
  } else {
    console.log('[sync-rules] Portal WizKids no accesible desde este entorno; usando versión local.');
  }

  const sb = getSupabaseAdminClient();
  if (sb) {
    console.log('[sync-rules] Sincronizando PAC (48 poderes) y Reglamento hacia Supabase...');
    const { error: pacErr } = await sb
      .from('pac_powers')
      .upsert(PAC_POWERS, { onConflict: 'id' });
    if (pacErr) throw pacErr;

    const { error: rulesErr } = await sb
      .from('rules_sections')
      .upsert(RULE_SECTIONS, { onConflict: 'id' });
    if (rulesErr) throw rulesErr;

    await sb.from('sync_logs').insert({
      job_type: 'rules',
      status: 'success',
      source_url: WIZKIDS_URL,
      source_version: RULES_VERSION,
      source_hash: detected.fingerprint || null,
      items_added: PAC_POWERS.length,
      items_updated: RULE_SECTIONS.length,
      details: { detectedPdfs: detected.pdfLinks },
    });

    console.log('[sync-rules] Supabase actualizado correctamente.');
  } else {
    const outDir = path.join(process.cwd(), 'data');
    if (!fs.existsSync(outDir)) fs.mkdirSync(outDir, { recursive: true });
    fs.writeFileSync(
      path.join(outDir, 'rules-sync-state.json'),
      JSON.stringify(
        {
          checkedAt: new Date().toISOString(),
          version: RULES_VERSION,
          fingerprint: detected.fingerprint,
          detectedPdfs: detected.pdfLinks,
        },
        null,
        2
      )
    );
    console.log('[sync-rules] Modo local: estado guardado en data/rules-sync-state.json');
  }
}

if (require.main === module) {
  runRulesSync().catch((err) => {
    console.error('[sync-rules] Error:', err);
    process.exit(1);
  });
}
