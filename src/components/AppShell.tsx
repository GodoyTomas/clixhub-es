'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import {
  BookOpen,
  Bot,
  Copy,
  Cpu,
  Download,
  HardDriveDownload,
  HardDriveUpload,
  Languages,
  QrCode,
  RefreshCw,
  Search,
  Settings,
  Shield,
  Smartphone,
  Swords,
  Users,
  WifiOff,
  X,
} from 'lucide-react';
import { useApp } from '@/context/AppContext';
import { isNativeMobileRuntime } from '@/lib/catalog-client';
import { LanguageMode } from '@/types/heroclix';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

const NAV_ITEMS = [
  { href: '/', label: 'Unidades', icon: Search },
  { href: '/emulator', label: 'Emulador', icon: Cpu },
  { href: '/teams', label: 'Equipos', icon: Users },
  { href: '/play', label: 'Partida', icon: Swords },
  { href: '/judge', label: 'Juez IA', icon: Bot },
  { href: '/rules', label: 'Reglas & PAC', icon: BookOpen },
  { href: '/translate', label: 'Traductor', icon: Languages },
];

const DISMISS_BANNER_KEY = 'clixhub_install_banner_dismissed_v1';

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const {
    langMode,
    setLangMode,
    toast,
    showToast,
    teams,
    customUnits,
    ownedUnitIds,
    favoriteUnitIds,
    offlineUnitCache,
    exportUserData,
    importUserData,
  } = useApp();

  const [installPrompt, setInstallPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [isStandalone, setIsStandalone] = useState(false);
  const [isIos, setIsIos] = useState(false);
  const [bannerDismissed, setBannerDismissed] = useState(true);
  const [isOffline, setIsOffline] = useState(false);
  const [swUpdateWaiting, setSwUpdateWaiting] = useState<ServiceWorker | null>(null);

  const [showInstallHelp, setShowInstallHelp] = useState(false);
  const [showSettingsModal, setShowSettingsModal] = useState(false);
  const [qrUrl, setQrUrl] = useState('');

  useEffect(() => {
    setQrUrl(window.location.origin);

    const standalone =
      isNativeMobileRuntime() ||
      window.matchMedia?.('(display-mode: standalone)').matches ||
      Boolean((window.navigator as Navigator & { standalone?: boolean }).standalone);
    setIsStandalone(standalone);

    const ua = window.navigator.userAgent;
    const iosDevice = /iPad|iPhone|iPod/.test(ua) && !('MSStream' in window);
    setIsIos(iosDevice);

    try {
      const dismissed = localStorage.getItem(DISMISS_BANNER_KEY) === '1';
      setBannerDismissed(dismissed);
    } catch {
      setBannerDismissed(false);
    }

    setIsOffline(!window.navigator.onLine);
    const handleOnline = () => setIsOffline(false);
    const handleOffline = () => setIsOffline(true);
    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);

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
          .then((reg) => {
            if (reg.waiting) setSwUpdateWaiting(reg.waiting);
            reg.addEventListener('updatefound', () => {
              const installing = reg.installing;
              if (!installing) return;
              installing.addEventListener('statechange', () => {
                if (installing.state === 'installed' && navigator.serviceWorker.controller) {
                  setSwUpdateWaiting(installing);
                }
              });
            });
            reg.update().catch(() => {});
          })
          .catch(() => {});
      }
    }

    const handler = (e: Event) => {
      e.preventDefault();
      setInstallPrompt(e as BeforeInstallPromptEvent);
    };
    window.addEventListener('beforeinstallprompt', handler);

    const installedHandler = () => {
      setIsStandalone(true);
      setInstallPrompt(null);
      showToast('¡ClixHub ES instalada en tu dispositivo!');
    };
    window.addEventListener('appinstalled', installedHandler);

    return () => {
      window.removeEventListener('beforeinstallprompt', handler);
      window.removeEventListener('appinstalled', installedHandler);
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, [showToast]);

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

  const dismissInstallBanner = () => {
    setBannerDismissed(true);
    try {
      localStorage.setItem(DISMISS_BANNER_KEY, '1');
    } catch {}
  };

  const applySwUpdate = () => {
    if (swUpdateWaiting && 'serviceWorker' in navigator) {
      let reloaded = false;
      navigator.serviceWorker.addEventListener(
        'controllerchange',
        () => {
          if (!reloaded) {
            reloaded = true;
            window.location.reload();
          }
        },
        { once: true }
      );
      swUpdateWaiting.postMessage({ type: 'SKIP_WAITING' });
      setTimeout(() => {
        if (!reloaded) {
          reloaded = true;
          window.location.reload();
        }
      }, 1500);
      return;
    }
    window.location.reload();
  };

  const handleDownloadBackup = () => {
    const json = exportUserData();
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `clixhub-es-backup-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
    showToast('Backup descargado (.json)');
  };

  const handleImportBackupFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        importUserData(reader.result);
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  const showSmartInstallBanner = !isStandalone && !bannerDismissed && (Boolean(installPrompt) || isIos);

  return (
    <div className="min-h-screen flex flex-col bg-surface-950 text-slate-100">
      {/* Desktop & Mobile Top Bar */}
      <header className="sticky top-0 z-40 border-b border-surface-700/80 bg-surface-950/90 backdrop-blur-md safe-top">
        <div className="max-w-7xl mx-auto px-3 sm:px-6 h-16 flex items-center justify-between gap-2 sm:gap-3">
          <Link href="/" className="flex items-center gap-2.5 shrink-0 group">
            <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-sky-500 via-indigo-600 to-rose-500 flex items-center justify-center shadow-lg shadow-sky-500/20 group-hover:scale-105 transition">
              <Shield className="w-5 h-5 text-white" />
            </div>
            <div className="leading-tight">
              <span className="font-black tracking-tight text-lg text-white">
                ClixHub <span className="text-sky-400">ES</span>
              </span>
              <p className="text-[10px] text-slate-400 hidden sm:block">
                HeroClix · Diales, Dados y Reglas
              </p>
            </div>
          </Link>

          {/* Desktop Navigation */}
          <nav className="hidden md:flex items-center gap-1 bg-surface-900/90 p-1 rounded-xl border border-surface-700/60">
            {NAV_ITEMS.map(({ href, label, icon: Icon }) => {
              const active =
                href === '/'
                  ? pathname === '/' || pathname.startsWith('/unit') || pathname.startsWith('/compare')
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

          {/* Right controls: Language Toggle + Settings/Backup/QR + Install PWA */}
          <div className="flex items-center gap-1.5 sm:gap-2">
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
              onClick={() => setShowSettingsModal(true)}
              className="p-2 rounded-lg bg-surface-900 hover:bg-surface-800 border border-surface-700 text-slate-300 hover:text-white transition"
              title="Backup, Restaurar y QR para celular"
              aria-label="Ajustes, Backup y QR"
            >
              <Settings className="w-4 h-4" />
            </button>

            {!isStandalone && (
              <button
                type="button"
                onClick={handleInstallClick}
                className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-indigo-600/20 hover:bg-indigo-600/35 border border-indigo-500/40 text-indigo-300 text-xs font-semibold transition"
                title="Instalar en celular o PC"
              >
                <Download className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Instalar</span>
              </button>
            )}
          </div>
        </div>
      </header>

      {/* Offline Status Banner */}
      {isOffline && (
        <div className="bg-amber-500/15 border-b border-amber-500/40 px-4 py-2 text-center text-xs font-bold text-amber-200 flex items-center justify-center gap-2">
          <WifiOff className="w-3.5 h-3.5 shrink-0" />
          Sin conexión · Modo Torneo Offline activo (tus equipos cacheados, diales y PAC siguen funcionando)
        </div>
      )}

      {/* SW Update Ready Banner */}
      {swUpdateWaiting && (
        <div className="bg-sky-500/15 border-b border-sky-500/40 px-4 py-2 text-center text-xs font-bold text-sky-200 flex items-center justify-center gap-3">
          <span>Hay una nueva versión de ClixHub ES disponible.</span>
          <button
            type="button"
            onClick={applySwUpdate}
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-sky-500 text-slate-950 font-black"
          >
            <RefreshCw className="w-3 h-3" /> Actualizar ahora
          </button>
        </div>
      )}

      {/* Smart Mobile Install Prompt Banner (Android 1-tap & iOS guide) */}
      {showSmartInstallBanner && (
        <div className="bg-gradient-to-r from-indigo-950/90 via-surface-900 to-sky-950/90 border-b border-indigo-500/40 px-3 sm:px-6 py-2.5">
          <div className="max-w-7xl mx-auto flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 min-w-0">
              <Smartphone className="w-5 h-5 text-sky-400 shrink-0" />
              <p className="text-xs text-slate-200">
                {installPrompt ? (
                  <>
                    <strong className="text-white">Instalá ClixHub ES</strong> como app en tu
                    celular para jugar sin señal y más rápido.
                  </>
                ) : (
                  <>
                    <strong className="text-white">Instalá en iPhone:</strong> tocá{' '}
                    <strong>Compartir</strong> y elegí <strong>Agregar a inicio</strong>.
                  </>
                )}
              </p>
            </div>
            <div className="flex items-center gap-1.5 shrink-0">
              {installPrompt && (
                <button
                  type="button"
                  onClick={handleInstallClick}
                  className="px-3 py-1.5 rounded-lg bg-sky-500 hover:bg-sky-400 text-slate-950 font-black text-xs"
                >
                  Instalar
                </button>
              )}
              <button
                type="button"
                onClick={dismissInstallBanner}
                className="p-1 rounded-lg hover:bg-surface-800 text-slate-400"
                aria-label="Cerrar aviso de instalación"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>
        </div>
      )}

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
        <div className="grid grid-cols-7 h-16">
          {NAV_ITEMS.map(({ href, label, icon: Icon }) => {
            const active =
              href === '/'
                ? pathname === '/' || pathname.startsWith('/unit') || pathname.startsWith('/compare')
                : pathname.startsWith(href);
            return (
              <Link
                key={href}
                href={href}
                className={`flex flex-col items-center justify-center gap-1 text-[10px] font-semibold transition ${
                  active ? 'text-sky-400' : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                <Icon className={`w-4 h-4 ${active ? 'scale-110' : ''}`} />
                <span className="truncate max-w-[58px]">{label.split(' ')[0]}</span>
              </Link>
            );
          })}
        </div>
      </nav>

      {/* Settings, Backup/Restore & Mobile QR Modal */}
      {showSettingsModal && (
        <div
          className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => setShowSettingsModal(false)}
        >
          <div
            className="bg-surface-900 border border-surface-700 rounded-2xl max-w-md w-full p-5 shadow-2xl space-y-4 max-h-[90vh] overflow-y-auto"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <h3 className="font-bold text-lg text-white flex items-center gap-2">
                <Settings className="w-5 h-5 text-sky-400" />
                Ajustes, Backup y Celular
              </h3>
              <button
                type="button"
                onClick={() => setShowSettingsModal(false)}
                className="p-1 rounded-lg hover:bg-surface-800 text-slate-400"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Summary Stats */}
            <div className="grid grid-cols-4 gap-2 text-center">
              <div className="p-2 rounded-xl bg-surface-950 border border-surface-800">
                <p className="text-lg font-mono font-black text-sky-300">{teams.length}</p>
                <p className="text-[10px] uppercase text-slate-400 font-bold">Equipos</p>
              </div>
              <div className="p-2 rounded-xl bg-surface-950 border border-surface-800">
                <p className="text-lg font-mono font-black text-purple-300">{customUnits.length}</p>
                <p className="text-[10px] uppercase text-slate-400 font-bold">Emuladas</p>
              </div>
              <div className="p-2 rounded-xl bg-surface-950 border border-surface-800">
                <p className="text-lg font-mono font-black text-emerald-300">{ownedUnitIds.length}</p>
                <p className="text-[10px] uppercase text-slate-400 font-bold">Maletín</p>
              </div>
              <div className="p-2 rounded-xl bg-surface-950 border border-surface-800">
                <p className="text-lg font-mono font-black text-amber-300">
                  {Object.keys(offlineUnitCache).length}
                </p>
                <p className="text-[10px] uppercase text-slate-400 font-bold">Offline</p>
              </div>
            </div>

            {/* Backup & Restore */}
            <div className="p-3.5 rounded-xl bg-surface-950 border border-surface-800 space-y-2.5">
              <p className="text-xs font-bold uppercase text-sky-400">
                Respaldo de Datos ({favoriteUnitIds.length} favoritas)
              </p>
              <p className="text-xs text-slate-400">
                Exportá tus equipos, Mi Maletín, favoritas y fotos personalizadas a un archivo{' '}
                <code className="text-slate-200">.json</code> para restaurarlos en otro celular o PC.
              </p>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={handleDownloadBackup}
                  className="py-2 px-3 rounded-xl bg-sky-500/20 hover:bg-sky-500/30 border border-sky-500/40 text-sky-200 text-xs font-bold flex items-center justify-center gap-1.5"
                >
                  <HardDriveDownload className="w-4 h-4" /> Exportar JSON
                </button>
                <label className="cursor-pointer py-2 px-3 rounded-xl bg-emerald-500/20 hover:bg-emerald-500/30 border border-emerald-500/40 text-emerald-200 text-xs font-bold flex items-center justify-center gap-1.5">
                  <HardDriveUpload className="w-4 h-4" /> Restaurar JSON
                  <input
                    type="file"
                    accept="application/json,.json"
                    onChange={handleImportBackupFile}
                    className="hidden"
                  />
                </label>
              </div>
            </div>

            {/* QR to open & install on phone */}
            <div className="p-3.5 rounded-xl bg-surface-950 border border-surface-800 space-y-3">
              <div className="flex items-center justify-between">
                <p className="text-xs font-bold uppercase text-indigo-300 flex items-center gap-1.5">
                  <QrCode className="w-4 h-4" /> Abrir / Instalar en Celular
                </p>
                <button
                  type="button"
                  onClick={() => {
                    navigator.clipboard?.writeText(qrUrl);
                    showToast('URL copiada');
                  }}
                  className="text-[11px] font-bold text-sky-400 flex items-center gap-1"
                >
                  <Copy className="w-3 h-3" /> Copiar URL
                </button>
              </div>
              <input
                type="url"
                value={qrUrl}
                onChange={(e) => setQrUrl(e.target.value)}
                className="w-full bg-surface-900 border border-surface-700 rounded-lg px-2.5 py-1.5 text-xs text-slate-200 font-mono"
                placeholder="http://192.168.1.X:3000 o tu dominio HTTPS"
              />
              {qrUrl && (
                <div className="flex flex-col items-center gap-2 pt-1">
                  <div className="p-2.5 bg-white rounded-xl">
                    <img
                      src={`https://api.qrserver.com/v1/create-qr-code/?size=180x180&margin=4&data=${encodeURIComponent(
                        qrUrl
                      )}`}
                      alt="Código QR para abrir ClixHub ES en el celular"
                      width={180}
                      height={180}
                      className="block rounded"
                    />
                  </div>
                  <p className="text-[11px] text-slate-400 text-center">
                    Escaneá con la cámara del celular. En red local cambiá{' '}
                    <code className="text-slate-300">localhost</code> por la IP local de tu PC (o
                    usá tu propio dominio HTTPS para instalar la PWA).
                  </p>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Install PWA Help Modal */}
      {showInstallHelp && (
        <div
          className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => setShowInstallHelp(false)}
        >
          <div
            className="bg-surface-900 border border-surface-700 rounded-2xl max-w-md w-full p-5 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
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
                ClixHub ES es una <strong>PWA (Web App Instalable)</strong>: se instala directo sin
                tiendas y guarda caché para consultar reglas y tus equipos incluso sin señal en
                torneos.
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
        <div className="fixed bottom-20 md:bottom-6 right-4 z-50 bg-sky-500 text-slate-950 font-bold text-sm px-4 py-2.5 rounded-xl shadow-xl shadow-sky-500/20">
          {toast}
        </div>
      )}
    </div>
  );
}
