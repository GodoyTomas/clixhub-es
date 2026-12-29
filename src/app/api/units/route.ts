import { NextRequest, NextResponse } from 'next/server';
import {
  fetchAllHcEquipmentIndex,
  fetchAllHcUnitsIndex,
  fetchHcEquipmentCatalog,
} from '@/lib/hcunits';
import { getExpansions, searchUnits } from '@/lib/repository';
import { FormatLegality, UnitRarity, Universe } from '@/types/heroclix';

export async function GET(request: NextRequest) {
  const { searchParams } = new URL(request.url);
  const type = searchParams.get('type') ?? undefined;
  const q = searchParams.get('q') ?? undefined;
  const expansion = searchParams.get('expansion') ?? undefined;

  if (type === 'equipment') {
    const equipment = await fetchHcEquipmentCatalog(q, expansion);
    return NextResponse.json(
      { total: equipment.length, units: equipment },
      { headers: { 'Cache-Control': 'public, s-maxage=3600, stale-while-revalidate=86400' } }
    );
  }
  const scope = (searchParams.get('scope') as 'featured' | 'all' | null) ?? undefined;
  const universe = (searchParams.get('universe') as Universe | 'all' | null) ?? undefined;
  const format = (searchParams.get('format') as FormatLegality | 'all' | null) ?? undefined;
  const rarity = (searchParams.get('rarity') as UnitRarity | 'all' | null) ?? undefined;
  const power = searchParams.get('power') ?? undefined;
  const keyword = searchParams.get('keyword') ?? undefined;
  const sort =
    (searchParams.get('sort') as 'name' | 'points_asc' | 'points_desc' | 'newest' | null) ??
    undefined;

  const minPointsRaw = searchParams.get('minPoints');
  const maxPointsRaw = searchParams.get('maxPoints');
  const includeExpansions = searchParams.get('includeExpansions') !== '0';

  const [units, expansions] = await Promise.all([
    searchUnits({
      q,
      expansion,
      scope,
      universe,
      format,
      rarity,
      power,
      keyword,
      sort,
      minPoints: minPointsRaw ? Number(minPointsRaw) : undefined,
      maxPoints: maxPointsRaw ? Number(maxPointsRaw) : undefined,
    }),
    includeExpansions ? getExpansions() : Promise.resolve(undefined),
  ]);

  // Background pre-warm of global 339-set index + equipment index on initial featured load
  if (!scope && !expansion && !q) {
    void fetchAllHcUnitsIndex().catch(() => {});
    void fetchAllHcEquipmentIndex().catch(() => {});
  }

  return NextResponse.json(
    {
      total: units.length,
      searchedAllExpansions:
        (!expansion || expansion === 'all') && (scope === 'all' || (q ?? '').trim().length >= 2),
      units,
      ...(expansions ? { expansions } : {}),
    },
    {
      headers: {
        'Cache-Control': 'public, s-maxage=3600, stale-while-revalidate=86400',
      },
    }
  );
}
