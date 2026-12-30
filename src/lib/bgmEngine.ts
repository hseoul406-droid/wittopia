/**
 * Independent Background Music (BGM) Engine for Wittopia.
 * Completely decoupled from SFX (`soundEffects.ts`) so BGM volume/playback
 * never interferes with Combo Streak chimes.
 *
 * Supports 2 modes:
 * 1) "ambient" — Soft procedural warm-mint ambient pad synthesized via Web Audio API
 *    (zero external MP3 links, guaranteed zero 404 errors).
 * 2) "custom"  — Local uploaded audio file (Object URL) or pasted direct audio URL.
 */

export type BgmMode = "ambient" | "custom";

export interface BgmPreferences {
  mode: BgmMode;
  volume: number; // 0..1
  customUrl: string;
  customFileName: string;
}

const BGM_PREFS_KEY = "wittopia_bgm_prefs_v1";

export const DEFAULT_BGM_PREFS: BgmPreferences = {
  mode: "ambient",
  volume: 0.35,
  customUrl: "",
  customFileName: "",
};

export function loadBgmPreferences(): BgmPreferences {
  if (typeof window === "undefined") return DEFAULT_BGM_PREFS;
  try {
    const raw = window.localStorage.getItem(BGM_PREFS_KEY);
    if (!raw) return DEFAULT_BGM_PREFS;
    const parsed = JSON.parse(raw) as Partial<BgmPreferences>;
    return {
      mode: parsed.mode === "custom" ? "custom" : "ambient",
      volume:
        typeof parsed.volume === "number" && Number.isFinite(parsed.volume)
          ? Math.max(0, Math.min(1, parsed.volume))
          : DEFAULT_BGM_PREFS.volume,
      customUrl: typeof parsed.customUrl === "string" ? parsed.customUrl : "",
      customFileName:
        typeof parsed.customFileName === "string" ? parsed.customFileName : "",
    };
  } catch {
    return DEFAULT_BGM_PREFS;
  }
}

export function saveBgmPreferences(prefs: BgmPreferences): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(BGM_PREFS_KEY, JSON.stringify(prefs));
  } catch {
    // Ignore storage quota errors
  }
}

// Gentle warm study chord progression (Hz): Cmaj9 -> Am9 -> Fmaj9 -> G6sus4
const AMBIENT_CHORDS: number[][] = [
  [130.81, 196.0, 246.94, 293.66, 329.63], // C3 G3 B3 D4 E4
  [110.0, 164.81, 220.0, 246.94, 261.63],  // A2 E3 A3 B3 C4
  [87.31, 174.61, 220.0, 261.63, 329.63],  // F2 F3 A3 C4 E4
  [98.0, 196.0, 246.94, 293.66, 329.63],   // G2 G3 B3 D4 E4
];

class WittopiaBgmEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private chordTimer: number | null = null;
  private chordIdx = 0;
  private activeOscs: OscillatorNode[] = [];

  private audioEl: HTMLAudioElement | null = null;
  private objectUrl: string | null = null;

  private isPlaying = false;
  private mode: BgmMode = "ambient";
  private volume = 0.35;
  private customSource = "";

  private ensureContext(): AudioContext | null {
    if (typeof window === "undefined") return null;
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext })
        .webkitAudioContext;
    if (!AudioCtx) return null;
    if (!this.ctx) {
      this.ctx = new AudioCtx();
      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = 0.0001;
      this.masterGain.connect(this.ctx.destination);
    }
    if (this.ctx.state === "suspended") {
      void this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  private scheduleAmbientChord(): void {
    const ctx = this.ctx;
    const master = this.masterGain;
    if (!ctx || !master || !this.isPlaying || this.mode !== "ambient") return;

    const chord = AMBIENT_CHORDS[this.chordIdx % AMBIENT_CHORDS.length];
    this.chordIdx += 1;

    const now = ctx.currentTime;
    const chordDuration = 7.4;

    const filter = ctx.createBiquadFilter();
    filter.type = "lowpass";
    filter.frequency.setValueAtTime(520, now);
    filter.frequency.linearRampToValueAtTime(680, now + 3.2);
    filter.frequency.linearRampToValueAtTime(480, now + chordDuration);
    filter.Q.value = 0.7;
    filter.connect(master);

    const chordGain = ctx.createGain();
    chordGain.gain.setValueAtTime(0.0001, now);
    chordGain.gain.linearRampToValueAtTime(0.14, now + 2.2);
    chordGain.gain.setValueAtTime(0.14, now + chordDuration - 2.4);
    chordGain.gain.exponentialRampToValueAtTime(0.0001, now + chordDuration);
    chordGain.connect(filter);

    chord.forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      osc.type = idx === 0 ? "triangle" : "sine";
      // Micro-detune for warm organic pad feel
      const detune = (idx % 2 === 0 ? 1 : -1) * (2.5 + idx * 0.7);
      osc.frequency.setValueAtTime(freq, now);
      osc.detune.setValueAtTime(detune, now);

      const voiceGain = ctx.createGain();
      voiceGain.gain.value = idx === 0 ? 0.34 : 0.22;

      osc.connect(voiceGain);
      voiceGain.connect(chordGain);

      osc.start(now);
      osc.stop(now + chordDuration + 0.15);
      this.activeOscs.push(osc);
      osc.onended = () => {
        this.activeOscs = this.activeOscs.filter((item) => item !== osc);
      };
    });
  }

  private stopAmbient(): void {
    if (this.chordTimer !== null) {
      window.clearInterval(this.chordTimer);
      this.chordTimer = null;
    }
    if (this.ctx && this.masterGain) {
      try {
        const now = this.ctx.currentTime;
        this.masterGain.gain.cancelScheduledValues(now);
        this.masterGain.gain.setTargetAtTime(0.0001, now, 0.08);
      } catch {
        // Ignore
      }
    }
    for (const osc of this.activeOscs) {
      try {
        osc.stop(this.ctx ? this.ctx.currentTime + 0.25 : 0);
      } catch {
        // Ignore already stopped oscillators
      }
    }
    this.activeOscs = [];
  }

  private stopCustom(): void {
    if (this.audioEl) {
      this.audioEl.pause();
    }
  }

  setVolume(vol: number): void {
    this.volume = Math.max(0, Math.min(1, vol));
    if (this.ctx && this.masterGain && this.isPlaying && this.mode === "ambient") {
      this.masterGain.gain.setTargetAtTime(
        Math.max(0.0001, this.volume * 0.9),
        this.ctx.currentTime,
        0.08
      );
    }
    if (this.audioEl) {
      this.audioEl.volume = this.volume;
    }
  }

  setCustomFile(file: File): string {
    if (this.objectUrl) {
      URL.revokeObjectURL(this.objectUrl);
    }
    const url = URL.createObjectURL(file);
    this.objectUrl = url;
    this.customSource = url;
    return url;
  }

  setCustomUrl(url: string): void {
    this.customSource = url.trim();
  }

  hasPlayableCustomSource(fallbackUrl?: string): boolean {
    return Boolean((this.customSource || fallbackUrl || "").trim());
  }

  async play(
    mode: BgmMode,
    volume: number,
    customUrlFallback?: string
  ): Promise<{ ok: boolean; error?: string }> {
    this.stopAmbient();
    this.stopCustom();

    this.mode = mode;
    this.volume = Math.max(0, Math.min(1, volume));
    this.isPlaying = true;

    if (mode === "ambient") {
      const ctx = this.ensureContext();
      if (!ctx || !this.masterGain) {
        this.isPlaying = false;
        return { ok: false, error: "Trình duyệt không hỗ trợ Web Audio" };
      }
      const now = ctx.currentTime;
      this.masterGain.gain.cancelScheduledValues(now);
      this.masterGain.gain.setValueAtTime(0.0001, now);
      this.masterGain.gain.linearRampToValueAtTime(
        Math.max(0.01, this.volume * 0.9),
        now + 0.6
      );
      this.scheduleAmbientChord();
      this.chordTimer = window.setInterval(() => {
        this.scheduleAmbientChord();
      }, 6200);
      return { ok: true };
    }

    // Custom audio track (local blob or direct URL)
    const src = (this.customSource || customUrlFallback || "").trim();
    if (!src) {
      this.isPlaying = false;
      return { ok: false, error: "Chọn file hoặc dán link audio trước" };
    }

    if (!this.audioEl) {
      this.audioEl = new Audio();
      this.audioEl.loop = true;
    }

    if (this.audioEl.src !== src) {
      this.audioEl.src = src;
    }
    this.audioEl.volume = this.volume;

    try {
      await this.audioEl.play();
      return { ok: true };
    } catch {
      this.isPlaying = false;
      return { ok: false, error: "Không phát được link/file nhạc này" };
    }
  }

  pause(): void {
    this.isPlaying = false;
    this.stopAmbient();
    this.stopCustom();
  }
}

export const bgmEngine = new WittopiaBgmEngine();
