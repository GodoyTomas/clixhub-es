import React from 'react';
import { getAllUnits, getExpansions, getSyncStatus } from '@/lib/repository';
import { UnitExplorer } from '@/components/UnitExplorer';

export const dynamic = 'force-dynamic';

export default async function HomePage() {
  const [units, expansions, syncStatus] = await Promise.all([
    getAllUnits(),
    getExpansions(),
    getSyncStatus(),
  ]);

  return (
    <UnitExplorer
      initialUnits={units}
      expansions={expansions}
      syncStatus={syncStatus}
    />
  );
}
