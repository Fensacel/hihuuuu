/**
 * TJ WEAVE 3D — Web Audio API Music & SFX Engine
 * - Lobby BGM: Chill Jakarta City-Pop / Rhodes Lounge (98 BPM)
 * - Drive BGM: Upbeat Arcade Highway Cruiser (126 BPM)
 * - SFX: Engine hum, Near-Miss, Boost Surge, Airhorn, Crash, UI Click, Buy Coin, Level Clear
 */

export type BgmTrack = "lobby" | "drive" | null;

// MIDI note helper -> frequency (Hz)
function midiToFreq(midi: number): number {
  return 440 * Math.pow(2, (midi - 69) / 12);
}

// Lobby progression: Fmaj7 -> Em7 -> Dm7 -> Cmaj7 (warm city-pop garage vibe)
const LOBBY_CHORDS: number[][] = [
  [53, 57, 60, 64], // Fmaj7
  [52, 55, 59, 62], // Em7
  [50, 53, 57, 60], // Dm7
  [48, 52, 55, 59], // Cmaj7
];
const LOBBY_BASS: number[] = [41, 41, 40, 40, 38, 38, 36, 36]; // F2, E2, D2, C2
const LOBBY_MELODY: (number | null)[] = [
  72, null, 76, 74, null, 72, 69, null,
  71, null, 74, 71, null, 67, 64, null,
  69, null, 72, 74, null, 76, 72, null,
  74, null, 72, 67, null, 69, 72, null,
];

// Drive progression: Dm -> Bb -> C -> Am (energetic arcade highway synth)
const DRIVE_BASS: number[] = [
  38, 38, 50, 38, 38, 38, 50, 45, // Dm
  34, 34, 46, 34, 34, 34, 46, 41, // Bb
  36, 36, 48, 36, 36, 36, 48, 43, // C
  33, 33, 45, 33, 33, 33, 45, 40, // Am
];
const DRIVE_LEAD: (number | null)[] = [
  74, null, 77, null, 81, 79, 77, null,
  70, null, 74, null, 77, 74, 70, null,
  72, null, 76, null, 79, 76, 72, null,
  69, null, 72, 76, 79, null, 76, null,
];

export class WeaveAudioEngine {
  private ctx: AudioContext | null = null;
  public muted = false;
  public bgmMuted = false;

  private masterGain: GainNode | null = null;
  private bgmGain: GainNode | null = null;
  private sfxGain: GainNode | null = null;

  private engineOsc: OscillatorNode | null = null;
  private engineFilter: BiquadFilterNode | null = null;
  private engineGain: GainNode | null = null;

  private currentTrack: BgmTrack = null;
  private bgmTimer: number | null = null;
  private bgmStep = 0;
  private noiseBuffer: AudioBuffer | null = null;

  ensureContext(): AudioContext | null {
    if (this.muted || typeof window === "undefined") return null;
    try {
      if (!this.ctx) {
        const AudioCtx =
          window.AudioContext ||
          (window as unknown as { webkitAudioContext?: typeof AudioContext })
            .webkitAudioContext;
        if (!AudioCtx) return null;
        this.ctx = new AudioCtx();

        this.masterGain = this.ctx.createGain();
        this.masterGain.gain.value = 0.85;
        this.masterGain.connect(this.ctx.destination);

        this.bgmGain = this.ctx.createGain();
        this.bgmGain.gain.value = this.bgmMuted ? 0 : 0.42;
        this.bgmGain.connect(this.masterGain);

        this.sfxGain = this.ctx.createGain();
        this.sfxGain.gain.value = 0.9;
        this.sfxGain.connect(this.masterGain);

        // Prebuild short white-noise buffer for hi-hats / shakers
        const len = Math.floor(this.ctx.sampleRate * 0.08);
        const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
        const data = buf.getChannelData(0);
        for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
        this.noiseBuffer = buf;
      }

      if (this.ctx.state === "suspended") {
        this.ctx.resume().catch(() => {});
      }
      return this.ctx;
    } catch {
      return null;
    }
  }

  isRunning(): boolean {
    return Boolean(this.ctx && this.ctx.state === "running");
  }

  getActiveTrack(): BgmTrack {
    return this.currentTrack;
  }

  setMuted(flag: boolean) {
    this.muted = Boolean(flag);
    if (this.muted) {
      this.stopEngine();
      this._clearBgmTimer();
    } else if (this.currentTrack) {
      const target = this.currentTrack;
      this.currentTrack = null;
      this.startBgm(target);
    }
  }

  setBgmMuted(flag: boolean) {
    this.bgmMuted = Boolean(flag);
    if (this.bgmGain && this.ctx) {
      this.bgmGain.gain.setTargetAtTime(this.bgmMuted ? 0 : 0.42, this.ctx.currentTime, 0.06);
    }
  }

  // ==================== PROCEDURAL BGM SEQUENCER ====================

  startBgm(track: Exclude<BgmTrack, null>) {
    if (this.currentTrack === track && this.bgmTimer !== null) {
      // Make sure context resumes if user just interacted
      this.ensureContext();
      return;
    }
    this.currentTrack = track;
    this._clearBgmTimer();
    if (this.muted) return;

    const ctx = this.ensureContext();
    if (!ctx) return;

    this.bgmStep = 0;
    // 8th-note interval: Lobby 98 BPM (~306ms), Drive 126 BPM (~238ms)
    const stepMs = track === "lobby" ? 306 : 238;

    const tick = () => {
      if (this.muted || this.bgmMuted || !this.ctx || !this.bgmGain) return;
      if (this.ctx.state !== "running") return;
      if (this.currentTrack === "lobby") {
        this._playLobbyStep(this.bgmStep);
      } else if (this.currentTrack === "drive") {
        this._playDriveStep(this.bgmStep);
      }
      this.bgmStep = (this.bgmStep + 1) % 32;
    };

    // Trigger first beat gently
    tick();
    this.bgmTimer = window.setInterval(tick, stepMs);
  }

  stopBgm() {
    this.currentTrack = null;
    this._clearBgmTimer();
  }

  private _clearBgmTimer() {
    if (this.bgmTimer !== null) {
      window.clearInterval(this.bgmTimer);
      this.bgmTimer = null;
    }
  }

  private _playLobbyStep(step: number) {
    const ctx = this.ctx!;
    const out = this.bgmGain!;
    const now = ctx.currentTime;

    // 1. Warm Rhodes Pad Chords every 8 steps (1 bar)
    if (step % 8 === 0) {
      const chordIdx = Math.floor(step / 8) % LOBBY_CHORDS.length;
      const chord = LOBBY_CHORDS[chordIdx];
      chord.forEach((midi, idx) => {
        const osc = ctx.createOscillator();
        const filt = ctx.createBiquadFilter();
        const g = ctx.createGain();

        osc.type = idx % 2 === 0 ? "triangle" : "sine";
        osc.frequency.setValueAtTime(midiToFreq(midi), now);

        filt.type = "lowpass";
        filt.frequency.setValueAtTime(1100, now);

        g.gain.setValueAtTime(0.0001, now);
        g.gain.linearRampToValueAtTime(0.075, now + 0.08);
        g.gain.exponentialRampToValueAtTime(0.02, now + 1.9);
        g.gain.exponentialRampToValueAtTime(0.0001, now + 2.35);

        osc.connect(filt);
        filt.connect(g);
        g.connect(out);
        osc.start(now);
        osc.stop(now + 2.4);
      });
    }

    // 2. Bouncy Warm Bass on beats 0, 3, 4, 6 of each bar
    const sub = step % 8;
    if (sub === 0 || sub === 3 || sub === 4 || sub === 6) {
      const bassIdx = Math.floor(step / 4) % LOBBY_BASS.length;
      const rootMidi = LOBBY_BASS[bassIdx] + (sub === 6 ? 7 : 0);
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = "sine";
      osc.frequency.setValueAtTime(midiToFreq(rootMidi), now);

      g.gain.setValueAtTime(0.001, now);
      g.gain.linearRampToValueAtTime(0.18, now + 0.02);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.28);

      osc.connect(g);
      g.connect(out);
      osc.start(now);
      osc.stop(now + 0.3);
    }

    // 3. Soft City-Pop Bell/Pluck Melody
    const melNote = LOBBY_MELODY[step];
    if (melNote !== null) {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = "triangle";
      osc.frequency.setValueAtTime(midiToFreq(melNote), now);

      g.gain.setValueAtTime(0.001, now);
      g.gain.linearRampToValueAtTime(0.085, now + 0.015);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.32);

      osc.connect(g);
      g.connect(out);
      osc.start(now);
      osc.stop(now + 0.35);
    }

    // 4. Gentle Lo-fi Kick (beat 0 & 4) + Soft Shaker (offbeats)
    if (sub === 0 || sub === 4) {
      this._playKick(now, 0.14, out);
    }
    if (sub % 2 === 1) {
      this._playHat(now, 0.032, out);
    }
  }

  private _playDriveStep(step: number) {
    const ctx = this.ctx!;
    const out = this.bgmGain!;
    const now = ctx.currentTime;

    // 1. Driving 8th-note Synth Bass
    const bassMidi = DRIVE_BASS[step % DRIVE_BASS.length];
    const bOsc = ctx.createOscillator();
    const bFilt = ctx.createBiquadFilter();
    const bGain = ctx.createGain();
    bOsc.type = "sawtooth";
    bOsc.frequency.setValueAtTime(midiToFreq(bassMidi), now);
    bFilt.type = "lowpass";
    bFilt.frequency.setValueAtTime(680, now);
    bFilt.frequency.exponentialRampToValueAtTime(220, now + 0.18);
    bGain.gain.setValueAtTime(0.001, now);
    bGain.gain.linearRampToValueAtTime(0.11, now + 0.012);
    bGain.gain.exponentialRampToValueAtTime(0.001, now + 0.2);

    bOsc.connect(bFilt);
    bFilt.connect(bGain);
    bGain.connect(out);
    bOsc.start(now);
    bOsc.stop(now + 0.22);

    // 2. Retro Arcade Lead Melody
    const leadMidi = DRIVE_LEAD[step % DRIVE_LEAD.length];
    if (leadMidi !== null) {
      const lOsc = ctx.createOscillator();
      const lFilt = ctx.createBiquadFilter();
      const lGain = ctx.createGain();
      lOsc.type = "square";
      lOsc.frequency.setValueAtTime(midiToFreq(leadMidi), now);
      lFilt.type = "lowpass";
      lFilt.frequency.setValueAtTime(2200, now);
      lGain.gain.setValueAtTime(0.001, now);
      lGain.gain.linearRampToValueAtTime(0.055, now + 0.01);
      lGain.gain.exponentialRampToValueAtTime(0.001, now + 0.22);

      lOsc.connect(lFilt);
      lFilt.connect(lGain);
      lGain.connect(out);
      lOsc.start(now);
      lOsc.stop(now + 0.24);
    }

    // 3. Punchy Arcade Kick & Hi-Hat
    const sub = step % 8;
    if (sub === 0 || sub === 4) {
      this._playKick(now, 0.2, out);
    }
    if (sub === 2 || sub === 6) {
      this._playHat(now, 0.055, out);
    } else if (sub % 2 === 1) {
      this._playHat(now, 0.025, out);
    }
  }

  private _playKick(now: number, volume: number, dest: AudioNode) {
    const ctx = this.ctx!;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = "sine";
    osc.frequency.setValueAtTime(125, now);
    osc.frequency.exponentialRampToValueAtTime(42, now + 0.11);
    g.gain.setValueAtTime(volume, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.13);
    osc.connect(g);
    g.connect(dest);
    osc.start(now);
    osc.stop(now + 0.14);
  }

  private _playHat(now: number, volume: number, dest: AudioNode) {
    if (!this.noiseBuffer || !this.ctx) return;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const filt = this.ctx.createBiquadFilter();
    filt.type = "highpass";
    filt.frequency.value = 6500;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(volume, now);
    g.gain.exponentialRampToValueAtTime(0.0005, now + 0.045);
    src.connect(filt);
    filt.connect(g);
    g.connect(dest);
    src.start(now);
    src.stop(now + 0.05);
  }

  // ==================== ENGINE HUM ====================

  startEngine() {
    if (this.muted || this.engineOsc) return;
    const ctx = this.ensureContext();
    if (!ctx || !this.sfxGain) return;

    const osc = ctx.createOscillator();
    const filter = ctx.createBiquadFilter();
    const gain = ctx.createGain();

    osc.type = "sawtooth";
    osc.frequency.value = 56;
    filter.type = "lowpass";
    filter.frequency.value = 210;
    gain.gain.value = 0.024;

    osc.connect(filter);
    filter.connect(gain);
    gain.connect(this.sfxGain);
    osc.start();

    this.engineOsc = osc;
    this.engineFilter = filter;
    this.engineGain = gain;
  }

  updateEngine(speedRatio: number, boosting: boolean) {
    if (this.muted || !this.ctx || !this.engineOsc || !this.engineFilter) return;
    const now = this.ctx.currentTime;
    const targetFreq = 50 + speedRatio * 75 + (boosting ? 32 : 0);
    const targetCut = 180 + speedRatio * 340 + (boosting ? 260 : 0);
    this.engineOsc.frequency.setTargetAtTime(targetFreq, now, 0.07);
    this.engineFilter.frequency.setTargetAtTime(targetCut, now, 0.07);
  }

  stopEngine() {
    if (this.engineOsc) {
      try {
        this.engineOsc.stop();
        this.engineOsc.disconnect();
        this.engineFilter?.disconnect();
        this.engineGain?.disconnect();
      } catch {
        // ignore
      }
      this.engineOsc = null;
      this.engineFilter = null;
      this.engineGain = null;
    }
  }

  // ==================== LOBBY & SHOP SFX ====================

  playUiClick() {
    if (this.muted) return;
    const ctx = this.ensureContext();
    if (!ctx || !this.sfxGain) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = "triangle";
    osc.frequency.setValueAtTime(620, now);
    osc.frequency.exponentialRampToValueAtTime(920, now + 0.045);
    g.gain.setValueAtTime(0.08, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.06);
    osc.connect(g);
    g.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 0.065);
  }

  playVehicleEquip() {
    if (this.muted) return;
    const ctx = this.ensureContext();
    if (!ctx || !this.sfxGain) return;
    const now = ctx.currentTime;
    [523.25, 659.25].forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = "triangle";
      const t = now + i * 0.055;
      osc.frequency.setValueAtTime(freq, t);
      g.gain.setValueAtTime(0.09, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.12);
      osc.connect(g);
      g.connect(this.sfxGain!);
      osc.start(t);
      osc.stop(t + 0.14);
    });
  }

  playCoinPurchase() {
    if (this.muted) return;
    const ctx = this.ensureContext();
    if (!ctx || !this.sfxGain) return;
    const now = ctx.currentTime;
    // Sparkling cash-register / coin chime
    [783.99, 987.77, 1174.66, 1567.98].forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = "sine";
      const t = now + i * 0.06;
      osc.frequency.setValueAtTime(freq, t);
      g.gain.setValueAtTime(0.001, t);
      g.gain.linearRampToValueAtTime(0.14, t + 0.01);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.24);
      osc.connect(g);
      g.connect(this.sfxGain!);
      osc.start(t);
      osc.stop(t + 0.26);
    });
  }

  playError() {
    if (this.muted) return;
    const ctx = this.ensureContext();
    if (!ctx || !this.sfxGain) return;
    const now = ctx.currentTime;
    [220, 175].forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = "sawtooth";
      const t = now + i * 0.08;
      osc.frequency.setValueAtTime(freq, t);
      g.gain.setValueAtTime(0.07, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.1);
      osc.connect(g);
      g.connect(this.sfxGain!);
      osc.start(t);
      osc.stop(t + 0.11);
    });
  }

  playLevelClear() {
    if (this.muted) return;
    const ctx = this.ensureContext();
    if (!ctx || !this.sfxGain) return;
    const now = ctx.currentTime;
    [523.25, 659.25, 783.99, 1046.5].forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = "triangle";
      const t = now + i * 0.09;
      osc.frequency.setValueAtTime(freq, t);
      g.gain.setValueAtTime(0.001, t);
      g.gain.linearRampToValueAtTime(0.15, t + 0.015);
      g.gain.exponentialRampToValueAtTime(0.001, t + (i === 3 ? 0.55 : 0.22));
      osc.connect(g);
      g.connect(this.sfxGain!);
      osc.start(t);
      osc.stop(t + (i === 3 ? 0.58 : 0.24));
    });
  }

  // ==================== DRIVING SFX ====================

  playNearMiss(superClose = false) {
    if (this.muted) return;
    const ctx = this.ensureContext();
    if (!ctx || !this.sfxGain) return;

    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "triangle";
    osc.frequency.setValueAtTime(superClose ? 660 : 490, now);
    osc.frequency.exponentialRampToValueAtTime(superClose ? 1180 : 880, now + 0.16);
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.14, now + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.22);
    osc.connect(gain);
    gain.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 0.24);
  }

  playBoostSurge() {
    if (this.muted) return;
    const ctx = this.ensureContext();
    if (!ctx || !this.sfxGain) return;

    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "sawtooth";
    osc.frequency.setValueAtTime(140, now);
    osc.frequency.exponentialRampToValueAtTime(520, now + 0.35);
    gain.gain.setValueAtTime(0.09, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.38);
    osc.connect(gain);
    gain.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 0.4);
  }

  playAirhorn() {
    if (this.muted) return;
    const ctx = this.ensureContext();
    if (!ctx || !this.sfxGain) return;

    const now = ctx.currentTime;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.11, now + 0.03);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.42);
    gain.connect(this.sfxGain);

    for (const f of [349.23, 440]) {
      const osc = ctx.createOscillator();
      osc.type = "sawtooth";
      osc.frequency.value = f;
      osc.connect(gain);
      osc.start(now);
      osc.stop(now + 0.44);
    }
  }

  playCrash() {
    if (this.muted) return;
    const ctx = this.ensureContext();
    if (!ctx || !this.sfxGain) return;

    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "square";
    osc.frequency.setValueAtTime(160, now);
    osc.frequency.exponentialRampToValueAtTime(34, now + 0.28);
    gain.gain.setValueAtTime(0.16, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.32);
    osc.connect(gain);
    gain.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 0.34);
  }

  destroy() {
    this.stopEngine();
    this.stopBgm();
    if (this.ctx) {
      this.ctx.close().catch(() => {});
      this.ctx = null;
    }
  }
}
