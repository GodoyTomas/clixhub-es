import crypto from 'crypto';
import { NextRequest, NextResponse } from 'next/server';
import { getSyncStatus } from '@/lib/repository';
import { getSupabaseAdminClient } from '@/lib/supabase';
import { Unit, Expansion } from '@/types/heroclix';

export async function GET() {
  const status = await getSyncStatus();
  return NextResponse.json(status);
}

/**
 * Endpoint protegido para recibir sincronizaciones programadas (GitHub Actions / Vercel Cron)
 * o importación de expansiones nuevas en JSON.
 */
function safeCompareSecret(provided: string | null, expected: string): boolean {
  if (!provided) return false;
  const expectedHeader = `Bearer ${expected}`;
  const a = Buffer.from(provided);
  const b = Buffer.from(expectedHeader);
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

export async function POST(request: NextRequest) {
  const secret = process.env.SYNC_SECRET_TOKEN;
  const authHeader = request.headers.get('authorization');

  if (!secret || !safeCompareSecret(authHeader, secret)) {
    return NextResponse.json({ error: 'No autorizado' }, { status: 401 });
  }

  try {
    const body = await request.json();
    const sbAdmin = getSupabaseAdminClient();

    if (!sbAdmin) {
      return NextResponse.json(
        {
          ok: false,
          message:
            'Supabase no está configurado todavía. Para sincronizar en modo local, ejecuta `npm run sync:all` o agrega las variables de Supabase en .env.local.',
        },
        { status: 200 }
      );
    }

    let addedExpansions = 0;
    let upsertedUnits = 0;

    if (Array.isArray(body.expansions) && body.expansions.length > 0) {
      const expansions: Expansion[] = body.expansions;
      const { error } = await sbAdmin.from('expansions').upsert(expansions, { onConflict: 'id' });
      if (error) throw error;
      addedExpansions = expansions.length;
    }

    if (Array.isArray(body.units) && body.units.length > 0) {
      const units: Unit[] = body.units;
      const sanitizedUnits = units.map(
        ({ dial_length: _dl, powers_summary: _ps, is_custom: _ic, ...row }) => row
      );
      const { error } = await sbAdmin.from('units').upsert(sanitizedUnits, { onConflict: 'id' });
      if (error) throw error;
      upsertedUnits = sanitizedUnits.length;
    }

    await sbAdmin.from('sync_logs').insert({
      job_type: body.jobType ?? 'units',
      status: 'success',
      source_url: body.sourceUrl ?? 'api-push',
      source_version: body.version ?? new Date().toISOString().slice(0, 10),
      items_added: addedExpansions,
      items_updated: upsertedUnits,
      details: { via: 'api/sync' },
    });

    return NextResponse.json({
      ok: true,
      addedExpansions,
      upsertedUnits,
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Error en sincronización' },
      { status: 500 }
    );
  }
}
