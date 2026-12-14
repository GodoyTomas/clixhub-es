'use client';

import React from 'react';
import Link from 'next/link';
import { BookOpen, RefreshCw, Swords, Users, WifiOff } from 'lucide-react';

export default function OfflinePage() {
  return (
    <div className="max-w-lg mx-auto py-12 text-center space-y-5">
      <div className="w-16 h-16 rounded-2xl bg-amber-500/15 border border-amber-500/40 flex items-center justify-center mx-auto">
        <WifiOff className="w-8 h-8 text-amber-400" />
      </div>
      <div className="space-y-2">
        <h1 className="text-2xl font-black text-white">Sin conexión a Internet</h1>
        <p className="text-sm text-slate-400">
          Esta página no estaba guardada en caché todavía, pero podés seguir usando tus equipos
          guardados, el Asistente de Partida (con diales offline) y la PAC completa.
        </p>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 pt-2">
        <Link
          href="/play"
          className="py-3 px-4 rounded-xl bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-500/40 text-emerald-300 font-bold text-xs flex items-center justify-center gap-1.5"
        >
          <Swords className="w-4 h-4" /> Partida
        </Link>
        <Link
          href="/teams"
          className="py-3 px-4 rounded-xl bg-sky-500/15 hover:bg-sky-500/25 border border-sky-500/40 text-sky-300 font-bold text-xs flex items-center justify-center gap-1.5"
        >
          <Users className="w-4 h-4" /> Equipos
        </Link>
        <Link
          href="/rules"
          className="py-3 px-4 rounded-xl bg-indigo-500/15 hover:bg-indigo-500/25 border border-indigo-500/40 text-indigo-300 font-bold text-xs flex items-center justify-center gap-1.5"
        >
          <BookOpen className="w-4 h-4" /> PAC & Reglas
        </Link>
      </div>

      <button
        type="button"
        onClick={() => window.location.reload()}
        className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-sky-500 hover:bg-sky-400 text-slate-950 font-black text-xs transition"
      >
        <RefreshCw className="w-4 h-4" /> Reintentar conexión
      </button>
    </div>
  );
}
