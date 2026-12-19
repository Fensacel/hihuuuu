/**
 * Pramusapa TJ Simulator — 16-Bit Nostalgic Lo-Fi / Chiptune BGM Engine
 * Built purely with Web Audio API (zero external MP3 dependencies, zero copyright issues,
 * instant mobile & desktop playback unlocked on user gesture).
 *
 * Features two dynamic tracks:
 * - "cozy": 96 BPM nostalgic Jakarta afternoon city-pop / indie pixel-art OST (Cmaj7 - Am9 - Fmaj7 - G6)
 * - "emergency": 122 BPM urgent chiptune rush theme for Level 3 Mode Darurat (Am - F - Dm - E7)
 */

export type BgmTrackMode = "cozy" | "emergency";

function midiToFreq(midi: number): number {
  return 440 * Math.pow(2, (midi - 69) / 12);
}

// 8-bar cozy nostalgic melody (16th-note steps = 64 steps, null = rest)
// Key: C Major (warm pentatonic + Maj7 intervals like Indonesian indie pixel-art OSTs)
const COZY_MELODY: Array<number | null> = [
  // Bar 1 (Cmaj7): E5, G5, B5, A5, G5...
  76, null, 79, null, 83, null, 81, 79,
  // Bar 2 (Cmaj7): E5, D5, C5, E5...
  76, null, 74, null, 72, null, 76, null,
  // Bar 3 (Am9): C5, E5, G5, B5, A5...
  72, null, 76, null, 79, null, 83, 81,
  // Bar 4 (Am9): G5, E5, D5...
  79, null, 76, null, 74, null, null, null,
  // Bar 5 (Fmaj7): A5, G5, F5, E5, C5, E5...
  81, null, 79, null, 77, null, 76, 72,
  // Bar 6 (Fmaj7): D5, E5, G5, A5...
  74, null, 76, null, 79, null, 81, null,
  // Bar 7 (G6): B5, A5, G5, E5, D5...
  83, null, 81, null, 79, null, 76, 74,
  // Bar 8 (G6 -> resolve): E5, D5, C5...
  76, null, 74, null, 72, null, null, null,
];

// Cozy warm chord pads (triggered every 16 steps = 1 chord per 2 bars)
const COZY_CHORDS: number[][] = [
  [60, 64, 67, 71], // Cmaj7
  [57, 60, 64, 67], // Am7
  [53, 57, 60, 64], // Fmaj7
  [55, 59, 62, 64], // G6
];

// Cozy bouncy city-pop bassline (8th-note steps, 16 steps per 2 bars)
const COZY_BASS: Array<number | null> = [
  48, null, null, 48, 55, null, 52, null, // C
  48, null, 52, null, 55, null, 52, null,
  45, null, null, 45, 52, null, 48, null, // Am
  45, null, 48, null, 52, null, 48, null,
  41, null, null, 41, 48, null, 45, null, // F
  41, null, 45, null, 48, null, 45, null,
  43, null, null, 43, 50, null, 47, null, // G
  43, null, 47, null, 50, null, 47, null,
];

// Level 3 Mode Darurat melody (32 eighth-note steps, urgent minor chiptune)
const EMERGENCY_MELODY: Array<number | null> = [
  69, 72, 76, null, 79, 76, 72, null, // Am
  69, 72, 76, 79, 81, null, 79, null,
  65, 69, 72, null, 76, 72, 69, null, // F
  62, 65, 69, 72, 76, 74, 71, null, // Dm -> E7
];

const EMERGENCY_CHORDS: number[][] = [
  [57, 60, 64], // Am
  [57, 60, 64], // Am
  [53, 57, 60], // F
  [52, 56, 59], // E
];

const EMERGENCY_BASS: Array<number | null> = [
  45, 45, 52, 45, 45, 52, 48, 45,
  45, 45, 52, 45, 48, 52, 55, 52,
  41, 41, 48, 41, 41, 48, 45, 41,
  40, 40, 47, 40, 44, 47, 50, 47,
];

class PramusapaBgmEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  private timerId: ReturnType<typeof setInterval> | null = null;
  private step = 0;
  private playing = false;
  private mode: BgmTrackMode = "cozy";
  private muted = false;
  private ducked = false;

  private ensureContext(): AudioContext | null {
    if (typeof window === "undefined") return null;
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext })
          .webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();
      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = this.getTargetVolume();
      this.masterGain.connect(this.ctx.destination);

      // Pre-generate tiny white noise buffer for gentle lo-fi shaker / hi-hat
      const sampleRate = this.ctx.sampleRate;
      const len = Math.floor(sampleRate * 0.08);
      const buf = this.ctx.createBuffer(1, len, sampleRate);
      const data = buf.getChannelData(0);
      for (let i = 0; i < len; i++) {
        data[i] = Math.random() * 2 - 1;
      }
      this.noiseBuffer = buf;
    }
    if (this.ctx.state === "suspended") {
      void this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  private getTargetVolume(): number {
    if (this.muted) return 0;
    return this.ducked ? 0.14 : 0.32;
  }

  private updateGainSmooth(): void {
    if (!this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;
    this.masterGain.gain.cancelScheduledValues(now);
    this.masterGain.gain.setTargetAtTime(this.getTargetVolume(), now, 0.08);
  }

  public start(mode: BgmTrackMode = "cozy"): void {
    const ctx = this.ensureContext();
    if (!ctx) return;

    const modeChanged = this.mode !== mode;
    this.mode = mode;

    if (this.playing && !modeChanged) {
      this.updateGainSmooth();
      return;
    }

    this.stopTimerOnly();
    this.playing = true;
    this.step = 0;
    this.updateGainSmooth();

    const stepMs = this.mode === "cozy" ? 312 : 245; // ~96 BPM cozy / ~122 BPM emergency (8th-note steps)
    this.tick();
    this.timerId = setInterval(() => this.tick(), stepMs);
  }

  public setMode(mode: BgmTrackMode): void {
    if (this.mode === mode) return;
    if (this.playing) {
      this.start(mode);
    } else {
      this.mode = mode;
    }
  }

  public setMuted(muted: boolean): void {
    this.muted = muted;
    this.updateGainSmooth();
  }

  public setDucked(ducked: boolean): void {
    this.ducked = ducked;
    this.updateGainSmooth();
  }

  public stop(): void {
    this.playing = false;
    this.stopTimerOnly();
  }

  public dispose(): void {
    this.stop();
    if (this.ctx) {
      void this.ctx.close().catch(() => {});
      this.ctx = null;
      this.masterGain = null;
      this.noiseBuffer = null;
    }
  }

  private stopTimerOnly(): void {
    if (this.timerId !== null) {
      clearInterval(this.timerId);
      this.timerId = null;
    }
  }

  private playLeadNote(
    ctx: AudioContext,
    midi: number,
    durationSec: number,
    isEmergency: boolean
  ): void {
    if (!this.masterGain) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const filter = ctx.createBiquadFilter();
    const gain = ctx.createGain();

    osc.type = isEmergency ? "square" : "triangle";
    osc.frequency.setValueAtTime(midiToFreq(midi), now);

    // Warm low-pass filter so chiptune feels nostalgic and never harsh
    filter.type = "lowpass";
    filter.frequency.setValueAtTime(isEmergency ? 1850 : 2100, now);
    filter.frequency.exponentialRampToValueAtTime(750, now + durationSec);

    const peak = isEmergency ? 0.14 : 0.24;
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(peak, now + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.001, now + durationSec);

    osc.connect(filter);
    filter.connect(gain);
    gain.connect(this.masterGain);

    osc.start(now);
    osc.stop(now + durationSec + 0.02);
  }

  private playChordPad(
    ctx: AudioContext,
    notes: number[],
    durationSec: number
  ): void {
    if (!this.masterGain) return;
    const now = ctx.currentTime;

    for (const midi of notes) {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "sine";
      osc.frequency.setValueAtTime(midiToFreq(midi), now);

      gain.gain.setValueAtTime(0.001, now);
      gain.gain.linearRampToValueAtTime(0.055, now + 0.14);
      gain.gain.exponentialRampToValueAtTime(0.001, now + durationSec);

      osc.connect(gain);
      gain.connect(this.masterGain);
      osc.start(now);
      osc.stop(now + durationSec + 0.04);
    }
  }

  private playBassNote(
    ctx: AudioContext,
    midi: number,
    durationSec: number
  ): void {
    if (!this.masterGain) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();

    osc.type = "triangle";
    osc.frequency.setValueAtTime(midiToFreq(midi), now);

    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.19, now + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.001, now + durationSec);

    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + durationSec + 0.02);
  }

  private playSoftKick(ctx: AudioContext): void {
    if (!this.masterGain) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "sine";
    osc.frequency.setValueAtTime(115, now);
    osc.frequency.exponentialRampToValueAtTime(42, now + 0.11);

    gain.gain.setValueAtTime(0.22, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.13);

    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.14);
  }

  private playSoftHat(ctx: AudioContext, accent: boolean): void {
    if (!this.masterGain || !this.noiseBuffer) return;
    const now = ctx.currentTime;
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;

    const filter = ctx.createBiquadFilter();
    filter.type = "highpass";
    filter.frequency.setValueAtTime(5200, now);

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(accent ? 0.045 : 0.024, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.055);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.masterGain);
    src.start(now);
    src.stop(now + 0.06);
  }

  private tick(): void {
    if (!this.playing || this.muted) {
      this.step++;
      return;
    }
    const ctx = this.ctx;
    if (!ctx || ctx.state !== "running") return;

    const isEmergency = this.mode === "emergency";
    const melodyArr = isEmergency ? EMERGENCY_MELODY : COZY_MELODY;
    const bassArr = isEmergency ? EMERGENCY_BASS : COZY_BASS;
    const chords = isEmergency ? EMERGENCY_CHORDS : COZY_CHORDS;

    const s = this.step % melodyArr.length;
    const leadNote = melodyArr[s];
    const bassNote = bassArr[s % bassArr.length];

    if (leadNote !== null) {
      this.playLeadNote(ctx, leadNote, isEmergency ? 0.2 : 0.42, isEmergency);
    }

    if (bassNote !== null) {
      this.playBassNote(ctx, bassNote, isEmergency ? 0.18 : 0.34);
    }

    // Trigger warm chord pad at bar boundaries
    const chordInterval = isEmergency ? 8 : 16;
    if (s % chordInterval === 0) {
      const chordIdx = Math.floor(s / chordInterval) % chords.length;
      this.playChordPad(
        ctx,
        chords[chordIdx],
        isEmergency ? 1.85 : 4.6
      );
    }

    // Soft lo-fi beat groove
    if (s % 4 === 0) {
      this.playSoftKick(ctx);
    } else if (s % 4 === 2) {
      this.playSoftHat(ctx, true);
    } else if (s % 2 === 1) {
      this.playSoftHat(ctx, false);
    }

    this.step++;
  }
}

export const pramusapaBgm = new PramusapaBgmEngine();
