import React from 'react';
import { notFound } from 'next/navigation';
import { getUnitById } from '@/lib/repository';
import { UnitDetailView } from '@/components/UnitDetailView';

export const dynamic = 'force-dynamic';

export default async function UnitDetailPage({
  params,
}: {
  params: { id: string };
}) {
  const unit = await getUnitById(params.id);
  if (!unit) notFound();

  return <UnitDetailView unit={unit} />;
}
