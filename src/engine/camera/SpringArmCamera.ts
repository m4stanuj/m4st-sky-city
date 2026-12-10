import * as THREE from 'three';
import type { PhysicsWorld } from '../physics/PhysicsWorld.ts';

export type CameraMode = 'flight' | 'thirdPerson' | 'firstPerson' | 'vehicle';

export class SpringArmCamera {
  readonly camera: THREE.PerspectiveCamera;
  mode: CameraMode = 'flight';
  yaw = 0;
  pitch = -0.14;
  reducedMotion = false;

  private readonly flightPath = new THREE.CatmullRomCurve3([
    new THREE.Vector3(5.5, 9.7, 45),
    new THREE.Vector3(3.8, 6.0, 33),
    new THREE.Vector3(0.7, 3.45, 23),
    new THREE.Vector3(0, 2.5, 16.6),
    new THREE.Vector3(0, 2.05, 9),
  ]);
  private readonly lookPath = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.6, 4.4, 2),
    new THREE.Vector3(-0.5, 3.7, 0),
    new THREE.Vector3(0, 2.6, -3),
    new THREE.Vector3(0, 2.15, -8),
    new THREE.Vector3(0, 2.05, -11),
  ]);

  private currentDist = 4.4;
  private shakeAmp = 0;
  private baseFov = 57;
  private readonly pivot = new THREE.Vector3();
  private readonly desiredPos = new THREE.Vector3();
  private readonly dir = new THREE.Vector3();
  private readonly right = new THREE.Vector3();
  private readonly flightLook = new THREE.Vector3();

  constructor() {
    this.camera = new THREE.PerspectiveCamera(57, 1, 0.1, 950);
  }

  setAspect(w: number, h: number): void {
    if (!w || !h) return;
    this.camera.aspect = w / h;
    this.baseFov = w / h < 0.82 ? 68 : 57;
    this.camera.updateProjectionMatrix();
  }

  addShake(amount: number): void {
    if (this.reducedMotion) return;
    this.shakeAmp = Math.min(0.45, this.shakeAmp + amount);
  }

  applyLook(dx: number, dy: number): void {
    this.yaw -= dx * 0.0042;
    this.pitch = THREE.MathUtils.clamp(this.pitch - dy * 0.0032, -0.78, 0.92);
  }

  updateFlight(flightT: number): void {
    this.flightPath.getPointAt(THREE.MathUtils.clamp(flightT, 0, 1), this.camera.position);
    this.lookPath.getPointAt(THREE.MathUtils.clamp(flightT, 0, 1), this.flightLook);
    this.camera.lookAt(this.flightLook);
  }

  updateFollow(
    targetPos: THREE.Vector3,
    speedRatio: number,
    walkPhase: number,
    physics: PhysicsWorld,
    dt: number,
    indoors: boolean,
  ): void {
    const isVeh = this.mode === 'vehicle';
    const isFp = this.mode === 'firstPerson';

    if (isFp) {
      const bob = this.reducedMotion ? 0 : Math.sin(walkPhase * 8) * 0.024 * Math.min(1, speedRatio);
      this.camera.position.set(targetPos.x, targetPos.y + 0.82 + bob, targetPos.z);
      this.camera.rotation.order = 'YXZ';
      this.camera.rotation.set(this.pitch, this.yaw, 0, 'YXZ');
      this.updateFov(speedRatio, dt);
      return;
    }

    const idealDist = isVeh ? 6.4 : indoors ? 2.85 : 4.35;
    const heightOff = isVeh ? 1.85 : 1.08;
    const shoulder = isVeh ? 0 : indoors ? 0.35 : 0.52;

    this.pivot.set(targetPos.x, targetPos.y + heightOff, targetPos.z);
    const cosP = Math.cos(this.pitch);
    const sinP = Math.sin(this.pitch);
    const sinY = Math.sin(this.yaw);
    const cosY = Math.cos(this.yaw);

    // Camera offset direction behind player
    this.dir.set(sinY * cosP, -sinP, cosY * cosP).normalize();
    this.right.set(cosY, 0, -sinY);
    this.pivot.addScaledVector(this.right, shoulder);

    const hitToi = physics.raycast(
      this.pivot.x,
      this.pivot.y,
      this.pivot.z,
      this.dir.x,
      this.dir.y,
      this.dir.z,
      idealDist + 0.35,
      true,
    );
    const safeDist = hitToi !== null ? Math.max(0.85, hitToi - 0.32) : idealDist;
    this.currentDist = THREE.MathUtils.lerp(this.currentDist, safeDist, 1 - Math.exp(-14 * dt));

    this.desiredPos.copy(this.pivot).addScaledVector(this.dir, this.currentDist);

    if (this.shakeAmp > 0.002 && !this.reducedMotion) {
      this.desiredPos.x += (Math.random() - 0.5) * this.shakeAmp;
      this.desiredPos.y += (Math.random() - 0.5) * this.shakeAmp * 0.7;
      this.shakeAmp *= Math.exp(-8 * dt);
    }

    this.camera.position.lerp(this.desiredPos, 1 - Math.exp(-18 * dt));
    this.camera.lookAt(this.pivot);
    this.updateFov(speedRatio, dt);
  }

  private updateFov(speedRatio: number, dt: number): void {
    const targetFov = this.reducedMotion
      ? this.baseFov
      : this.baseFov + THREE.MathUtils.clamp(speedRatio, 0, 1.5) * 10;
    if (Math.abs(this.camera.fov - targetFov) > 0.05) {
      this.camera.fov = THREE.MathUtils.lerp(this.camera.fov, targetFov, 1 - Math.exp(-7 * dt));
      this.camera.updateProjectionMatrix();
    }
  }
}
