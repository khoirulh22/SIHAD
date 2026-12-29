/**
 * Lightweight Web Audio API feedback sounds for RFID tap scanning
 */
let audioCtx: AudioContext | null = null;

function getAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  if (!audioCtx) {
    const AudioContextClass =
      window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (AudioContextClass) {
      audioCtx = new AudioContextClass();
    }
  }
  if (audioCtx && audioCtx.state === 'suspended') {
    audioCtx.resume().catch(() => {});
  }
  return audioCtx;
}

function playTone(frequency: number, durationMs: number, type: OscillatorType = 'sine', delayMs = 0, gainValue = 0.14) {
  const ctx = getAudioContext();
  if (!ctx) return;

  const startTime = ctx.currentTime + delayMs / 1000;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();

  osc.type = type;
  osc.frequency.setValueAtTime(frequency, startTime);

  gain.gain.setValueAtTime(0.001, startTime);
  gain.gain.exponentialRampToValueAtTime(gainValue, startTime + 0.015);
  gain.gain.exponentialRampToValueAtTime(0.001, startTime + durationMs / 1000);

  osc.connect(gain);
  gain.connect(ctx.destination);

  osc.start(startTime);
  osc.stop(startTime + durationMs / 1000 + 0.02);
}

export function playScanSound(kind: 'success' | 'late' | 'checkout' | 'error') {
  try {
    if (kind === 'success') {
      playTone(880, 90, 'sine', 0, 0.14);
      playTone(1320, 140, 'sine', 85, 0.14);
    } else if (kind === 'checkout') {
      playTone(1046, 90, 'triangle', 0, 0.13);
      playTone(784, 140, 'triangle', 85, 0.13);
    } else if (kind === 'late') {
      playTone(660, 120, 'triangle', 0, 0.15);
      playTone(587, 160, 'triangle', 120, 0.15);
    } else {
      playTone(280, 180, 'sawtooth', 0, 0.09);
      playTone(220, 220, 'sawtooth', 160, 0.09);
    }
  } catch {
    // Ignore audio errors when autoplay restricted
  }
}
