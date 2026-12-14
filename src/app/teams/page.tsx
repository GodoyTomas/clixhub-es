import React from 'react';
import { SEED_UNITS } from '@/data/seed-units';
import { TeamBuilder } from '@/components/TeamBuilder';

export default function TeamsPage() {
  return <TeamBuilder units={SEED_UNITS} />;
}
