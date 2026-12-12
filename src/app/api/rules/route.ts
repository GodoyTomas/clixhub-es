import { NextResponse } from 'next/server';
import { getRulesData, getSyncStatus } from '@/lib/repository';

export async function GET() {
  const [rules, status] = await Promise.all([getRulesData(), getSyncStatus()]);
  return NextResponse.json({
    ...rules,
    syncStatus: status,
  });
}
