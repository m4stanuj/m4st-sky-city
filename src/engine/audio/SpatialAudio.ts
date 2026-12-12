import { MissionAudio, type MissionScore } from './MissionAudio.ts';

const CUES: Record<string, number[]> = {
  step: [37],
  jump: [50, 57],
  door: [45, 52],
  relay: [72, 79],
  done: [72, 76, 79],
  gift: [64, 69, 76, 83],
  crash: [32, 28],
};

export type RadioStation = 'lofi' | 'phonk' | 'cyber' | 'desi' | 'off';

const STATION_SCORE: Record<Exclude<RadioStation, 'off'>, MissionScore> = {
  lofi: 'lofi-skyline',
  phonk: 'phonk-drift',
  cyber: 'gta-night-drive',
  desi: 'desi-bass-rush',
};

export class SpatialAudio {
  readonly mission = new MissionAudio();
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private occlusionFilter: BiquadFilterNode | null = null;
  private engineOsc: OscillatorNode | null = null;
  private engineGain: GainNode | null = null;
  private driftGain: GainNode | null = null;
  private waterGain: GainNode | null = null;
  private windGain: GainNode | null = null;
  private noiseBuf: AudioBuffer | null = null;

  private muted = false;
  private indoors = false;
  private radio: RadioStation = 'off';
  private lastFootTime = -1;
  private lastCrashTime = -1;
  private lastSirenTime = -9999;

  constructor(initialMuted = false) {
    this.muted = initialMuted;
    this.mission.setMuted(initialMuted);
    this.mission.setRadioOff(true);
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

        // Continuous vehicle engine synth oscillator (silent until driving)
        this.engineOsc = this.ctx.createOscillator();
        this.engineOsc.type = 'sawtooth';
        this.engineOsc.frequency.value = 55;
        this.engineGain = this.ctx.createGain();
        this.engineGain.gain.value = 0;
        const engFilter = this.ctx.createBiquadFilter();
        engFilter.type = 'lowpass';
        engFilter.frequency.value = 320;
        this.engineOsc.connect(engFilter).connect(this.engineGain).connect(this.master);
        this.engineOsc.start();

        // Pink-ish noise buffer for tire drift, spatial waterfall roar, & high-altitude sky wind
        const bufLen = Math.floor(this.ctx.sampleRate * 1.5);
        this.noiseBuf = this.ctx.createBuffer(1, bufLen, this.ctx.sampleRate);
        const data = this.noiseBuf.getChannelData(0);
        let b0 = 0;
        let b1 = 0;
        let b2 = 0;
        for (let i = 0; i < bufLen; i++) {
          const white = Math.random() * 2 - 1;
          b0 = 0.997 * b0 + white * 0.029;
          b1 = 0.985 * b1 + white * 0.032;
          b2 = 0.95 * b2 + white * 0.048;
          data[i] = Math.max(-1, Math.min(1, (b0 + b1 + b2 + white * 0.18) * 1.6));
        }

        // Tire drift screech
        const driftSrc = this.ctx.createBufferSource();
        driftSrc.buffer = this.noiseBuf;
        driftSrc.loop = true;
        const driftBp = this.ctx.createBiquadFilter();
        driftBp.type = 'bandpass';
        driftBp.frequency.value = 1400;
        driftBp.Q.value = 4.2;
        this.driftGain = this.ctx.createGain();
        this.driftGain.gain.value = 0;
        driftSrc.connect(driftBp).connect(this.driftGain).connect(this.master);
        driftSrc.start();

        // Spatial Waterfall Ambience (swells near bridge/waterfall)
        const waterSrc = this.ctx.createBufferSource();
        waterSrc.buffer = this.noiseBuf;
        waterSrc.loop = true;
        const waterLp = this.ctx.createBiquadFilter();
        waterLp.type = 'lowpass';
        waterLp.frequency.value = 540;
        this.waterGain = this.ctx.createGain();
        this.waterGain.gain.value = 0;
        waterSrc.connect(waterLp).connect(this.waterGain).connect(this.master);
        waterSrc.start();

        // Soft High-Altitude Sky Wind
        const windSrc = this.ctx.createBufferSource();
        windSrc.buffer = this.noiseBuf;
        windSrc.loop = true;
        const windBp = this.ctx.createBiquadFilter();
        windBp.type = 'bandpass';
        windBp.frequency.value = 340;
        windBp.Q.value = 1.1;
        this.windGain = this.ctx.createGain();
        this.windGain.gain.value = 0;
        windSrc.connect(windBp).connect(this.windGain).connect(this.master);
        windSrc.start();
      }
      if (this.ctx.state !== 'running') {
        await this.ctx.resume();
      }
    } catch {
      // Ignore autoplay lock errors cleanly
    }
  }

  updateEnvironment(waterfallDist: number, altitude: number, paused: boolean): void {
    if (!this.ctx || !this.waterGain || !this.windGain) return;
    if (this.muted || paused || document.hidden || this.ctx.state !== 'running') {
      this.waterGain.gain.setTargetAtTime(0, this.ctx.currentTime, 0.12);
      this.windGain.gain.setTargetAtTime(0, this.ctx.currentTime, 0.12);
      return;
    }
    const waterAmt = Math.max(0, 1 - waterfallDist / 34) * (this.indoors ? 0.03 : 0.14);
    const windAmt = Math.min(0.08, 0.02 + Math.max(0, altitude) * 0.004) * (this.indoors ? 0.2 : 1);
    this.waterGain.gain.setTargetAtTime(waterAmt, this.ctx.currentTime, 0.18);
    this.windGain.gain.setTargetAtTime(windAmt, this.ctx.currentTime, 0.25);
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
    this.mission.setStationScore(station === 'off' ? null : STATION_SCORE[station]);
  }

  getRadio(): RadioStation {
    return this.radio;
  }

  setZone(_zone: string, indoors: boolean): void {
    this.indoors = indoors;
    if (this.ctx && this.occlusionFilter) {
      this.occlusionFilter.frequency.setTargetAtTime(indoors ? 1150 : 18000, this.ctx.currentTime, 0.14);
    }
  }

  cycleRadio(): RadioStation {
    const order: RadioStation[] = ['lofi', 'phonk', 'cyber', 'desi', 'off'];
    this.setRadio(order[(order.indexOf(this.radio) + 1) % order.length]);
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
    if (this.muted || document.hidden) return;
    const now = performance.now();
    if (now - this.lastCrashTime < 150) return;
    this.lastCrashTime = now;
    const vol = Math.max(0.3, Math.min(0.85, intensity * 0.65));
    this.mission.playSfx('car-crash', vol);
    if (intensity > 0.95) this.mission.playSfx('vine-boom', 0.48);
  }

  playHorn(): void {
    if (this.muted) return;
    this.mission.playSfx('horn-cyber', 0.55);
  }

  playBoost(): void {
    if (this.muted) return;
    this.mission.playSfx('turbo-whoosh', 0.56);
  }

  playStunt(): void {
    if (this.muted) return;
    this.mission.playSfx('air-stunt', 0.62);
  }

  playCoin(): void {
    if (this.muted) return;
    this.mission.playSfx('coin-rupiya', 0.52);
  }

  playGlitch(): void {
    if (this.muted) return;
    this.mission.playSfx('glitch-twist', 0.62);
  }

  playSiren(): void {
    if (this.muted || document.hidden) return;
    const now = performance.now();
    if (now - this.lastSirenTime < 4100) return;
    this.lastSirenTime = now;
    this.mission.playSfx('police-siren', 0.44);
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
        name === 'step' ? 0.032 : 0.095,
        name === 'crash' ? 'sawtooth' : 'sine',
        false,
      );
    });
  }

  playMemeSfx(kind: 'huss' | '150' | '429' | 'chai' | 'gong' | 'boom'): void {
    if (this.muted) return;
    if (kind === 'boom' || kind === 'gong') {
      this.mission.playSfx('vine-boom', 0.64);
      return;
    }
    if (kind === '150') {
      this.mission.playSfx('coin-rupiya', 0.55);
      return;
    }
    if (kind === '429') {
      this.mission.playSfx('alarm', 0.45);
      return;
    }
    if (!this.ctx || !this.master) return;
    const t = this.ctx.currentTime;
    if (kind === 'huss') {
      [48, 55, 48, 60].forEach((n, i) => this.tone(n, t + i * 0.09, 0.1, 0.14, 'sawtooth', false));
    } else {
      [76, 81, 88].forEach((n, i) => this.tone(n, t + i * 0.08, 0.22, 0.1, 'sine', false));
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
