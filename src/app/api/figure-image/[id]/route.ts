import { NextRequest, NextResponse } from 'next/server';
import { getUnitById } from '@/lib/repository';

function escapeXml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

const ALLOWED_IMAGE_HOSTS = new Set([
  'storage.googleapis.com',
  'hcunits.net',
  'static.hcunits.net',
  'wizkids.com',
]);

function isAllowedImageUrl(raw: string): boolean {
  try {
    const parsed = new URL(raw);
    if (parsed.protocol !== 'https:') return false;
    return ALLOWED_IMAGE_HOSTS.has(parsed.hostname.toLowerCase());
  } catch {
    return false;
  }
}

export async function GET(
  _request: NextRequest,
  context: { params: { id: string } }
) {
  const unit = await getUnitById(context.params.id);

  // If the unit has a real remote miniature PNG photo on an allowlisted host, proxy it cleanly
  if (unit?.image_url && isAllowedImageUrl(unit.image_url)) {
    try {
      const upstream = await fetch(unit.image_url, {
        headers: { 'User-Agent': 'ClixHubES-ImageProxy/1.0' },
        next: { revalidate: 86400 },
      });
      if (upstream.ok) {
        const contentType = upstream.headers.get('content-type') || 'image/png';
        const buffer = await upstream.arrayBuffer();
        return new NextResponse(buffer, {
          headers: {
            'Content-Type': contentType,
            'Cache-Control': 'public, max-age=86400, s-maxage=86400',
          },
        });
      }
    } catch {
      // Fall through to fallback SVG if upstream is unavailable
    }
  }

  const title = escapeXml(unit?.name ?? context.params.id.toUpperCase());
  const code = escapeXml(unit?.unit_code ?? '');

  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 400">
  <defs>
    <radialGradient id="bg" cx="50%" cy="40%" r="60%">
      <stop offset="0%" stop-color="#1e293b"/>
      <stop offset="100%" stop-color="#090b10"/>
    </radialGradient>
  </defs>
  <rect width="400" height="400" fill="url(#bg)"/>
  <ellipse cx="200" cy="310" rx="108" ry="26" fill="#0f172a" stroke="#38bdf8" stroke-width="2"/>
  <circle cx="200" cy="175" r="56" fill="#1e293b" stroke="#475569" stroke-width="2"/>
  <text x="200" y="185" text-anchor="middle" fill="#38bdf8" font-family="system-ui, sans-serif" font-weight="900" font-size="28">CLIX</text>
  <text x="200" y="355" text-anchor="middle" fill="#f8fafc" font-family="system-ui, sans-serif" font-weight="800" font-size="18">${title}</text>
  <text x="200" y="378" text-anchor="middle" fill="#94a3b8" font-family="monospace" font-size="12">${code}</text>
</svg>`;

  return new NextResponse(svg, {
    headers: {
      'Content-Type': 'image/svg+xml; charset=utf-8',
      'Cache-Control': 'public, max-age=3600',
    },
  });
}
