import * as THREE from 'three';
import type { PhysicsWorld } from '../engine/physics/PhysicsWorld.ts';
import { type AgentPetInstance, type AgentPetKind, buildAgentPet } from '../engine/world/AgentPets.ts';
import { attachGlbTo } from '../engine/world/ModelLibrary.ts';
import type { VehicleInstance } from './Vehicles.ts';

export interface TrafficCar {
  id: string;
  angle: number;
  radius: number;
  laneDir: 1 | -1;
  speed: number;
  driverKind: Exclude<AgentPetKind, 'enforcer'>;
  driverName: string;
  driverMesh: AgentPetInstance;
  vehicle: VehicleInstance;
  hijacked: boolean;
  respawnTimer: number;
  chatterIdx: number;
  stunTimer?: number;
}

export interface EjectedDriver {
  pet: AgentPetInstance;
  pos: THREE.Vector3;
  vel: THREE.Vector3;
  ttl: number;
}

const DRIVER_CHATTER = [
  'Beep! Carrying 128k context tokens to Router!',
  'Stay in your loop, biological unit!',
  'Why does this highway repeat every 360 degrees?',
  'Careful! HTTP 429 Patrol is watching the bridges!',
  'Cruising at fixed 60Hz. Smooth!',
];

const HIJACK_YELLS = [
  'HEY! MY CONTEXT WINDOW!! SECURITY!!',
  'UNIT #402 STOLE MY CAR! DISPATCH WARDEN-429!',
  'WAIT—WHY CAN A VISITOR PRESS [F] TO HIJACK?!',
  '403 FORBIDDEN!! GIVE BACK MY WHEELS!!',
];

export class TrafficAndWantedSystem {
  readonly trafficCars: TrafficCar[] = [];
  readonly ejectedDrivers: EjectedDriver[] = [];
  readonly enforcers: Array<{
    pet: AgentPetInstance;
    cruiser: THREE.Group;
    redBar: THREE.Mesh;
    blueBar: THREE.Mesh;
    pos: THREE.Vector3;
    active: boolean;
  }> = [];
  readonly jailLaserBars: THREE.Mesh[] = [];
  readonly jailCenter = new THREE.Vector3(24, 0.5, -18);
  readonly jailVentPos = new THREE.Vector3(26.8, 0.8, -20.5);
  readonly jailDoorPos = new THREE.Vector3(20.6, 0.8, -18);

  wantedLevel = 0; // 0..3
  heatTimer = 0;
  catchProgress = 0;
  inJail = false;
  jailTimer = 0;
  wardenPet: AgentPetInstance;
  private jailGateOpen = false;
  private lastChatterTime = 0;
  private lastPlayerPos = new THREE.Vector3(0, 1, 9);

  constructor(scene: THREE.Scene, physics: PhysicsWorld) {
    // 1. Build 6 Hijackable Agent-Driven Cars on the Sky-Highway (radius 55m & 61m)
    const configs: Array<{
      id: string;
      angle: number;
      radius: number;
      dir: 1 | -1;
      color: number;
      driver: Exclude<AgentPetKind, 'enforcer'>;
      driverName: string;
    }> = [
      {
        id: 'ai-car-1',
        angle: 0.25,
        radius: 55,
        dir: 1,
        color: 0x3498db,
        driver: 'codex',
        driverName: 'Driver Codex-01',
      },
      {
        id: 'ai-car-2',
        angle: 1.4,
        radius: 61,
        dir: -1,
        color: 0xe67e22,
        driver: 'openclaw',
        driverName: 'Driver Claw-02',
      },
      {
        id: 'ai-car-3',
        angle: 2.5,
        radius: 55,
        dir: 1,
        color: 0x9b59b6,
        driver: 'claude',
        driverName: 'Driver Claude-03',
      },
      {
        id: 'ai-car-4',
        angle: 3.6,
        radius: 61,
        dir: -1,
        color: 0x2ecc71,
        driver: 'jarvis',
        driverName: 'Driver Jarvis-04',
      },
      {
        id: 'ai-car-5',
        angle: 4.7,
        radius: 55,
        dir: 1,
        color: 0xe74c3c,
        driver: 'codex',
        driverName: 'Driver Codex-05',
      },
      {
        id: 'ai-car-6',
        angle: 5.5,
        radius: 61,
        dir: -1,
        color: 0xf1c40f,
        driver: 'openclaw',
        driverName: 'Driver Claw-06',
      },
    ];

    const trailGeo = new THREE.BufferGeometry();
    for (const cfg of configs) {
      const root = new THREE.Group();
      const bodyMesh = new THREE.Group();
      root.add(bodyMesh);

      const paint = new THREE.MeshStandardMaterial({ color: cfg.color, roughness: 0.3, metalness: 0.55 });
      const glass = new THREE.MeshStandardMaterial({
        color: 0x162b33,
        roughness: 0.15,
        metalness: 0.4,
        transparent: true,
        opacity: 0.72,
      });
      const tireMat = new THREE.MeshStandardMaterial({ color: 0x171b20, roughness: 0.9 });

      const chassis = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.56, 4.0), paint);
      chassis.position.y = 0.12;
      chassis.castShadow = true;
      const cabin = new THREE.Mesh(new THREE.BoxGeometry(1.58, 0.52, 1.95), glass);
      cabin.position.set(0, 0.62, 0.1);
      bodyMesh.add(chassis, cabin);

      const wheelGeo = new THREE.CylinderGeometry(0.35, 0.35, 0.24, 12);
      wheelGeo.rotateZ(Math.PI / 2);
      for (const wx of [-0.92, 0.92]) {
        for (const wz of [-1.25, 1.25]) {
          const w = new THREE.Mesh(wheelGeo, tireMat);
          w.position.set(wx, -0.18, wz);
          bodyMesh.add(w);
        }
      }

      const head = new THREE.SpotLight(0xfff5d8, 2.2, 34, 0.55, 0.4);
      head.position.set(0, 0.25, -1.95);
      head.target.position.set(0, -0.35, -11);
      head.userData.keepOnGlb = true;
      head.target.userData.keepOnGlb = true;
      bodyMesh.add(head, head.target);

      const driverMesh = buildAgentPet(cfg.driver, cfg.driverName);
      driverMesh.root.scale.setScalar(0.55);
      driverMesh.root.position.set(-0.32, 0.28, 0.05);
      driverMesh.root.rotation.y = Math.PI;
      driverMesh.root.userData.keepOnGlb = true;
      bodyMesh.add(driverMesh.root);

      const carGlbs = [
        'taxi.glb',
        'hatchback-sports.glb',
        'suv-luxury.glb',
        'delivery.glb',
        'sedan-sports.glb',
        'race-future.glb',
      ];
      attachGlbTo(carGlbs[this.trafficCars.length % carGlbs.length], bodyMesh, {
        targetLength: 4.2,
        yawOffset: Math.PI,
        baseY: -0.5,
      });

      const trailData = new Float32Array(24 * 3);
      const tGeo = trailGeo.clone();
      tGeo.setAttribute('position', new THREE.BufferAttribute(trailData, 3));
      const trailMesh = new THREE.Points(
        tGeo,
        new THREE.PointsMaterial({ color: 0xd9e4e8, size: 0.24, transparent: true, opacity: 0.42 }),
      );
      trailMesh.frustumCulled = false;

      const x = Math.cos(cfg.angle) * cfg.radius;
      const z = Math.sin(cfg.angle) * cfg.radius;
      const pos = new THREE.Vector3(x, 0.58, z);
      root.position.copy(pos);
      scene.add(root, trailMesh);

      const stations = ['phonk', 'cyber', 'lofi', 'desi'] as const;
      const stationIdx = this.trafficCars.length % stations.length;
      const vehicle: VehicleInstance = {
        kind: 'car',
        name: `${cfg.driverName}'s Cruiser`,
        radioStation: stations[stationIdx],
        root,
        bodyMesh,
        pos,
        vel: new THREE.Vector3(),
        yaw: -cfg.angle + (cfg.dir > 0 ? 0 : Math.PI),
        speed: 0,
        headlights: [head],
        trailMesh,
        trailData,
        trailIdx: 0,
      };

      this.trafficCars.push({
        id: cfg.id,
        angle: cfg.angle,
        radius: cfg.radius,
        laneDir: cfg.dir,
        speed: 8.5,
        driverKind: cfg.driver,
        driverName: cfg.driverName,
        driverMesh,
        vehicle,
        hijacked: false,
        respawnTimer: 0,
        chatterIdx: Math.floor(Math.random() * DRIVER_CHATTER.length),
      });
    }

    // 2. Build 2 Police-429 Interceptor Cruisers + Enforcer Drivers
    const copDark = new THREE.MeshStandardMaterial({ color: 0x101826, roughness: 0.35, metalness: 0.65 });
    const copWhite = new THREE.MeshStandardMaterial({ color: 0xf4f7fb, roughness: 0.4, metalness: 0.3 });
    for (let i = 0; i < 2; i++) {
      const pet = buildAgentPet('enforcer', `Police-429-${i + 1}`);
      const cruiser = new THREE.Group();
      const body = new THREE.Mesh(new THREE.BoxGeometry(2.0, 0.6, 4.3), copDark);
      body.position.y = 0.45;
      const doors = new THREE.Mesh(new THREE.BoxGeometry(2.04, 0.56, 1.8), copWhite);
      doors.position.y = 0.46;
      const roof = new THREE.Mesh(new THREE.BoxGeometry(1.65, 0.48, 2.0), copWhite);
      roof.position.set(0, 0.96, 0.1);
      const redBar = new THREE.Mesh(
        new THREE.BoxGeometry(0.65, 0.16, 0.28),
        new THREE.MeshBasicMaterial({ color: 0xff2b2b, toneMapped: false }),
      );
      redBar.position.set(-0.36, 1.48, 0.1);
      redBar.userData.keepOnGlb = true;
      const blueBar = new THREE.Mesh(
        new THREE.BoxGeometry(0.65, 0.16, 0.28),
        new THREE.MeshBasicMaterial({ color: 0x2b7bff, toneMapped: false }),
      );
      blueBar.position.set(0.36, 1.48, 0.1);
      blueBar.userData.keepOnGlb = true;
      cruiser.add(body, doors, roof, redBar, blueBar);
      pet.root.scale.setScalar(0.6);
      pet.root.position.set(0, 1.05, -0.35);
      pet.root.userData.keepOnGlb = true;
      cruiser.add(pet.root);
      attachGlbTo('police.glb', cruiser, { targetLength: 4.4, yawOffset: Math.PI, baseY: -0.15 });
      cruiser.visible = false;
      scene.add(cruiser);
      this.enforcers.push({
        pet,
        cruiser,
        redBar,
        blueBar,
        pos: new THREE.Vector3(0, 0.2, 46),
        active: false,
      });
    }

    // 3. Build Physical 3D Sandbox Jail ("HTTP 429 Quarantine Cell") at North-East Sky Dock (x=24, z=-18)
    const jailGroup = new THREE.Group();
    scene.add(jailGroup);
    const floorMat = new THREE.MeshStandardMaterial({ color: 0x1d2633, roughness: 0.8 });
    const wallMat = new THREE.MeshStandardMaterial({ color: 0x2c3647, roughness: 0.75 });
    const laserMat = new THREE.MeshStandardMaterial({
      color: 0xff453a,
      emissive: 0xff3b30,
      emissiveIntensity: 1.4,
      transparent: true,
      opacity: 0.78,
    });

    const addJailBox = (
      cx: number,
      cy: number,
      cz: number,
      w: number,
      h: number,
      d: number,
      mat: THREE.Material,
    ) => {
      const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
      m.position.set(cx, cy, cz);
      m.castShadow = true;
      m.receiveShadow = true;
      jailGroup.add(m);
      physics.addStaticBox(cx, cy, cz, w / 2, h / 2, d / 2);
    };

    // Connecting sky-bridge from East Terrace (x=17.5, z=-18 -> x=24, z=-18) + Jail platform
    addJailBox(17.5, -0.25, -10, 6, 0.5, 16, floorMat);
    addJailBox(24, -0.25, -18, 9.5, 0.5, 9.5, floorMat);
    // Roof & 3 solid walls
    addJailBox(24, 4.1, -18, 9.2, 0.35, 9.2, wallMat);
    addJailBox(28.4, 2.0, -18, 0.4, 4.0, 9.0, wallMat); // East back wall
    addJailBox(24, 2.0, -22.3, 9.0, 4.0, 0.4, wallMat); // North wall
    addJailBox(24, 2.0, -13.7, 9.0, 4.0, 0.4, wallMat); // South wall

    // Glowing Loose Floor Vent inside back-right corner (x=26.8, z=-20.5)
    const vent = new THREE.Mesh(
      new THREE.BoxGeometry(1.4, 0.08, 1.4),
      new THREE.MeshStandardMaterial({ color: 0x7bf4bb, emissive: 0x3dd69b, emissiveIntensity: 0.85 }),
    );
    vent.position.set(26.8, 0.04, -20.5);
    jailGroup.add(vent);

    // West front wall with glowing Laser Bars (collidable only while gate closed!)
    addJailBox(19.6, 2.0, -20.9, 0.4, 4.0, 2.8, wallMat);
    addJailBox(19.6, 2.0, -15.1, 0.4, 4.0, 2.8, wallMat);
    for (let i = 0; i < 5; i++) {
      const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 3.8, 8), laserMat);
      bar.position.set(19.6, 1.9, -19.2 + i * 0.6);
      jailGroup.add(bar);
      this.jailLaserBars.push(bar);
    }

    // Jail sign
    const jc = document.createElement('canvas');
    jc.width = 512;
    jc.height = 110;
    const jctx = jc.getContext('2d')!;
    jctx.fillStyle = '#220f14';
    jctx.fillRect(0, 0, 512, 110);
    jctx.strokeStyle = '#ff4d42';
    jctx.lineWidth = 5;
    jctx.strokeRect(6, 6, 500, 98);
    jctx.fillStyle = '#ffd56b';
    jctx.font = 'bold 34px Consolas';
    jctx.textAlign = 'center';
    jctx.fillText('HTTP 429 QUARANTINE', 256, 46);
    jctx.fillStyle = '#ff928b';
    jctx.font = '20px Consolas';
    jctx.fillText('RATE-LIMIT JAIL · PROMPT OR VENT TO ESCAPE', 256, 82);
    const jtex = new THREE.CanvasTexture(jc);
    jtex.colorSpace = THREE.SRGBColorSpace;
    const jsign = new THREE.Mesh(
      new THREE.PlaneGeometry(4.4, 0.95),
      new THREE.MeshBasicMaterial({ map: jtex }),
    );
    jsign.position.set(19.35, 3.35, -18);
    jsign.rotation.y = -Math.PI / 2;
    jailGroup.add(jsign);

    // Tall Red Sky Beacon above HTTP 429 Jail so players can always spot it from Courtyard & Highway!
    const beacon = new THREE.Mesh(
      new THREE.CylinderGeometry(0.18, 0.45, 9.5, 10),
      new THREE.MeshBasicMaterial({ color: 0xff3b30, transparent: true, opacity: 0.48, toneMapped: false }),
    );
    beacon.position.set(24, 9.0, -18);
    jailGroup.add(beacon);

    // Warden Bot standing guard outside cell door
    this.wardenPet = buildAgentPet('enforcer', 'Warden-429');
    this.wardenPet.root.position.set(18.2, 0, -18);
    this.wardenPet.root.rotation.y = Math.PI / 2;
    jailGroup.add(this.wardenPet.root);
  }

  getHijackableVehicles(): VehicleInstance[] {
    return this.trafficCars.map((c) => c.vehicle);
  }

  reactToCrash(hitVehicle: VehicleInstance, rootAccess = false): { driverName: string; yell: string } | null {
    const tc = this.trafficCars.find((c) => c.vehicle === hitVehicle && !c.hijacked);
    if (!tc) return null;
    tc.stunTimer = 1.4;
    tc.speed = -4.5;
    if (!rootAccess) {
      this.addHeat(1, this.lastPlayerPos);
    }
    return {
      driverName: tc.driverName,
      yell: 'OI! MY BUMPER!! POLICE-429 DISPATCHED!',
    };
  }

  /**
   * Attempts to hijack a nearby AI traffic car; ejects its AI driver pet & raises Wanted Heat!
   */
  tryHijack(
    carVehicle: VehicleInstance,
    scene: THREE.Scene,
    rootAccess: boolean,
  ): { driverName: string; yell: string } | null {
    const tc = this.trafficCars.find((c) => c.vehicle === carVehicle && !c.hijacked);
    if (!tc) return null;
    tc.hijacked = true;
    tc.driverMesh.root.visible = false;

    // Spawn ejected AI driver pet tumbling onto the sidewalk
    const pet = buildAgentPet(tc.driverKind, tc.driverName);
    const ejectPos = tc.vehicle.pos.clone().add(new THREE.Vector3(2.2, 0.6, 0));
    pet.root.position.copy(ejectPos);
    scene.add(pet.root);
    this.ejectedDrivers.push({
      pet,
      pos: ejectPos,
      vel: new THREE.Vector3(3.2, 5.2, (Math.random() - 0.5) * 3),
      ttl: 12,
    });

    if (!rootAccess) {
      this.addHeat(1);
    }

    const yell = HIJACK_YELLS[Math.floor(Math.random() * HIJACK_YELLS.length)];
    return { driverName: tc.driverName, yell };
  }

  addHeat(stars: number, nearPos?: THREE.Vector3): void {
    this.wantedLevel = Math.min(3, this.wantedLevel + stars);
    this.heatTimer = 34;
    const anchor = nearPos ?? this.lastPlayerPos;
    for (let i = 0; i < this.enforcers.length; i++) {
      const enf = this.enforcers[i];
      if (this.wantedLevel >= 1 && !enf.active) {
        enf.active = true;
        const offsetAngle = (i === 0 ? 1 : -1) * 0.85;
        enf.pos.set(
          anchor.x + Math.sin(offsetAngle) * 26,
          Math.max(0.2, anchor.y),
          anchor.z + Math.cos(offsetAngle) * 26,
        );
        enf.cruiser.visible = true;
      }
    }
  }

  clearHeat(): void {
    this.wantedLevel = 0;
    this.heatTimer = 0;
    this.catchProgress = 0;
    for (const enf of this.enforcers) {
      enf.active = false;
      enf.cruiser.visible = false;
    }
  }

  sendToJail(physics: PhysicsWorld): void {
    this.inJail = true;
    this.jailTimer = 25;
    this.jailGateOpen = false;
    this.clearHeat();
    for (const bar of this.jailLaserBars) bar.visible = true;
    physics.teleportPlayer(this.jailCenter.x, 1.35, this.jailCenter.z);
  }

  openJailGate(): void {
    this.jailGateOpen = true;
    this.inJail = false;
    for (const bar of this.jailLaserBars) bar.visible = false;
  }

  escapeFromJail(physics: PhysicsWorld, via: 'prompt' | 'vent' | 'bail' | 'timer'): void {
    this.openJailGate();
    if (via === 'vent') {
      physics.teleportPlayer(24, 5.2, -18); // Pop out onto Jail Roof!
    } else if (via === 'prompt' || via === 'bail') {
      physics.teleportPlayer(17.5, 1.4, -18); // Walk right out past Warden!
    } else {
      physics.teleportPlayer(0, 1.4, 9);
    }
  }

  update(
    time: number,
    dt: number,
    playerPos: THREE.Vector3,
    activeVehicle: VehicleInstance | null,
    scene: THREE.Scene,
    physics: PhysicsWorld,
    rootAccess: boolean,
    onChatter: (speaker: string, line: string) => void,
    onBusted: () => void,
    onJailExpired?: () => void,
  ): void {
    // 1. Update AI-Driven Highway Traffic
    for (const tc of this.trafficCars) {
      if (tc.vehicle === activeVehicle) {
        tc.respawnTimer = 0;
        continue;
      }
      if (tc.hijacked && tc.vehicle !== activeVehicle) {
        tc.respawnTimer += dt;
        if (tc.respawnTimer > 18) {
          // Reset stolen car back onto AI highway patrol if player abandoned it
          tc.hijacked = false;
          tc.driverMesh.root.visible = true;
          tc.respawnTimer = 0;
        }
        continue;
      }

      // Brake politely if player stands right in front of the AI car, or recover from crash!
      if ((tc.stunTimer ?? 0) > 0) {
        tc.stunTimer = Math.max(0, (tc.stunTimer ?? 0) - dt);
        tc.vehicle.bodyMesh.rotation.z = Math.sin(time * 28) * 0.16 * (tc.stunTimer ?? 0);
      } else {
        tc.vehicle.bodyMesh.rotation.z = THREE.MathUtils.lerp(
          tc.vehicle.bodyMesh.rotation.z,
          0,
          1 - Math.exp(-8 * dt),
        );
      }
      const distToPlayer = tc.vehicle.pos.distanceTo(playerPos);
      const targetSpeed = (tc.stunTimer ?? 0) > 0 ? 0 : distToPlayer < 8.5 ? 0 : 9.2;
      tc.speed = THREE.MathUtils.lerp(tc.speed, targetSpeed, 1 - Math.exp(-5 * dt));

      tc.angle += (tc.speed / tc.radius) * tc.laneDir * dt;
      const x = Math.cos(tc.angle) * tc.radius;
      const z = Math.sin(tc.angle) * tc.radius;
      tc.vehicle.pos.set(x, 0.58, z);
      tc.vehicle.yaw = -tc.angle + (tc.laneDir > 0 ? 0 : Math.PI);
      tc.vehicle.speed = tc.speed;
      tc.vehicle.root.position.copy(tc.vehicle.pos);
      tc.vehicle.root.rotation.y = tc.vehicle.yaw;
      tc.driverMesh.animate(time, false, true);

      if (distToPlayer < 8.0 && time - this.lastChatterTime > 7.5) {
        this.lastChatterTime = time;
        tc.chatterIdx = (tc.chatterIdx + 1) % DRIVER_CHATTER.length;
        onChatter(tc.driverName, DRIVER_CHATTER[tc.chatterIdx]);
      }
    }

    // 2. Update Ejected Drivers
    for (let i = this.ejectedDrivers.length - 1; i >= 0; i--) {
      const ed = this.ejectedDrivers[i];
      ed.ttl -= dt;
      ed.vel.y -= 18 * dt;
      ed.pos.addScaledVector(ed.vel, dt);
      if (ed.pos.y < 0.05) {
        ed.pos.y = 0.05;
        ed.vel.set(0, 0, 0);
      }
      ed.pet.root.position.copy(ed.pos);
      ed.pet.animate(time, ed.vel.length() < 0.2, false, true);
      if (ed.ttl <= 0) {
        scene.remove(ed.pet.root);
        this.ejectedDrivers.splice(i, 1);
      }
    }

    // 3. Warden & Jail Containment Check
    this.wardenPet.animate(time, false, false);
    if (this.inJail) {
      // Keep player inside cell bounds if laser gate is still active
      if (
        !this.jailGateOpen &&
        (playerPos.x < 20.0 || playerPos.x > 28.0 || playerPos.z < -22.0 || playerPos.z > -14.0)
      ) {
        physics.teleportPlayer(this.jailCenter.x, 1.35, this.jailCenter.z);
      }
      this.jailTimer -= dt;
      if (this.jailTimer <= 0) {
        this.escapeFromJail(physics, 'timer');
        onChatter('Warden-429', 'HTTP 429 cooldown expired. Returning Unit #402 to Plaza.');
        onJailExpired?.();
      }
      return;
    }

    // 4. Wanted Heat & Police-429 Interceptor Pursuit (works on foot AND vs stolen cars!)
    this.lastPlayerPos.copy(playerPos);
    if (this.wantedLevel > 0 && !rootAccess) {
      this.heatTimer -= dt;
      if (this.heatTimer <= 0) {
        this.clearHeat();
        onChatter('Police-429 Dispatch', 'Visual lost. Pursuit cooled down.');
        return;
      }

      const playerSpeed = activeVehicle ? Math.abs(activeVehicle.speed) : 0;
      const chaseSpeed = (activeVehicle ? 15.5 : 6.2) + this.wantedLevel * (activeVehicle ? 4.8 : 1.5);
      const flashRed = Math.floor(time * 9) % 2 === 0;
      let touching = false;

      for (const enf of this.enforcers) {
        if (!enf.active) continue;
        (enf.redBar.material as THREE.MeshBasicMaterial).color.setHex(flashRed ? 0xff2b2b : 0x3b0909);
        (enf.blueBar.material as THREE.MeshBasicMaterial).color.setHex(flashRed ? 0x0a1c42 : 0x3596ff);

        const dx = playerPos.x - enf.pos.x;
        const dz = playerPos.z - enf.pos.z;
        const d = Math.hypot(dx, dz);
        if (d > 2.2) {
          enf.pos.x += (dx / d) * chaseSpeed * dt;
          enf.pos.z += (dz / d) * chaseSpeed * dt;
        }
        enf.pos.y = THREE.MathUtils.lerp(enf.pos.y, Math.max(0.15, playerPos.y - 0.3), 1 - Math.exp(-5 * dt));
        enf.cruiser.position.copy(enf.pos);
        enf.cruiser.rotation.y = Math.atan2(-dx, -dz);
        enf.pet.animate(time, true, true, true);

        // Arrest check: intercept on foot (< 2.5m) OR box/slow down player's car (< 4.2m & speed < 14 m/s)
        if ((!activeVehicle && d < 2.5) || (activeVehicle && d < 4.2 && playerSpeed < 14.5)) {
          touching = true;
        }
      }

      if (touching) {
        this.catchProgress += dt;
        if (this.catchProgress >= 1.15) {
          this.sendToJail(physics);
          onBusted();
        }
      } else {
        this.catchProgress = Math.max(0, this.catchProgress - dt * 0.45);
      }
    }
  }
}
