export type CombatSoundKind =
  | 'dice'
  | 'hit'
  | 'miss'
  | 'crit_hit'
  | 'crit_miss'
  | 'evade'
  | 'shield'
  | 'ko'
  | 'turn';

/**
 * Lightweight zero-asset Web Audio synthesizer for distinct, satisfying tabletop feedback.
 * Safe in SSR, PWA offline, and Capacitor Android WebView.
 */
export function playCombatSound(kind: CombatSoundKind, enabled = true): void {
  if (!enabled || typeof window === 'undefined') return;
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;

    const ctx = new AudioCtx();
    const now = ctx.currentTime;

    const playTone = (
      freq: number,
      startOffset: number,
      duration: number,
      type: OscillatorType = 'sine',
      volume = 0.14,
      endFreq?: number
    ) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, now + startOffset);
      if (endFreq !== undefined) {
        osc.frequency.exponentialRampToValueAtTime(Math.max(40, endFreq), now + startOffset + duration);
      }
      gain.gain.setValueAtTime(volume, now + startOffset);
      gain.gain.exponentialRampToValueAtTime(0.001, now + startOffset + duration);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + startOffset);
      osc.stop(now + startOffset + duration + 0.02);
    };

    switch (kind) {
      case 'dice':
        playTone(420, 0, 0.06, 'triangle', 0.1, 600);
        playTone(540, 0.07, 0.07, 'triangle', 0.1, 380);
        break;
      case 'hit':
        playTone(220, 0, 0.12, 'sawtooth', 0.12, 110);
        playTone(440, 0.05, 0.15, 'triangle', 0.12, 520);
        break;
      case 'miss':
        playTone(300, 0, 0.18, 'sine', 0.1, 180);
        break;
      case 'crit_hit':
        playTone(523.25, 0, 0.14, 'triangle', 0.16);
        playTone(659.25, 0.1, 0.16, 'triangle', 0.16);
        playTone(783.99, 0.2, 0.22, 'triangle', 0.18);
        playTone(1046.5, 0.3, 0.32, 'sine', 0.18);
        if ('vibrate' in navigator) navigator.vibrate([120, 60, 180]);
        break;
      case 'crit_miss':
        playTone(240, 0, 0.2, 'sawtooth', 0.14, 170);
        playTone(165, 0.2, 0.35, 'sawtooth', 0.15, 95);
        if ('vibrate' in navigator) navigator.vibrate([220, 80, 260]);
        break;
      case 'evade':
        playTone(620, 0, 0.12, 'sine', 0.12, 980);
        playTone(880, 0.1, 0.18, 'sine', 0.1, 1240);
        break;
      case 'shield':
        playTone(360, 0, 0.1, 'square', 0.09, 540);
        playTone(720, 0.08, 0.2, 'triangle', 0.12, 680);
        break;
      case 'ko':
        playTone(180, 0, 0.25, 'sawtooth', 0.18, 55);
        playTone(110, 0.12, 0.35, 'square', 0.12, 42);
        if ('vibrate' in navigator) navigator.vibrate([280, 90, 220]);
        break;
      case 'turn':
        playTone(587.33, 0, 0.12, 'sine', 0.11);
        playTone(880, 0.11, 0.2, 'sine', 0.11);
        break;
    }

    setTimeout(() => {
      ctx.close().catch(() => {});
    }, 800);
  } catch {
    // Ignore browser autoplay restrictions
  }
}
