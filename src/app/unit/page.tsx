'use client';

import React, { Suspense, useEffect, useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { ArrowLeft, Loader2 } from 'lucide-react';
import { useApp } from '@/context/AppContext';
import { clientFetchUnitDetail } from '@/lib/catalog-client';
import { Unit } from '@/types/heroclix';
import { UnitDetailView } from '@/components/UnitDetailView';

function UnitDetailLoader() {
  const searchParams = useSearchParams();
  const id = searchParams.get('id') ?? '';
  const { offlineUnitCache, cacheUnitOffline } = useApp();

  const cached = id ? offlineUnitCache[id] ?? null : null;
  const [unit, setUnit] = useState<Unit | null>(cached);
  const [loading, setLoading] = useState<boolean>(Boolean(id && !cached));
  const [notFoundError, setNotFoundError] = useState(false);

  useEffect(() => {
    if (!id) {
      setLoading(false);
      setNotFoundError(true);
      return;
    }

    if (offlineUnitCache[id]?.dial?.length) {
      setUnit(offlineUnitCache[id]);
      setLoading(false);
      setNotFoundError(false);
      return;
    }

    let cancelled = false;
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
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [id, offlineUnitCache, cacheUnitOffline]);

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
          Verificá tu conexión a internet o elegí una figura guardada en tu equipo offline.
        </p>
        <Link
          href="/"
          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-sky-500 text-slate-950 font-black text-xs"
        >
          <ArrowLeft className="w-4 h-4" /> Volver al catálogo
        </Link>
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
