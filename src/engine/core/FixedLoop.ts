export interface LoopStats {
  fps: number;
  p95Ms: number;
  p99Ms: number;
  lastFrameMs: number;
  substepsLastFrame: number;
}

export class FixedLoop {
  readonly fixedDt: number;
  readonly maxCatchupSteps: number;
  private accumulator = 0;
  private lastTimeMs = 0;
  private running = false;
  private rafId = 0;
  private readonly frameHistory = new Float32Array(120);
  private historyIdx = 0;
  private historyCount = 0;
  private sortedScratch = new Float32Array(120);
  private lastSubsteps = 0;
  private lastFrameMs = 16.67;

  constructor(
    private readonly onFixedTick: (dt: number) => void,
    private readonly onRender: (alpha: number, frameDt: number, elapsedSec: number) => void,
    fixedHz = 60,
    maxCatchupSteps = 3,
  ) {
    this.fixedDt = 1 / fixedHz;
    this.maxCatchupSteps = maxCatchupSteps;
  }

  private elapsedSec = 0;

  /** Advances accumulator for one frame; exposed for deterministic unit tests. */
  stepFrame(rawDtSec: number, paused = false): { substeps: number; alpha: number } {
    const clampedDt = Math.max(0, Math.min(rawDtSec, this.fixedDt * this.maxCatchupSteps));
    if (paused) {
      this.accumulator = 0;
      this.lastSubsteps = 0;
      return { substeps: 0, alpha: 0 };
    }

    this.accumulator += clampedDt;
    let substeps = 0;
    while (this.accumulator >= this.fixedDt && substeps < this.maxCatchupSteps) {
      this.onFixedTick(this.fixedDt);
      this.accumulator -= this.fixedDt;
      this.elapsedSec += this.fixedDt;
      substeps++;
    }
    if (substeps === this.maxCatchupSteps && this.accumulator > this.fixedDt) {
      this.accumulator = 0;
    }
    this.lastSubsteps = substeps;
    return { substeps, alpha: this.accumulator / this.fixedDt };
  }

  resetAccumulator(): void {
    this.accumulator = 0;
    this.lastTimeMs = 0;
  }

  recordFrameMs(ms: number): void {
    this.lastFrameMs = ms;
    this.frameHistory[this.historyIdx] = ms;
    this.historyIdx = (this.historyIdx + 1) % this.frameHistory.length;
    if (this.historyCount < this.frameHistory.length) this.historyCount++;
  }

  getStats(): LoopStats {
    const n = this.historyCount;
    if (n === 0) {
      return { fps: 60, p95Ms: 16.67, p99Ms: 16.67, lastFrameMs: 16.67, substepsLastFrame: 0 };
    }
    let sum = 0;
    for (let i = 0; i < n; i++) {
      const val = this.frameHistory[i];
      this.sortedScratch[i] = val;
      sum += val;
    }
    const view = this.sortedScratch.subarray(0, n);
    view.sort();
    const avg = sum / n;
    const p95 = view[Math.min(n - 1, Math.floor(n * 0.95))];
    const p99 = view[Math.min(n - 1, Math.floor(n * 0.99))];
    return {
      fps: avg > 0 ? Math.round(1000 / avg) : 60,
      p95Ms: Number(p95.toFixed(2)),
      p99Ms: Number(p99.toFixed(2)),
      lastFrameMs: Number(this.lastFrameMs.toFixed(2)),
      substepsLastFrame: this.lastSubsteps,
    };
  }

  start(isPaused: () => boolean): void {
    if (this.running) return;
    this.running = true;
    this.lastTimeMs = performance.now();
    const tick = (now: number) => {
      if (!this.running) return;
      this.rafId = requestAnimationFrame(tick);
      if (document.hidden) {
        this.resetAccumulator();
        return;
      }
      const frameMs = this.lastTimeMs > 0 ? Math.max(0.1, now - this.lastTimeMs) : 16.67;
      this.lastTimeMs = now;
      this.recordFrameMs(frameMs);
      const { alpha } = this.stepFrame(frameMs / 1000, isPaused());
      this.onRender(alpha, Math.min(0.05, frameMs / 1000), this.elapsedSec);
    };
    this.rafId = requestAnimationFrame(tick);
  }

  stop(): void {
    this.running = false;
    if (this.rafId) cancelAnimationFrame(this.rafId);
  }
}
