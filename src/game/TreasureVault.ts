import * as THREE from 'three';
import type { EventBus, GiftId, TreasureGapId } from '../engine/core/EventBus.ts';
import type { PersistenceManager } from '../engine/core/Persistence.ts';

export interface GapDefinition {
  id: TreasureGapId;
  gift: GiftId;
  title: string;
  giftLabel: string;
  pos?: THREE.Vector3;
  radius?: number;
  hint: string;
}

export const TREASURE_GAPS: GapDefinition[] = [
  {
    id: 'waterfall_spray',
    gift: 'golden_trail',
    title: 'Gap 01 · Behind the Spray',
    giftLabel: 'Golden Skiff Trail + Collector Blueprint Pack',
    pos: new THREE.Vector3(7.85, 1.2, 35.6),
    radius: 2.3,
    hint: 'Cross the side stone ledge beside the bridge waterfall and slip behind the falling water.',
  },
  {
    id: 'brass_crown',
    gift: 'skymode',
    title: 'Gap 02 · The Brass Crown',
    giftLabel: 'SKYMODE Low-Gravity Jump + Phonk Radio',
    pos: new THREE.Vector3(1.68, 11.4, -12.57),
    radius: 2.8,
    hint: 'Climb the West Brass Scaffold up onto the Workshop Roof and scale the Observatory Dome.',
  },
  {
    id: 'router_tunnel',
    gift: 'turbo_dash',
    title: 'Gap 03 · 429 Bypass Tunnel',
    giftLabel: 'Turbo Dash (Shift+Q) + Architect Cheat-Sheet',
    pos: new THREE.Vector3(16.3, 1.2, 13.6),
    radius: 2.0,
    hint: 'Inside mast-llm-router, inspect behind the red fallback server rack on the far right.',
  },
  {
    id: 'frame_402',
    gift: 'gold_poster',
    title: 'Gap 04 · Frame 402 Secret',
    giftLabel: 'Gold-Foil Collector Poster Stamp',
    hint: 'Scrub the KairoCut projector near 04.02s and hang the hidden frame.',
  },
  {
    id: 'terminal_backdoor',
    gift: 'chaos_mode',
    title: 'Gap 05 · Terminal Backdoor',
    giftLabel: 'Big-Head Chaos Mode + Builder Vault',
    hint: 'Enter the Konami Code (↑↑↓↓←→←→BA) or run `sudo gift` inside the M4ST Phone CLI [P].',
  },
];

export const GIFT_DESCRIPTIONS: Record<GiftId, { name: string; desc: string }> = {
  golden_trail: { name: 'Golden Trail', desc: 'Shining gold dust footsteps & skiff trail' },
  skymode: { name: 'SKYMODE Cheat', desc: 'Low-gravity high jumps across rooftops' },
  turbo_dash: { name: 'Turbo Dash', desc: 'Press [Q] while moving for an instant burst dash' },
  gold_poster: { name: 'Gold-Foil Poster', desc: 'Collector holographic stamp on KairoCut posters' },
  chaos_mode: { name: 'Big-Head Chaos', desc: 'Oversized bobblehead mode & Builder Vault unlocked' },
  phonk_radio: { name: 'Phonk Bass Radio', desc: 'Unlocked S-Rank Phonk channel on M4ST Phone' },
  champion_cape: { name: 'Champion Cape', desc: 'Crimson arena cape equipped on avatar' },
  desi_soundboard: { name: 'Desi Soundboard', desc: 'Viral meme soundboard unlocked on M4ST Phone' },
  sky_key: { name: 'The Sky Key (Master)', desc: 'VIP Plaza Skiff Pad + Explorer Certificate unlocked!' },
};

export class TreasureVault {
  private readonly beacons = new Map<TreasureGapId, THREE.Mesh>();

  constructor(
    scene: THREE.Scene,
    private readonly persistence: PersistenceManager,
    private readonly bus: EventBus,
  ) {
    // Place glowing collectible brass/mint relics at physical Gap locations
    const geo = new THREE.OctahedronGeometry(0.42, 0);
    for (const gap of TREASURE_GAPS) {
      if (!gap.pos) continue;
      const mat = new THREE.MeshStandardMaterial({
        color: 0xffd56b,
        emissive: 0xffaa2b,
        emissiveIntensity: 0.9,
        roughness: 0.25,
        metalness: 0.65,
      });
      const mesh = new THREE.Mesh(geo, mat);
      mesh.position.copy(gap.pos);
      mesh.visible = !this.persistence.getState().gaps.includes(gap.id);
      scene.add(mesh);
      this.beacons.set(gap.id, mesh);
    }
  }

  unlockGap(gapId: TreasureGapId): void {
    const def = TREASURE_GAPS.find((g) => g.id === gapId);
    if (!def) return;
    const isNew = this.persistence.unlockGap(def.id, def.gift);
    const beacon = this.beacons.get(gapId);
    if (beacon) beacon.visible = false;

    if (isNew) {
      const state = this.persistence.getState();
      if (def.gift === 'golden_trail') state.activeCheats.goldenTrail = true;
      if (def.gift === 'skymode') state.activeCheats.skymode = true;
      if (def.gift === 'turbo_dash') state.activeCheats.turbo = true;
      if (def.gift === 'chaos_mode') state.activeCheats.chaos = true;
      this.persistence.save();

      this.bus.emit('treasure:unlock', { gap: def.id, gift: def.gift, title: def.title });
      this.bus.emit('toast:show', {
        title: `TREASURE FOUND: ${def.title}`,
        detail: `Gift Unlocked -> ${def.giftLabel}`,
        kind: 'gift',
      });
      this.checkMasterKey();
    }
  }

  unlockArcadeGift(gift: GiftId, source: string): void {
    const isNew = this.persistence.unlockGift(gift);
    if (isNew) {
      const state = this.persistence.getState();
      if (gift === 'champion_cape') state.activeCheats.cape = true;
      this.persistence.save();
      const info = GIFT_DESCRIPTIONS[gift];
      this.bus.emit('gift:unlock', { gift, title: info.name, source });
      this.bus.emit('toast:show', {
        title: `GIFT UNLOCKED: ${info.name}`,
        detail: `${info.desc} (${source})`,
        kind: 'gift',
      });
      this.checkMasterKey();
    }
  }

  checkMasterKey(): void {
    const s = this.persistence.getState();
    if (s.receipts.length >= 5 && s.gaps.length >= 5 && !s.gifts.includes('sky_key')) {
      this.persistence.unlockGift('sky_key');
      this.bus.emit('gift:unlock', {
        gift: 'sky_key',
        title: 'THE SKY KEY',
        source: '5/5 Studios + 5/5 Treasure Gaps',
      });
      this.bus.emit('toast:show', {
        title: 'MASTER MILESTONE: THE SKY KEY!',
        detail: 'VIP Plaza Skiff Pad activated + Explorer Blueprint unlocked in M4ST Phone [P]!',
        kind: 'gift',
      });
    }
  }

  update(time: number, playerPos: THREE.Vector3): void {
    for (const gap of TREASURE_GAPS) {
      const mesh = this.beacons.get(gap.id);
      if (!mesh || !mesh.visible || !gap.pos) continue;
      mesh.rotation.y = time * 2.1;
      mesh.position.y = gap.pos.y + Math.sin(time * 3.1) * 0.14;
      if (playerPos.distanceTo(gap.pos) < (gap.radius ?? 2.2)) {
        this.unlockGap(gap.id);
      }
    }
  }
}

export function downloadBlueprintPack(stateSummary: { receipts: number; gaps: number; gifts: number }): void {
  const svg = `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="720" viewBox="0 0 1200 720">
  <rect width="1200" height="720" fill="#112b28"/>
  <rect x="28" y="28" width="1144" height="664" fill="none" stroke="#e4b767" stroke-width="3"/>
  <text x="70" y="98" fill="#f7e8bd" font-family="Georgia,serif" font-size="44" font-weight="bold">M4ST SKY-CITY · COLLECTOR BLUEPRINT</text>
  <text x="70" y="138" fill="#8fe8cf" font-family="monospace" font-size="18">ARCHITECT: MAST ANUJ (@m4stanuj) · DISPATCH 402 VAULT ARTIFACT</text>
  <circle cx="600" cy="400" r="210" fill="none" stroke="#41857e" stroke-width="6" stroke-dasharray="12 8"/>
  <circle cx="600" cy="400" r="110" fill="none" stroke="#e4b767" stroke-width="2"/>
  <rect x="520" y="320" width="160" height="160" fill="#18433c" stroke="#f7e8bd" stroke-width="2"/>
  <text x="600" y="408" text-anchor="middle" fill="#f7e8bd" font-family="Georgia" font-size="22">CITADEL CORE</text>
  <text x="70" y="650" fill="#f7e8bd" font-family="monospace" font-size="20">STUDIOS: ${stateSummary.receipts}/5   ·   TREASURE GAPS: ${stateSummary.gaps}/5   ·   GIFTS: ${stateSummary.gifts}</text>
</svg>`;
  const blob = new Blob([svg], { type: 'image/svg+xml' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = 'M4ST-Sky-City-Blueprint.svg';
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
