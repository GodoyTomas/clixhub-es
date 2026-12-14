import React from 'react';
import { getAllUnits, getExpansions, getSyncStatus } from '@/lib/repository';
import { UnitExplorer } from '@/components/UnitExplorer';

export const dynamic = 'force-dynamic';

export default async function HomePage() {
  const [units, expansions] = await Promise.all([getAllUnits(), getExpansions()]);
  const syncStatus = await getSyncStatus({ expansions, units });

  return (
    <UnitExplorer
      initialUnits={units}
      expansions={expansions}
      syncStatus={syncStatus}
    />
  );
}
