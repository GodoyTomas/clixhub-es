'use client';

import React, { useEffect, useRef, useState } from 'react';
import QRCode from 'qrcode';
import {
  Camera,
  Check,
  Copy,
  Download,
  QrCode,
  Upload,
  X,
} from 'lucide-react';
import { decodeSharedTeam, encodeSharedTeam } from '@/lib/team-share';
import { SavedTeam } from '@/types/heroclix';

interface TeamQrModalProps {
  mode: 'share' | 'import';
  team?: SavedTeam;
  onImportTeam?: (team: Omit<SavedTeam, 'id' | 'createdAt' | 'updatedAt'>) => void;
  onClose: () => void;
}

export function TeamQrModal({
  mode,
  team,
  onImportTeam,
  onClose,
}: TeamQrModalProps) {
  const [qrDataUrl, setQrDataUrl] = useState<string>('');
  const [shareCode, setShareCode] = useState<string>('');
  const [copied, setCopied] = useState(false);

  const [pasteInput, setPasteInput] = useState('');
  const [importError, setImportError] = useState<string | null>(null);
  const [cameraActive, setCameraActive] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const scanTimerRef = useRef<number | null>(null);

  // Generate QR code offline when in share mode
  useEffect(() => {
    if (mode !== 'share' || !team) return;
    const encoded = encodeSharedTeam(team);
    setShareCode(encoded);
    QRCode.toDataURL(encoded, {
      width: 280,
      margin: 2,
      color: { dark: '#020617', light: '#f8fafc' },
      errorCorrectionLevel: 'M',
    })
      .then((url) => setQrDataUrl(url))
      .catch(() => setQrDataUrl(''));
  }, [mode, team]);

  const stopCamera = () => {
    if (scanTimerRef.current) {
      window.clearInterval(scanTimerRef.current);
      scanTimerRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    setCameraActive(false);
  };

  useEffect(() => {
    return () => stopCamera();
  }, []);

  const tryDecodeAndImport = (rawText: string) => {
    setImportError(null);
    const cleaned = rawText.trim();
    if (!cleaned) {
      setImportError('Pegá o escaneá un código de equipo válido.');
      return;
    }
    // Accept either raw share token or URL containing ?import=...
    let payload = cleaned;
    const urlMatch = cleaned.match(/[?&]import=([^&]+)/i);
    if (urlMatch) {
      payload = decodeURIComponent(urlMatch[1]);
    }
    const decoded = decodeSharedTeam(payload);
    if (!decoded) {
      setImportError('Código QR / texto inválido o dañado. Pedile a tu rival que genere uno nuevo.');
      return;
    }
    stopCamera();
    onImportTeam?.(decoded);
    onClose();
  };

  const handleStartCamera = async () => {
    setCameraError(null);
    try {
      const BarcodeDetectorCtor = (
        window as unknown as {
          BarcodeDetector?: new (opts: { formats: string[] }) => {
            detect: (src: HTMLVideoElement) => Promise<Array<{ rawValue?: string }>>;
          };
        }
      ).BarcodeDetector;

      if (!BarcodeDetectorCtor) {
        setCameraError(
          'Tu navegador no soporta escaneo directo con cámara (BarcodeDetector). Usá el campo de abajo para pegar el código copiado por WhatsApp.'
        );
        return;
      }

      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'environment' },
      });
      streamRef.current = stream;
      setCameraActive(true);
      setTimeout(() => {
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          videoRef.current.play().catch(() => {});
        }
      }, 60);

      const detector = new BarcodeDetectorCtor({ formats: ['qr_code'] });
      scanTimerRef.current = window.setInterval(async () => {
        if (!videoRef.current || videoRef.current.readyState < 2) return;
        try {
          const codes = await detector.detect(videoRef.current);
          const first = codes.find((c) => c.rawValue)?.rawValue;
          if (first) {
            tryDecodeAndImport(first);
          }
        } catch {
          // keep scanning
        }
      }, 450);
    } catch {
      setCameraError('No se pudo acceder a la cámara. Verificá permisos o pegá el código abajo.');
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="w-full max-w-md rounded-3xl bg-surface-900 border border-sky-400/60 shadow-2xl overflow-hidden">
        <div className="p-4 bg-surface-950 border-b border-surface-800 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <QrCode className="w-5 h-5 text-sky-400" />
            <h3 className="font-black text-sm text-white">
              {mode === 'share'
                ? `QR de Equipo — ${team?.name ?? 'Equipo'}`
                : 'Importar Equipo Rival (QR / Código)'}
            </h3>
          </div>
          <button
            type="button"
            onClick={() => {
              stopCamera();
              onClose();
            }}
            className="p-1.5 rounded-lg bg-surface-800 text-slate-300 hover:text-white"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-4">
          {mode === 'share' && team ? (
            <>
              <p className="text-xs text-slate-300 text-center">
                Mostrale este <strong>Código QR</strong> a tu rival para que cargue tu equipo (
                <strong>{team.members.length} figuras · {team.pointLimit} pts</strong>) en 2 segundos, sin internet.
              </p>
              <div className="flex justify-center">
                {qrDataUrl ? (
                  <div className="p-3 rounded-2xl bg-white shadow-lg">
                    <img
                      src={qrDataUrl}
                      alt={`QR de ${team.name}`}
                      className="w-60 h-60 object-contain"
                    />
                  </div>
                ) : (
                  <div className="w-60 h-60 rounded-2xl bg-surface-950 border border-surface-800 flex items-center justify-center text-xs text-slate-400">
                    Generando QR...
                  </div>
                )}
              </div>

              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={async () => {
                    try {
                      await navigator.clipboard.writeText(shareCode);
                      setCopied(true);
                      setTimeout(() => setCopied(false), 2000);
                    } catch {
                      // ignore
                    }
                  }}
                  className="py-2.5 px-3 rounded-xl bg-sky-500 hover:bg-sky-400 text-slate-950 font-black text-xs flex items-center justify-center gap-1.5"
                >
                  {copied ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
                  {copied ? '¡Código copiado!' : 'Copiar código'}
                </button>
                {qrDataUrl && (
                  <a
                    href={qrDataUrl}
                    download={`clixhub-${team.name.toLowerCase().replace(/\s+/g, '-')}.png`}
                    className="py-2.5 px-3 rounded-xl bg-surface-800 hover:bg-surface-700 border border-surface-700 text-slate-100 font-bold text-xs flex items-center justify-center gap-1.5"
                  >
                    <Download className="w-4 h-4" /> Guardar PNG
                  </a>
                )}
              </div>
            </>
          ) : (
            <>
              <p className="text-xs text-slate-300">
                Escaneá el <strong>QR</strong> del celular de tu rival con la cámara, o pegá el código que te mandó por WhatsApp.
              </p>

              {!cameraActive ? (
                <button
                  type="button"
                  onClick={handleStartCamera}
                  className="w-full py-2.5 px-4 rounded-xl bg-sky-500 hover:bg-sky-400 text-slate-950 font-black text-xs flex items-center justify-center gap-2"
                >
                  <Camera className="w-4 h-4" /> Abrir Cámara para Escanear QR
                </button>
              ) : (
                <div className="space-y-2">
                  <div className="relative rounded-2xl overflow-hidden border-2 border-sky-400 bg-black aspect-video">
                    <video
                      ref={videoRef}
                      playsInline
                      muted
                      className="w-full h-full object-cover"
                    />
                    <div className="pointer-events-none absolute inset-6 border-2 border-dashed border-sky-300/80 rounded-xl" />
                  </div>
                  <button
                    type="button"
                    onClick={stopCamera}
                    className="w-full py-1.5 rounded-xl bg-surface-800 text-xs font-bold text-slate-300"
                  >
                    Detener cámara
                  </button>
                </div>
              )}

              {cameraError && (
                <p className="text-[11px] text-amber-300 bg-amber-950/40 border border-amber-500/40 rounded-xl p-2.5">
                  {cameraError}
                </p>
              )}

              <div className="space-y-2 pt-2 border-t border-surface-800">
                <label className="block text-[10px] font-bold uppercase text-slate-400">
                  O pegá el código / enlace del equipo:
                </label>
                <textarea
                  rows={3}
                  value={pasteInput}
                  onChange={(e) => setPasteInput(e.target.value)}
                  placeholder="Pegá acá el código compartido desde ClixHub ES..."
                  className="w-full bg-surface-950 border border-surface-700 rounded-xl p-2.5 text-xs text-white font-mono"
                />
                {importError && <p className="text-xs text-rose-400 font-bold">{importError}</p>}
                <button
                  type="button"
                  onClick={() => tryDecodeAndImport(pasteInput)}
                  className="w-full py-2.5 px-4 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-black text-xs flex items-center justify-center gap-1.5"
                >
                  <Upload className="w-4 h-4" /> Cargar Equipo
                </button>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
