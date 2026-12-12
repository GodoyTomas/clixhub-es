import { NextRequest, NextResponse } from 'next/server';
import { getUnitById } from '@/lib/repository';

export async function GET(
  _request: NextRequest,
  context: { params: { id: string } }
) {
  const unit = await getUnitById(context.params.id);
  if (!unit) {
    return NextResponse.json({ error: 'Unidad no encontrada' }, { status: 404 });
  }
  return NextResponse.json({ unit });
}
