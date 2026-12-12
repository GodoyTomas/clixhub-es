import React from 'react';
import { getAllUnits } from '@/lib/repository';
import { MatchCompanion } from '@/components/MatchCompanion';

export const dynamic = 'force-dynamic';

export default async function PlayPage() {
  const units = await getAllUnits();
  return <MatchCompanion units={units} />;
}
