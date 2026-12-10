/// <reference types="vite/client" />

export type MissionCue = 'mission-start' | 'mission-done' | 'alarm' | 'bypass' | 'projector';
export type MissionScore = 'reunion' | 'red-alert' | 'after-hours' | 'sky-radio';

export interface CueOptions {
  /** -1 hard left … +1 hard right. The cue is emitted from that machine, not from the HUD. */
  pan?: number;
  gain?: number;
}

export class MissionAudio {
  private readonly music = new Audio();
  private readonly effect = new Audio();
  private ctx: AudioContext | null = null;
  private panner: StereoPannerNode | null = null;
  private source: MediaElementAudioSourceNode | null = null;
  private score: MissionScore | null = null;
  private storyScore: MissionScore | null = null;
  private stationScore: MissionScore | null = null;
  private muted = false;
  private radioOff = false;
  private duckUntil = 0;

  constructor() {
    this.music.preload = 'auto';
    this.music.addEventListener('ended', () => this.playScore(null));
    this.effect.preload = 'auto';
    this.music.volume = 0.29;
    this.effect.volume = 0.52;
    document.addEventListener('visibilitychange', () => {
      this.effect.pause();
      this.syncMusic();
    });
  }

  get overridesRadio(): boolean {
    return !this.music.paused || performance.now() < this.duckUntil;
  }

  playCue(cue: MissionCue, options: CueOptions = {}): void {
    if (this.muted || document.hidden) return;
    const panner = this.spatialGraph();
    if (panner) {
      const pan = options.pan ?? 0;
      panner.pan.value = Math.max(-1, Math.min(1, pan));
    }
    this.effect.src = this.url(cue);
    this.effect.volume = options.gain ?? (cue === 'alarm' ? 0.32 : 0.52);
    this.duckUntil = performance.now() + 850;
    void this.effect.play().catch(() => {});
  }

  /** Holds the score for one beat so the slate's brass stamp has the floor. */
  duck(ms = 620): void {
    if (!this.score || this.muted || this.music.paused) return;
    this.music.pause();
    window.setTimeout(() => this.syncMusic(), ms);
  }

  /**
   * One shared WebAudio graph for the cue element, so mission cues can be
   * emitted from the workbench / router / projector instead of centre-screen.
   * Falls back to a plain element when WebAudio is unavailable.
   */
  private spatialGraph(): StereoPannerNode | null {
    try {
      if (!this.ctx) {
        const Ctor =
          window.AudioContext ??
          (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
        if (!Ctor) return null;
        this.ctx = new Ctor();
        this.source = this.ctx.createMediaElementSource(this.effect);
        this.panner = this.ctx.createStereoPanner();
        this.source.connect(this.panner);
        this.panner.connect(this.ctx.destination);
      }
      if (this.ctx.state === 'suspended') void this.ctx.resume().catch(() => {});
      return this.panner;
    } catch {
      return null;
    }
  }

  playScore(score: MissionScore | null): void {
    this.storyScore = score;
    this.selectScore(this.storyScore ?? this.stationScore);
  }

  setStationScore(score: MissionScore | null): void {
    this.stationScore = score;
    this.selectScore(this.storyScore ?? this.stationScore);
  }

  private selectScore(score: MissionScore | null): void {
    if (this.score === score) return;
    this.score = score;
    this.music.pause();
    if (score) {
      this.music.loop = score !== 'after-hours';
      this.music.src = this.url(score);
    } else {
      this.music.removeAttribute('src');
      this.music.load();
    }
    this.syncMusic();
  }

  setMuted(muted: boolean): void {
    this.muted = muted;
    if (muted) this.effect.pause();
    this.syncMusic();
  }

  setRadioOff(off: boolean): void {
    this.radioOff = off;
    this.syncMusic();
  }

  resume(): void {
    this.syncMusic();
  }

  private syncMusic(): void {
    if (!this.score || this.muted || this.radioOff || document.hidden || this.music.ended) {
      this.music.pause();
      return;
    }
    void this.music.play().catch(() => {});
  }

  private url(cue: MissionCue | MissionScore): string {
    return `${import.meta.env.BASE_URL}assets/mission-audio/${cue}.mp3`;
  }
}
