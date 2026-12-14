import React from 'react';
import { SEED_UNITS } from '@/data/seed-units';
import { MatchCompanion } from '@/components/MatchCompanion';

export default function PlayPage() {
  return <MatchCompanion units={SEED_UNITS} />;
}
