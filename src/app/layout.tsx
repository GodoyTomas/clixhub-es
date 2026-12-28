import type { Metadata, Viewport } from 'next';
import { Inter } from 'next/font/google';
import './globals.css';
import { AppProvider } from '@/context/AppContext';
import { AppShell } from '@/components/AppShell';

const inter = Inter({ subsets: ['latin'], variable: '--font-inter', display: 'swap' });

export const metadata: Metadata = {
  metadataBase: new URL(process.env.NEXT_PUBLIC_SITE_URL || 'http://localhost:3000'),
  title: {
    default: 'ClixHub ES — HeroClix en Español',
    template: '%s · ClixHub ES',
  },
  description:
    'App PWA y APK Android para jugar HeroClix en español: 339 expansiones, fotos reales, emulador de figuras, dial interactivo con STOP, dados multi-tamaño, traductor offline, armador de equipos, partida 2 jugadores paso a paso y reglamento PAC.',
  manifest: '/manifest.json',
  applicationName: 'ClixHub ES',
  icons: {
    icon: [
      { url: '/favicon.png', sizes: '64x64', type: 'image/png' },
      { url: '/icons/icon-192.png', sizes: '192x192', type: 'image/png' },
      { url: '/icons/icon-512.png', sizes: '512x512', type: 'image/png' },
    ],
    apple: [{ url: '/apple-touch-icon.png', sizes: '180x180', type: 'image/png' }],
  },
  appleWebApp: {
    capable: true,
    statusBarStyle: 'black-translucent',
    title: 'ClixHub ES',
  },
  openGraph: {
    type: 'website',
    locale: 'es_AR',
    siteName: 'ClixHub ES',
    title: 'ClixHub ES — HeroClix en Español (PWA)',
    description:
      'Catálogo de 339 expansiones con fotos reales, dial interactivo, dados HeroClix, Team Builder, modo torneo offline y PAC en español.',
    images: [
      {
        url: '/og-image.png',
        width: 1200,
        height: 630,
        alt: 'ClixHub ES — HeroClix en Español',
      },
    ],
  },
  twitter: {
    card: 'summary_large_image',
    title: 'ClixHub ES — HeroClix en Español',
    description:
      'Diales interactivos, dados HeroClix, armador de equipos, modo torneo offline y PAC en español.',
    images: ['/og-image.png'],
  },
};

export const viewport: Viewport = {
  themeColor: '#090b10',
  width: 'device-width',
  initialScale: 1,
  maximumScale: 5,
  viewportFit: 'cover',
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="es" className={inter.variable}>
      <body className="font-sans antialiased bg-surface-950 text-slate-100">
        <AppProvider>
          <AppShell>{children}</AppShell>
        </AppProvider>
      </body>
    </html>
  );
}
