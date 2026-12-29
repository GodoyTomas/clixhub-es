import { NextRequest, NextResponse } from 'next/server';
import { askHeroClixAiJudge } from '@/lib/ai-judge';
import { detectPacTerms, translateHeroClixText } from '@/lib/translator';

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const text = typeof body?.text === 'string' ? body.text : '';
    const contextType = body?.contextType ?? 'ability';
    const useAi = Boolean(body?.useAi);

    if (!text.trim()) {
      return NextResponse.json(
        { error: 'Debes enviar un texto en inglés para traducir.' },
        { status: 400 }
      );
    }

    if (useAi) {
      try {
        const aiRes = await askHeroClixAiJudge({
          question: `Traduce fielmente al español rioplatense/neutro este texto oficial de carta de HeroClix, conservando entre paréntesis el nombre oficial en inglés de cada poder estándar PAC (ej. Anular (Outwit)), manteniendo los términos FREE/POWER/CLOSE/RANGE/MOVE/STOP, y explicando claramente cada cláusula en viñetas si tiene varios efectos. Devuelve SOLO la traducción clara y completa, sin comentarios extra:\n\n${text}`,
        });
        if (aiRes.answer && aiRes.provider !== 'offline-rules') {
          return NextResponse.json({
            original: text.trim(),
            translated: aiRes.answer.trim(),
            provider: 'ai-enhanced',
            glossaryMatches: detectPacTerms(text),
          });
        }
      } catch {
        // fall back cleanly to offline glossary
      }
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
