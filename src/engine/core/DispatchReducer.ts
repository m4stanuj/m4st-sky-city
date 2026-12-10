import type { StudioId } from './EventBus.ts';

export type DispatchPhase = 'idle' | 'working' | 'blocked_429' | 'completed';

export interface DispatchState {
  jobId: string;
  studio: StudioId | null;
  phase: DispatchPhase;
  progress: number;
  revision: number;
  retries: number;
  repaired: boolean;
  bundleId: 'relevant' | 'stale' | null;
  artifactId: string | null;
  processedCommandIds: string[];
}

export type DispatchCommand =
  | { id: string; type: 'START_JOB'; studio: StudioId }
  | { id: string; type: 'ADVANCE'; progress: number }
  | { id: string; type: 'CHOOSE_BUNDLE'; bundleId: 'relevant' | 'stale' }
  | { id: string; type: 'RETRY_PRIMARY' }
  | { id: string; type: 'OPEN_FALLBACK' }
  | { id: string; type: 'ATTACH_ARTIFACT'; artifactId: string }
  | { id: string; type: 'COMPLETE' }
  | { id: string; type: 'CANCEL' };

export function createDispatchState(): DispatchState {
  return {
    jobId: 'dispatch-402',
    studio: null,
    phase: 'idle',
    progress: 0,
    revision: 0,
    retries: 0,
    repaired: false,
    bundleId: null,
    artifactId: null,
    processedCommandIds: [],
  };
}

export function reduceDispatch(state: DispatchState, cmd: DispatchCommand): DispatchState {
  if (state.processedCommandIds.includes(cmd.id)) {
    return state;
  }
  const seen = [...state.processedCommandIds.slice(-31), cmd.id];

  switch (cmd.type) {
    case 'START_JOB':
      if (state.phase === 'working' || state.phase === 'blocked_429') return state;
      return {
        ...state,
        studio: cmd.studio,
        phase: 'working',
        progress: 0,
        retries: 0,
        revision: state.revision + 1,
        processedCommandIds: seen,
      };
    case 'ADVANCE': {
      if (state.phase !== 'working') return state;
      if (state.studio === 'router' && !state.repaired && cmd.progress >= 0.51) {
        return {
          ...state,
          phase: 'blocked_429',
          progress: 0.51,
          revision: state.revision + 1,
          processedCommandIds: seen,
        };
      }
      return {
        ...state,
        progress: Math.min(1, cmd.progress),
        processedCommandIds: seen,
      };
    }
    case 'CHOOSE_BUNDLE':
      return {
        ...state,
        bundleId: cmd.bundleId,
        revision: state.revision + 1,
        processedCommandIds: seen,
      };
    case 'RETRY_PRIMARY':
      if (state.phase !== 'blocked_429') return state;
      return {
        ...state,
        retries: state.retries + 1,
        revision: state.revision + 1,
        processedCommandIds: seen,
      };
    case 'OPEN_FALLBACK':
      if (state.phase !== 'blocked_429') return state;
      return {
        ...state,
        phase: 'working',
        repaired: true,
        progress: 0.635,
        revision: state.revision + 1,
        processedCommandIds: seen,
      };
    case 'ATTACH_ARTIFACT':
      return {
        ...state,
        artifactId: cmd.artifactId,
        revision: state.revision + 1,
        processedCommandIds: seen,
      };
    case 'COMPLETE':
      if (state.phase !== 'working') return state;
      return {
        ...state,
        phase: 'completed',
        progress: 1,
        revision: state.revision + 1,
        processedCommandIds: seen,
      };
    case 'CANCEL':
      return {
        ...state,
        studio: null,
        phase: 'idle',
        progress: 0,
        revision: state.revision + 1,
        processedCommandIds: seen,
      };
  }
}
