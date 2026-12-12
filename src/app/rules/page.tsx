import React from 'react';
import { getRulesData, getSyncStatus } from '@/lib/repository';
import { RulesBrowser } from '@/components/RulesBrowser';

export const dynamic = 'force-dynamic';

export default async function RulesPage() {
  const [rules, syncStatus] = await Promise.all([getRulesData(), getSyncStatus()]);

  return (
    <RulesBrowser
      pac={rules.pac}
      sections={rules.sections}
      teamAbilities={rules.teamAbilities}
      version={rules.version}
      updatedAt={rules.updatedAt}
      syncStatus={syncStatus}
    />
  );
}
