import * as THREE from 'three';
import { attachGlbTo } from '../world/ModelLibrary.ts';

export class PlayerAvatar {
  readonly root = new THREE.Group();
  private readonly torso = new THREE.Group();
  private mixer: THREE.AnimationMixer | null = null;
  private actions: Record<string, THREE.AnimationAction> = {};
  private activeAction = '';
  private readonly headGroup = new THREE.Group();
  private readonly leftArm = new THREE.Group();
  private readonly rightArm = new THREE.Group();
  private readonly leftLeg = new THREE.Group();
  private readonly rightLeg = new THREE.Group();
  private readonly cape: THREE.Mesh;
  private readonly trailPoints: THREE.Points;
  private readonly trailPositions = new Float32Array(24 * 3);
  private trailIdx = 0;
  private yaw = 0;
  private stride = 0;

  constructor(scene: THREE.Scene) {
    const coat = new THREE.MeshStandardMaterial({ color: 0x1e5c52, roughness: 0.65, metalness: 0.1 });
    const trim = new THREE.MeshStandardMaterial({ color: 0xe6b65c, roughness: 0.4, metalness: 0.45 });
    const dark = new THREE.MeshStandardMaterial({ color: 0x1b2838, roughness: 0.8 });
    const skin = new THREE.MeshStandardMaterial({ color: 0xead4b8, roughness: 0.75 });
    const visor = new THREE.MeshStandardMaterial({
      color: 0x90f9de,
      emissive: 0x35bfa4,
      emissiveIntensity: 0.85,
      roughness: 0.3,
    });

    this.root.name = 'PlayerAvatar';
    this.root.add(this.torso);

    const chest = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.58, 0.28), coat);
    chest.position.y = 0.25;
    chest.castShadow = true;
    this.torso.add(chest);

    const belt = new THREE.Mesh(new THREE.BoxGeometry(0.52, 0.09, 0.3), trim);
    belt.position.y = 0.01;
    this.torso.add(belt);

    this.headGroup.position.set(0, 0.65, 0);
    this.torso.add(this.headGroup);
    const head = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.32, 0.3), skin);
    head.position.y = 0.15;
    head.castShadow = true;
    this.headGroup.add(head);

    const shades = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.1, 0.08), visor);
    shades.position.set(0, 0.17, -0.14);
    this.headGroup.add(shades);

    const hair = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.12, 0.32), dark);
    hair.position.set(0, 0.31, 0.01);
    this.headGroup.add(hair);

    // Arms
    const armGeo = new THREE.BoxGeometry(0.14, 0.46, 0.14);
    this.leftArm.position.set(-0.34, 0.46, 0);
    this.rightArm.position.set(0.34, 0.46, 0);
    const lArmMesh = new THREE.Mesh(armGeo, coat);
    lArmMesh.position.y = -0.2;
    lArmMesh.castShadow = true;
    const rArmMesh = new THREE.Mesh(armGeo, coat);
    rArmMesh.position.y = -0.2;
    rArmMesh.castShadow = true;
    this.leftArm.add(lArmMesh);
    this.rightArm.add(rArmMesh);
    this.torso.add(this.leftArm, this.rightArm);

    // Legs
    const legGeo = new THREE.BoxGeometry(0.18, 0.56, 0.18);
    this.leftLeg.position.set(-0.14, -0.05, 0);
    this.rightLeg.position.set(0.14, -0.05, 0);
    const lLegMesh = new THREE.Mesh(legGeo, dark);
    lLegMesh.position.y = -0.28;
    lLegMesh.castShadow = true;
    const rLegMesh = new THREE.Mesh(legGeo, dark);
    rLegMesh.position.y = -0.28;
    rLegMesh.castShadow = true;
    this.leftLeg.add(lLegMesh);
    this.rightLeg.add(rLegMesh);
    this.torso.add(this.leftLeg, this.rightLeg);

    // Unlockable Champion Cape
    this.cape = new THREE.Mesh(
      new THREE.BoxGeometry(0.48, 0.72, 0.04),
      new THREE.MeshStandardMaterial({
        color: 0xd9483b,
        emissive: 0x42100a,
        roughness: 0.7,
        side: THREE.DoubleSide,
      }),
    );
    this.cape.position.set(0, 0.18, 0.2);
    this.cape.rotation.x = 0.14;
    this.cape.visible = false;
    this.torso.add(this.cape);

    // Unlockable Golden Trail particles
    const trailGeo = new THREE.BufferGeometry();
    trailGeo.setAttribute('position', new THREE.BufferAttribute(this.trailPositions, 3));
    this.trailPoints = new THREE.Points(
      trailGeo,
      new THREE.PointsMaterial({ color: 0xffd56b, size: 0.16, transparent: true, opacity: 0.85 }),
    );
    this.trailPoints.visible = false;
    this.trailPoints.frustumCulled = false;
    scene.add(this.root, this.trailPoints);

    // Upgrade Player Avatar to rigged RobotExpressive.glb hero model!
    this.cape.userData.keepOnGlb = true;
    attachGlbTo(
      'robot-hero.glb',
      this.torso,
      { targetLength: 1.55, yawOffset: Math.PI, baseY: -0.62 },
      (model, clips) => {
        this.mixer = new THREE.AnimationMixer(model);
        for (const clip of clips) {
          this.actions[clip.name] = this.mixer.clipAction(clip);
        }
        if (this.actions.Idle) {
          this.actions.Idle.play();
          this.activeAction = 'Idle';
        }
      },
    );
  }

  update(
    pos: THREE.Vector3,
    moveX: number,
    moveZ: number,
    speed: number,
    grounded: boolean,
    dt: number,
    time: number,
    opts: {
      visible: boolean;
      cape: boolean;
      chaosHead: boolean;
      goldenTrail: boolean;
      reducedMotion: boolean;
    },
  ): void {
    this.root.visible = opts.visible;
    this.root.position.set(pos.x, pos.y - 0.18, pos.z);
    this.cape.visible = opts.cape;
    this.headGroup.scale.setScalar(opts.chaosHead ? 2.1 : 1.0);
    this.trailPoints.visible = opts.goldenTrail && opts.visible;

    if (Math.hypot(moveX, moveZ) > 0.08) {
      const targetYaw = Math.atan2(-moveX, -moveZ);
      const diff = Math.atan2(Math.sin(targetYaw - this.yaw), Math.cos(targetYaw - this.yaw));
      this.yaw += diff * (1 - Math.exp(-14 * dt));
      this.root.rotation.y = this.yaw;
    }

    const moving = speed > 0.4;
    if (this.mixer) {
      this.mixer.update(opts.reducedMotion ? 0 : dt);
      const desired = !grounded ? 'Jump' : speed > 7 ? 'Running' : moving ? 'Walking' : 'Idle';
      if (desired !== this.activeAction && this.actions[desired]) {
        this.actions[this.activeAction]?.fadeOut(0.15);
        this.actions[desired].reset().fadeIn(0.15).play();
        this.activeAction = desired;
      }
      return;
    }

    if (moving && grounded) {
      this.stride += speed * dt * 2.2;
    }
    const swing = !grounded ? 0.55 : moving ? Math.sin(this.stride) * Math.min(0.85, speed * 0.11) : 0;

    this.leftLeg.rotation.x = swing;
    this.rightLeg.rotation.x = -swing;
    this.leftArm.rotation.x = -swing * 0.85;
    this.rightArm.rotation.x = swing * 0.85;
    this.torso.position.y = opts.reducedMotion
      ? 0
      : moving && grounded
        ? Math.abs(Math.cos(this.stride)) * 0.045
        : Math.sin(time * 2.4) * 0.015;

    if (opts.cape) {
      this.cape.rotation.x = 0.15 + Math.min(0.6, speed * 0.06) + Math.sin(time * 7) * 0.05;
    }

    if (this.trailPoints.visible && moving) {
      const i = this.trailIdx * 3;
      this.trailPositions[i] = pos.x + (Math.random() - 0.5) * 0.28;
      this.trailPositions[i + 1] = pos.y - 0.5 + Math.random() * 0.3;
      this.trailPositions[i + 2] = pos.z + (Math.random() - 0.5) * 0.28;
      this.trailIdx = (this.trailIdx + 1) % 24;
      this.trailPoints.geometry.attributes.position.needsUpdate = true;
    }
  }
}
