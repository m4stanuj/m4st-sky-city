import type * as THREE from 'three';
import type { LoopStats } from '../core/FixedLoop.ts';

export class ProfilerHUD {
  private readonly el: HTMLDivElement;
  private visible = false;
  private lastRenderMs = 0;

  constructor(parent: HTMLElement) {
    this.el = document.createElement('div');
    this.el.id = 'profiler-hud';
    this.el.hidden = true;
    parent.append(this.el);
  }

  toggle(): boolean {
    this.visible = !this.visible;
    this.el.hidden = !this.visible;
    return this.visible;
  }

  isVisible(): boolean {
    return this.visible;
  }

  update(
    nowMs: number,
    loopStats: LoopStats,
    renderer: THREE.WebGLRenderer,
    meta: { zone: string; sab: boolean; bodies: number; gifts: number; gaps: number; receipts: number },
  ): void {
    if (!this.visible || nowMs - this.lastRenderMs < 200) return;
    this.lastRenderMs = nowMs;
    const info = renderer.info;
    const mem = (performance as Performance & { memory?: { usedJSHeapSize: number } }).memory;
    const heapMb = mem ? `${(mem.usedJSHeapSize / (1024 * 1024)).toFixed(1)} MB` : 'n/a';
    this.el.textContent = [
      'M4ST ENGINE PROFILER [F3]',
      `FPS: ${loopStats.fps} | p95: ${loopStats.p95Ms}ms | p99: ${loopStats.p99Ms}ms`,
      `Draws: ${info.render.calls} | Tris: ${info.render.triangles.toLocaleString()}`,
      `Geom: ${info.memory.geometries} | Tex: ${info.memory.textures} | Heap: ${heapMb}`,
      `SAB: ${meta.sab ? 'ON' : 'OFF'} | Bodies: ${meta.bodies} | Zone: ${meta.zone}`,
      `Receipts: ${meta.receipts}/5 | Gaps: ${meta.gaps}/5 | Gifts: ${meta.gifts}`,
    ].join('\n');
  }
}
