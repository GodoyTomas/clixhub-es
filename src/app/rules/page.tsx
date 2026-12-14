import React from 'react';
import { PAC_POWERS } from '@/data/pac-powers';
import { RULES_UPDATED_AT, RULES_VERSION, RULE_SECTIONS, TEAM_ABILITIES } from '@/data/rules-data';
import { SEED_EXPANSIONS, SEED_UNITS } from '@/data/seed-units';
import { RulesBrowser } from '@/components/RulesBrowser';
import { SyncStatusInfo } from '@/types/heroclix';

export default function RulesPage() {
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
    <RulesBrowser
      pac={PAC_POWERS}
      sections={RULE_SECTIONS}
      teamAbilities={TEAM_ABILITIES}
      version={RULES_VERSION}
      updatedAt={RULES_UPDATED_AT}
      syncStatus={syncStatus}
    />
  );
}
