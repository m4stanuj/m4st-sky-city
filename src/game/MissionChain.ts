import type { StorageLike } from '../engine/core/Persistence.ts';

/**
 * The four dispatch missions and the "After the Last Shift" finale.
 *
 * Everything here is intentionally free of DOM and Three.js so the chain can be
 * unit tested and reused by the HUD, the phone, and the finale modal. World
 * side-effects live in main.ts; this module only owns *what* happened and *when*
 * the player is allowed to hear about it.
 */

export type MissionId = 'workshop' | 'context' | 'lane' | 'screening';
export type FinalePhase = 'locked' | 'reunion' | 'loop' | 'bypass' | 'departure' | 'epilogue';
export type DepartureRoute = 'hold' | 'archive';

export interface MissionDef {
  id: MissionId;
  number: 1 | 2 | 3 | 4;
  /** Film-slate title that lands in the corner of the screen at the action moment. */
  codename: string;
  /** What the visitor does. */
  action: string;
  /** Where the action happens in the city. */
  place: string;
  /** Brass stamp text struck under the title. */
  stamp: string;
  /** One line under the stamp — the only instruction the player needs. */
  objective: string;
  /** Long form line for the codex drawer / accessible fallback. */
  brief: string;
  /** Non-audio signal, so muted play still carries the information. */
  signal: string;
  /** Which agent or machine the objective-change cue comes from. */
  voiceLabel: string;
  /** Line shown when the world visibly changes. */
  completeLine: string;
}

export const MISSIONS: Record<MissionId, MissionDef> = {
  workshop: {
    id: 'workshop',
    number: 1,
    codename: 'BRING THE WORKSHOP ONLINE',
    action: 'Select the right host and guide M4ST’s connector.',
    place: 'MAST OPEN TOOL WORKSHOP',
    stamp: 'HOST ACCEPTED',
    objective: 'Pick the host at the workbench, then hand the connector to M4ST.',
    brief:
      'The workshop bench is cold. Choose the host that owns the dispatch instead of a mirror, then walk the connector from the bench into the courtyard.',
    signal: 'WORKBENCH LED · amber → green',
    voiceLabel: 'M4ST · workbench bus',
    completeLine: 'The connector is live. Lights walk from the workbench into the courtyard.',
  },
  context: {
    id: 'context',
    number: 2,
    codename: 'THE MISSING CONTEXT',
    action: 'Pick the relevant context out of OpenClaw’s capsule.',
    place: 'M4STCLAW ARCHIVE',
    stamp: 'CONTEXT ATTACHED',
    objective: 'Take the dispatch to Codex.',
    brief:
      'OpenClaw lifts a capsule out of the archive. Most of it is stale. Pull the relevant memory bundle or Claude will name the detail you dropped.',
    signal: 'ARCHIVE DRAWER 2 OF 4 OPEN',
    voiceLabel: 'OpenClaw · archive capsule',
    completeLine: 'Codex drafts straight from the capsule you chose.',
  },
  lane: {
    id: 'lane',
    number: 3,
    codename: 'ONE LANE LEFT',
    action: 'Retry the primary lane or open the fallback.',
    place: 'MAST-LLM-ROUTER',
    stamp: 'ROUTE DIVERTED',
    objective: 'Retry the primary lane, then open fallback when 429 hits again.',
    brief:
      'The router holds one lane of headroom. Retrying buys a beat; opening fallback is what actually moves the packet. Resend inside the same shift to see the cache shortcut.',
    signal: 'PACKET BALL · amber → red → jade',
    voiceLabel: 'Codex · router switch',
    completeLine: 'The packet takes the fallback pipe. Next resend reads from cache.',
  },
  screening: {
    id: 'screening',
    number: 4,
    codename: 'TONIGHT’S SCREENING',
    action: 'Scrub the real KairoCut reel and hang your frame.',
    place: 'KAIROCUT CINEMA',
    stamp: 'SCREENING READY',
    objective: 'Scrub the reel, frame it at 04.02s, and hang the poster.',
    brief:
      'Claude spins the reel up in the courtyard. Scrub it yourself, hold a real frame, and the projector will show it to the city before the cue drops.',
    signal: 'COURTYARD PROJECTOR · frame → poster',
    voiceLabel: 'Claude Code · projector',
    completeLine: 'Your frame hangs in the courtyard and Jarvis keeps the print receipt.',
  },
};

export const MISSION_ORDER: readonly MissionId[] = ['workshop', 'context', 'lane', 'screening'];

/** Finale routes reuse what each mission taught the visitor. */
const ROUTE_REQUIRES: Record<DepartureRoute, readonly MissionId[]> = {
  hold: ['screening', 'workshop'],
  archive: ['context', 'lane'],
};

const FINALE_ORDER: readonly FinalePhase[] = ['reunion', 'loop', 'bypass', 'departure', 'epilogue'];

const SAVE_KEY = 'atelier.missions.v1';

export interface SlateCard {
  kind: 'start' | 'retry' | 'complete';
  codename: string;
  action: string;
  place: string;
  stamp: string;
  objective: string;
  signal: string;
  voiceLabel: string;
  index: string;
  retry: boolean;
}

export interface MissionSave {
  version: 1;
  completed: MissionId[];
  attempts: Partial<Record<MissionId, number>>;
  active: MissionId | null;
  finale: FinalePhase;
  departure: DepartureRoute | null;
}

const isMissionId = (value: unknown): value is MissionId =>
  typeof value === 'string' && Object.hasOwn(MISSIONS, value);

const isFinalePhase = (value: unknown): value is FinalePhase =>
  typeof value === 'string' && (FINALE_ORDER as readonly string[]).includes(value);

const isRoute = (value: unknown): value is DepartureRoute => value === 'hold' || value === 'archive';

function defaults(): MissionSave {
  return { version: 1, completed: [], attempts: {}, active: null, finale: 'locked', departure: null };
}

export class MissionChain {
  private save: MissionSave = defaults();

  constructor(private readonly storage?: StorageLike) {
    this.load();
  }

  private store(): StorageLike | undefined {
    return this.storage ?? (typeof localStorage !== 'undefined' ? localStorage : undefined);
  }

  private load(): void {
    try {
      const raw = this.store()?.getItem(SAVE_KEY) ?? null;
      if (!raw) return;
      const parsed = JSON.parse(raw) as Partial<MissionSave>;
      if (parsed?.version !== 1) return;
      const completed = Array.isArray(parsed.completed)
        ? [...new Set(parsed.completed.filter(isMissionId))]
        : [];
      const attempts: Partial<Record<MissionId, number>> = {};
      if (parsed.attempts && typeof parsed.attempts === 'object') {
        for (const id of MISSION_ORDER) {
          const n = parsed.attempts[id];
          if (typeof n === 'number' && Number.isFinite(n) && n > 0) attempts[id] = Math.floor(n);
        }
      }
      const active = isMissionId(parsed.active) && !completed.includes(parsed.active) ? parsed.active : null;
      const finaleInput = parsed.finale;
      const finale = isFinalePhase(finaleInput) && finaleInput !== 'locked' ? finaleInput : 'locked';
      this.save = {
        version: 1,
        completed,
        attempts,
        active,
        finale: completed.length >= MISSION_ORDER.length ? finale : 'locked',
        departure: isRoute(parsed.departure) ? parsed.departure : null,
      };
    } catch {
      this.save = defaults();
    }
  }

  private persist(): void {
    try {
      this.store()?.setItem(SAVE_KEY, JSON.stringify(this.save));
    } catch {
      // Storage blocked: the chain still runs for this session.
    }
  }

  get state(): Readonly<MissionSave> {
    return this.save;
  }

  get activeMission(): MissionDef | null {
    return this.save.active ? MISSIONS[this.save.active] : null;
  }

  get completedCount(): number {
    return this.save.completed.length;
  }

  isComplete(id: MissionId): boolean {
    return this.save.completed.includes(id);
  }

  attempts(id: MissionId): number {
    return this.save.attempts[id] ?? 0;
  }

  /** The mission the HUD should nudge the visitor toward. */
  get nextMission(): MissionDef | null {
    if (this.save.active) return MISSIONS[this.save.active];
    for (const id of MISSION_ORDER) {
      if (!this.isComplete(id)) return MISSIONS[id];
    }
    return null;
  }

  private card(def: MissionDef, kind: SlateCard['kind'], retry: boolean): SlateCard {
    return {
      kind,
      codename: def.codename,
      action: def.action,
      place: def.place,
      stamp: def.stamp,
      objective: def.objective,
      signal: def.signal,
      voiceLabel: def.voiceLabel,
      index: `MISSION ${def.number} / ${MISSION_ORDER.length}`,
      retry,
    };
  }

  /**
   * Fires the full slate at the moment the visitor commits to the action.
   * Returns null when the mission is already done or already running.
   */
  start(id: MissionId): SlateCard | null {
    if (this.isComplete(id) || this.save.active === id) return null;
    this.save.active = id;
    this.save.attempts[id] = (this.save.attempts[id] ?? 0) + 1;
    this.persist();
    return this.card(MISSIONS[id], 'start', this.attempts(id) > 1);
  }

  /**
   * A retry never replays the intro: one short cue plus the work line.
   * Returns a compact card, or null if the mission is already complete.
   */
  retry(id: MissionId, _reason?: string): SlateCard | null {
    if (this.isComplete(id)) return null;
    this.save.active = id;
    this.save.attempts[id] = (this.save.attempts[id] ?? 0) + 1;
    this.persist();
    return this.card(MISSIONS[id], 'retry', true);
  }

  /**
   * Only call once the result is visible in the world — the frame on the
   * projector, the lit courtyard, the diverted packet.
   */
  complete(id: MissionId): { card: SlateCard; def: MissionDef; finaleReady: boolean } | null {
    if (this.isComplete(id)) return null;
    this.save.completed.push(id);
    if (this.save.active === id) this.save.active = null;
    if (this.save.completed.length >= MISSION_ORDER.length) {
      this.save.finale = 'locked';
      this.persist();
      return { card: this.card(MISSIONS[id], 'complete', false), def: MISSIONS[id], finaleReady: true };
    }
    this.persist();
    return { card: this.card(MISSIONS[id], 'complete', false), def: MISSIONS[id], finaleReady: false };
  }

  canStartFinale(): boolean {
    return MISSION_ORDER.every((id) => this.isComplete(id));
  }

  get finalePhase(): FinalePhase {
    return this.save.finale;
  }

  get departureRoute(): DepartureRoute | null {
    return this.save.departure;
  }

  /** True when the visitor has already learned the moves that route needs. */
  routeReady(route: DepartureRoute): boolean {
    return ROUTE_REQUIRES[route].every((id) => this.isComplete(id));
  }

  routeMissing(route: DepartureRoute): MissionId[] {
    return ROUTE_REQUIRES[route].filter((id) => !this.isComplete(id));
  }

  /** Opens the finale. Once it has started it is never rewound to the courtyard. */
  beginFinale(): FinalePhase | null {
    if (!this.canStartFinale()) return null;
    if (this.save.finale === 'locked') {
      this.save.finale = 'reunion';
      this.persist();
    }
    return this.save.finale;
  }

  /** Moves the finale forward. Skipped and repeated beats are ignored. */
  advanceFinale(phase: FinalePhase): FinalePhase {
    const current = FINALE_ORDER.indexOf(this.save.finale);
    const target = FINALE_ORDER.indexOf(phase);
    if (target < 0) return this.save.finale;
    if (target > current) {
      this.save.finale = phase;
      this.persist();
    }
    return this.save.finale;
  }

  chooseDeparture(route: DepartureRoute): boolean {
    if (!this.routeReady(route)) return false;
    this.save.departure = route;
    this.save.finale = 'departure';
    this.persist();
    return true;
  }

  reset(): void {
    this.save = defaults();
    this.persist();
  }

  /** Short line for the story banner. */
  getObjectiveText(): string {
    if (this.save.finale !== 'locked') {
      if (this.save.finale === 'epilogue') {
        return 'AFTER THE LAST SHIFT · Gate open. Walk the terrace and meet the crew.';
      }
      if (this.save.finale === 'departure') {
        const route = this.save.departure === 'archive' ? 'archive went first' : 'the screening is holding';
        return `AFTER THE LAST SHIFT · City replay broken — ${route}.`;
      }
      if (this.save.finale === 'bypass') {
        return 'AFTER THE LAST SHIFT · Choose the exit: hold the screening or send the archive.';
      }
      if (this.save.finale === 'loop') {
        return 'AFTER THE LAST SHIFT · City replay pending. Red alert climbing tower → bridge → floor.';
      }
      return 'AFTER THE LAST SHIFT · Everyone is in the courtyard [E] near M4ST.';
    }
    const next = this.nextMission;
    if (next) {
      const tag = this.save.active ? 'IN PROGRESS' : 'NEXT';
      return `MISSION ${next.number}/4 · ${tag}: ${next.objective}`;
    }
    if (this.canStartFinale()) {
      return 'AFTER THE LAST SHIFT · Everyone is in the courtyard [E] near M4ST.';
    }
    return 'DISPATCH COMPLETE · All four missions closed.';
  }
}
