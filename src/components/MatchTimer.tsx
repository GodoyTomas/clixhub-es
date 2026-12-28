'use client';

import React, { useEffect, useRef, useState } from 'react';
import { Clock, Pause, Play, RotateCcw } from 'lucide-react';

interface MatchTimerProps {
  sessionKey: string;
  initialSeconds: number;
  durationSeconds: number;
  soundEnabled: boolean;
  onSyncSeconds: (seconds: number) => void;
  onAlert: (urgent: boolean, message: string) => void;
}

function formatTimer(seconds: number): string {
  const s = Math.max(0, seconds);
  const mins = Math.floor(s / 60);
  const secs = s % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export const MatchTimer = React.memo(function MatchTimer({
  sessionKey,
  initialSeconds,
  durationSeconds,
  soundEnabled,
  onSyncSeconds,
  onAlert,
}: MatchTimerProps) {
  const [seconds, setSeconds] = useState(initialSeconds);
  const [running, setRunning] = useState(false);
  const warnedFiveRef = useRef(initialSeconds <= 300);
  const warnedZeroRef = useRef(initialSeconds <= 0);
  const prevKeyRef = useRef(sessionKey);

  // Reset only when a genuinely new match session starts
  useEffect(() => {
    if (prevKeyRef.current !== sessionKey) {
      prevKeyRef.current = sessionKey;
      setSeconds(initialSeconds);
      setRunning(false);
      warnedFiveRef.current = initialSeconds <= 300;
      warnedZeroRef.current = initialSeconds <= 0;
    }
  }, [sessionKey, initialSeconds]);

  useEffect(() => {
    if (!running) return;
    const id = setInterval(() => {
      setSeconds((prev) => Math.max(0, prev - 1));
    }, 1000);
    return () => clearInterval(id);
  }, [running]);

  useEffect(() => {
    if (!running) return;
    if (seconds <= 300 && seconds > 0 && !warnedFiveRef.current) {
      warnedFiveRef.current = true;
      onAlert(false, '⏱️ ¡Quedan 5 minutos de ronda!');
    }
    if (seconds === 0 && !warnedZeroRef.current) {
      warnedZeroRef.current = true;
      setRunning(false);
      onSyncSeconds(0);
      onAlert(true, '🔔 ¡Tiempo de ronda finalizado (00:00)!');
    }
  }, [seconds, running, soundEnabled, onAlert, onSyncSeconds]);

  const handleToggle = () => {
    if (running) {
      onSyncSeconds(seconds);
    }
    setRunning((r) => !r);
  };

  const handleReset = () => {
    setRunning(false);
    warnedFiveRef.current = false;
    warnedZeroRef.current = false;
    setSeconds(durationSeconds);
    onSyncSeconds(durationSeconds);
  };

  return (
    <div className="lg:col-span-3 flex items-center justify-between gap-2 bg-surface-950 border border-surface-800 rounded-xl px-3 py-1.5">
      <div className="flex items-center gap-1.5">
        <Clock className="w-3.5 h-3.5 text-slate-400" />
        <span
          className={`font-mono font-black text-base ${
            seconds < 300 ? 'text-rose-400 animate-pulse' : 'text-white'
          }`}
        >
          {formatTimer(seconds)}
        </span>
      </div>
      <div className="flex items-center gap-1">
        <button
          type="button"
          onClick={handleToggle}
          className={`p-1.5 rounded-lg font-bold ${
            running ? 'bg-amber-500 text-slate-950' : 'bg-emerald-500 text-slate-950'
          }`}
          title={running ? 'Pausar reloj' : 'Iniciar reloj'}
        >
          {running ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
        </button>
        <button
          type="button"
          onClick={handleReset}
          className="p-1.5 rounded-lg bg-surface-800 text-slate-300 hover:text-white"
          title="Reiniciar reloj"
        >
          <RotateCcw className="w-3.5 h-3.5" />
        </button>
      </div>
    </div>
  );
});
