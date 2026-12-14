import React from 'react';
import Link from 'next/link';
import { Search } from 'lucide-react';

export default function NotFound() {
  return (
    <div className="max-w-lg mx-auto py-16 text-center space-y-5">
      <p className="text-5xl font-mono font-black text-sky-400">404</p>
      <div className="space-y-1.5">
        <h1 className="text-2xl font-black text-white">Figura o página no encontrada</h1>
        <p className="text-sm text-slate-400">
          No pudimos encontrar el contenido que buscabas. Probá buscándola en el catálogo de
          expansiones.
        </p>
      </div>
      <Link
        href="/"
        className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-sky-500 hover:bg-sky-400 text-slate-950 font-black text-xs transition"
      >
        <Search className="w-4 h-4" /> Ir al buscador de unidades
      </Link>
    </div>
  );
}
