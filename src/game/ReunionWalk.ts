import * as THREE from 'three';
import { type AgentPetInstance, buildAgentPet } from '../engine/world/AgentPets.ts';

interface Walker {
  pet: AgentPetInstance;
  path: THREE.CatmullRomCurve3;
  delay: number;
  duration: number;
}

type CrewKind = 'openclaw' | 'codex' | 'claude' | 'jarvis';

const CREW: Array<{ kind: CrewKind; from: THREE.Vector3; lane: number }> = [
  { kind: 'openclaw', from: new THREE.Vector3(-10.2, 0, 10), lane: -1.5 },
  { kind: 'codex', from: new THREE.Vector3(10.2, 0, 10), lane: 1.5 },
  { kind: 'claude', from: new THREE.Vector3(-10.2, 0, 0), lane: -3.0 },
  { kind: 'jarvis', from: new THREE.Vector3(10.2, 0, 0), lane: 3.0 },
];

/**
 * The moment the whole finale turns on: the crew leaves its stations for the
 * first time and walks with the visitor toward the Sky Gate.
 *
 * Reuses the official agent mascots, so no new art is needed.
 */
export class ReunionWalk {
  private readonly group = new THREE.Group();
  private readonly walkers: Walker[] = [];
  private elapsed = 0;
  private running = false;
  private built = false;

  constructor(scene: THREE.Scene) {
    this.group.name = 'crew-procession';
    this.group.visible = false;
    scene.add(this.group);
  }

  private build(): void {
    if (this.built) return;
    this.built = true;
    CREW.forEach((member, i) => {
      const pet = buildAgentPet(member.kind, member.kind.toUpperCase());
      pet.root.visible = false;
      this.group.add(pet.root);
      const plaza = new THREE.Vector3(member.from.x * 0.45, 0, member.from.z * 0.35 + 5.5);
      const path = new THREE.CatmullRomCurve3([
        member.from.clone(),
        plaza,
        new THREE.Vector3(member.lane, 0, 12.5),
        new THREE.Vector3(member.lane * 0.55, 0, 15.4),
        new THREE.Vector3(member.lane * 0.42, 0, 16.9),
      ]);
      this.walkers.push({ pet, path, delay: i * 0.55, duration: 11 - i * 0.35 });
    });
  }

  get active(): boolean {
    return this.running;
  }

  start(): void {
    this.build();
    this.group.visible = true;
    this.elapsed = 0;
    this.running = true;
    for (const w of this.walkers) {
      w.pet.root.visible = true;
      w.pet.root.position.copy(w.path.getPointAt(0));
    }
  }

  stop(): void {
    this.running = false;
    this.group.visible = false;
  }

  update(time: number, dt: number, paused: boolean): void {
    if (!this.running || paused) return;
    this.elapsed += dt;
    const ahead = new THREE.Vector3();
    for (const w of this.walkers) {
      const p = THREE.MathUtils.clamp((this.elapsed - w.delay) / w.duration, 0, 1);
      const eased = p < 0.5 ? 2 * p * p : 1 - (-2 * p + 2) ** 2 / 2;
      w.path.getPointAt(eased, w.pet.root.position);
      const moving = p > 0 && p < 1;
      if (moving) {
        w.path.getPointAt(Math.min(1, eased + 0.02), ahead);
        w.pet.root.rotation.y = Math.atan2(ahead.x - w.pet.root.position.x, ahead.z - w.pet.root.position.z);
      } else if (p >= 1) {
        // At the gate they turn back to face the visitor.
        w.pet.root.rotation.y = Math.PI;
      }
      w.pet.animate(time, moving, false, true);
    }
  }
}
