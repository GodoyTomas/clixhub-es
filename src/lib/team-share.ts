import { buildFigureFallbackDataUri } from '@/lib/hcunits-normalize';
import { FormatLegality, SavedTeam, TeamMember } from '@/types/heroclix';

interface CompactSharedTeam {
  n: string;
  f: FormatLegality;
  p: number;
  m: Array<{
    u: string; // unitId
    c: string; // unitCode
    n: string; // name
    e: string; // expansionCode
    s: number; // selectedPoints
    k: number; // startingClick
    kw?: string[];
    ta?: string[];
    fm?: FormatLegality[];
  }>;
}

function toBase64Url(str: string): string {
  const bytes = new TextEncoder().encode(str);
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function fromBase64Url(b64: string): string {
  const padded = b64.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((b64.length + 3) % 4);
  const binary = atob(padded);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return new TextDecoder().decode(bytes);
}

export function encodeSharedTeam(team: SavedTeam): string {
  const compact: CompactSharedTeam = {
    n: team.name,
    f: team.format,
    p: team.pointLimit,
    m: team.members.map((m) => ({
      u: m.unitId,
      c: m.unitCode,
      n: m.name,
      e: m.expansionCode,
      s: m.selectedPoints,
      k: m.startingClick,
      kw: m.keywords.slice(0, 6),
      ta: m.teamAbilities.slice(0, 3),
      fm: m.formats,
    })),
  };
  return toBase64Url(JSON.stringify(compact));
}

export function decodeSharedTeam(code: string): Omit<SavedTeam, 'id' | 'createdAt' | 'updatedAt'> | null {
  try {
    const raw = fromBase64Url(code.trim());
    const parsed = JSON.parse(raw) as CompactSharedTeam;
    if (!parsed || typeof parsed.n !== 'string' || !Array.isArray(parsed.m)) return null;

    const validFormats: FormatLegality[] = ['Modern', 'Silver', 'Golden', 'Pulp'];
    const format: FormatLegality = validFormats.includes(parsed.f) ? parsed.f : 'Modern';
    const pointLimit = Math.max(50, Math.min(5000, Number(parsed.p) || 300));

    const members: TeamMember[] = parsed.m.slice(0, 30).map((m, idx) => ({
      instanceId: `imp-${Date.now()}-${idx}`,
      unitId: String(m.u),
      unitCode: String(m.c || m.u),
      name: String(m.n || 'Unidad'),
      expansionCode: String(m.e || ''),
      imageUrl: buildFigureFallbackDataUri(String(m.n || 'Unidad'), String(m.c || m.u)),
      selectedPoints: Math.max(1, Number(m.s) || 50),
      startingClick: Math.max(1, Number(m.k) || 1),
      keywords: Array.isArray(m.kw) ? m.kw.map(String) : [],
      teamAbilities: Array.isArray(m.ta) ? m.ta.map(String) : [],
      formats: Array.isArray(m.fm) ? (m.fm.filter((f) => validFormats.includes(f)) as FormatLegality[]) : undefined,
    }));

    return {
      name: parsed.n.slice(0, 80) || 'Equipo Importado',
      format,
      pointLimit,
      members,
    };
  } catch {
    return null;
  }
}
