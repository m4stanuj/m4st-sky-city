import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { type AgentPetInstance, buildAgentPet } from './AgentPets.ts';

export interface GuideTarget {
  x: number;
  y: number;
  z: number;
  workProgress: number;
  playerPos: THREE.Vector3;
  isFlight: boolean;
  flightY: number;
  reducedMotion: boolean;
  lookAtPlayer: boolean;
}

function makeMat(color: string | number, roughness = 0.75, metalness = 0): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({ color, roughness, metalness });
}

function labelSprite(name: string, accent: string, y: number): THREE.Sprite {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 58;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#1f3b40';
  ctx.fillRect(24, 4, 208, 49);
  ctx.strokeStyle = accent;
  ctx.lineWidth = 3;
  ctx.strokeRect(25.5, 5.5, 205, 46);
  ctx.fillStyle = '#fff2cb';
  ctx.font = 'bold 25px Georgia';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(name, 128, 29);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, depthWrite: false, fog: true }));
  sp.position.set(0, y, 0);
  sp.scale.set(1.37, 0.31, 1);
  return sp;
}

export class ActorsSystem {
  readonly guideRoot = new THREE.Group();
  private readonly guideBody = new THREE.Group();
  private readonly skiff = new THREE.Group();
  private guideHead?: THREE.Object3D;
  private guideHalo?: THREE.Object3D;
  private guideEyes?: THREE.Object3D;
  private guideYaw = 0;
  private guideStride = 0;

  // Ring-2 instanced crowd walkers on Sky-Highway sidewalks (GPU illusion)
  private readonly crowdMesh: THREE.InstancedMesh;
  private readonly crowdCount = 48;
  private readonly scratchObj = new THREE.Object3D();

  // Ring-1 named couriers rendered with sculpted 3D Pet Models!
  private readonly couriers: Array<{
    pet: AgentPetInstance;
    x0: number;
    z0: number;
    x1: number;
    z1: number;
    delay: number;
  }> = [];

  constructor(scene: THREE.Scene) {
    // 1. M4ST Companion Guide (loads authored ./assets/m4st-pet.glb with fallback)
    this.guideRoot.position.set(0.8, 0, 7);
    this.guideRoot.name = 'M4ST Guide';
    this.guideRoot.userData.guide = true;
    scene.add(this.guideRoot);
    this.guideRoot.add(this.guideBody, this.skiff);
    this.guideRoot.add(labelSprite('M4ST', '#ddbb72', 1.88));

    const brass = makeMat('#dbaa51', 0.45, 0.35);
    const teal = makeMat('#4f9191');
    const ink = makeMat('#222f54');
    const cloud = makeMat('#909de6');

    const hull = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.14, 0.85), brass);
    hull.position.y = -0.04;
    const deck = new THREE.Mesh(new THREE.BoxGeometry(1.2, 0.1, 0.72), teal);
    deck.position.y = 0.03;
    this.skiff.add(hull, deck);
    this.skiff.visible = false;

    const fallback = new THREE.Group();
    const torso = new THREE.Mesh(new THREE.SphereGeometry(0.45, 14, 10), cloud);
    torso.position.y = 0.85;
    const headFallback = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.3, 0.32), ink);
    headFallback.position.set(0, 1.25, 0.12);
    const haloFallback = new THREE.Mesh(new THREE.TorusGeometry(0.32, 0.03, 8, 24), brass);
    haloFallback.rotation.x = Math.PI / 2;
    haloFallback.position.y = 1.62;
    fallback.add(torso, headFallback, haloFallback);
    this.guideBody.add(fallback);

    new GLTFLoader().load(
      './assets/m4st-pet.glb',
      ({ scene: model }) => {
        model.scale.setScalar(0.77);
        model.position.y = 0.59;
        model.traverse((obj) => {
          if (!(obj as THREE.Mesh).isMesh) return;
          const m = obj as THREE.Mesh;
          m.castShadow = true;
          m.receiveShadow = true;
          const mat = m.material as THREE.MeshStandardMaterial;
          if (mat.emissive && (m.name.includes('Eyes') || m.name.includes('LED'))) {
            mat.emissive = new THREE.Color('#2dafa2');
            mat.emissiveIntensity = 0.75;
          }
        });
        this.guideHead = model.getObjectByName('Head');
        this.guideHalo = model.getObjectByName('Halo');
        this.guideEyes = model.getObjectByName('VisorEyes');
        const tablet = model.getObjectByName('Tablet');
        if (tablet) tablet.visible = false;
        fallback.visible = false;
        this.guideBody.add(model);
      },
      undefined,
      () => {
        // Fallback retained silently
      },
    );

    // 2. Sculpted 3D Pet Couriers patrolling the Courtyard
    const courierDefs: Array<{
      kind: 'codex' | 'openclaw';
      name: string;
      x0: number;
      z0: number;
      x1: number;
      z1: number;
      delay: number;
    }> = [
      { kind: 'codex', name: 'Codex · Pet', x0: -4.8, z0: 6.5, x1: -3.2, z1: 2.0, delay: 0 },
      { kind: 'openclaw', name: 'Molty · OpenClaw', x0: 4.8, z0: 7.1, x1: 3.3, z1: 0.7, delay: 4.5 },
    ];
    for (const def of courierDefs) {
      const pet = buildAgentPet(def.kind, def.name);
      scene.add(pet.root);
      this.couriers.push({
        pet,
        x0: def.x0,
        z0: def.z0,
        x1: def.x1,
        z1: def.z1,
        delay: def.delay,
      });
    }

    // 3. Ring-2 GPU-Instanced Crowd Walkers on Outer Sky-Highway Sidewalks
    const crowdGeo = new THREE.CapsuleGeometry(0.22, 0.75, 4, 8);
    const crowdMat = new THREE.MeshStandardMaterial({ color: 0x628c88, roughness: 0.75 });
    this.crowdMesh = new THREE.InstancedMesh(crowdGeo, crowdMat, this.crowdCount);
    this.crowdMesh.castShadow = false;
    this.crowdMesh.receiveShadow = true;
    for (let i = 0; i < this.crowdCount; i++) {
      this.crowdMesh.setColorAt(i, new THREE.Color().setHSL((i * 0.17) % 1, 0.42, 0.58));
    }
    if (this.crowdMesh.instanceColor) this.crowdMesh.instanceColor.needsUpdate = true;
    scene.add(this.crowdMesh);
  }

  update(time: number, dt: number, target: GuideTarget, hussMode = false, awakened = false): void {
    const lerpAmt = target.reducedMotion || target.isFlight ? 1 : 1 - Math.exp(-3.5 * dt);
    const dx = (target.x - this.guideRoot.position.x) * lerpAmt;
    const dz = (target.z - this.guideRoot.position.z) * lerpAmt;
    this.guideRoot.position.x += dx;
    this.guideRoot.position.z += dz;
    this.guideRoot.position.y = target.isFlight ? target.flightY : target.y;
    this.skiff.visible = target.isFlight;

    const dist = Math.hypot(dx, dz);
    const speed = dt > 0 ? dist / dt : 0;
    const walking = !target.isFlight && !target.reducedMotion && speed > 0.08;
    if (walking) this.guideStride += dist * 12;

    if (walking || target.lookAtPlayer) {
      const heading =
        target.lookAtPlayer && !walking
          ? Math.atan2(
              target.playerPos.x - this.guideRoot.position.x,
              target.playerPos.z - this.guideRoot.position.z,
            )
          : Math.atan2(dx, dz);
      const turn = Math.atan2(Math.sin(heading - this.guideYaw), Math.cos(heading - this.guideYaw));
      this.guideYaw += turn * (target.reducedMotion ? 1 : 1 - Math.exp(-8 * dt));
      this.guideRoot.rotation.y = this.guideYaw;
    }

    this.guideBody.position.y = target.reducedMotion
      ? 0
      : walking
        ? Math.abs(Math.cos(this.guideStride)) * 0.04
        : Math.sin(time * 2.3) * 0.024;
    if (this.guideHead && !target.reducedMotion) {
      this.guideHead.rotation.y = walking
        ? Math.sin(this.guideStride * 0.5) * 0.1
        : Math.sin(time * 1.7) * 0.14;
    }
    if (this.guideHalo && !target.reducedMotion) {
      this.guideHalo.rotation.z = awakened ? time * 2.5 : Math.sin(time * 2.2) * 0.07;
    }
    if (this.guideEyes && !target.reducedMotion) {
      this.guideEyes.scale.y = (time + 2) % 4.1 < 0.1 ? 0.24 : 1;
    }

    // Update Sculpted 3D Courier Pets
    for (const c of this.couriers) {
      if (hussMode) {
        c.pet.root.position.set(c.x0 * 0.4, 0, 9.5);
        c.pet.root.rotation.y = 0;
        c.pet.body.position.y = -Math.abs(Math.sin(time * 14)) * 0.28;
        c.pet.animate(time, false, true, true);
        continue;
      }
      const phase = target.reducedMotion ? 4 : (time + c.delay) % 14;
      const outT = THREE.MathUtils.smoothstep(phase, 1, 5.5);
      const inT = THREE.MathUtils.smoothstep(phase, 8, 12.5);
      const t = outT - inT;
      const isWalk = !target.reducedMotion && ((phase > 1 && phase < 5.5) || (phase > 8 && phase < 12.5));
      c.pet.root.position.set(THREE.MathUtils.lerp(c.x0, c.x1, t), 0, THREE.MathUtils.lerp(c.z0, c.z1, t));
      const ang = Math.atan2(c.x1 - c.x0, c.z1 - c.z0);
      c.pet.root.rotation.y = isWalk ? ang + (phase > 8 ? Math.PI : 0) : 0;
      c.pet.animate(time, isWalk, false, awakened);
    }

    // Update Ring-2 Crowd Walkers along Sky-Highway outer sidewalk (r ~ 63.5m)
    for (let i = 0; i < this.crowdCount; i++) {
      const dir = i % 2 === 0 ? 1 : -1;
      const a = (i / this.crowdCount) * Math.PI * 2 + time * 0.035 * dir;
      const r = 63.2 + (i % 3) * 0.85;
      const bob = target.reducedMotion ? 0 : Math.abs(Math.sin(time * 7 + i)) * 0.06;
      this.scratchObj.position.set(Math.cos(a) * r, 0.65 + bob, Math.sin(a) * r);
      this.scratchObj.rotation.set(0, -a + (dir > 0 ? 0 : Math.PI), 0);
      this.scratchObj.scale.set(1, 1, 1);
      this.scratchObj.updateMatrix();
      this.crowdMesh.setMatrixAt(i, this.scratchObj.matrix);
    }
    this.crowdMesh.instanceMatrix.needsUpdate = true;
  }
}
