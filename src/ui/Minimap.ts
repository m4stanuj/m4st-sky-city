import type * as THREE from 'three';
import type { StudioId } from '../engine/core/EventBus.ts';
import type { ArcadeCabinetZone } from '../engine/world/CitadelAndCity.ts';
import type { StudioZone } from '../engine/world/SeamlessStudios.ts';
import type { VehicleInstance } from '../game/Vehicles.ts';

export class Minimap {
  private readonly ctx: CanvasRenderingContext2D;

  constructor(private readonly canvas: HTMLCanvasElement) {
    this.ctx = canvas.getContext('2d')!;
  }

  draw(
    playerPos: THREE.Vector3,
    camYaw: number,
    zones: StudioZone[],
    arcades: ArcadeCabinetZone[],
    vehicles: VehicleInstance[],
    receipts: StudioId[],
    cops: Array<{ x: number; z: number; active: boolean }> = [],
  ): void {
    const c = this.ctx;
    const w = this.canvas.width;
    const h = this.canvas.height;
    const cx = w / 2;
    const cy = h / 2;
    const scale = 1.65;

    c.clearRect(0, 0, w, h);
    c.save();
    c.beginPath();
    c.arc(cx, cy, cx - 2, 0, Math.PI * 2);
    c.clip();

    c.fillStyle = '#0f2725';
    c.fillRect(0, 0, w, h);

    // Rotate radar relative to camera yaw (GTA-style rotating radar)
    c.translate(cx, cy);
    c.rotate(camYaw);

    const toRadar = (wx: number, wz: number): [number, number] => [
      (wx - playerPos.x) * scale,
      (wz - playerPos.z) * scale,
    ];

    // Sky-Highway Ring
    const [ox, oy] = toRadar(0, 0);
    c.strokeStyle = '#335957';
    c.lineWidth = 10 * scale;
    c.beginPath();
    c.arc(ox, oy, 58 * scale, 0, Math.PI * 2);
    c.stroke();

    // Plaza & Bridge
    c.fillStyle = '#244d47';
    const [px, py] = toRadar(-8.4, -5);
    c.fillRect(px, py, 16.8 * scale, 21.5 * scale);
    const [bx, by] = toRadar(-3.1, 16.5);
    c.fillRect(bx, by, 6.2 * scale, 37 * scale);

    // Studios
    for (const z of zones) {
      const [sx, sy] = toRadar(z.center.x, z.center.z);
      const done = receipts.includes(z.id);
      c.fillStyle = done ? '#7bf4bb' : '#f6be61';
      c.fillRect(sx - 5, sy - 5, 10, 10);
    }

    // Arcade Strip
    for (const a of arcades) {
      const [ax, ay] = toRadar(a.pos.x, a.pos.z);
      c.fillStyle = '#ff7b6b';
      c.beginPath();
      c.arc(ax, ay, 3.5, 0, Math.PI * 2);
      c.fill();
    }

    // HTTP 429 Jail marker (x=24, z=-18)
    const [jx, jy] = toRadar(24, -18);
    c.fillStyle = '#ff3b30';
    c.fillRect(jx - 5, jy - 5, 10, 10);
    c.strokeStyle = '#fff5d8';
    c.lineWidth = 1.2;
    c.strokeRect(jx - 5, jy - 5, 10, 10);

    // Vehicles
    for (const v of vehicles) {
      const [vx, vy] = toRadar(v.pos.x, v.pos.z);
      c.fillStyle = v.kind === 'skiff' ? '#90f9de' : '#ff9f43';
      c.fillRect(vx - 3, vy - 3, 6, 6);
    }

    // Active Police-429 Cruisers (flashing red/blue blips)
    const copRed = Math.floor(performance.now() / 180) % 2 === 0;
    for (const cop of cops) {
      if (!cop.active) continue;
      const [cx2, cy2] = toRadar(cop.x, cop.z);
      c.fillStyle = copRed ? '#ff2b2b' : '#3596ff';
      c.beginPath();
      c.arc(cx2, cy2, 4.5, 0, Math.PI * 2);
      c.fill();
    }

    c.restore();

    // Player center chevron
    c.save();
    c.translate(cx, cy);
    c.fillStyle = '#fff5d8';
    c.beginPath();
    c.moveTo(0, -7);
    c.lineTo(5, 6);
    c.lineTo(0, 3);
    c.lineTo(-5, 6);
    c.closePath();
    c.fill();
    c.restore();

    // Outer brass bezel
    c.strokeStyle = '#d6b676';
    c.lineWidth = 3;
    c.beginPath();
    c.arc(cx, cy, cx - 2, 0, Math.PI * 2);
    c.stroke();
  }
}
