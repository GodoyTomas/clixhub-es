import { UnitRarity } from '@/types/heroclix';

export interface RarityVisualStyle {
  label: string;
  short: string;
  cardBorder: string;
  cardGlow: string;
  badgeClass: string;
  ringColor: string;
}

export function getRarityVisualStyle(
  rarity?: UnitRarity | string,
  isPrime?: boolean
): RarityVisualStyle {
  const norm = (rarity ?? '').toLowerCase().replace(/\s+/g, '_');
  if (isPrime || norm === 'prime') {
    return {
      label: 'Prime',
      short: 'PRIME',
      cardBorder: 'border-emerald-400/75',
      cardGlow: 'shadow-[0_0_20px_-6px_rgba(16,185,129,0.45)]',
      badgeClass:
        'bg-gradient-to-r from-emerald-500/30 to-lime-400/25 border-emerald-400/70 text-emerald-200',
      ringColor: '#22c55e',
    };
  }
  switch (norm) {
    case 'chase':
      return {
        label: 'Chase',
        short: 'CHASE',
        cardBorder: 'border-amber-400/80',
        cardGlow: 'shadow-[0_0_24px_-6px_rgba(245,158,11,0.5)]',
        badgeClass:
          'bg-gradient-to-r from-amber-500/30 via-fuchsia-500/25 to-cyan-400/30 border-amber-300/80 text-amber-100',
        ringColor: '#f59e0b',
      };
    case 'super_rare':
      return {
        label: 'Súper Rara',
        short: 'SR',
        cardBorder: 'border-yellow-400/70',
        cardGlow: 'shadow-[0_0_20px_-6px_rgba(250,204,21,0.4)]',
        badgeClass:
          'bg-gradient-to-r from-yellow-500/25 to-amber-500/25 border-yellow-400/70 text-yellow-200',
        ringColor: '#eab308',
      };
    case 'legacy':
      return {
        label: 'Legacy',
        short: 'LEGACY',
        cardBorder: 'border-rose-400/75',
        cardGlow: 'shadow-[0_0_20px_-6px_rgba(244,63,94,0.4)]',
        badgeClass:
          'bg-gradient-to-r from-rose-500/30 to-amber-500/25 border-rose-400/70 text-rose-100',
        ringColor: '#f43f5e',
      };
    case 'le':
      return {
        label: 'LE / Promo',
        short: 'LE',
        cardBorder: 'border-fuchsia-400/70',
        cardGlow: 'shadow-[0_0_18px_-6px_rgba(232,121,249,0.4)]',
        badgeClass:
          'bg-gradient-to-r from-fuchsia-500/25 to-purple-500/25 border-fuchsia-400/70 text-fuchsia-200',
        ringColor: '#e879f9',
      };
    case 'rare':
      return {
        label: 'Rara',
        short: 'R',
        cardBorder: 'border-sky-400/55',
        cardGlow: 'shadow-[0_0_16px_-6px_rgba(56,189,248,0.3)]',
        badgeClass: 'bg-sky-500/20 border-sky-400/60 text-sky-200',
        ringColor: '#38bdf8',
      };
    case 'uncommon':
      return {
        label: 'Poco Común',
        short: 'U',
        cardBorder: 'border-emerald-500/45',
        cardGlow: '',
        badgeClass: 'bg-emerald-500/15 border-emerald-400/50 text-emerald-200',
        ringColor: '#34d399',
      };
    default:
      return {
        label: 'Común',
        short: 'C',
        cardBorder: 'border-surface-700',
        cardGlow: '',
        badgeClass: 'bg-surface-800 border-surface-600 text-slate-300',
        ringColor: '#94a3b8',
      };
  }
}

export interface TeamAbilityBadgeInfo {
  icon: string;
  label: string;
  shortRule: string;
  pillClass: string;
}

const TEAM_ABILITY_MAP: Record<string, TeamAbilityBadgeInfo> = {
  avengers: {
    icon: '🅰️',
    label: 'Avengers',
    shortRule: 'Mover +1 cuando usa Move/Charge/Running Shot o acción de movimiento sin costo extra según versión TA',
    pillClass: 'bg-sky-500/20 border-sky-400/50 text-sky-200',
  },
  'x-men': {
    icon: '✖️',
    label: 'X-Men',
    shortRule: 'POWER: Cura 1 clic a un aliado X-Men adyacente (esta figura recibe 1 daño inevitable)',
    pillClass: 'bg-amber-500/20 border-amber-400/50 text-amber-200',
  },
  'batman-ally': {
    icon: '🦇',
    label: 'Batman Ally',
    shortRule: 'Stealth (Sigilo)',
    pillClass: 'bg-slate-700/70 border-slate-400/60 text-slate-100',
  },
  'batman-enemy': {
    icon: '🃏',
    label: 'Batman Enemy',
    shortRule: 'Puede reemplazar su Ataque impreso por el de un aliado adyacente',
    pillClass: 'bg-purple-500/20 border-purple-400/50 text-purple-200',
  },
  'superman-ally': {
    icon: '🦸',
    label: 'Superman Ally',
    shortRule: 'Improved Movement & Targeting: ignora terreno difícil (Hindering)',
    pillClass: 'bg-blue-500/20 border-blue-400/50 text-blue-200',
  },
  'justice-league': {
    icon: '⭐',
    label: 'Justice League',
    shortRule: 'Cuando usa acción de movimiento sin atacar, puede +1 velocidad / posicionamiento',
    pillClass: 'bg-indigo-500/20 border-indigo-400/50 text-indigo-200',
  },
  mystics: {
    icon: '✨',
    label: 'Mystics',
    shortRule: 'Cuando recibe daño de un ataque, inflige 1 daño inevitable al atacante',
    pillClass: 'bg-fuchsia-500/20 border-fuchsia-400/55 text-fuchsia-200',
  },
  'power-cosmic': {
    icon: '🌌',
    label: 'Power Cosmic',
    shortRule: 'Willpower + SAFEGUARD: Outwit',
    pillClass: 'bg-cyan-500/20 border-cyan-400/60 text-cyan-200',
  },
  quintessence: {
    icon: '👑',
    label: 'Quintessence',
    shortRule: 'Willpower + SAFEGUARD: Outwit',
    pillClass: 'bg-yellow-500/20 border-yellow-400/60 text-yellow-200',
  },
  'cosmic-energy': {
    icon: '☄️',
    label: 'Cosmic Energy',
    shortRule: 'Willpower + SAFEGUARD: Outwit',
    pillClass: 'bg-cyan-500/20 border-cyan-400/60 text-cyan-200',
  },
  police: {
    icon: '🚓',
    label: 'Police',
    shortRule: 'Aliados adyacentes que ataquen a distancia modifican -1 Defensa al objetivo',
    pillClass: 'bg-blue-600/25 border-blue-400/50 text-blue-100',
  },
  hydra: {
    icon: '🐙',
    label: 'Hydra',
    shortRule: 'Aliados adyacentes que ataquen a distancia modifican -1 Defensa al objetivo',
    pillClass: 'bg-emerald-600/25 border-emerald-400/50 text-emerald-200',
  },
  shield: {
    icon: '🦅',
    label: 'S.H.I.E.L.D.',
    shortRule: 'Adyacentes ganan +1 Rango o +1 Daño en ataque a distancia según turno',
    pillClass: 'bg-sky-600/25 border-sky-400/50 text-sky-100',
  },
  'spider-man': {
    icon: '🕷️',
    label: 'Spider-Man',
    shortRule: 'Wildcard (copia Team Ability de un aliado)',
    pillClass: 'bg-rose-500/20 border-rose-400/55 text-rose-200',
  },
  'sinister-syndicate': {
    icon: '🕸️',
    label: 'Sinister Syndicate',
    shortRule: 'Reemplaza su Ataque impreso por el de un aliado Sinister Syndicate adyacente',
    pillClass: 'bg-rose-600/20 border-rose-400/50 text-rose-200',
  },
  'fantastic-four': {
    icon: '4️⃣',
    label: 'Fantastic Four',
    shortRule: 'Cuando un aliado FF queda KO, cura 1 clic a los demás aliados FF',
    pillClass: 'bg-blue-500/25 border-blue-300/60 text-blue-100',
  },
  'guardians-of-the-galaxy': {
    icon: '🚀',
    label: 'Guardians',
    shortRule: 'Improved Targeting: ignora terreno difícil (Hindering)',
    pillClass: 'bg-orange-500/20 border-orange-400/50 text-orange-200',
  },
  'teen-titans': {
    icon: '⚡',
    label: 'Teen Titans',
    shortRule: 'POWER: Cura 1 clic a un aliado Teen Titans adyacente (1 daño inevitable propio)',
    pillClass: 'bg-amber-500/20 border-amber-400/50 text-amber-200',
  },
  underworld: {
    icon: '🕶️',
    label: 'Underworld',
    shortRule: 'Carry (puede cargar aliados de menor costo)',
    pillClass: 'bg-zinc-700/60 border-zinc-400/50 text-zinc-200',
  },
  skrulls: {
    icon: '👽',
    label: 'Skrulls',
    shortRule: 'Shape Change (con 6 si no tiene)',
    pillClass: 'bg-lime-500/20 border-lime-400/50 text-lime-200',
  },
  defenders: {
    icon: '🛡️',
    label: 'Defenders',
    shortRule: 'Puede reemplazar Defensa impresa por la de un aliado Defenders adyacente',
    pillClass: 'bg-teal-500/20 border-teal-400/50 text-teal-200',
  },
  brotherhood: {
    icon: '🧬',
    label: 'Brotherhood',
    shortRule: 'Ignora terreno difícil al moverse',
    pillClass: 'bg-red-500/20 border-red-400/50 text-red-200',
  },
  'green-lantern-corps': {
    icon: '💍',
    label: 'Green Lantern',
    shortRule: 'Carry hasta 8 personajes si vuela (o 1 aliado)',
    pillClass: 'bg-emerald-500/25 border-emerald-400/60 text-emerald-200',
  },
};

export function getTeamAbilityBadge(taRaw: string): TeamAbilityBadgeInfo {
  const key = taRaw.trim().toLowerCase().replace(/_/g, '-');
  if (TEAM_ABILITY_MAP[key]) return TEAM_ABILITY_MAP[key];
  const pretty = taRaw
    .replace(/[-_]/g, ' ')
    .replace(/\b\w/g, (c) => c.toUpperCase());
  return {
    icon: '🏅',
    label: pretty,
    shortRule: `Team Ability: ${pretty}`,
    pillClass: 'bg-surface-800 border-surface-600 text-slate-200',
  };
}
