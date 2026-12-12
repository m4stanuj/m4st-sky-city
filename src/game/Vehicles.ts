import * as THREE from 'three';
import type { RadioStation } from '../engine/audio/SpatialAudio.ts';
import type { PhysicsWorld } from '../engine/physics/PhysicsWorld.ts';
import { attachGlbTo } from '../engine/world/ModelLibrary.ts';

export type VehicleKind = 'skiff' | 'car';

export interface VehicleInstance {
  kind: VehicleKind;
  name: string;
  radioStation: Exclude<RadioStation, 'off'>;
  root: THREE.Group;
  bodyMesh: THREE.Group;
  pos: THREE.Vector3;
  vel: THREE.Vector3;
  yaw: number;
  speed: number;
  headlights: THREE.SpotLight[];
  trailMesh: THREE.Points;
  trailData: Float32Array;
  trailIdx: number;
}

export interface VehicleImpact {
  intensity: number;
  kind: 'wall' | 'car' | 'prop' | 'stunt';
  other?: VehicleInstance;
}

export class VehiclesManager {
  readonly vehicles: VehicleInstance[] = [];
  activeVehicle: VehicleInstance | null = null;
  private airTime = 0;
  private readonly smokeGeo: THREE.BufferGeometry;
  private readonly sparkPos = new Float32Array(28 * 3);
  private readonly sparkVel: THREE.Vector3[] = Array.from({ length: 28 }, () => new THREE.Vector3());
  private readonly sparkMesh: THREE.Points;
  private sparkLife = 0;

  constructor(scene: THREE.Scene) {
    this.smokeGeo = new THREE.BufferGeometry();

    const sGeo = new THREE.BufferGeometry();
    sGeo.setAttribute('position', new THREE.BufferAttribute(this.sparkPos, 3));
    this.sparkMesh = new THREE.Points(
      sGeo,
      new THREE.PointsMaterial({ color: 0xffc64d, size: 0.34, transparent: true, opacity: 0.95 }),
    );
    this.sparkMesh.visible = false;
    this.sparkMesh.frustumCulled = false;
    scene.add(this.sparkMesh);

    // 1. M4ST Hover-Skiff docked by Sky Gate / Courtyard
    this.vehicles.push(this.buildSkiff(scene, new THREE.Vector3(3.4, 0.72, 14.5)));
    // 2. Apex GT Cyber-Coupe parked at the Highway Bridge Entrance
    this.vehicles.push(this.buildCar(scene, new THREE.Vector3(-3.2, 0.65, 51.0)));
  }

  private buildSkiff(scene: THREE.Scene, spawn: THREE.Vector3): VehicleInstance {
    const root = new THREE.Group();
    root.position.copy(spawn);
    const bodyMesh = new THREE.Group();
    root.add(bodyMesh);

    const brass = new THREE.MeshStandardMaterial({ color: 0xe6b45c, roughness: 0.35, metalness: 0.55 });
    const teal = new THREE.MeshStandardMaterial({ color: 0x2f756e, roughness: 0.55, metalness: 0.15 });
    const glow = new THREE.MeshStandardMaterial({
      color: 0x90f9de,
      emissive: 0x43d9ba,
      emissiveIntensity: 1.1,
    });

    const hull = new THREE.Mesh(new THREE.BoxGeometry(1.55, 0.28, 3.1), teal);
    hull.castShadow = true;
    const nose = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.22, 0.8), brass);
    nose.position.set(0, 0.04, -1.7);
    const cockpit = new THREE.Mesh(new THREE.BoxGeometry(1.0, 0.35, 1.3), glow);
    cockpit.position.set(0, 0.24, 0.1);
    bodyMesh.add(hull, nose, cockpit);

    for (const side of [-1, 1]) {
      const wing = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.1, 1.1), brass);
      wing.position.set(side * 1.15, 0.02, 0.4);
      wing.rotation.z = side * -0.14;
      const thruster = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.2, 0.4, 10), glow);
      thruster.rotation.x = Math.PI / 2;
      thruster.position.set(side * 0.55, 0, 1.65);
      bodyMesh.add(wing, thruster);
    }

    const head = new THREE.SpotLight(0xfff1c4, 3.2, 42, 0.55, 0.45);
    head.position.set(0, 0.35, -1.7);
    head.target.position.set(0, -0.4, -12);
    head.userData.keepOnGlb = true;
    head.target.userData.keepOnGlb = true;
    bodyMesh.add(head, head.target);
    attachGlbTo('race-future.glb', bodyMesh, { targetLength: 4.1, yawOffset: Math.PI, baseY: -0.32 });

    const trailData = new Float32Array(30 * 3);
    const tGeo = this.smokeGeo.clone();
    tGeo.setAttribute('position', new THREE.BufferAttribute(trailData, 3));
    const trailMesh = new THREE.Points(
      tGeo,
      new THREE.PointsMaterial({ color: 0xffd56b, size: 0.22, transparent: true, opacity: 0.85 }),
    );
    trailMesh.frustumCulled = false;

    scene.add(root, trailMesh);
    return {
      kind: 'skiff',
      name: 'M4ST Hover-Skiff',
      radioStation: 'cyber',
      root,
      bodyMesh,
      pos: spawn.clone(),
      vel: new THREE.Vector3(),
      yaw: Math.PI,
      speed: 0,
      headlights: [head],
      trailMesh,
      trailData,
      trailIdx: 0,
    };
  }

  private buildCar(scene: THREE.Scene, spawn: THREE.Vector3): VehicleInstance {
    const root = new THREE.Group();
    root.position.copy(spawn);
    const bodyMesh = new THREE.Group();
    root.add(bodyMesh);

    const paint = new THREE.MeshStandardMaterial({ color: 0xd95f44, roughness: 0.28, metalness: 0.6 });
    const glass = new THREE.MeshStandardMaterial({ color: 0x162b33, roughness: 0.15, metalness: 0.4 });
    const tireMat = new THREE.MeshStandardMaterial({ color: 0x181c20, roughness: 0.9 });
    const brass = new THREE.MeshStandardMaterial({ color: 0xe6b65c, roughness: 0.4, metalness: 0.5 });

    const chassis = new THREE.Mesh(new THREE.BoxGeometry(1.95, 0.58, 4.2), paint);
    chassis.position.y = 0.12;
    chassis.castShadow = true;
    const cabin = new THREE.Mesh(new THREE.BoxGeometry(1.62, 0.52, 2.05), glass);
    cabin.position.set(0, 0.62, 0.15);
    cabin.castShadow = true;
    const spoiler = new THREE.Mesh(new THREE.BoxGeometry(1.88, 0.08, 0.35), brass);
    spoiler.position.set(0, 0.62, 1.92);
    bodyMesh.add(chassis, cabin, spoiler);

    const wheelGeo = new THREE.CylinderGeometry(0.36, 0.36, 0.26, 14);
    wheelGeo.rotateZ(Math.PI / 2);
    for (const wx of [-0.95, 0.95]) {
      for (const wz of [-1.32, 1.32]) {
        const w = new THREE.Mesh(wheelGeo, tireMat);
        w.position.set(wx, -0.18, wz);
        bodyMesh.add(w);
      }
    }

    const head = new THREE.SpotLight(0xfff5d8, 4.0, 55, 0.6, 0.4);
    head.position.set(0, 0.25, -2.05);
    head.target.position.set(0, -0.35, -14);
    head.userData.keepOnGlb = true;
    head.target.userData.keepOnGlb = true;
    bodyMesh.add(head, head.target);
    attachGlbTo('sedan-sports.glb', bodyMesh, { targetLength: 4.35, yawOffset: Math.PI, baseY: -0.52 });

    const trailData = new Float32Array(30 * 3);
    const tGeo = this.smokeGeo.clone();
    tGeo.setAttribute('position', new THREE.BufferAttribute(trailData, 3));
    const trailMesh = new THREE.Points(
      tGeo,
      new THREE.PointsMaterial({ color: 0xd9e4e8, size: 0.28, transparent: true, opacity: 0.45 }),
    );
    trailMesh.frustumCulled = false;

    scene.add(root, trailMesh);
    return {
      kind: 'car',
      name: 'Apex GT Cyber-Coupe',
      radioStation: 'phonk',
      root,
      bodyMesh,
      pos: spawn.clone(),
      vel: new THREE.Vector3(),
      yaw: Math.PI,
      speed: 0,
      headlights: [head],
      trailMesh,
      trailData,
      trailIdx: 0,
    };
  }

  findNearest(
    pos: THREE.Vector3,
    maxDist = 3.8,
    extraVehicles: VehicleInstance[] = [],
  ): VehicleInstance | null {
    let best: VehicleInstance | null = null;
    let bestD = maxDist;
    for (const v of [...this.vehicles, ...extraVehicles]) {
      const d = v.pos.distanceTo(pos);
      if (d < bestD) {
        bestD = d;
        best = v;
      }
    }
    return best;
  }

  adoptVehicle(v: VehicleInstance): void {
    if (!this.vehicles.includes(v)) {
      this.vehicles.push(v);
    }
    this.activeVehicle = v;
  }

  spawnVehicleNear(kind: VehicleKind, x: number, z: number): void {
    const target = kind === 'skiff' ? this.vehicles[0] : this.vehicles[1];
    if (!target) return;
    target.pos.set(x, 0.85, z);
    target.vel.set(0, 0, 0);
    target.speed = 0;
  }

  teleportActiveToPlaza(): void {
    const skiff = this.vehicles[0];
    if (!skiff) return;
    skiff.pos.set(0, 0.72, 4.3);
    skiff.vel.set(0, 0, 0);
    skiff.speed = 0;
  }

  private spawnSparks(origin: THREE.Vector3, count = 24): void {
    this.sparkLife = 0.42;
    this.sparkMesh.visible = true;
    for (let i = 0; i < 28; i++) {
      const k = i * 3;
      if (i < count) {
        this.sparkPos[k] = origin.x + (Math.random() - 0.5) * 0.8;
        this.sparkPos[k + 1] = origin.y + 0.45;
        this.sparkPos[k + 2] = origin.z + (Math.random() - 0.5) * 0.8;
        this.sparkVel[i].set((Math.random() - 0.5) * 14, 3 + Math.random() * 8, (Math.random() - 0.5) * 14);
      } else {
        this.sparkPos[k + 1] = -999;
      }
    }
    this.sparkMesh.geometry.attributes.position.needsUpdate = true;
  }

  update(
    throttle: number,
    steer: number,
    boost: boolean,
    physics: PhysicsWorld,
    nightFactor: number,
    goldenTrail: boolean,
    dt: number,
    otherVehicles: VehicleInstance[] = [],
    onImpact?: (impact: VehicleImpact) => void,
  ): void {
    if (this.sparkLife > 0) {
      this.sparkLife -= dt;
      for (let i = 0; i < 28; i++) {
        this.sparkVel[i].y -= 24 * dt;
        this.sparkPos[i * 3] += this.sparkVel[i].x * dt;
        this.sparkPos[i * 3 + 1] += this.sparkVel[i].y * dt;
        this.sparkPos[i * 3 + 2] += this.sparkVel[i].z * dt;
      }
      this.sparkMesh.geometry.attributes.position.needsUpdate = true;
      (this.sparkMesh.material as THREE.PointsMaterial).opacity = Math.max(0, this.sparkLife * 2.2);
      if (this.sparkLife <= 0) this.sparkMesh.visible = false;
    }

    for (const v of this.vehicles) {
      const driven = v === this.activeVehicle;
      for (const h of v.headlights) {
        h.intensity = driven || nightFactor > 0.35 ? 3.8 : 0.4;
      }

      if (driven) {
        const accel = v.kind === 'skiff' ? 28 : 26;
        const maxSpeed = boost ? (v.kind === 'skiff' ? 38 : 34) : v.kind === 'skiff' ? 26 : 24;

        v.speed += throttle * accel * dt;
        v.speed *= Math.exp(-(throttle === 0 ? 1.8 : 0.45) * dt);
        v.speed = THREE.MathUtils.clamp(v.speed, -10, maxSpeed);

        const turnRate = v.kind === 'skiff' ? 2.4 : 2.1 * Math.min(1, Math.abs(v.speed) / 4);
        const dirSign = v.speed >= -0.1 ? 1 : -1;
        v.yaw -= steer * turnRate * dirSign * dt;

        const fwdX = -Math.sin(v.yaw);
        const fwdZ = -Math.cos(v.yaw);

        // Collision check ahead using Rapier raycast
        const lookAhead = Math.abs(v.speed) * dt + 1.9;
        const moveSign = v.speed >= 0 ? 1 : -1;
        const wallHit = physics.raycast(
          v.pos.x,
          v.pos.y + 0.45,
          v.pos.z,
          fwdX * moveSign,
          0,
          fwdZ * moveSign,
          lookAhead,
          true,
        );

        if (wallHit !== null && wallHit < 1.85) {
          const hitSpeed = Math.abs(v.speed);
          if (hitSpeed > 4.2) {
            const intensity = Math.min(1.4, hitSpeed / 18);
            this.spawnSparks(v.pos, 24);
            onImpact?.({ intensity, kind: 'wall' });
          }
          v.speed *= -0.38;
        } else {
          v.pos.x += fwdX * v.speed * dt;
          v.pos.z += fwdZ * v.speed * dt;
        }

        // Vehicle-to-Vehicle collision check against AI traffic & parked rides
        for (const other of otherVehicles) {
          if (other === v) continue;
          const dx = v.pos.x - other.pos.x;
          const dz = v.pos.z - other.pos.z;
          const dist = Math.hypot(dx, dz);
          if (dist > 0.01 && dist < 2.95) {
            const nx = dx / dist;
            const nz = dz / dist;
            const push = (2.95 - dist) * 0.65;
            v.pos.x += nx * push;
            v.pos.z += nz * push;
            const relSpeed = Math.abs(v.speed);
            if (relSpeed > 3.5) {
              this.spawnSparks(v.pos, 28);
              onImpact?.({ intensity: Math.min(1.45, relSpeed / 15), kind: 'car', other });
              v.speed *= -0.45;
            }
          }
        }

        // Hover / ground raycast
        const groundHit = physics.raycast(v.pos.x, v.pos.y + 2.2, v.pos.z, 0, -1, 0, 12, true);
        if (groundHit !== null) {
          if (this.airTime > 0.55) {
            onImpact?.({ intensity: this.airTime, kind: 'stunt' });
          }
          this.airTime = 0;
          const targetY = v.pos.y + 2.2 - groundHit + (v.kind === 'skiff' ? 0.85 : 0.56);
          v.pos.y = THREE.MathUtils.lerp(v.pos.y, targetY, 1 - Math.exp(-12 * dt));
          v.vel.y = 0;
        } else if (v.kind === 'skiff') {
          this.airTime += dt;
          // Hover-Skiff glides across gaps between sky islands!
          v.vel.y = boost ? 3.5 : -0.35;
          v.pos.y += v.vel.y * dt;
        } else {
          this.airTime += dt;
          v.vel.y -= 18 * dt;
          v.pos.y += v.vel.y * dt;
        }

        if (v.pos.y < -22) {
          v.pos.set(0, 1.5, 14.5);
          v.speed = 0;
          v.vel.set(0, 0, 0);
        }

        // Heavy Physics Illusion: separate visual chassis pitch & roll
        const targetRoll = -steer * Math.min(0.24, Math.abs(v.speed) * 0.012);
        const targetPitch = throttle * 0.055;
        v.bodyMesh.rotation.z = THREE.MathUtils.lerp(
          v.bodyMesh.rotation.z,
          targetRoll,
          1 - Math.exp(-8 * dt),
        );
        v.bodyMesh.rotation.x = THREE.MathUtils.lerp(
          v.bodyMesh.rotation.x,
          targetPitch,
          1 - Math.exp(-8 * dt),
        );

        // Smash dynamic Rapier props near vehicle!
        for (const prop of physics.dynamicProps) {
          const p = prop.body.translation();
          const d = Math.hypot(p.x - v.pos.x, p.z - v.pos.z);
          if (d < 2.4 && Math.abs(v.speed) > 2.5) {
            prop.body.applyImpulse(
              { x: fwdX * Math.abs(v.speed) * 3.8, y: 18, z: fwdZ * Math.abs(v.speed) * 3.8 },
              true,
            );
            onImpact?.({ intensity: Math.min(0.85, Math.abs(v.speed) / 22), kind: 'prop' });
          }
        }
      } else {
        v.speed *= Math.exp(-3 * dt);
        v.bodyMesh.rotation.z = THREE.MathUtils.lerp(v.bodyMesh.rotation.z, 0, 1 - Math.exp(-6 * dt));
        v.bodyMesh.rotation.x = THREE.MathUtils.lerp(v.bodyMesh.rotation.x, 0, 1 - Math.exp(-6 * dt));
      }

      v.root.position.copy(v.pos);
      v.root.rotation.y = v.yaw;

      // Update trail / tire smoke
      if (v.kind === 'skiff' && goldenTrail) {
        (v.trailMesh.material as THREE.PointsMaterial).color.setHex(0xffd56b);
      }
      if (driven && Math.abs(v.speed) > 4) {
        const idx = v.trailIdx * 3;
        v.trailData[idx] = v.pos.x + (Math.random() - 0.5) * 0.5;
        v.trailData[idx + 1] = v.pos.y - 0.1;
        v.trailData[idx + 2] = v.pos.z + (Math.random() - 0.5) * 0.5;
        v.trailIdx = (v.trailIdx + 1) % 30;
        v.trailMesh.geometry.attributes.position.needsUpdate = true;
        v.trailMesh.visible = true;
      }
    }
  }
}
