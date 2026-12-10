import { describe, expect, it } from 'vitest';
import type { StorageLike } from '../src/engine/core/Persistence.ts';
import { MISSION_ORDER, MissionChain } from '../src/game/MissionChain.ts';

class MemoryStorage implements StorageLike {
  private map = new Map<string, string>();
  constructor(initial?: Record<string, string>) {
    if (initial) for (const [k, v] of Object.entries(initial)) this.map.set(k, v);
  }
  getItem(key: string): string | null {
    return this.map.get(key) ?? null;
  }
  setItem(key: string, value: string): void {
    this.map.set(key, value);
  }
}

const completeAll = (chain: MissionChain) => {
  for (const id of MISSION_ORDER) {
    chain.start(id);
    chain.complete(id);
  }
};

describe('MissionChain', () => {
  it('lands the slate at the action moment and never repeats an intro', () => {
    const chain = new MissionChain(new MemoryStorage());
    const first = chain.start('workshop');
    expect(first).not.toBeNull();
    expect(first?.kind).toBe('start');
    expect(first?.retry).toBe(false);
    expect(first?.index).toBe('MISSION 1 / 4');
    expect(first?.objective.length).toBeGreaterThan(10);
    expect(chain.activeMission?.id).toBe('workshop');

    // Same action twice does not replay the full slate.
    expect(chain.start('workshop')).toBeNull();

    const short = chain.retry('workshop', 'host rejected');
    expect(short?.kind).toBe('retry');
    expect(short?.retry).toBe(true);
    expect(chain.attempts('workshop')).toBe(2);
  });

  it('completes only once and unlocks the finale after all four missions', () => {
    const chain = new MissionChain(new MemoryStorage());
    expect(chain.complete('workshop')).not.toBeNull();
    expect(chain.complete('workshop')).toBeNull();
    expect(chain.completedCount).toBe(1);
    expect(chain.canStartFinale()).toBe(false);

    completeAll(chain);
    expect(chain.completedCount).toBe(MISSION_ORDER.length);
    expect(chain.canStartFinale()).toBe(true);
    expect(chain.getObjectiveText()).toContain('AFTER THE LAST SHIFT');
  });

  it('gates finale routes on the missions that teach them', () => {
    const chain = new MissionChain(new MemoryStorage());
    chain.start('screening');
    chain.complete('screening');
    expect(chain.routeReady('hold')).toBe(false);
    expect(chain.routeMissing('hold')).toEqual(['workshop']);
    expect(chain.chooseDeparture('hold')).toBe(false);

    completeAll(chain);
    expect(chain.routeReady('hold')).toBe(true);
    expect(chain.routeReady('archive')).toBe(true);
    expect(chain.beginFinale()).toBe('reunion');
    chain.advanceFinale('loop');
    chain.advanceFinale('bypass');
    // Backwards moves are ignored so a stray beat cannot rewind the finale.
    chain.advanceFinale('reunion');
    expect(chain.finalePhase).toBe('bypass');
    expect(chain.chooseDeparture('archive')).toBe(true);
    expect(chain.finalePhase).toBe('departure');
    expect(chain.departureRoute).toBe('archive');
  });

  it('persists progress and survives corrupt storage', () => {
    const store = new MemoryStorage();
    const chain = new MissionChain(store);
    chain.start('lane');
    chain.retry('lane');
    completeAll(chain);
    chain.beginFinale();
    chain.advanceFinale('loop');

    const reloaded = new MissionChain(store);
    expect(reloaded.completedCount).toBe(MISSION_ORDER.length);
    expect(reloaded.finalePhase).toBe('loop');
    expect(reloaded.attempts('lane')).toBe(3);

    const corrupt = new MissionChain(new MemoryStorage({ 'atelier.missions.v1': '{nope' }));
    expect(corrupt.completedCount).toBe(0);
    expect(corrupt.finalePhase).toBe('locked');
  });
});
