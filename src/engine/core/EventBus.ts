export type StudioId = 'mast' | 'm4stclaw' | 'router' | 'kairocut' | 'oracle';

export type TreasureGapId =
  | 'waterfall_spray'
  | 'brass_crown'
  | 'router_tunnel'
  | 'frame_402'
  | 'terminal_backdoor';

export type GiftId =
  | 'golden_trail'
  | 'skymode'
  | 'turbo_dash'
  | 'gold_poster'
  | 'chaos_mode'
  | 'phonk_radio'
  | 'champion_cape'
  | 'desi_soundboard'
  | 'sky_key';

export type ArcadeId = 'huss' | 'kursi' | 'scam' | 'toybox';

export type EngineEvents = {
  'studio:complete': { studio: StudioId; artifactId?: string };
  'poster:saved': { film: string; time: number; image: string; goldFoil?: boolean };
  'treasure:unlock': { gap: TreasureGapId; gift: GiftId; title: string };
  'gift:unlock': { gift: GiftId; title: string; source: string };
  'arcade:open': { arcade: ArcadeId };
  'arcade:close': { arcade: ArcadeId; score?: number; won?: boolean };
  'zone:change': { zone: string; indoors: boolean };
  'vehicle:enter': { kind: 'skiff' | 'car' };
  'vehicle:exit': { kind: 'skiff' | 'car' };
  'weather:change': { weather: 'clear' | 'rain'; timeOfDay: number };
  'cheat:toggle': { cheat: 'skymode' | 'chaos' | 'turbo'; enabled: boolean };
  'toast:show': { title: string; detail: string; kind?: 'info' | 'gift' | 'warn' };
  'journal:open': { slug?: string };
  'flight:replay': Record<string, never>;
  'studio:replay': { studio: StudioId };
  'studio:visit': { studio: StudioId };
  'ui:sync': Record<string, never>;
};

type Handler<T> = (payload: T) => void;

export class EventBus {
  private readonly listeners = new Map<keyof EngineEvents, Set<Handler<never>>>();

  on<K extends keyof EngineEvents>(event: K, handler: Handler<EngineEvents[K]>): () => void {
    let set = this.listeners.get(event);
    if (!set) {
      set = new Set();
      this.listeners.set(event, set);
    }
    set.add(handler as Handler<never>);
    return () => {
      set?.delete(handler as Handler<never>);
    };
  }

  emit<K extends keyof EngineEvents>(event: K, payload: EngineEvents[K]): void {
    const set = this.listeners.get(event);
    if (!set) return;
    for (const handler of set) {
      (handler as Handler<EngineEvents[K]>)(payload);
    }
  }
}
