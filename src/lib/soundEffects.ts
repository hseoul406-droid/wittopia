/**
 * Lightweight Web Audio API sound synthesizer for Wittopia.
 * Zero external MP3/WAV dependencies — generates crisp, soft chimes directly in the browser.
 */

const SFX_STORAGE_KEY = "wittopia_sfx_enabled_v1";

let sharedAudioCtx: AudioContext | null = null;

function getAudioContext(): AudioContext | null {
  if (typeof window === "undefined") return null;
  const AudioCtx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!AudioCtx) return null;

  if (!sharedAudioCtx) {
    sharedAudioCtx = new AudioCtx();
  }
  if (sharedAudioCtx.state === "suspended") {
    void sharedAudioCtx.resume().catch(() => {});
  }
  return sharedAudioCtx;
}

export function loadSfxPreference(): boolean {
  if (typeof window === "undefined") return true;
  try {
    const raw = window.localStorage.getItem(SFX_STORAGE_KEY);
    if (raw === null) return true;
    return raw === "true";
  } catch {
    return true;
  }
}

export function saveSfxPreference(enabled: boolean): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(SFX_STORAGE_KEY, String(enabled));
  } catch {
    // Ignore storage quota issues
  }
}

/**
 * Plays a gentle crystalline "ting" chime on a correct answer.
 * Pitch rises subtly with combo streak, and adds a sparkle triad on x3 / x5 / x10 milestones.
 */
export function playCorrectTing(combo = 1, enabled = true): void {
  if (!enabled) return;
  const ctx = getAudioContext();
  if (!ctx) return;

  try {
    const now = ctx.currentTime;
    const semitoneBoost = Math.min(combo - 1, 10) * 0.5;
    const baseFreq = 880 * Math.pow(2, semitoneBoost / 12); // A5 rising gently

    const playNote = (freq: number, startOffset: number, duration: number, peakGain: number) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "sine";
      osc.frequency.setValueAtTime(freq, now + startOffset);

      gain.gain.setValueAtTime(0.0001, now + startOffset);
      gain.gain.exponentialRampToValueAtTime(peakGain, now + startOffset + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + startOffset + duration);

      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + startOffset);
      osc.stop(now + startOffset + duration + 0.02);
    };

    // Main bright "ting" + delicate harmonic overtone
    playNote(baseFreq, 0, 0.28, 0.11);
    playNote(baseFreq * 1.5, 0.045, 0.26, 0.06);

    // Extra celebratory chime on combo milestones (x3, x5, x10)
    if (combo === 3 || combo === 5 || combo >= 10) {
      playNote(baseFreq * 2, 0.1, 0.34, 0.08);
    }
  } catch {
    // Ignore autoplay restriction errors silently
  }
}

/**
 * Plays a soft muted low tone on an incorrect answer.
 */
export function playWrongSoft(enabled = true): void {
  if (!enabled) return;
  const ctx = getAudioContext();
  if (!ctx) return;

  try {
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "triangle";
    osc.frequency.setValueAtTime(240, now);
    osc.frequency.exponentialRampToValueAtTime(175, now + 0.18);

    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(0.08, now + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.22);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.24);
  } catch {
    // Ignore autoplay restriction errors
  }
}
