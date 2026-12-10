import { MissionAudio } from './MissionAudio.ts';

const SCORES: Record<string, number[]> = {
  gate: [64, 69, 72, 69, 62, 67, 71, 67],
  plaza: [72, 76, 79, 76, 69, 72, 76, 72],
  bench: [57, 60, 64, 69, 60, 64, 67, 72],
  oracle: [50, 57, 62, 65, 52, 59, 64, 67],
  kairocut: [65, 69, 72, 76, 64, 67, 71, 74],
  m4stclaw: [60, 65, 69, 72, 57, 62, 67, 69],
  router: [64, 67, 71, 74, 62, 66, 69, 73],
  city: [62, 65, 69, 74, 60, 64, 67, 72],
};

const PHONK_BASS = [36, 36, 39, 43, 36, 36, 41, 39];
const CYBER_ARP = [57, 60, 64, 69, 55, 59, 62, 67, 53, 57, 60, 65, 52, 55, 59, 64];

const CUES: Record<string, number[]> = {
  step: [37],
  jump: [50, 57],
  door: [45, 52],
  relay: [72, 79],
  done: [72, 76, 79],
  gift: [64, 69, 76, 83],
  crash: [32, 28],
};

export type RadioStation = 'atelier' | 'phonk' | 'cyber' | 'off';

export class SpatialAudio {
  readonly mission = new MissionAudio();
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private occlusionFilter: BiquadFilterNode | null = null;
  private engineOsc: OscillatorNode | null = null;
  private engineGain: GainNode | null = null;
  private driftGain: GainNode | null = null;
  private noiseBuf: AudioBuffer | null = null;
  private timer: number | null = null;

  private muted = false;
  private zone = 'gate';
  private indoors = false;
  private radio: RadioStation = 'atelier';
  private beat = 0;
  private nextNoteTime = 0;
  private lastFootTime = -1;
  private lastCrashTime = -1;

  constructor(initialMuted = false) {
    this.muted = initialMuted;
    this.mission.setMuted(initialMuted);
  }

  async unlock(): Promise<void> {
    this.mission.resume();
    try {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return;
      if (!this.ctx) {
        this.ctx = new AudioCtx();
        this.master = this.ctx.createGain();
        this.master.gain.value = this.muted ? 0 : 0.42;

        this.occlusionFilter = this.ctx.createBiquadFilter();
        this.occlusionFilter.type = 'lowpass';
        this.occlusionFilter.frequency.value = this.indoors ? 1100 : 18000;

        this.occlusionFilter.connect(this.master);
        this.master.connect(this.ctx.destination);

        // Continuous vehicle synth oscillator (silent until driving)
        this.engineOsc = this.ctx.createOscillator();
        this.engineOsc.type = 'sawtooth';
        this.engineOsc.frequency.value = 55;
        this.engineGain = this.ctx.createGain();
        this.engineGain.gain.value = 0;
        const engFilter = this.ctx.createBiquadFilter();
        engFilter.type = 'lowpass';
        engFilter.frequency.value = 340;
        this.engineOsc.connect(engFilter).connect(this.engineGain).connect(this.master);
        this.engineOsc.start();

        // Reusable white noise buffer for crashes, tire drift, & drum snares/hats
        const bufLen = Math.floor(this.ctx.sampleRate * 0.8);
        this.noiseBuf = this.ctx.createBuffer(1, bufLen, this.ctx.sampleRate);
        const data = this.noiseBuf.getChannelData(0);
        for (let i = 0; i < bufLen; i++) data[i] = Math.random() * 2 - 1;

        const driftSrc = this.ctx.createBufferSource();
        driftSrc.buffer = this.noiseBuf;
        driftSrc.loop = true;
        const driftBp = this.ctx.createBiquadFilter();
        driftBp.type = 'bandpass';
        driftBp.frequency.value = 1350;
        driftBp.Q.value = 4.5;
        this.driftGain = this.ctx.createGain();
        this.driftGain.gain.value = 0;
        driftSrc.connect(driftBp).connect(this.driftGain).connect(this.master);
        driftSrc.start();
      }
      if (this.ctx.state !== 'running') {
        await this.ctx.resume();
      }
      if (this.timer === null) {
        this.timer = window.setInterval(() => this.tickMusic(), 90);
      }
    } catch {
      // Ignore autoplay lock errors cleanly
    }
  }

  setMuted(muted: boolean): void {
    this.muted = muted;
    this.mission.setMuted(muted);
    if (this.ctx && this.master) {
      this.master.gain.setTargetAtTime(muted ? 0 : 0.42, this.ctx.currentTime, 0.04);
    }
  }

  isMuted(): boolean {
    return this.muted;
  }

  setRadio(station: RadioStation): void {
    this.radio = station;
    this.mission.setRadioOff(station === 'off');
    this.mission.setStationScore(station === 'phonk' ? 'sky-radio' : null);
    this.beat = 0;
  }

  getRadio(): RadioStation {
    return this.radio;
  }

  setZone(zone: string, indoors: boolean): void {
    if (Object.hasOwn(SCORES, zone) && this.zone !== zone) {
      this.zone = zone;
      this.beat = 0;
    }
    this.indoors = indoors;
    if (this.ctx && this.occlusionFilter) {
      this.occlusionFilter.frequency.setTargetAtTime(indoors ? 1150 : 18000, this.ctx.currentTime, 0.14);
    }
  }

  cycleRadio(): RadioStation {
    const order: RadioStation[] = ['atelier', 'phonk', 'cyber', 'off'];
    this.setRadio(order[(order.indexOf(this.radio) + 1) % order.length]);
    this.beat = 0;
    return this.radio;
  }

  setVehicleRpm(active: boolean, speedAbs: number, driftAmount = 0): void {
    if (!this.ctx || !this.engineOsc || !this.engineGain) return;
    if (!active || this.muted) {
      this.engineGain.gain.setTargetAtTime(0, this.ctx.currentTime, 0.08);
      this.driftGain?.gain.setTargetAtTime(0, this.ctx.currentTime, 0.05);
      return;
    }
    const freq = 52 + Math.min(200, speedAbs * 5.6);
    this.engineOsc.frequency.setTargetAtTime(freq, this.ctx.currentTime, 0.05);
    this.engineGain.gain.setTargetAtTime(0.068, this.ctx.currentTime, 0.06);
    const screech = speedAbs > 9 ? Math.min(0.055, driftAmount * 0.055) : 0;
    this.driftGain?.gain.setTargetAtTime(screech, this.ctx.currentTime, 0.04);
  }

  playCrash(intensity = 0.8): void {
    if (this.muted || !this.ctx || !this.master || this.ctx.state !== 'running' || document.hidden) return;
    const t = this.ctx.currentTime;
    if (t - this.lastCrashTime < 0.14) return;
    this.lastCrashTime = t;
    const lvl = Math.max(0.25, Math.min(1.4, intensity));

    // 1. Sub-bass thud sweep (110Hz -> 32Hz)
    const sub = this.ctx.createOscillator();
    const subGain = this.ctx.createGain();
    sub.type = 'triangle';
    sub.frequency.setValueAtTime(115, t);
    sub.frequency.exponentialRampToValueAtTime(30, t + 0.24);
    subGain.gain.setValueAtTime(0.32 * lvl, t);
    subGain.gain.exponentialRampToValueAtTime(0.001, t + 0.26);
    sub.connect(subGain).connect(this.master);
    sub.start(t);
    sub.stop(t + 0.28);

    // 2. Bandpass-filtered metal crunch noise burst
    if (this.noiseBuf) {
      const src = this.ctx.createBufferSource();
      src.buffer = this.noiseBuf;
      const bp = this.ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(920, t);
      bp.frequency.exponentialRampToValueAtTime(280, t + 0.28);
      bp.Q.value = 1.4;
      const ng = this.ctx.createGain();
      ng.gain.setValueAtTime(0.28 * lvl, t);
      ng.gain.exponentialRampToValueAtTime(0.001, t + 0.3);
      src.connect(bp).connect(ng).connect(this.master);
      src.start(t);
      src.stop(t + 0.32);
    }

    // 3. Metallic scrape overtone
    this.tone(39, t, 0.18, 0.11 * lvl, 'sawtooth', false);
    this.tone(44, t + 0.02, 0.14, 0.08 * lvl, 'square', false);
  }

  playHorn(): void {
    if (this.muted || !this.ctx || !this.master || this.ctx.state !== 'running') return;
    const t = this.ctx.currentTime;
    for (const freq of [330, 415]) {
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.value = freq;
      g.gain.setValueAtTime(0.001, t);
      g.gain.linearRampToValueAtTime(0.085, t + 0.02);
      g.gain.setValueAtTime(0.085, t + 0.14);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.22);
      osc.connect(g).connect(this.master);
      osc.start(t);
      osc.stop(t + 0.24);
    }
  }

  playBoost(): void {
    if (this.muted || !this.ctx || !this.master || this.ctx.state !== 'running') return;
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(95, t);
    osc.frequency.exponentialRampToValueAtTime(360, t + 0.28);
    g.gain.setValueAtTime(0.09, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.3);
    osc.connect(g).connect(this.master);
    osc.start(t);
    osc.stop(t + 0.32);
  }

  private playDrum(kind: 'kick' | 'snare' | 'hat', when: number, gain = 0.14): void {
    if (!this.ctx || !this.occlusionFilter) return;
    if (kind === 'kick') {
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(125, when);
      osc.frequency.exponentialRampToValueAtTime(38, when + 0.13);
      g.gain.setValueAtTime(gain, when);
      g.gain.exponentialRampToValueAtTime(0.001, when + 0.16);
      osc.connect(g).connect(this.occlusionFilter);
      osc.start(when);
      osc.stop(when + 0.17);
    } else if (this.noiseBuf) {
      const src = this.ctx.createBufferSource();
      src.buffer = this.noiseBuf;
      const filt = this.ctx.createBiquadFilter();
      filt.type = 'highpass';
      filt.frequency.value = kind === 'hat' ? 6800 : 1800;
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(gain * (kind === 'hat' ? 0.35 : 0.65), when);
      g.gain.exponentialRampToValueAtTime(0.001, when + (kind === 'hat' ? 0.045 : 0.11));
      src.connect(filt).connect(g).connect(this.occlusionFilter);
      src.start(when);
      src.stop(when + 0.13);
    }
  }

  cue(name: keyof typeof CUES): void {
    if (this.muted || !this.ctx || !this.master || this.ctx.state !== 'running' || document.hidden) return;
    const notes = CUES[name];
    if (!notes) return;
    const t = this.ctx.currentTime;
    if (name === 'step' && t - this.lastFootTime < 0.27) return;
    if (name === 'step') this.lastFootTime = t;

    notes.forEach((n, i) => {
      this.tone(
        n,
        t + 0.008 + i * 0.08,
        name === 'step' ? 0.09 : name === 'gift' ? 0.42 : 0.3,
        name === 'step' ? 0.045 : 0.11,
        name === 'crash' ? 'sawtooth' : 'sine',
        false,
      );
    });
  }

  playMemeSfx(kind: 'huss' | '150' | '429' | 'chai' | 'gong'): void {
    if (this.muted || !this.ctx || !this.master) return;
    const t = this.ctx.currentTime;
    if (kind === 'huss') {
      [48, 55, 48, 60].forEach((n, i) => this.tone(n, t + i * 0.09, 0.1, 0.15, 'sawtooth', false));
    } else if (kind === '150') {
      [64, 67, 72, 79].forEach((n, i) => this.tone(n, t + i * 0.06, 0.14, 0.12, 'triangle', false));
    } else if (kind === '429') {
      [42, 40, 42, 40].forEach((n, i) => this.tone(n, t + i * 0.11, 0.12, 0.14, 'square', false));
    } else if (kind === 'chai') {
      [76, 81, 88].forEach((n, i) => this.tone(n, t + i * 0.08, 0.22, 0.1, 'sine', false));
    } else {
      this.tone(34, t, 0.9, 0.2, 'triangle', false);
      this.tone(46, t, 0.7, 0.12, 'sine', false);
    }
  }

  private tickMusic(): void {
    if (
      this.muted ||
      document.hidden ||
      !this.ctx ||
      this.ctx.state !== 'running' ||
      this.radio === 'off' ||
      this.mission.overridesRadio
    ) {
      return;
    }
    this.nextNoteTime = Math.max(this.nextNoteTime, this.ctx.currentTime + 0.025);
    while (this.nextNoteTime < this.ctx.currentTime + 0.16) {
      if (this.radio === 'phonk') {
        const step = this.beat % 8;
        const bass = PHONK_BASS[step];
        if (step % 2 === 0) this.playDrum('kick', this.nextNoteTime, 0.16);
        if (step === 2 || step === 6) this.playDrum('snare', this.nextNoteTime, 0.14);
        this.playDrum('hat', this.nextNoteTime, 0.1);
        this.tone(bass, this.nextNoteTime, 0.24, 0.12, 'sawtooth', true);
        if (step % 2 === 1) {
          this.tone(bass + 31, this.nextNoteTime, 0.11, 0.075, 'triangle', false); // Phonk cowbell
        }
        this.beat++;
        this.nextNoteTime += 0.22;
      } else if (this.radio === 'cyber') {
        const step = this.beat % 16;
        if (step % 4 === 0) this.playDrum('kick', this.nextNoteTime, 0.14);
        if (step % 8 === 4) this.playDrum('snare', this.nextNoteTime, 0.11);
        if (step % 2 === 1) this.playDrum('hat', this.nextNoteTime, 0.08);
        const arp = CYBER_ARP[step];
        this.tone(arp - 24, this.nextNoteTime, 0.19, 0.09, 'sawtooth', true);
        this.tone(arp, this.nextNoteTime, 0.18, 0.055, 'triangle', true);
        this.beat++;
        this.nextNoteTime += 0.19;
      } else {
        const step = this.beat % 8;
        const score = SCORES[this.zone] ?? SCORES.plaza;
        const n = score[step];
        if (step % 4 === 0) {
          this.playDrum('kick', this.nextNoteTime, 0.07);
          this.tone(n - 24, this.nextNoteTime, 1.4, 0.055, 'sine', true);
        }
        if (step === 2 || step === 6) this.playDrum('hat', this.nextNoteTime, 0.05);
        this.tone(
          n,
          this.nextNoteTime,
          0.62,
          step % 4 === 0 ? 0.05 : 0.028,
          this.zone === 'bench' ? 'sine' : 'triangle',
          true,
        );
        this.beat++;
        this.nextNoteTime += 0.46;
      }
    }
  }

  private tone(
    midi: number,
    when: number,
    length: number,
    gain: number,
    type: OscillatorType,
    occlude: boolean,
  ): void {
    if (!this.ctx || !this.master || !this.occlusionFilter) return;
    const osc = this.ctx.createOscillator();
    const env = this.ctx.createGain();
    osc.type = type;
    osc.frequency.value = 440 * 2 ** ((midi - 69) / 12);
    env.gain.setValueAtTime(0.0001, when);
    env.gain.exponentialRampToValueAtTime(gain, when + 0.02);
    env.gain.exponentialRampToValueAtTime(0.0001, when + length);
    osc.connect(env).connect(occlude ? this.occlusionFilter : this.master);
    osc.start(when);
    osc.stop(when + length + 0.02);
    osc.onended = () => {
      osc.disconnect();
      env.disconnect();
    };
  }
}
