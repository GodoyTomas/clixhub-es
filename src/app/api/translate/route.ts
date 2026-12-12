import { NextRequest, NextResponse } from 'next/server';
import { translateHeroClixText } from '@/lib/translator';

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const text = typeof body?.text === 'string' ? body.text : '';
    const contextType = body?.contextType ?? 'ability';

    if (!text.trim()) {
      return NextResponse.json(
        { error: 'Debes enviar un texto en inglés para traducir.' },
        { status: 400 }
      );
    }

    const result = await translateHeroClixText(text, contextType);
    return NextResponse.json(result);
  } catch {
    return NextResponse.json(
      { error: 'Error al procesar la traducción.' },
      { status: 500 }
    );
  }
}
