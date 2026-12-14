'use client';

import React from 'react';
import Link from 'next/link';
import { AlertTriangle, Home, RefreshCw } from 'lucide-react';

export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <div className="max-w-lg mx-auto py-14 text-center space-y-5">
      <div className="w-14 h-14 rounded-2xl bg-rose-500/15 border border-rose-500/40 flex items-center justify-center mx-auto">
        <AlertTriangle className="w-7 h-7 text-rose-400" />
      </div>
      <div className="space-y-1.5">
        <h1 className="text-2xl font-black text-white">Algo salió mal al cargar</h1>
        <p className="text-sm text-slate-400">
          {error.message || 'Hubo un problema temporal de red o datos. Podés reintentar ahora.'}
        </p>
      </div>
      <div className="flex flex-wrap items-center justify-center gap-3">
        <button
          type="button"
          onClick={reset}
          className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-sky-500 hover:bg-sky-400 text-slate-950 font-black text-xs transition"
        >
          <RefreshCw className="w-4 h-4" /> Reintentar
        </button>
        <Link
          href="/"
          className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-surface-800 hover:bg-surface-700 border border-surface-700 text-slate-200 font-bold text-xs transition"
        >
          <Home className="w-4 h-4" /> Volver al inicio
        </Link>
      </div>
    </div>
  );
}
