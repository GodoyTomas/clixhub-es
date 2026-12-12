'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import {
  BookOpen,
  Download,
  Languages,
  Search,
  Shield,
  Swords,
  Users,
  X,
} from 'lucide-react';
import { useApp } from '@/context/AppContext';
import { LanguageMode } from '@/types/heroclix';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

const NAV_ITEMS = [
  { href: '/', label: 'Unidades', icon: Search },
  { href: '/teams', label: 'Equipos', icon: Users },
  { href: '/play', label: 'Partida', icon: Swords },
  { href: '/rules', label: 'Reglas & PAC', icon: BookOpen },
  { href: '/translate', label: 'Traductor', icon: Languages },
];

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const { langMode, setLangMode, toast } = useApp();
  const [installPrompt, setInstallPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [showInstallHelp, setShowInstallHelp] = useState(false);

  useEffect(() => {
    if ('serviceWorker' in navigator) {
      const isLocal =
        window.location.hostname === 'localhost' ||
        window.location.hostname === '127.0.0.1';
      if (isLocal) {
        navigator.serviceWorker
          .getRegistrations()
          .then((regs) => regs.forEach((r) => r.unregister()))
          .catch(() => {});
        if ('caches' in window) {
          caches
            .keys()
            .then((keys) => keys.forEach((k) => caches.delete(k)))
            .catch(() => {});
        }
      } else {
        navigator.serviceWorker
          .register('/sw.js')
          .then((reg) => reg.update())
          .catch(() => {});
      }
    }

    const handler = (e: Event) => {
      e.preventDefault();
      setInstallPrompt(e as BeforeInstallPromptEvent);
    };
    window.addEventListener('beforeinstallprompt', handler);
    return () => window.removeEventListener('beforeinstallprompt', handler);
  }, []);

  const handleInstallClick = async () => {
    if (installPrompt) {
      await installPrompt.prompt();
      const choice = await installPrompt.userChoice;
      if (choice.outcome === 'accepted') {
        setInstallPrompt(null);
      }
    } else {
      setShowInstallHelp(true);
    }
  };

  return (
    <div className="min-h-screen flex flex-col bg-surface-950 text-slate-100">
      {/* Desktop & Mobile Top Bar */}
      <header className="sticky top-0 z-40 border-b border-surface-700/80 bg-surface-950/90 backdrop-blur-md">
        <div className="max-w-7xl mx-auto px-3 sm:px-6 h-16 flex items-center justify-between gap-3">
          <Link href="/" className="flex items-center gap-2.5 shrink-0 group">
            <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-sky-500 via-indigo-600 to-rose-500 flex items-center justify-center shadow-lg shadow-sky-500/20 group-hover:scale-105 transition">
              <Shield className="w-5 h-5 text-white" />
            </div>
            <div className="leading-tight">
              <span className="font-black tracking-tight text-lg text-white">
                ClixHub <span className="text-sky-400">ES</span>
              </span>
              <p className="text-[10px] text-slate-400 hidden sm:block">
                HeroClix · Diales, Reglas y Traductor
              </p>
            </div>
          </Link>

          {/* Desktop Navigation */}
          <nav className="hidden md:flex items-center gap-1 bg-surface-900/90 p-1 rounded-xl border border-surface-700/60">
            {NAV_ITEMS.map(({ href, label, icon: Icon }) => {
              const active =
                href === '/'
                  ? pathname === '/' || pathname.startsWith('/units/')
                  : pathname.startsWith(href);
              return (
                <Link
                  key={href}
                  href={href}
                  className={`flex items-center gap-2 px-3.5 py-2 rounded-lg text-sm font-semibold transition ${
                    active
                      ? 'bg-sky-500/15 text-sky-300 border border-sky-500/30'
                      : 'text-slate-300 hover:text-white hover:bg-surface-800'
                  }`}
                >
                  <Icon className="w-4 h-4" />
                  {label}
                </Link>
              );
            })}
          </nav>

          {/* Right controls: Language Toggle + Install PWA */}
          <div className="flex items-center gap-2">
            <div
              className="flex items-center bg-surface-900 border border-surface-700 rounded-lg p-0.5 text-xs font-bold"
              title="Idioma de habilidades y reglas"
            >
              {(['es', 'dual', 'en'] as LanguageMode[]).map((mode) => (
                <button
                  key={mode}
                  type="button"
                  onClick={() => setLangMode(mode)}
                  className={`px-2 py-1 rounded-md uppercase transition ${
                    langMode === mode
                      ? 'bg-sky-500 text-slate-950 shadow'
                      : 'text-slate-400 hover:text-white'
                  }`}
                >
                  {mode === 'dual' ? 'ES+EN' : mode}
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={handleInstallClick}
              className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-indigo-600/20 hover:bg-indigo-600/35 border border-indigo-500/40 text-indigo-300 text-xs font-semibold transition"
              title="Instalar en celular o PC"
            >
              <Download className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Instalar</span>
            </button>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 max-w-7xl w-full mx-auto px-3 sm:px-6 py-5 pb-24 md:pb-10">
        {children}
      </main>

      {/* Copyright Footer */}
      <footer className="hidden md:block border-t border-surface-800/80 bg-surface-950/80 py-3 px-6 text-center text-[11px] text-slate-500">
        © {new Date().getFullYear()} <strong className="text-slate-400">Tomas Godoy</strong> · ClixHub ES — Todos los derechos reservados. HeroClix® es marca registrada de WizKids/NECA, LLC.
      </footer>

      {/* Mobile Native-Style Bottom Tab Bar */}
      <nav className="md:hidden fixed bottom-0 inset-x-0 z-40 border-t border-surface-700/90 bg-surface-950/95 backdrop-blur-lg safe-bottom">
        <div className="grid grid-cols-5 h-16">
          {NAV_ITEMS.map(({ href, label, icon: Icon }) => {
            const active =
              href === '/'
                ? pathname === '/' || pathname.startsWith('/units/')
                : pathname.startsWith(href);
            return (
              <Link
                key={href}
                href={href}
                className={`flex flex-col items-center justify-center gap-1 text-[11px] font-semibold transition ${
                  active ? 'text-sky-400' : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                <Icon className={`w-5 h-5 ${active ? 'scale-110' : ''}`} />
                <span className="truncate max-w-[68px]">{label.split(' ')[0]}</span>
              </Link>
            );
          })}
        </div>
      </nav>

      {/* Install PWA Help Modal */}
      {showInstallHelp && (
        <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-surface-900 border border-surface-700 rounded-2xl max-w-md w-full p-5 shadow-2xl">
            <div className="flex items-center justify-between mb-3">
              <h3 className="font-bold text-lg text-white flex items-center gap-2">
                <Download className="w-5 h-5 text-sky-400" />
                Instalar ClixHub ES como App
              </h3>
              <button
                type="button"
                onClick={() => setShowInstallHelp(false)}
                className="p-1 rounded-lg hover:bg-surface-800 text-slate-400"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="space-y-3 text-sm text-slate-300">
              <p>
                ClixHub ES es una <strong>PWA (Web App Instalable)</strong>: funciona sin tiendas y
                guarda caché para consultar reglas y tus equipos incluso sin señal en torneos.
              </p>
              <div className="bg-surface-800/80 rounded-xl p-3 space-y-1.5 border border-surface-700">
                <p className="font-semibold text-sky-300">Android (Chrome / Edge)</p>
                <p className="text-xs text-slate-300">
                  Tocá el menú (⋮) arriba a la derecha → <strong>Instalar aplicación</strong> o{' '}
                  <strong>Añadir a pantalla de inicio</strong>.
                </p>
              </div>
              <div className="bg-surface-800/80 rounded-xl p-3 space-y-1.5 border border-surface-700">
                <p className="font-semibold text-sky-300">iPhone / iPad (Safari)</p>
                <p className="text-xs text-slate-300">
                  Tocá el botón <strong>Compartir</strong> (cuadrado con flecha arriba) →{' '}
                  <strong>Agregar a inicio</strong>.
                </p>
              </div>
              <div className="bg-surface-800/80 rounded-xl p-3 space-y-1.5 border border-surface-700">
                <p className="font-semibold text-sky-300">PC (Windows / Mac)</p>
                <p className="text-xs text-slate-300">
                  Hacé clic en el ícono de computadora con flecha en la barra de direcciones de
                  Chrome o Edge → <strong>Instalar</strong>.
                </p>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Toast feedback */}
      {toast && (
        <div className="fixed bottom-20 md:bottom-6 right-4 z-50 bg-sky-500 text-slate-950 font-bold text-sm px-4 py-2.5 rounded-xl shadow-xl shadow-sky-500/20 animate-bounce">
          {toast}
        </div>
      )}
    </div>
  );
}
