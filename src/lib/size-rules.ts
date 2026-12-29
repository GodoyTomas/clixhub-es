import { Unit } from '@/types/heroclix';

export type UnitSizeCategory = 'tiny' | 'standard' | 'giant' | 'colossal';

export const SIZE_RANK: Record<UnitSizeCategory, number> = {
  tiny: 0,
  standard: 1,
  giant: 2,
  colossal: 3,
};

export interface UnitSizeProfile {
  size: UnitSizeCategory;
  labelEs: string;
  shortBadge: string | null;
  hasGreatSize: boolean;
  giantReach: number; // 0 (tiny/standard), 2 (giant), 3 (colossal), or explicit X
  willpowerThreshold: 3 | 5; // Great Size grants built-in Willpower on 3-6!
  rangeDefenseBonus: number; // Tiny grants +1 Def vs Range
  protectedPulseWave: boolean;
  hasColossalStaminaTrait: boolean;
  hasColossalRetaliation: boolean;
  hasColossalIndifference: boolean;
  rulesSummaryEs: string[];
}

export function getUnitSizeCategory(unit: Pick<Unit, 'combat_symbols' | 'base_size'>): UnitSizeCategory {
  const defSym = unit.combat_symbols?.defense;
  const dmgSym = unit.combat_symbols?.damage;
  if (dmgSym === 'colossal' || defSym === 'colossal' || unit.base_size === 'colossal') {
    return 'colossal';
  }
  if (dmgSym === 'giant' || defSym === 'giant') {
    return 'giant';
  }
  if (dmgSym === 'tiny') {
    return 'tiny';
  }
  return 'standard';
}

export function getUnitSizeProfile(unit: Unit): UnitSizeProfile {
  const size = getUnitSizeCategory(unit);
  const fullText = [
    ...unit.traits.map((t) => `${t.name_en} ${t.description_en}`),
    ...unit.special_powers.map((sp) => `${sp.name_en} ${sp.description_en}`),
  ].join(' ');

  const hasGreatSize = size === 'giant' || size === 'colossal';
  const explicitReachMatch = fullText.match(/giant reach:\s*(\d+)/i);
  const baseReach = size === 'colossal' ? 3 : size === 'giant' ? 2 : 0;
  const giantReach = explicitReachMatch
    ? Math.max(baseReach, Number(explicitReachMatch[1]) || baseReach)
    : baseReach;

  const hasColossalStaminaTrait = /colossal stamina/i.test(fullText);
  const hasColossalRetaliation = /colossal retaliation/i.test(fullText);
  const hasColossalIndifference = /colossal indifference/i.test(fullText);

  const rulesSummaryEs: string[] = [];

  if (size === 'colossal') {
    rulesSummaryEs.push(
      '🗼 Great Size (Línea de Visión mutua): las líneas de visión hacia y desde esta figura NO son bloqueadas por terreno elevado, bloqueante exterior ni personajes más pequeños (solo Hindering si el objetivo está parado adentro). Protected: Pulse Wave.'
    );
    rulesSummaryEs.push(
      `✊ Giant Reach: ${giantReach} — puede hacer ataques cuerpo a cuerpo (CLOSE, Charge, Flurry, Quake) hasta a ${giantReach} casillas, ignorando Stealth y elevación.`
    );
    rulesSummaryEs.push(
      '✨ Willpower integrada (Great Size): al inicio de turno tira 1d6; con 3–6 retira 1 ficha de acción (reemplaza el antiguo Colossal Stamina en reglas modernas 2026).'
    );
    rulesSummaryEs.push(
      '🏃 Break Away por Tamaño: se separa AUTOMÁTICAMENTE de personajes Estándar y Diminutos (2+ tamaños menores, ignora Plasticity) y suma +1 contra Gigantes.'
    );
    if (hasColossalStaminaTrait) {
      rulesSummaryEs.push(
        '⚡ Colossal Stamina (en carta / Legacy): puede recibir una acción con costo incluso con 2 fichas (no suma 3ra ficha; al resolver recibe 1 daño inevitable y no limpia fichas ese turno).'
      );
    }
    if (hasColossalRetaliation) {
      rulesSummaryEs.push(
        '💥 Colossal Retaliation (FREE): si no se activó otro Retaliation este turno, puede recolocarse y hacer un ataque cuerpo a cuerpo gratis contra un rival que dañó a un aliado desde tu último turno.'
      );
    }
    if (hasColossalIndifference) {
      rulesSummaryEs.push(
        '⚠️ Colossal Indifference: en su línea de costo más bajo no puede atacar personajes más pequeños salvo mediante Colossal Retaliation.'
      );
    }
  } else if (size === 'giant') {
    rulesSummaryEs.push(
      '🗿 Great Size (Línea de Visión mutua): las líneas de visión hacia y desde esta figura NO son bloqueadas por terreno elevado, bloqueante exterior ni personajes más pequeños (solo Hindering si el objetivo está parado adentro). Protected: Pulse Wave.'
    );
    rulesSummaryEs.push(
      `✊ Giant Reach: ${giantReach} — puede hacer ataques cuerpo a cuerpo hasta a ${giantReach} casillas, ignorando Stealth y elevación.`
    );
    rulesSummaryEs.push(
      '✨ Willpower integrada (Great Size): al inicio de turno tira 1d6; con 3–6 retira 1 ficha de acción.'
    );
    rulesSummaryEs.push(
      '🏃 Break Away por Tamaño: suma +1 contra personajes Estándar (se separa con 3–6) y se separa AUTOMÁTICAMENTE de Diminutos.'
    );
  } else if (size === 'tiny') {
    rulesSummaryEs.push(
      '🐜 Tamaño Diminuto (Tiny): +1 a la Defensa contra ataques a distancia (aplicado automáticamente en combate).'
    );
    rulesSummaryEs.push(
      '✈️ Transporte (Carry): puede ser transportado por cualquier personaje aliado más grande (incluso sin símbolo de vuelo).'
    );
  }

  return {
    size,
    labelEs:
      size === 'colossal'
        ? 'Colosal (Colossal)'
        : size === 'giant'
        ? 'Gigante (Giant)'
        : size === 'tiny'
        ? 'Diminuto (Tiny)'
        : 'Estándar',
    shortBadge:
      size === 'colossal'
        ? `🗼 COLOSAL · Reach ${giantReach}`
        : size === 'giant'
        ? `🗿 GIGANTE · Reach ${giantReach}`
        : size === 'tiny'
        ? '🐜 TINY · +1 Def Rango'
        : null,
    hasGreatSize,
    giantReach,
    willpowerThreshold: hasGreatSize ? 3 : 5,
    rangeDefenseBonus: size === 'tiny' ? 1 : 0,
    protectedPulseWave: hasGreatSize,
    hasColossalStaminaTrait,
    hasColossalRetaliation,
    hasColossalIndifference,
    rulesSummaryEs,
  };
}

export function getBreakAwaySizeBonus(
  mover: Pick<Unit, 'combat_symbols' | 'base_size'>,
  adjacentOpponents: Array<Pick<Unit, 'combat_symbols' | 'base_size'>>
): { auto: boolean; bonus: number; reason?: string } {
  const moverRank = SIZE_RANK[getUnitSizeCategory(mover)];
  if (moverRank <= SIZE_RANK.standard) {
    return { auto: false, bonus: 0 };
  }
  if (adjacentOpponents.length === 0) {
    // Generic size guidance when opponent adjacency isn't tracked on map
    if (moverRank === SIZE_RANK.colossal) {
      return {
        auto: true,
        bonus: 1,
        reason: 'Colosal: Break Away automático vs Estándar/Tiny (+1 vs Gigantes)',
      };
    }
    return {
      auto: false,
      bonus: 1,
      reason: 'Gigante: +1 a Break Away vs Estándar (auto vs Tiny)',
    };
  }

  const maxEnemyRank = Math.max(...adjacentOpponents.map((e) => SIZE_RANK[getUnitSizeCategory(e)]));
  const diff = moverRank - maxEnemyRank;
  if (diff >= 2) {
    return {
      auto: true,
      bonus: 0,
      reason: 'Tamaño (+2 categorías sobre rivales): Break Away automático (ignora Plasticity)',
    };
  }
  if (diff === 1) {
    return {
      auto: false,
      bonus: 1,
      reason: 'Tamaño (+1 categoría sobre rivales): +1 a la tirada de Break Away (3–6)',
    };
  }
  return { auto: false, bonus: 0 };
}

export function getSizeCombatNote(
  attacker: Pick<Unit, 'combat_symbols' | 'base_size'>,
  defender: Pick<Unit, 'combat_symbols' | 'base_size'>,
  attackKind: 'close' | 'range'
): string | null {
  const atkSize = getUnitSizeCategory(attacker);
  const defSize = getUnitSizeCategory(defender);
  const notes: string[] = [];

  if (atkSize === 'colossal' || atkSize === 'giant' || defSize === 'colossal' || defSize === 'giant') {
    notes.push(
      '🗼 Great Size (LoF): línea de visión libre sobre terreno elevado, bloqueante exterior y figuras más pequeñas (solo Hindering si el objetivo está adentro).'
    );
  }
  if (attackKind === 'close' && (atkSize === 'colossal' || atkSize === 'giant')) {
    const reach = atkSize === 'colossal' ? 3 : 2;
    notes.push(`✊ Giant Reach: ${reach} casillas (ignora Stealth y elevación).`);
  }
  if (attackKind === 'range' && defSize === 'tiny') {
    notes.push('🐜 Objetivo Diminuto (Tiny): +1 Defensa a distancia aplicado.');
  }

  return notes.length > 0 ? notes.join(' ') : null;
}
