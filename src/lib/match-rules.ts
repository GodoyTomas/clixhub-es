import { DialClick, MatchUnitState, TeamMember } from '@/types/heroclix';

export function applyDamageWithStopRule(
  dial: Pick<DialClick, 'click' | 'is_stop_click'>[],
  currentClick: number,
  damageAmount: number
): { nextClick: number; hitStopClick: number | null; isKO: boolean } {
  const maxClicks = dial.length;
  if (currentClick > maxClicks || damageAmount <= 0) {
    return {
      nextClick: Math.min(maxClicks + 1, Math.max(1, currentClick)),
      hitStopClick: null,
      isKO: currentClick > maxClicks,
    };
  }

  let next = currentClick;
  let hitStopClick: number | null = null;

  for (let step = 0; step < damageAmount; step++) {
    next += 1;
    if (next > maxClicks) {
      next = maxClicks + 1;
      break;
    }
    const revealed = dial.find((d) => d.click === next);
    if (revealed?.is_stop_click) {
      hitStopClick = next;
      break;
    }
  }

  return {
    nextClick: next,
    hitStopClick,
    isKO: next > maxClicks,
  };
}

export function applyClearingPhase(units: MatchUnitState[]): {
  units: MatchUnitState[];
  clearedCount: number;
} {
  let clearedCount = 0;
  const nextUnits = units.map((u) => {
    const shouldClear = !u.actedThisTurn && u.actionTokens > 0;
    if (shouldClear) clearedCount += 1;
    return {
      ...u,
      actionTokens: (shouldClear ? 0 : u.actionTokens) as 0 | 1 | 2,
      actedThisTurn: false,
    };
  });
  return { units: nextUnits, clearedCount };
}

export function calculateThemeTeam(
  members: Pick<TeamMember, 'keywords'>[],
  pointLimit: number
): {
  sharedKeywords: string[];
  initiativeBonus: number;
  ttpcUses: number;
} {
  if (members.length < 2) {
    return { sharedKeywords: [], initiativeBonus: 0, ttpcUses: 0 };
  }
  const firstSet = new Set(members[0].keywords);
  const sharedKeywords = Array.from(firstSet).filter((kw) =>
    members.every((m) => m.keywords.includes(kw))
  );
  if (sharedKeywords.length === 0) {
    return { sharedKeywords: [], initiativeBonus: 0, ttpcUses: 0 };
  }
  return {
    sharedKeywords,
    initiativeBonus: members.length,
    ttpcUses: Math.max(1, Math.floor(pointLimit / 100)),
  };
}
