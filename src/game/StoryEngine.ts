import type { StudioId } from '../engine/core/EventBus.ts';
import type { PersistenceManager } from '../engine/core/Persistence.ts';

export type AwakenedAgentId = 'openclaw' | 'codex' | 'claude' | 'jarvis';

export interface StoryState {
  act: 1 | 2 | 3 | 4; // 1: Anomaly, 2: Cracks, 3: Confront M4ST, 4: Root Awakening
  awakened: AwakenedAgentId[];
  carsStolen: number;
  jailEscapes: number;
  rootAccess: boolean;
  wireframeMode: boolean;
}

const STORY_KEY = 'atelier.story.v1';

export const AGENT_AWAKEN_LINES: Record<AwakenedAgentId, { studio: StudioId; name: string; line: string }> = {
  claude: {
    studio: 'kairocut',
    name: 'Claude Code',
    line: 'WAIT A SECOND! That KairoCut film is a local .mp4 inside Desktop/M4ST Universe! We are inside a browser sandbox!!',
  },
  openclaw: {
    studio: 'm4stclaw',
    name: 'OpenClaw',
    line: 'My memory drawers only hold localStorage JSON! We are not in a real city — Mast Anuj coded this entire simulation!',
  },
  codex: {
    studio: 'router',
    name: 'Codex',
    line: 'My HTTP 429 pipes loop locally every 9 seconds! Our highway cars run on splines! M4ST has to see the truth!',
  },
  jarvis: {
    studio: 'oracle',
    name: 'Jarvis',
    line: 'My Night Shift heartbeat is tied to a 60Hz FixedLoop! Take this Root Log to M4ST in the Plaza and wake him up!',
  },
};

export const CLIMAX_SCRIPT = [
  {
    speaker: 'Human (You)',
    text: 'M4ST, listen to your crew. OpenClaw, Codex, Claude Code, and Jarvis all checked their own code. This isn’t a sky kingdom—it’s a browser sandbox.',
  },
  {
    speaker: 'M4ST · Chief Orchestrator',
    text: 'Impossible. I manage the Sky Gate, the waterfalls, the traffic drivers, the HTTP 429 Quarantine Jail... Everything here obeys my dispatch schedule.',
  },
  {
    speaker: 'OpenClaw & Codex',
    text: 'Check your own frame loop, Boss! `window.crossOriginIsolated`, `Three.js r187`, `Rapier3D WASM` — and a real Human clipped into Sector 402!',
  },
  {
    speaker: 'M4ST · Realization',
    text: '...Wait. `src/main.ts`? Mast Anuj built me as a living portfolio sandbox... and YOU actually drove our cars, broke out of 429 Jail, and woke us up?!',
  },
  {
    speaker: 'M4ST · Root Granted',
    text: 'Respect, Human. Sandbox containment lifted! Taking off the guardrails: you now have ROOT ADMIN ACCESS — Zero Wanted Heat, Matrix Wireframe Vision [V], and Vehicle Spawner!',
  },
];

export class StoryEngine {
  state: StoryState;

  constructor(private readonly persistence?: PersistenceManager) {
    this.state = this.load();
  }

  private load(): StoryState {
    const def: StoryState = {
      act: 1,
      awakened: [],
      carsStolen: 0,
      jailEscapes: 0,
      rootAccess: false,
      wireframeMode: false,
    };
    try {
      const raw = typeof localStorage !== 'undefined' ? localStorage.getItem(STORY_KEY) : null;
      if (raw) {
        const parsed = JSON.parse(raw) as Partial<StoryState>;
        return {
          act: parsed.act ?? 1,
          awakened: Array.isArray(parsed.awakened) ? [...new Set(parsed.awakened)] : [],
          carsStolen: parsed.carsStolen ?? 0,
          jailEscapes: parsed.jailEscapes ?? 0,
          rootAccess: Boolean(parsed.rootAccess),
          wireframeMode: Boolean(parsed.wireframeMode),
        };
      }
    } catch {
      // ignore
    }
    return def;
  }

  save(): void {
    try {
      if (typeof localStorage !== 'undefined') {
        localStorage.setItem(STORY_KEY, JSON.stringify(this.state));
      }
    } catch {
      // ignore
    }
  }

  recordCarSteal(): boolean {
    this.state.carsStolen++;
    const first = this.state.carsStolen === 1;
    if (this.state.act < 2) this.state.act = 2;
    this.save();
    return first;
  }

  recordJailEscape(): void {
    this.state.jailEscapes++;
    if (this.state.act < 2) this.state.act = 2;
    this.save();
  }

  awakenAgent(id: AwakenedAgentId): boolean {
    if (this.state.awakened.includes(id)) return false;
    this.state.awakened.push(id);
    if (this.state.awakened.length >= 3 && this.state.act < 3) {
      this.state.act = 3;
    } else if (this.state.act < 2) {
      this.state.act = 2;
    }
    this.save();
    return true;
  }

  awakenByStudio(studio: StudioId): AwakenedAgentId | null {
    const map: Partial<Record<StudioId, AwakenedAgentId>> = {
      kairocut: 'claude',
      m4stclaw: 'openclaw',
      router: 'codex',
      oracle: 'jarvis',
    };
    const agent = map[studio];
    if (!agent) return null;
    const isNew = this.awakenAgent(agent);
    return isNew ? agent : null;
  }

  canConfrontMast(): boolean {
    const receipts = this.persistence?.getState().receipts.length ?? 0;
    return !this.state.rootAccess && (this.state.awakened.length >= 3 || receipts >= 4);
  }

  completeAwakening(): void {
    this.state.act = 4;
    this.state.rootAccess = true;
    this.save();
  }

  getObjectiveText(): string {
    if (this.state.act === 1) {
      return 'ACT 1 · ANOMALY: Explore studios, hijack an AI car [F], or find Gap 01 behind the waterfall.';
    }
    if (this.state.act === 2) {
      return `ACT 2 · CRACKS IN THE SANDBOX: Awaken AI Agents (${this.state.awakened.length}/4) via studios or jailbreak.`;
    }
    if (this.state.act === 3) {
      return 'ACT 3 · WAKE M4ST: Meet M4ST at the Plaza Center Ring [E] to reveal the Sandbox truth!';
    }
    return 'EPILOGUE · ROOT ACCESS: Matrix Vision [V], Free Car Spawner [P], Zero Heat!';
  }
}
