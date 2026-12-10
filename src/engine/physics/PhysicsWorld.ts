import RAPIER from '@dimforge/rapier3d-compat';
import type * as THREE from 'three';

export interface DynamicPropEntry {
  body: RAPIER.RigidBody;
  mesh: THREE.Object3D;
  spawnPos: [number, number, number];
}

export class PhysicsWorld {
  readonly world: RAPIER.World;
  readonly playerBody: RAPIER.RigidBody;
  readonly playerCollider: RAPIER.Collider;
  readonly controller: RAPIER.KinematicCharacterController;
  readonly dynamicProps: DynamicPropEntry[] = [];

  private verticalVel = 0;
  private dashCooldown = 0;
  private dashTimer = 0;
  private grounded = true;
  private readonly desiredMove = new RAPIER.Vector3(0, 0, 0);
  private readonly rayOrigin = new RAPIER.Vector3(0, 0, 0);
  private readonly rayDir = new RAPIER.Vector3(0, -1, 0);

  private constructor() {
    this.world = new RAPIER.World({ x: 0, y: -20.5, z: 0 });
    const desc = RAPIER.RigidBodyDesc.kinematicPositionBased().setTranslation(0, 1.35, 9);
    this.playerBody = this.world.createRigidBody(desc);
    const colDesc = RAPIER.ColliderDesc.capsule(0.45, 0.34).setCollisionGroups(0x0002000d);
    this.playerCollider = this.world.createCollider(colDesc, this.playerBody);

    this.controller = this.world.createCharacterController(0.03);
    this.controller.enableAutostep(0.55, 0.25, true);
    this.controller.enableSnapToGround(0.35);
    this.controller.setMaxSlopeClimbAngle((52 * Math.PI) / 180);
    this.controller.setMinSlopeSlideAngle((60 * Math.PI) / 180);
  }

  static async create(): Promise<PhysicsWorld> {
    await RAPIER.init();
    return new PhysicsWorld();
  }

  addStaticBox(
    cx: number,
    cy: number,
    cz: number,
    hx: number,
    hy: number,
    hz: number,
    rotY = 0,
  ): RAPIER.Collider {
    const desc = RAPIER.RigidBodyDesc.fixed().setTranslation(cx, cy, cz);
    if (rotY !== 0) {
      desc.setRotation({ x: 0, y: Math.sin(rotY / 2), z: 0, w: Math.cos(rotY / 2) });
    }
    const body = this.world.createRigidBody(desc);
    const col = RAPIER.ColliderDesc.cuboid(Math.max(0.02, hx), Math.max(0.02, hy), Math.max(0.02, hz));
    return this.world.createCollider(col, body);
  }

  addDynamicProp(
    mesh: THREE.Object3D,
    cx: number,
    cy: number,
    cz: number,
    hx: number,
    hy: number,
    hz: number,
    mass = 8,
  ): DynamicPropEntry {
    const desc = RAPIER.RigidBodyDesc.dynamic()
      .setTranslation(cx, cy, cz)
      .setLinearDamping(0.6)
      .setAngularDamping(0.9);
    const body = this.world.createRigidBody(desc);
    const col = RAPIER.ColliderDesc.cuboid(hx, hy, hz).setMass(mass).setRestitution(0.32);
    this.world.createCollider(col, body);
    const entry: DynamicPropEntry = { body, mesh, spawnPos: [cx, cy, cz] };
    this.dynamicProps.push(entry);
    return entry;
  }

  teleportPlayer(x: number, y: number, z: number): void {
    this.playerBody.setNextKinematicTranslation({ x, y, z });
    this.playerBody.setTranslation({ x, y, z }, true);
    this.verticalVel = 0;
  }

  getPlayerPosition(out: THREE.Vector3): THREE.Vector3 {
    const t = this.playerBody.translation();
    return out.set(t.x, t.y, t.z);
  }

  isGrounded(): boolean {
    return this.grounded;
  }

  triggerDash(): boolean {
    if (this.dashCooldown > 0) return false;
    this.dashTimer = 0.22;
    this.dashCooldown = 0.75;
    return true;
  }

  movePlayer(
    moveX: number,
    moveZ: number,
    jumpPressed: boolean,
    sprint: boolean,
    skymode: boolean,
    turbo: boolean,
    dt: number,
  ): { movedDist: number; landedHard: boolean } {
    if (this.dashCooldown > 0) this.dashCooldown = Math.max(0, this.dashCooldown - dt);
    if (this.dashTimer > 0) this.dashTimer = Math.max(0, this.dashTimer - dt);

    const gravity = skymode ? -7.2 : -22.5;
    const jumpImpulse = skymode ? 9.8 : 8.9;
    const baseSpeed = sprint ? (turbo ? 10.6 : 7.6) : 4.5;
    const speed = this.dashTimer > 0 ? 15.5 : baseSpeed;

    const wasGrounded = this.grounded;
    const preVy = this.verticalVel;

    if (this.grounded && this.verticalVel < 0) {
      this.verticalVel = -1.5;
    }
    if (jumpPressed && (this.grounded || skymode)) {
      this.verticalVel = jumpImpulse;
      this.grounded = false;
    }
    this.verticalVel = Math.max(-35, this.verticalVel + gravity * dt);

    const len = Math.hypot(moveX, moveZ);
    const nx = len > 0.001 ? moveX / len : 0;
    const nz = len > 0.001 ? moveZ / len : 0;
    const scale = Math.min(1, len);

    this.desiredMove.x = nx * speed * scale * dt;
    this.desiredMove.y = this.verticalVel * dt;
    this.desiredMove.z = nz * speed * scale * dt;

    this.controller.computeColliderMovement(
      this.playerCollider,
      this.desiredMove,
      undefined,
      undefined,
      (col) => {
        return col.handle !== this.playerCollider.handle;
      },
    );
    const corrected = this.controller.computedMovement();
    this.grounded = this.controller.computedGrounded();

    const cur = this.playerBody.translation();
    const nxPos = cur.x + corrected.x;
    const nyPos = cur.y + corrected.y;
    const nzPos = cur.z + corrected.z;

    if (nyPos < -24) {
      this.teleportPlayer(0, 3.2, 9);
      return { movedDist: 0, landedHard: true };
    }

    this.playerBody.setNextKinematicTranslation({ x: nxPos, y: nyPos, z: nzPos });

    const landedHard = !wasGrounded && this.grounded && preVy < -11;
    return {
      movedDist: Math.hypot(corrected.x, corrected.z),
      landedHard,
    };
  }

  raycast(
    ox: number,
    oy: number,
    oz: number,
    dx: number,
    dy: number,
    dz: number,
    maxToi: number,
    excludePlayer = true,
  ): number | null {
    this.rayOrigin.x = ox;
    this.rayOrigin.y = oy;
    this.rayOrigin.z = oz;
    this.rayDir.x = dx;
    this.rayDir.y = dy;
    this.rayDir.z = dz;
    const ray = new RAPIER.Ray(this.rayOrigin, this.rayDir);
    const hit = this.world.castRay(
      ray,
      maxToi,
      true,
      undefined,
      undefined,
      excludePlayer ? this.playerCollider : undefined,
    );
    return hit ? hit.timeOfImpact : null;
  }

  step(dt: number): void {
    this.world.timestep = dt;
    this.world.step();
    for (const prop of this.dynamicProps) {
      const t = prop.body.translation();
      const r = prop.body.rotation();
      prop.mesh.position.set(t.x, t.y, t.z);
      prop.mesh.quaternion.set(r.x, r.y, r.z, r.w);
      if (t.y < -30) {
        prop.body.setTranslation({ x: prop.spawnPos[0], y: prop.spawnPos[1], z: prop.spawnPos[2] }, true);
        prop.body.setLinvel({ x: 0, y: 0, z: 0 }, true);
        prop.body.setAngvel({ x: 0, y: 0, z: 0 }, true);
      }
    }
  }

  getBodyCount(): number {
    return this.world.bodies.len();
  }
}
