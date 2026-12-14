'use client';

import React, { useEffect, useState } from 'react';
import { Camera, Maximize2, RotateCcw, Upload, X } from 'lucide-react';
import { useApp } from '@/context/AppContext';
import { buildFigureFallbackDataUri } from '@/lib/hcunits-normalize';
import { Unit } from '@/types/heroclix';

interface FigurePhotoProps {
  unit: Unit;
  editable?: boolean;
  className?: string;
}

export function FigurePhoto({ unit, editable = false, className = '' }: FigurePhotoProps) {
  const { customPhotos, setUnitPhoto } = useApp();
  const [lightboxOpen, setLightboxOpen] = useState(false);
  const [editorOpen, setEditorOpen] = useState(false);
  const [urlInput, setUrlInput] = useState('');
  const fallbackUri = buildFigureFallbackDataUri(unit.name, unit.unit_code);
  const [imgSrc, setImgSrc] = useState<string>(
    customPhotos[unit.id] || unit.image_url || fallbackUri
  );

  useEffect(() => {
    setImgSrc(customPhotos[unit.id] || unit.image_url || fallbackUri);
  }, [customPhotos, unit.id, unit.image_url, fallbackUri]);

  const customSrc = customPhotos[unit.id];

  const handleImgError = () => {
    if (imgSrc !== fallbackUri) {
      setImgSrc(fallbackUri);
    }
  };

  const compressImageFile = (file: File): Promise<string> => {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onerror = () => reject(new Error('No se pudo leer la imagen'));
      reader.onload = () => {
        const img = new Image();
        img.onerror = () => {
          if (typeof reader.result === 'string') resolve(reader.result);
          else reject(new Error('Formato de imagen inválido'));
        };
        img.onload = () => {
          const MAX_DIM = 600;
          let { width, height } = img;
          if (width > MAX_DIM || height > MAX_DIM) {
            const ratio = Math.min(MAX_DIM / width, MAX_DIM / height);
            width = Math.max(1, Math.round(width * ratio));
            height = Math.max(1, Math.round(height * ratio));
          }
          const canvas = document.createElement('canvas');
          canvas.width = width;
          canvas.height = height;
          const ctx = canvas.getContext('2d');
          if (!ctx) {
            if (typeof reader.result === 'string') resolve(reader.result);
            else reject(new Error('Canvas no disponible'));
            return;
          }
          ctx.drawImage(img, 0, 0, width, height);
          const webp = canvas.toDataURL('image/webp', 0.82);
          if (webp.startsWith('data:image/webp')) {
            resolve(webp);
          } else {
            resolve(canvas.toDataURL('image/jpeg', 0.82));
          }
        };
        img.src = String(reader.result);
      };
      reader.readAsDataURL(file);
    });
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const compressed = await compressImageFile(file);
      setUnitPhoto(unit.id, compressed);
      setEditorOpen(false);
    } catch {
      // Fallback: ignore invalid files
    }
  };

  const handleSaveUrl = (e: React.FormEvent) => {
    e.preventDefault();
    if (!urlInput.trim()) return;
    setUnitPhoto(unit.id, urlInput.trim());
    setUrlInput('');
    setEditorOpen(false);
  };

  return (
    <>
      <div
        className={`relative group rounded-2xl overflow-hidden bg-[radial-gradient(circle_at_50%_40%,#1e293b_0%,#0d121d_65%,#090b10_100%)] border border-surface-700/80 flex items-center justify-center p-4 ${className}`}
      >
        {/* Subtle tabletop pedestal glow under real transparent miniature PNG */}
        <div className="pointer-events-none absolute bottom-6 left-1/2 -translate-x-1/2 w-3/5 h-6 rounded-full bg-sky-500/15 blur-xl" />

        <img
          src={imgSrc}
          alt={`Figura HeroClix ${unit.name} (${unit.unit_code})`}
          referrerPolicy="no-referrer"
          onError={handleImgError}
          className="relative z-10 w-full h-full object-contain cursor-zoom-in drop-shadow-[0_14px_24px_rgba(0,0,0,0.75)] transition duration-300 group-hover:scale-105"
          onClick={() => setLightboxOpen(true)}
        />

        <div className="absolute top-2.5 right-2.5 z-20 flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => setLightboxOpen(true)}
            className="p-2 rounded-lg bg-surface-950/80 hover:bg-surface-900 border border-surface-700 text-slate-200 transition"
            title="Ampliar foto real de la figura"
          >
            <Maximize2 className="w-4 h-4" />
          </button>
          {editable && (
            <button
              type="button"
              onClick={() => setEditorOpen((v) => !v)}
              className="p-2 rounded-lg bg-sky-500/90 hover:bg-sky-400 text-slate-950 font-bold transition"
              title="Subir o cambiar foto real de tu figura"
            >
              <Camera className="w-4 h-4" />
            </button>
          )}
        </div>

        <div className="absolute bottom-2 left-2.5 z-20 px-2 py-0.5 rounded-md bg-surface-950/80 border border-surface-700/80 text-[10px] font-mono text-slate-300">
          {customSrc ? 'Foto personalizada' : `Sculpt real · ${unit.unit_code}`}
        </div>
      </div>

      {/* Inline Photo Uploader / URL Linker */}
      {editable && editorOpen && (
        <div className="mt-3 p-3.5 rounded-xl bg-surface-900 border border-sky-500/40 space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-sky-300 flex items-center gap-1.5">
              <Upload className="w-3.5 h-3.5" /> Cambiar foto real de la miniatura
            </span>
            <button
              type="button"
              onClick={() => setEditorOpen(false)}
              className="text-slate-400 hover:text-white"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
          <form onSubmit={handleSaveUrl} className="flex gap-2">
            <input
              type="url"
              value={urlInput}
              onChange={(e) => setUrlInput(e.target.value)}
              placeholder="Pegá la URL de la foto real (https://...)"
              className="flex-1 bg-surface-950 border border-surface-700 rounded-lg px-3 py-1.5 text-xs text-white focus:outline-none focus:border-sky-400"
            />
            <button
              type="submit"
              className="px-3 py-1.5 rounded-lg bg-sky-500 text-slate-950 text-xs font-bold hover:bg-sky-400"
            >
              Guardar
            </button>
          </form>
          <div className="flex items-center justify-between gap-2">
            <label className="cursor-pointer inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-surface-800 hover:bg-surface-700 border border-surface-600 text-xs font-semibold text-slate-200">
              <Camera className="w-3.5 h-3.5" />
              Subir foto desde celular / PC
              <input
                type="file"
                accept="image/*"
                onChange={handleFileChange}
                className="hidden"
              />
            </label>
            {customSrc && (
              <button
                type="button"
                onClick={() => setUnitPhoto(unit.id, '')}
                className="inline-flex items-center gap-1 text-xs text-rose-400 hover:text-rose-300"
              >
                <RotateCcw className="w-3.5 h-3.5" /> Restaurar oficial
              </button>
            )}
          </div>
        </div>
      )}

      {/* Lightbox Modal */}
      {lightboxOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/90 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => setLightboxOpen(false)}
        >
          <div
            className="relative max-w-2xl w-full bg-surface-900 border border-surface-700 rounded-2xl overflow-hidden shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between px-4 py-3 border-b border-surface-800">
              <div>
                <h3 className="font-bold text-white">{unit.name}</h3>
                <p className="text-xs text-slate-400">
                  {unit.unit_code} · {unit.expansion_name}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setLightboxOpen(false)}
                className="p-1.5 rounded-lg bg-surface-800 text-slate-300 hover:text-white"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="p-6 flex items-center justify-center bg-[radial-gradient(circle_at_50%_40%,#1e293b_0%,#090b10_80%)] max-h-[75vh]">
              <img
                src={imgSrc}
                alt={unit.name}
                referrerPolicy="no-referrer"
                onError={handleImgError}
                className="max-h-[65vh] w-auto object-contain drop-shadow-[0_18px_30px_rgba(0,0,0,0.85)]"
              />
            </div>
          </div>
        </div>
      )}
    </>
  );
}
