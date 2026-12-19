/**
 * Zero-Dependency Web Audio API Retro Synthesizer for TJ PULSE: NIGHT DRIVER
 * Generates: dynamic speed-linked bus engine hum, dual-tone TJ airhorn,
 * pneumatic air brake hiss, TransJakarta halte chime, detour alert & impact thud!
 */

export class AudioSynth {
  constructor() {
    this.ctx = null;
    this.muted = false;
    this.engineOsc = null;
    this.engineGain = null;
    this.engineFilter = null;
    this.brakeNoise = null;
    this.brakeGain = null;
    this.isBrakeSounding = false;
  }

  ensureContext() {
    if (this.muted) return null;
    try {
      if (!this.ctx) {
        const AudioCtx = window.AudioContext || window.webkitAudioContext;
        if (!AudioCtx) return null;
        this.ctx = new AudioCtx();
      }
      if (this.ctx.state === "suspended") {
        this.ctx.resume().catch(() => {});
      }
      return this.ctx;
    } catch {
      return null;
    }
  }

  setMuted(flag) {
    this.muted = Boolean(flag);
    if (this.muted) {
      this.stopEngine();
      this.setBraking(false);
    }
  }

  startEngine() {
    if (this.muted || this.engineOsc) return;
    const ctx = this.ensureContext();
    if (!ctx) return;

    const osc = ctx.createOscillator();
    const filter = ctx.createBiquadFilter();
    const gain = ctx.createGain();

    osc.type = "sawtooth";
    osc.frequency.value = 54;
    filter.type = "lowpass";
    filter.frequency.value = 180;
    gain.gain.value = 0.032;

    osc.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);
    osc.start();

    this.engineOsc = osc;
    this.engineFilter = filter;
    this.engineGain = gain;
  }

  updateEngine(speedKmh) {
    if (this.muted || !this.ctx || !this.engineOsc || !this.engineFilter) return;
    const now = this.ctx.currentTime;
    const freq = 46 + Math.min(95, speedKmh) * 0.72;
    const cut = 150 + Math.min(95, speedKmh) * 3.1;
    this.engineOsc.frequency.setTargetAtTime(freq, now, 0.08);
    this.engineFilter.frequency.setTargetAtTime(cut, now, 0.08);
  }

  stopEngine() {
    if (this.engineOsc) {
      try {
        this.engineOsc.stop();
        this.engineOsc.disconnect();
      } catch {
        // ignore
      }
      this.engineOsc = null;
      this.engineFilter = null;
      this.engineGain = null;
    }
  }

  /**
   * Dual-tone TransJakarta Bus Airhorn (warm brassy F4 + A4 + octave harmonic)
   */
  playAirhorn() {
    if (this.muted) return;
    const ctx = this.ensureContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    const master = ctx.createGain();
    const filter = ctx.createBiquadFilter();
    filter.type = "lowpass";
    filter.frequency.value = 1250;

    master.gain.setValueAtTime(0.001, now);
    master.gain.linearRampToValueAtTime(0.16, now + 0.03);
    master.gain.setValueAtTime(0.15, now + 0.36);
    master.gain.exponentialRampToValueAtTime(0.001, now + 0.56);

    filter.connect(master);
    master.connect(ctx.destination);

    // Classic Indonesian bus dual-tone chord
    for (const freq of [349.23, 440.0, 698.46]) {
      const osc = ctx.createOscillator();
      osc.type = "sawtooth";
      osc.frequency.setValueAtTime(freq * 0.98, now);
      osc.frequency.linearRampToValueAtTime(freq, now + 0.04);
      osc.connect(filter);
      osc.start(now);
      osc.stop(now + 0.58);
    }
  }

  /**
   * Pneumatic Air Brake Hiss when holding brake pedal
   */
  setBraking(active) {
    if (this.muted || !active) {
      if (this.brakeNoise) {
        try {
          this.brakeNoise.stop();
          this.brakeNoise.disconnect();
        } catch {
          // ignore
        }
        this.brakeNoise = null;
        this.brakeGain = null;
      }
      this.isBrakeSounding = false;
      return;
    }

    if (this.isBrakeSounding) return;
    const ctx = this.ensureContext();
    if (!ctx) return;

    const bufferSize = ctx.sampleRate * 0.6;
    const noiseBuf = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
    const data = noiseBuf.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) {
      data[i] = Math.random() * 2 - 1;
    }

    const src = ctx.createBufferSource();
    src.buffer = noiseBuf;
    src.loop = true;

    const bp = ctx.createBiquadFilter();
    bp.type = "bandpass";
    bp.frequency.value = 2600;
    bp.Q.value = 1.6;

    const gain = ctx.createGain();
    gain.gain.value = 0.045;

    src.connect(bp);
    bp.connect(gain);
    gain.connect(ctx.destination);
    src.start();

    this.brakeNoise = src;
    this.brakeGain = gain;
    this.isBrakeSounding = true;
  }

  /**
   * Iconic TransJakarta Halte Boarding Chime (C5 -> E5 -> G5 -> C6)
   */
  playHalteChime() {
    if (this.muted) return;
    const ctx = this.ensureContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((freq, idx) => {
      const t = now + idx * 0.085;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "triangle";
      osc.frequency.setValueAtTime(freq, t);
      gain.gain.setValueAtTime(0.001, t);
      gain.gain.linearRampToValueAtTime(0.14, t + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.28);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(t);
      osc.stop(t + 0.3);
    });
  }

  /**
   * Retro impact thud when colliding with an obstacle
   */
  playCrashThud() {
    if (this.muted) return;
    const ctx = this.ensureContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "square";
    osc.frequency.setValueAtTime(145, now);
    osc.frequency.exponentialRampToValueAtTime(34, now + 0.26);
    gain.gain.setValueAtTime(0.18, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.3);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.32);
  }

  /**
   * Alert ping when Detour Gate approaches or intruder is chased away
   */
  playAlertPing(isBonus = false) {
    if (this.muted) return;
    const ctx = this.ensureContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = isBonus ? "triangle" : "square";
    osc.frequency.setValueAtTime(isBonus ? 784 : 880, now);
    osc.frequency.setValueAtTime(isBonus ? 1046.5 : 660, now + 0.09);
    gain.gain.setValueAtTime(0.1, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.24);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.25);
  }
}
