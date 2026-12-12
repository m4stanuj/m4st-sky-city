import type { GiftId, StudioId, TreasureGapId } from './EventBus.ts';

export interface PosterRecord {
  id: string;
  film: string;
  time: number;
  image: string;
  goldFoil?: boolean;
  createdAt: string;
}

export interface VaultState {
  version: 2;
  receipts: StudioId[];
  gaps: TreasureGapId[];
  gifts: GiftId[];
  arcadeScores: Record<string, number>;
  activeCheats: {
    skymode: boolean;
    chaos: boolean;
    turbo: boolean;
    goldenTrail: boolean;
    cape: boolean;
    zeroHeat?: boolean;
  };
  muted: boolean;
  poster?: PosterRecord;
}

const VALID_STUDIOS: readonly StudioId[] = ['mast', 'm4stclaw', 'router', 'kairocut', 'oracle'];
const VAULT_KEY = 'atelier.vault.v2';
const RECEIPTS_V1_KEY = 'atelier.receipts.v1';
const MARQUEE_V1_KEY = 'atelier.marquee.v1';
const MUTE_KEY = 'atelier.mute';

export function createDefaultVault(): VaultState {
  return {
    version: 2,
    receipts: [],
    gaps: [],
    gifts: [],
    arcadeScores: {},
    activeCheats: {
      skymode: false,
      chaos: false,
      turbo: false,
      goldenTrail: false,
      cape: false,
      zeroHeat: false,
    },
    muted: false,
  };
}

export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

export class PersistenceManager {
  private state: VaultState;

  constructor(private readonly storage?: StorageLike) {
    this.state = this.load();
  }

  private readRaw(key: string): string | null {
    try {
      const store = this.storage ?? (typeof localStorage !== 'undefined' ? localStorage : undefined);
      return store ? store.getItem(key) : null;
    } catch {
      return null;
    }
  }

  private writeRaw(key: string, value: string): void {
    try {
      const store = this.storage ?? (typeof localStorage !== 'undefined' ? localStorage : undefined);
      store?.setItem(key, value);
    } catch {
      // Storage blocked (private mode / quota): keep running in-memory safely.
    }
  }

  private load(): VaultState {
    const base = createDefaultVault();
    const rawVault = this.readRaw(VAULT_KEY);
    if (rawVault) {
      try {
        const parsed = JSON.parse(rawVault) as Partial<VaultState>;
        if (parsed && parsed.version === 2) {
          base.receipts = (parsed.receipts ?? []).filter((r): r is StudioId => VALID_STUDIOS.includes(r));
          base.gaps = Array.isArray(parsed.gaps) ? [...new Set(parsed.gaps)] : [];
          base.gifts = Array.isArray(parsed.gifts) ? [...new Set(parsed.gifts)] : [];
          base.arcadeScores =
            parsed.arcadeScores && typeof parsed.arcadeScores === 'object' ? { ...parsed.arcadeScores } : {};
          if (parsed.activeCheats) {
            base.activeCheats = { ...base.activeCheats, ...parsed.activeCheats };
          }
          base.muted = Boolean(parsed.muted);
          if (parsed.poster?.image?.startsWith('data:image/')) {
            base.poster = parsed.poster;
          }
          return base;
        }
      } catch {
        // Corrupt JSON: recover cleanly using v1 keys or defaults.
      }
    }

    // Migrate v1 receipts + marquee + mute safely
    try {
      const r1 = JSON.parse(this.readRaw(RECEIPTS_V1_KEY) ?? '[]') as string[];
      base.receipts = r1.filter((r): r is StudioId => VALID_STUDIOS.includes(r as StudioId));
    } catch {
      // ignore
    }

    try {
      const m1 = JSON.parse(this.readRaw(MARQUEE_V1_KEY) ?? 'null') as {
        film?: string;
        time?: number;
        image?: string;
      } | null;
      if (m1?.film && Number.isFinite(m1.time) && m1.image?.startsWith('data:image/')) {
        base.poster = {
          id: `poster-${m1.film.toLowerCase()}-${Math.round((m1.time ?? 0) * 100)}`,
          film: m1.film,
          time: m1.time ?? 0,
          image: m1.image,
          createdAt: new Date().toISOString(),
        };
      }
    } catch {
      // ignore
    }

    base.muted = this.readRaw(MUTE_KEY) === 'true';
    this.save(base);
    return base;
  }

  getState(): VaultState {
    return this.state;
  }

  save(next?: VaultState): void {
    if (next) this.state = next;
    this.writeRaw(VAULT_KEY, JSON.stringify(this.state));
    this.writeRaw(RECEIPTS_V1_KEY, JSON.stringify(this.state.receipts));
    this.writeRaw(MUTE_KEY, String(this.state.muted));
    if (this.state.poster) {
      this.writeRaw(
        MARQUEE_V1_KEY,
        JSON.stringify({
          film: this.state.poster.film,
          time: this.state.poster.time,
          image: this.state.poster.image,
        }),
      );
    }
  }

  addReceipt(studio: StudioId): boolean {
    if (this.state.receipts.includes(studio)) return false;
    this.state.receipts.push(studio);
    this.save();
    return true;
  }

  removeReceipt(studio: StudioId): void {
    this.state.receipts = this.state.receipts.filter((r) => r !== studio);
    this.save();
  }

  unlockGap(gap: TreasureGapId, gift: GiftId): boolean {
    let changed = false;
    if (!this.state.gaps.includes(gap)) {
      this.state.gaps.push(gap);
      changed = true;
    }
    if (!this.state.gifts.includes(gift)) {
      this.state.gifts.push(gift);
      changed = true;
    }
    if (changed) this.save();
    return changed;
  }

  unlockGift(gift: GiftId): boolean {
    if (this.state.gifts.includes(gift)) return false;
    this.state.gifts.push(gift);
    this.save();
    return true;
  }

  recordScore(arcade: string, score: number): boolean {
    const prev = this.state.arcadeScores[arcade] ?? 0;
    if (score > prev) {
      this.state.arcadeScores[arcade] = score;
      this.save();
      return true;
    }
    return false;
  }

  setPoster(poster: PosterRecord): void {
    this.state.poster = poster;
    this.save();
  }

  setMuted(muted: boolean): void {
    this.state.muted = muted;
    this.save();
  }
}
