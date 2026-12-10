import { describe, expect, it } from 'vitest';
import { createDispatchState, reduceDispatch } from '../src/engine/core/DispatchReducer.ts';
import { FixedLoop } from '../src/engine/core/FixedLoop.ts';
import { PersistenceManager, type StorageLike } from '../src/engine/core/Persistence.ts';

class MemoryStorage implements StorageLike {
  private map = new Map<string, string>();
  constructor(initial?: Record<string, string>) {
    if (initial) {
      for (const [k, v] of Object.entries(initial)) this.map.set(k, v);
    }
  }
  getItem(key: string): string | null {
    return this.map.get(key) ?? null;
  }
  setItem(key: string, value: string): void {
    this.map.set(key, value);
  }
}

describe('FixedLoop', () => {
  it('caps catchup substeps on long frame spikes and resets when paused', () => {
    let ticks = 0;
    const loop = new FixedLoop(
      () => {
        ticks++;
      },
      () => {},
      60,
      3,
    );
    const res = loop.stepFrame(0.5, false);
    expect(res.substeps).toBe(3);
    expect(ticks).toBe(3);

    const pausedRes = loop.stepFrame(0.2, true);
    expect(pausedRes.substeps).toBe(0);
    expect(pausedRes.alpha).toBe(0);
  });

  it('computes p95 and p99 frame intervals', () => {
    const loop = new FixedLoop(
      () => {},
      () => {},
    );
    for (let i = 0; i < 98; i++) loop.recordFrameMs(16);
    loop.recordFrameMs(32);
    loop.recordFrameMs(48);
    const stats = loop.getStats();
    expect(stats.p95Ms).toBe(16);
    expect(stats.p99Ms).toBe(48);
  });
});

describe('DispatchReducer', () => {
  it('blocks router at 429, tracks retries, and completes after fallback', () => {
    let s = createDispatchState();
    s = reduceDispatch(s, { id: 'c1', type: 'START_JOB', studio: 'router' });
    expect(s.phase).toBe('working');

    s = reduceDispatch(s, { id: 'c2', type: 'ADVANCE', progress: 0.55 });
    expect(s.phase).toBe('blocked_429');

    s = reduceDispatch(s, { id: 'c3', type: 'RETRY_PRIMARY' });
    s = reduceDispatch(s, { id: 'c3', type: 'RETRY_PRIMARY' }); // duplicate command ID ignored
    expect(s.retries).toBe(1);

    s = reduceDispatch(s, { id: 'c4', type: 'OPEN_FALLBACK' });
    expect(s.phase).toBe('working');
    expect(s.repaired).toBe(true);

    s = reduceDispatch(s, { id: 'c5', type: 'COMPLETE' });
    expect(s.phase).toBe('completed');
  });
});

describe('PersistenceManager', () => {
  it('migrates v1 receipts and marquee safely and deduplicates gaps/gifts', () => {
    const store = new MemoryStorage({
      'atelier.receipts.v1': JSON.stringify(['kairocut', 'unknown_bad_id']),
      'atelier.marquee.v1': JSON.stringify({
        film: 'Orbit',
        time: 2.5,
        image: 'data:image/jpeg;base64,abc123',
      }),
      'atelier.mute': 'true',
    });

    const pm = new PersistenceManager(store);
    const state = pm.getState();
    expect(state.receipts).toEqual(['kairocut']);
    expect(state.poster?.film).toBe('Orbit');
    expect(state.muted).toBe(true);

    expect(pm.unlockGap('waterfall_spray', 'golden_trail')).toBe(true);
    expect(pm.unlockGap('waterfall_spray', 'golden_trail')).toBe(false);
    expect(pm.recordScore('huss', 1200)).toBe(true);
    expect(pm.recordScore('huss', 800)).toBe(false);
    expect(pm.getState().arcadeScores.huss).toBe(1200);
  });

  it('recovers cleanly from corrupt v2 JSON', () => {
    const store = new MemoryStorage({
      'atelier.vault.v2': '{corrupt_json',
      'atelier.receipts.v1': '["mast"]',
    });
    const pm = new PersistenceManager(store);
    expect(pm.getState().receipts).toEqual(['mast']);
  });
});

import { StoryEngine } from '../src/game/StoryEngine.ts';

describe('StoryEngine', () => {
  it('progresses from Act 1 anomaly to Act 3 confrontation and Act 4 Root Access', () => {
    const story = new StoryEngine();
    expect(story.state.act).toBe(1);
    expect(story.canConfrontMast()).toBe(false);

    expect(story.recordCarSteal()).toBe(true);
    expect(story.state.act).toBe(2);

    story.awakenByStudio('kairocut');
    story.awakenByStudio('m4stclaw');
    story.awakenByStudio('router');
    expect(story.state.awakened).toHaveLength(3);
    expect(story.state.act).toBe(3);
    expect(story.canConfrontMast()).toBe(true);

    story.completeAwakening();
    expect(story.state.act).toBe(4);
    expect(story.state.rootAccess).toBe(true);
  });
});
