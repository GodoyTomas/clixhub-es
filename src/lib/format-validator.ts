import {
  FormatLegality,
  TeamEquipment,
  TeamMember,
  Unit,
} from '@/types/heroclix';

export interface FormatValidationIssue {
  id: string;
  severity: 'error' | 'warning';
  title: string;
  detail: string;
}

export interface FormatValidationResult {
  format: FormatLegality;
  isLegal: boolean;
  errors: FormatValidationIssue[];
  warnings: FormatValidationIssue[];
  stats: {
    mainPoints: number;
    equipmentPoints: number;
    totalPoints: number;
    primeCount: number;
    sidelineCount: number;
    maxSidelineAllowed: number;
    teamUpCount: number;
    legacyCount: number;
  };
}

export const FORMAT_META: Record<
  FormatLegality,
  { label: string; badge: string; summary: string }
> = {
  Modern: {
    label: 'Modern Age 2026–2027',
    badge: 'Modern',
    summary:
      'Rotación oficial 3 años · Máx. 1 Prime · Sin Unique repetidos · Sideline máx. 3 cada 100 pts (tope 15).',
  },
  Silver: {
    label: 'Silver Age',
    badge: 'Silver',
    summary:
      'Sets modernos y Silver Age · Máx. 1 Prime · Sin Unique repetidos · Límite oficial de Sideline.',
  },
  Pulp: {
    label: 'Pulp (C / U / R)',
    badge: 'Pulp',
    summary:
      'Solo figuras Común, Poco Común y Rara · Prohibidas Súper Rara, Chase, Prime, LE y Legacy.',
  },
  Golden: {
    label: 'Golden Age (Libre)',
    badge: 'Golden',
    summary:
      'Todas las expansiones históricas permitidas · Mantiene reglas de puntaje, Prime y Unique.',
  },
};

export function validateTeamFormat(params: {
  members: TeamMember[];
  sideline: TeamMember[];
  equipment: TeamEquipment[];
  pointLimit: number;
  format: FormatLegality;
  unitMap: Map<string, Unit>;
}): FormatValidationResult {
  const { members, sideline, equipment, pointLimit, format, unitMap } = params;
  const errors: FormatValidationIssue[] = [];
  const warnings: FormatValidationIssue[] = [];

  const mainPoints = members.reduce((sum, m) => sum + (m.selectedPoints ?? 0), 0);
  const equipmentPoints = equipment.reduce(
    (sum, eq) => sum + (eq.freeCost ? 0 : eq.points ?? 0),
    0
  );
  const totalPoints = mainPoints + equipmentPoints;
  const maxSidelineAllowed = Math.min(15, Math.max(3, Math.floor(pointLimit / 100) * 3));

  // 1. Point Limit check
  if (totalPoints > pointLimit) {
    errors.push({
      id: 'points-over',
      severity: 'error',
      title: `Excede el límite de ${pointLimit} pts`,
      detail: `Tu fuerza suma ${totalPoints} pts (${mainPoints} figuras + ${equipmentPoints} equipo).`,
    });
  }

  // 2. Sideline limit check (Official Rulebook: 3 per 100 build points, max 15)
  if (sideline.length > maxSidelineAllowed) {
    errors.push({
      id: 'sideline-limit',
      severity: 'error',
      title: `Sideline excede el máximo (${sideline.length}/${maxSidelineAllowed})`,
      detail: `En partidas de ${pointLimit} pts podés llevar hasta ${maxSidelineAllowed} figuras en Sideline (3 cada 100 pts, tope 15).`,
    });
  }

  // 3. Prime limit (max 1 Prime across Main Force + Sideline!) & Unique duplicate check
  const allForce = [
    ...members.map((m) => ({ m, zone: 'Equipo' })),
    ...sideline.map((m) => ({ m, zone: 'Sideline' })),
  ];
  let primeCount = 0;
  const primeNames: string[] = [];
  const uniqueNameMap = new Map<string, number>();

  for (const { m, zone } of allForce) {
    const u = unitMap.get(m.unitId);
    if (!u) continue;
    const isPrime = u.rarity === 'Prime';
    if (isPrime) {
      primeCount++;
      primeNames.push(`${u.name} (${zone})`);
    }
    const isUniqueRarity =
      u.rarity === 'Prime' ||
      u.rarity === 'Chase' ||
      u.rarity === 'LE' ||
      u.rarity === 'Legacy' ||
      u.rarity === 'Super Rare';
    if (isUniqueRarity) {
      const key = `${u.unit_code}::${u.name.trim().toLowerCase()}`;
      uniqueNameMap.set(key, (uniqueNameMap.get(key) ?? 0) + 1);
    }

    // 4. Pulp rarity check (Common / Uncommon / Rare only — Legacy Cards are banned in Pulp!)
    if (format === 'Pulp') {
      const isLegacyCard = Boolean(m.isLegacyCard || u.is_legacy_card);
      const disallowed =
        isLegacyCard ||
        u.rarity === 'Super Rare' ||
        u.rarity === 'Chase' ||
        u.rarity === 'Prime' ||
        u.rarity === 'LE' ||
        u.rarity === 'Legacy';
      if (disallowed) {
        errors.push({
          id: `pulp-${m.instanceId}`,
          severity: 'error',
          title: `No legal en Pulp: ${u.name} (${isLegacyCard ? 'Legacy Card' : u.rarity})`,
          detail: `En formato Pulp solo se permiten figuras Common, Uncommon o Rare estándar (sin Legacy Cards, Prime, Chase ni SR).`,
        });
      }
    }

    // 5. Format membership check (Modern / Silver)
    if (format === 'Modern' && u.formats.length > 0 && !u.formats.includes('Modern')) {
      warnings.push({
        id: `modern-${m.instanceId}`,
        severity: 'warning',
        title: `Fuera de Modern Age: ${u.name}`,
        detail: `${u.name} figura como ${u.formats.join('/')} — verificá rotación oficial Modern 2026–2027.`,
      });
    } else if (
      format === 'Silver' &&
      u.formats.length > 0 &&
      !u.formats.includes('Silver') &&
      !u.formats.includes('Modern')
    ) {
      warnings.push({
        id: `silver-${m.instanceId}`,
        severity: 'warning',
        title: `Fuera de Silver Age: ${u.name}`,
        detail: `${u.name} está marcada como ${u.formats.join('/')}.`,
      });
    }
  }

  if (primeCount > 1) {
    errors.push({
      id: 'prime-limit',
      severity: 'error',
      title: `Máximo 1 Prime por fuerza (tenés ${primeCount})`,
      detail: `Regla oficial HeroClix: solo 1 figura Prime combinando Equipo y Sideline (${primeNames.join(', ')}).`,
    });
  }

  uniqueNameMap.forEach((count, key) => {
    if (count > 1) {
      const displayName = key.split('::')[1] ?? key;
      errors.push({
        id: `unique-dup-${key}`,
        severity: 'error',
        title: `Figura Unique repetida: ${displayName}`,
        detail: `Regla oficial: no podés llevar más de 1 copia de una figura Unique (Prime/Chase/SR/LE/Legacy · tenés ${count} copias).`,
      });
    }
  });

  // 6. Equipment per-character limit check (max 1 unless allowMultipleEquip e.g. Infinity Gems!)
  const eqPerChar = new Map<string, TeamEquipment[]>();
  for (const eq of equipment) {
    if (!eq.assignedToInstanceId) continue;
    const list = eqPerChar.get(eq.assignedToInstanceId) ?? [];
    list.push(eq);
    eqPerChar.set(eq.assignedToInstanceId, list);
  }
  eqPerChar.forEach((items, instId) => {
    const nonMulti = items.filter((i) => !i.allowMultipleEquip);
    if (items.length > 1 && nonMulti.length > 0) {
      const ownerName = members.find((m) => m.instanceId === instId)?.name ?? 'Figura';
      errors.push({
        id: `eq-multi-${instId}`,
        severity: 'error',
        title: `Múltiple equipamiento en ${ownerName}`,
        detail: `Regla 25.2: cada personaje solo puede llevar 1 equipo a la vez (salvo excepciones como Infinity Gems).`,
      });
    }
  });

  // 6b. Official HeroClix Team-Up Card Rule (No-Duplicate Name Rule on Starting Force — Sideline excluded!)
  const teamUpMembers = members.filter(
    (m) => Boolean(m.isTeamUpCard || unitMap.get(m.unitId)?.is_team_up_card)
  );
  if (teamUpMembers.length > 0) {
    const nameCounts = new Map<string, { display: string; count: number }>();
    for (const m of members) {
      const normName = m.name.trim().toLowerCase();
      const prev = nameCounts.get(normName);
      nameCounts.set(normName, {
        display: prev?.display ?? m.name,
        count: (prev?.count ?? 0) + 1,
      });
    }
    const duplicatedNames = Array.from(nameCounts.values()).filter((entry) => entry.count > 1);
    if (duplicatedNames.length > 0) {
      errors.push({
        id: 'team-up-duplicate-name',
        severity: 'error',
        title: `Regla Team-Up Card: nombres repetidos en fuerza inicial`,
        detail: `Para usar Cartas Team-Up (${teamUpMembers
          .map((t) => t.name)
          .join(', ')}), ningún personaje de tu fuerza inicial puede compartir nombre exacto (repetido: ${duplicatedNames
          .map((d) => `${d.display} ×${d.count}`)
          .join(', ')}). La Sideline no cuenta para esta restricción.`,
      });
    }
  }

  if (members.length === 0) {
    warnings.push({
      id: 'empty-team',
      severity: 'warning',
      title: 'Equipo vacío',
      detail: 'Agregá al menos 1 figura a tu fuerza principal.',
    });
  }

  const legacyCount = allForce.filter(({ m }) =>
    Boolean(m.isLegacyCard || unitMap.get(m.unitId)?.is_legacy_card)
  ).length;

  return {
    format,
    isLegal: errors.length === 0 && members.length > 0,
    errors,
    warnings,
    stats: {
      mainPoints,
      equipmentPoints,
      totalPoints,
      primeCount,
      sidelineCount: sideline.length,
      maxSidelineAllowed,
      teamUpCount: teamUpMembers.length,
      legacyCount,
    },
  };
}
