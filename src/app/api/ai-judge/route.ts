import { NextRequest, NextResponse } from 'next/server';
import {
  AiChatMessage,
  askHeroClixAiJudge,
  getAiKeyPoolStatus,
} from '@/lib/ai-judge';

export async function GET() {
  return NextResponse.json(getAiKeyPoolStatus());
}

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const question = typeof body?.question === 'string' ? body.question.trim() : '';
    if (!question) {
      return NextResponse.json(
        { error: 'Escribí una pregunta sobre HeroClix para consultar al Juez IA.' },
        { status: 400 }
      );
    }

    const history: AiChatMessage[] = Array.isArray(body?.history)
      ? body.history
          .filter(
            (m: unknown): m is AiChatMessage =>
              Boolean(
                m &&
                  typeof m === 'object' &&
                  ((m as AiChatMessage).role === 'user' || (m as AiChatMessage).role === 'assistant') &&
                  typeof (m as AiChatMessage).content === 'string'
              )
          )
          .slice(-8)
      : [];

    const result = await askHeroClixAiJudge({
      question: question.slice(0, 1500),
      history,
      matchContext: typeof body?.matchContext === 'string' ? body.matchContext : undefined,
      unitContext: typeof body?.unitContext === 'string' ? body.unitContext : undefined,
    });

    return NextResponse.json(result);
  } catch {
    return NextResponse.json(
      { error: 'Error al consultar al Juez IA de HeroClix.' },
      { status: 500 }
    );
  }
}
