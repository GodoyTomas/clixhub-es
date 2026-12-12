import React from 'react';
import { getAllUnits } from '@/lib/repository';
import { TeamBuilder } from '@/components/TeamBuilder';

export const dynamic = 'force-dynamic';

export default async function TeamsPage() {
  const units = await getAllUnits();
  return <TeamBuilder units={units} />;
}
