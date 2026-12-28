'use client';

import React, { Suspense, useEffect, useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { ArrowLeft, Loader2, RefreshCw } from 'lucide-react';
import { useApp } from '@/context/AppContext';
import { clientFetchUnitDetail } from '@/lib/catalog-client';
import { Unit } from '@/types/heroclix';
import { UnitDetailView } from '@/components/UnitDetailView';

function UnitDetailLoader() {
  const searchParams = useSearchParams();
  const id = searchParams.get('id') ?? '';
  const { hydrated, getLocalUnit, cacheUnitOffline } = useApp();

  const [unit, setUnit] = useState<Unit | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [notFoundError, setNotFoundError] = useState(false);
  const [retryCounter, setRetryCounter] = useState(0);

  useEffect(() => {
    if (!hydrated) return;

    if (!id) {
      setUnit(null);
      setLoading(false);
      setNotFoundError(true);
      return;
    }

    const local = getLocalUnit(id);
    if (local && local.dial.length > 0) {
      setUnit(local);
      setLoading(false);
      setNotFoundError(false);
      return;
    }

    let cancelled = false;
    setUnit(null);
    setLoading(true);
    setNotFoundError(false);

    clientFetchUnitDetail(id)
      .then((fetched) => {
        if (cancelled) return;
        if (fetched) {
          setUnit(fetched);
          cacheUnitOffline(fetched);
        } else {
          setNotFoundError(true);
        }
      })
      .catch(() => {
        if (!cancelled) setNotFoundError(true);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [hydrated, id, retryCounter, getLocalUnit, cacheUnitOffline]);

  if (loading && !unit) {
    return (
      <div className="py-16 flex flex-col items-center justify-center gap-3 text-slate-300">
        <Loader2 className="w-8 h-8 animate-spin text-sky-400" />
        <p className="text-sm font-semibold">Cargando dial y habilidades...</p>
      </div>
    );
  }

  if (notFoundError || !unit) {
    return (
      <div className="max-w-md mx-auto py-14 text-center space-y-4">
        <p className="text-xl font-black text-white">No se pudo cargar la figura</p>
        <p className="text-sm text-slate-400">
          Verificá tu conexión a internet o elegí una figura emulada o guardada en tu equipo offline.
        </p>
        <div className="flex flex-wrap items-center justify-center gap-2">
          <button
            type="button"
            onClick={() => setRetryCounter((c) => c + 1)}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-emerald-500 text-slate-950 font-black text-xs"
          >
            <RefreshCw className="w-4 h-4" /> Reintentar
          </button>
          <Link
            href="/"
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-sky-500 text-slate-950 font-black text-xs"
          >
            <ArrowLeft className="w-4 h-4" /> Volver al catálogo
          </Link>
        </div>
      </div>
    );
  }

  return <UnitDetailView unit={unit} />;
}

export default function UnitPage() {
  return (
    <Suspense
      fallback={
        <div className="py-16 flex items-center justify-center gap-2 text-slate-300">
          <Loader2 className="w-6 h-6 animate-spin text-sky-400" />
          Cargando ficha...
        </div>
      }
    >
      <UnitDetailLoader />
    </Suspense>
  );
}
