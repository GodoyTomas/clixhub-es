import React from 'react';
import { RULES_UPDATED_AT, RULES_VERSION } from '@/data/rules-data';
import { SEED_EXPANSIONS, SEED_UNITS } from '@/data/seed-units';
import { UnitExplorer } from '@/components/UnitExplorer';
import { SyncStatusInfo } from '@/types/heroclix';

export default function HomePage() {
  const syncStatus: SyncStatusInfo = {
    mode: 'local',
    lastRulesSync: RULES_UPDATED_AT,
    rulesVersion: RULES_VERSION,
    lastUnitsSync: RULES_UPDATED_AT,
    totalExpansions: SEED_EXPANSIONS.length,
    totalUnits: SEED_UNITS.length,
    translatorMode: 'glossary-offline',
  };

  return (
    <UnitExplorer
      initialUnits={SEED_UNITS}
      expansions={SEED_EXPANSIONS}
      syncStatus={syncStatus}
    />
  );
}
