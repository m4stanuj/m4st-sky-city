import * as THREE from 'three';
import type { ArcadeId } from '../core/EventBus.ts';
import type { PhysicsWorld } from '../physics/PhysicsWorld.ts';
import { attachGlbTo } from './ModelLibrary.ts';
import type { ShaderUniformRegistry } from './TSLWaterAndShaders.ts';
import {
  createParallaxWindowMaterial,
  createStonePbrMaps,
  createWaterShaderMaterial,
  createWetRoadMaterial,
} from './TSLWaterAndShaders.ts';

export interface ArcadeCabinetZone {
  id: ArcadeId;
  title: string;
  subtitle: string;
  pos: THREE.Vector3;
}

export interface CitadelHandle {
  arcadeZones: ArcadeCabinetZone[];
  boostPads: THREE.Vector3[];
  collectCoinNear: (pos: THREE.Vector3) => boolean;
  setRelayOnline: (online: boolean) => void;
  /** Tower → bridge → floor signals climb to red in order (finale loop trap). */
  sweepAlert: () => void;
  clearAlert: () => void;
  setSkyKeyUnlocked: (unlocked: boolean) => void;
  update: (time: number, nightFactor: number) => void;
}

const PAINT = {
  limestone: 0xe5bd86,
  pale: 0xf7dcb1,
  cream: 0xfbe5bd,
  mortar: 0x805e51,
  rose: 0xbd805e,
  ochre: 0xab7752,
  shade: 0x805949,
  copper: 0xcc9051,
  brass: 0xe8b45d,
  metal: 0x624c42,
  dark: 0x283b3d,
  teal: 0x41857e,
  jade: 0x377671,
  deepJade: 0x25524f,
  led: 0xafe9a7,
  amber: 0xf6be61,
  oak: 0x7b5140,
  woodTop: 0xbd8756,
  grass: 0x91a66c,
  roseLeaf: 0xd7a1a6,
  peachLeaf: 0xf1bdac,
  foam: 0xe2f4dd,
};

export function buildCitadelAndCity(
  scene: THREE.Scene,
  physics: PhysicsWorld,
  shaderUniforms: ShaderUniformRegistry,
): CitadelHandle {
  const root = new THREE.Group();
  root.name = 'M4ST Sky-City';
  scene.add(root);

  const matCache = new Map<string, THREE.MeshStandardMaterial>();
  const getMat = (color: number, glow = false) => {
    const k = `${color}:${glow}`;
    let m = matCache.get(k);
    if (!m) {
      m = new THREE.MeshStandardMaterial({
        color,
        roughness: 0.85,
        metalness: color === PAINT.brass || color === PAINT.copper ? 0.35 : 0.05,
        emissive: glow ? color : 0,
        emissiveIntensity: glow ? 0.55 : 0,
        flatShading: true,
      });
      matCache.set(k, m);
    }
    return m;
  };

  const addStaticBlock = (
    color: number,
    cx: number,
    cy: number,
    cz: number,
    w: number,
    h: number,
    d: number,
    collide = true,
    rotY = 0,
    glow = false,
  ) => {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), getMat(color, glow));
    mesh.position.set(cx, cy, cz);
    mesh.rotation.y = rotY;
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    root.add(mesh);
    if (collide) physics.addStaticBox(cx, cy, cz, w / 2, h / 2, d / 2, rotY);
    return mesh;
  };

  // --- 1. MAIN WALKABLE DECKS (PBR Stone Tile Normal + Roughness Maps) ---
  const stoneMaps = createStonePbrMaps();
  const stoneDeckMat = (color: number) =>
    new THREE.MeshStandardMaterial({
      color,
      roughness: 0.72,
      metalness: 0.08,
      roughnessMap: stoneMaps.roughnessMap,
      bumpMap: stoneMaps.bumpMap,
      bumpScale: 0.035,
    });
  const addPbrDeck = (color: number, cx: number, cy: number, cz: number, w: number, h: number, d: number) => {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), stoneDeckMat(color));
    mesh.position.set(cx, cy, cz);
    mesh.receiveShadow = true;
    root.add(mesh);
    physics.addStaticBox(cx, cy, cz, w / 2, h / 2, d / 2);
  };
  // Bridge (z = 16.5..53.5, width = 6.2)
  addPbrDeck(PAINT.limestone, 0, -0.25, 35, 6.2, 0.5, 37);
  // Central Plaza (z = -5..16.5, x = -8.4..8.4)
  addPbrDeck(PAINT.pale, 0, -0.25, 5.75, 16.8, 0.5, 21.5);
  // MAST Open Workshop Floor (z = -16.2..-5, width = 14)
  addPbrDeck(PAINT.limestone, 0, -0.25, -10.6, 14.0, 0.5, 11.2);

  // Bridge balustrades & lanterns
  const lanternBulbs: THREE.Mesh[] = [];
  for (const side of [-1, 1]) {
    addStaticBlock(PAINT.rose, side * 3.0, 0.35, 35, 0.25, 0.7, 36.6);
    for (let z = 19.6; z <= 52; z += 4.5) {
      addStaticBlock(PAINT.pale, side * 3.0, 0.9, z, 0.3, 0.7, 0.3, false);
      const bulb = addStaticBlock(PAINT.amber, side * 3.0, 1.45, z, 0.24, 0.32, 0.24, false, 0, true);
      // Each lamp owns its material so the relay can light them one at a time.
      bulb.material = (bulb.material as THREE.MeshStandardMaterial).clone();
      lanternBulbs.push(bulb);
    }
  }

  // Sky Gate Arch (z = 18) — wide 5.6m clear center opening
  for (const side of [-1, 1]) {
    addStaticBlock(PAINT.pale, side * 3.55, 2.2, 18, 1.1, 4.4, 1.1);
    addStaticBlock(PAINT.teal, side * 3.55, 4.65, 18, 1.3, 0.4, 1.3, false);
  }
  addStaticBlock(PAINT.limestone, 0, 5.15, 18, 8.4, 0.9, 1.0, false);
  addStaticBlock(PAINT.brass, 0, 5.75, 18, 1.2, 0.4, 0.4, false, 0, true);

  // MAST Workshop Back Wall, Side Pillars & Workbench
  addStaticBlock(PAINT.limestone, 0, 2.5, -16.1, 14.2, 5.0, 0.45);
  addStaticBlock(PAINT.deepJade, 0, 4.85, -10.6, 14.4, 0.35, 11.4); // Workshop roof (walkable for Gap 02!)
  for (const side of [-1, 1]) {
    addStaticBlock(PAINT.pale, side * 6.9, 2.5, -10.6, 0.35, 5.0, 11.2);
  }
  // Workbench & glowing socket
  addStaticBlock(PAINT.woodTop, 0, 0.48, -12.1, 3.8, 0.96, 0.95);
  const socketGlow = addStaticBlock(PAINT.led, 0.55, 1.17, -11.55, 0.26, 0.14, 0.08, false, 0, true);

  // Observatory Dome crowning Workshop Roof (towerX=1.68, towerZ=-12.57)
  const towerDrum = new THREE.Mesh(new THREE.CylinderGeometry(3.4, 3.6, 2.0, 16), getMat(PAINT.pale));
  towerDrum.position.set(1.68, 6.0, -12.57);
  towerDrum.castShadow = true;
  root.add(towerDrum);
  physics.addStaticBox(1.68, 6.0, -12.57, 3.1, 1.0, 3.1);

  const dome = new THREE.Mesh(
    new THREE.SphereGeometry(3.55, 20, 12, 0, Math.PI * 2, 0, Math.PI / 2),
    getMat(PAINT.jade),
  );
  dome.position.set(1.68, 7.0, -12.57);
  dome.castShadow = true;
  root.add(dome);
  physics.addStaticBox(1.68, 8.6, -12.57, 2.5, 1.6, 2.5);

  // Spinning Brass Astrolabe Wheel
  const wheel = new THREE.Group();
  wheel.position.set(1.68, 9.65, -8.9);
  const hoop = new THREE.Mesh(new THREE.TorusGeometry(1.65, 0.06, 8, 36), getMat(PAINT.brass));
  wheel.add(hoop);
  root.add(wheel);

  // --- TREASURE GAP 02 CLIMBABLE BRASS SCAFFOLD / STAIRS (West side -> Roof -> Dome Crown) ---
  // Flight 1: Ground (-6.0, 0, -5.5) up to Workshop Roof (-5.6, 4.9, -14.5)
  for (let i = 0; i < 14; i++) {
    const t = i / 13;
    addStaticBlock(PAINT.copper, -5.6, 0.35 + t * 4.5, -5.5 - t * 8.6, 1.7, 0.28, 0.95);
  }
  // Flight 2: Roof (-3.2, 5.0, -12.6) stepping up to Dome Crown (1.68, 10.4, -12.57)
  for (let i = 0; i < 8; i++) {
    const t = i / 7;
    addStaticBlock(PAINT.brass, THREE.MathUtils.lerp(-3.5, 1.68, t), 5.2 + t * 5.2, -12.57, 1.3, 0.3, 1.4);
  }

  // --- WATERFALL + TREASURE GAP 01 HIDDEN ALCOVE ---
  const waterMat = createWaterShaderMaterial(shaderUniforms);
  const waterfallPlane = new THREE.Mesh(new THREE.PlaneGeometry(4.2, 12.2, 12, 12), waterMat);
  waterfallPlane.position.set(7.85, -1.8, 37.8);
  waterfallPlane.rotation.y = -0.15;
  root.add(waterfallPlane);

  // Side ledge off bridge at z = 36 -> leads behind waterfall to Gap 01 alcove!
  addStaticBlock(PAINT.rose, 5.4, -0.25, 35.8, 4.6, 0.45, 2.4);
  addStaticBlock(PAINT.limestone, 7.85, -0.25, 35.6, 3.0, 0.45, 3.0);
  // Cliff rock frame behind alcove
  addStaticBlock(PAINT.shade, 9.6, 2.2, 36.2, 1.2, 5.5, 4.8);

  // --- VIP PLAZA SKIFF PAD (illuminates on Master Sky Key) ---
  const vipRing = new THREE.Mesh(
    new THREE.RingGeometry(1.7, 2.05, 32),
    new THREE.MeshBasicMaterial({ color: PAINT.brass, side: THREE.DoubleSide }),
  );
  vipRing.rotation.x = -Math.PI / 2;
  vipRing.position.set(0, 0.02, 4.3);
  root.add(vipRing);

  // --- CHAI & CRT ARCADE STRIP + TOYBOX TABLE (South Courtyard Corners) ---
  const arcadeZones: ArcadeCabinetZone[] = [
    {
      id: 'huss',
      title: 'HUSS HUSS HUSS',
      subtitle: 'Phonk Rhythm Masher',
      pos: new THREE.Vector3(-5.8, 0, 12.8),
    },
    {
      id: 'kursi',
      title: 'Kursi Showdown',
      subtitle: 'Desi Satire Arena',
      pos: new THREE.Vector3(-3.3, 0, 12.8),
    },
    {
      id: 'scam',
      title: '150 Rupiya Tycoon',
      subtitle: 'Scam & 429 Dodge',
      pos: new THREE.Vector3(3.3, 0, 12.8),
    },
    {
      id: 'toybox',
      title: 'M4ST Toybox Table',
      subtitle: 'Router Plinko & Beat-Pad',
      pos: new THREE.Vector3(5.8, 0, 12.8),
    },
  ];

  const cabColors = [0xff6b5b, 0xf6be61, 0x62e3ba, 0x9aa8ff];
  arcadeZones.forEach((az, idx) => {
    const cab = new THREE.Group();
    cab.position.copy(az.pos);
    const body = new THREE.Mesh(new THREE.BoxGeometry(0.95, 1.75, 0.85), getMat(PAINT.dark));
    body.position.y = 0.88;
    body.castShadow = true;
    const screen = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.56, 0.08), getMat(cabColors[idx], true));
    screen.position.set(0, 1.28, -0.42);
    const marquee = new THREE.Mesh(new THREE.BoxGeometry(0.84, 0.22, 0.14), getMat(PAINT.brass, true));
    marquee.position.set(0, 1.72, -0.38);
    cab.add(body, screen, marquee);
    root.add(cab);
    physics.addStaticBox(az.pos.x, 0.88, az.pos.z, 0.48, 0.88, 0.44);
  });

  // --- OUTER ELEVATED SKY-HIGHWAY RING (Radius 58m, Width 12m) + CONNECTING SKY-BRIDGES ---
  const roadMat = createWetRoadMaterial(shaderUniforms);
  const highwayRing = new THREE.Mesh(new THREE.RingGeometry(52, 64, 72, 1), roadMat);
  highwayRing.rotation.x = -Math.PI / 2;
  highwayRing.position.y = 0.01;
  highwayRing.receiveShadow = true;
  root.add(highwayRing);

  // Physics road segments approximating the circular highway (36 segments)
  const segCount = 36;
  for (let i = 0; i < segCount; i++) {
    const a = (i / segCount) * Math.PI * 2;
    const r = 58;
    const segLen = (2 * Math.PI * r) / segCount + 1.2;
    physics.addStaticBox(Math.cos(a) * r, -0.25, Math.sin(a) * r, 6.2, 0.25, segLen / 2, -a);
  }

  // East & West Sky-Bridges connecting Plaza/Studios out to the Highway Ring
  addStaticBlock(PAINT.limestone, -35, -0.25, 5, 36, 0.5, 6.5);
  addStaticBlock(PAINT.limestone, 35, -0.25, 5, 36, 0.5, 6.5);
  // South Bridge extension to Highway Ring (z = 52..58)
  addStaticBlock(PAINT.limestone, 0, -0.25, 55, 8.5, 0.5, 8.0);

  // Smashable Physics Crates & Traffic Cones (real CC0 GLB props!)
  const crateMat = new THREE.MeshStandardMaterial({ color: 0xd98a4e, roughness: 0.7 });
  const coneMat = new THREE.MeshStandardMaterial({ color: 0xff6238, roughness: 0.5 });
  for (let i = 0; i < 16; i++) {
    const angle = (i / 16) * Math.PI * 2;
    const cx = Math.cos(angle) * 57.5;
    const cz = Math.sin(angle) * 57.5;
    const propGroup = new THREE.Group();
    const fallback = new THREE.Mesh(
      i % 2 === 0 ? new THREE.BoxGeometry(0.9, 0.9, 0.9) : new THREE.ConeGeometry(0.35, 0.85, 8),
      i % 2 === 0 ? crateMat : coneMat,
    );
    propGroup.add(fallback);
    attachGlbTo(i % 2 === 0 ? 'box.glb' : 'cone.glb', propGroup, {
      targetLength: i % 2 === 0 ? 0.95 : 0.85,
      baseY: -0.42,
    });
    root.add(propGroup);
    physics.addDynamicProp(propGroup, cx, 0.65, cz, 0.45, 0.45, 0.45, 6);
  }

  // Stylized Kenney City-Kit Tree Clusters flanking Sky Plaza Corners
  for (const [tx, tz] of [
    [-7.6, 15.2],
    [7.6, 15.2],
    [-7.6, -3.4],
    [7.6, -3.4],
  ]) {
    const patch = new THREE.Group();
    patch.position.set(tx, 0.02, tz);
    root.add(patch);
    attachGlbTo('city/trees.glb', patch, { targetLength: 2.9, baseY: 0 });
  }

  // --- 4 STUNT JUMP RAMPS & 4 TURBO BOOST PADS ON SKY-HIGHWAY ---
  const boostPads: THREE.Vector3[] = [];
  const boostMat = new THREE.MeshBasicMaterial({ color: 0x63f5d0, toneMapped: false });
  const rampMat = new THREE.MeshStandardMaterial({ color: 0xe6b45c, roughness: 0.35, metalness: 0.45 });
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2 + 0.78;
    const rx = Math.cos(a) * 58;
    const rz = Math.sin(a) * 58;
    const ramp = new THREE.Mesh(new THREE.BoxGeometry(3.8, 0.35, 7.2), rampMat);
    ramp.position.set(rx, 0.68, rz);
    ramp.rotation.set(-0.24, -a, 0);
    ramp.castShadow = true;
    root.add(ramp);
    physics.addStaticBox(rx, 0.68, rz, 1.9, 0.18, 3.6, -a);

    const padAngle = a - 0.14;
    const px = Math.cos(padAngle) * 58;
    const pz = Math.sin(padAngle) * 58;
    const pad = new THREE.Mesh(new THREE.BoxGeometry(3.4, 0.08, 4.4), boostMat);
    pad.position.set(px, 0.06, pz);
    pad.rotation.y = -padAngle;
    root.add(pad);
    boostPads.push(new THREE.Vector3(px, 0.5, pz));
  }

  // --- 12 HIGHWAY STREET LAMPS ---
  const lampPostMat = new THREE.MeshStandardMaterial({ color: 0x283b3d, roughness: 0.5, metalness: 0.6 });
  const lampGlowMat = new THREE.MeshBasicMaterial({ color: 0xffe4a0, toneMapped: false });
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    const lx = Math.cos(a) * 63.4;
    const lz = Math.sin(a) * 63.4;
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.14, 4.6, 8), lampPostMat);
    pole.position.set(lx, 2.3, lz);
    const arm = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.12, 0.14), lampPostMat);
    arm.position.set(lx - Math.cos(a) * 0.6, 4.5, lz - Math.sin(a) * 0.6);
    arm.rotation.y = -a;
    const bulb = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.16, 0.35), lampGlowMat);
    bulb.position.set(lx - Math.cos(a) * 1.1, 4.4, lz - Math.sin(a) * 1.1);
    bulb.rotation.y = -a;
    root.add(pole, arm, bulb);
  }

  // --- 16 COLLECTIBLE HIGHWAY & BRIDGE GOLD TOKENS ---
  const coinMat = new THREE.MeshStandardMaterial({
    color: 0xffd56b,
    emissive: 0xd99b26,
    emissiveIntensity: 0.75,
    metalness: 0.7,
    roughness: 0.25,
  });
  const coinGeo = new THREE.CylinderGeometry(0.55, 0.55, 0.16, 14);
  coinGeo.rotateX(Math.PI / 2);
  const coins: Array<{ mesh: THREE.Mesh; pos: THREE.Vector3; cooldown: number }> = [];
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * Math.PI * 2 + 0.19;
    const r = i % 2 === 0 ? 55 : 61;
    const pos = new THREE.Vector3(Math.cos(a) * r, 1.15, Math.sin(a) * r);
    const mesh = new THREE.Mesh(coinGeo, coinMat);
    mesh.position.copy(pos);
    root.add(mesh);
    coins.push({ mesh, pos, cooldown: 0 });
  }

  // --- 4 WALKING CITIZEN BOTS ON PLAZA & BRIDGE ---
  const citizens: Array<{ group: THREE.Group; phase: number; centerZ: number; spanX: number }> = [];
  const citizenColors = [0x46b8a0, 0xf08c55, 0x8da6ff, 0xf2c25b];
  for (let i = 0; i < 4; i++) {
    const g = new THREE.Group();
    const body = new THREE.Mesh(
      new THREE.BoxGeometry(0.46, 0.68, 0.32),
      new THREE.MeshStandardMaterial({ color: citizenColors[i], roughness: 0.6 }),
    );
    body.position.y = 0.62;
    const head = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.32, 0.32), getMat(PAINT.cream));
    head.position.y = 1.14;
    const visor = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.08, 0.06), getMat(PAINT.led, true));
    visor.position.set(0, 1.15, -0.15);
    g.add(body, head, visor);
    root.add(g);
    citizens.push({
      group: g,
      phase: i * 1.7,
      centerZ: i < 2 ? 4 + i * 5 : 26 + i * 4,
      spanX: i < 2 ? 5.5 : 1.9,
    });
  }

  // --- OFF-THREAD 3-RING METROPOLIS (180+ Skyscrapers & Islands Batched via InstancedMesh!) ---
  const parallaxMats = [
    createParallaxWindowMaterial(shaderUniforms, '#ffd685'),
    createParallaxWindowMaterial(shaderUniforms, '#7ef5dc'),
    createParallaxWindowMaterial(shaderUniforms, '#ff9c87'),
  ];
  const neonColors = [0x63f5d0, 0xffc663, 0xff7663];
  const skyscraperPalette = [0x26444e, 0x2f535b, 0x3b4d63, 0x1e3545, 0x453b52, 0x254040];

  const worker = new Worker(new URL('../../workers/world.worker.ts', import.meta.url), { type: 'module' });
  worker.onmessage = (e: MessageEvent<{ buffer: ArrayBuffer; count: number }>) => {
    const arr = new Float32Array(e.data.buffer);
    const stride = 9;
    const unitBox = new THREE.BoxGeometry(1, 1, 1);
    const batchDummy = new THREE.Object3D();

    const podiumMats: THREE.Matrix4[] = [];
    const crownEntries: Array<{ mat: THREE.Matrix4; col: number }> = [];
    const megaEntries: Array<{ mat: THREE.Matrix4; col: number }> = [];
    const islandMats: THREE.Matrix4[] = [];

    for (let i = 0; i < e.data.count; i++) {
      const o = i * stride;
      const x = arr[o];
      const y = arr[o + 1];
      const z = arr[o + 2];
      const w = arr[o + 3];
      const h = arr[o + 4];
      const d = arr[o + 5];
      const rotY = arr[o + 6];
      const kind = arr[o + 7];
      const colIdx = arr[o + 8];

      batchDummy.position.set(x, y, z);
      batchDummy.rotation.set(0, rotY, 0);
      batchDummy.scale.set(w, h, d);
      batchDummy.updateMatrix();

      if (kind === 0) {
        // Inner Ring detailed Parallax Window towers
        const tower = new THREE.Mesh(
          new THREE.BoxGeometry(w, h, d),
          parallaxMats[colIdx % parallaxMats.length],
        );
        tower.position.set(x, y, z);
        tower.rotation.y = rotY;
        root.add(tower);
      } else if (kind === 1) {
        podiumMats.push(batchDummy.matrix.clone());
      } else if (kind === 2) {
        crownEntries.push({ mat: batchDummy.matrix.clone(), col: neonColors[colIdx % neonColors.length] });
      } else if (kind === 3) {
        megaEntries.push({
          mat: batchDummy.matrix.clone(),
          col: skyscraperPalette[colIdx % skyscraperPalette.length],
        });
      } else {
        islandMats.push(batchDummy.matrix.clone());
      }
    }

    if (podiumMats.length) {
      const inst = new THREE.InstancedMesh(unitBox, getMat(PAINT.shade), podiumMats.length);
      podiumMats.forEach((m, idx) => inst.setMatrixAt(idx, m));
      inst.instanceMatrix.needsUpdate = true;
      root.add(inst);
    }
    if (islandMats.length) {
      const inst = new THREE.InstancedMesh(unitBox, getMat(PAINT.mortar), islandMats.length);
      islandMats.forEach((m, idx) => inst.setMatrixAt(idx, m));
      inst.instanceMatrix.needsUpdate = true;
      root.add(inst);
    }
    if (megaEntries.length) {
      const inst = new THREE.InstancedMesh(
        unitBox,
        new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.45, metalness: 0.35 }),
        megaEntries.length,
      );
      megaEntries.forEach((e2, idx) => {
        inst.setMatrixAt(idx, e2.mat);
        inst.setColorAt(idx, new THREE.Color(e2.col));
      });
      inst.instanceMatrix.needsUpdate = true;
      if (inst.instanceColor) inst.instanceColor.needsUpdate = true;
      root.add(inst);
    }
    if (crownEntries.length) {
      const inst = new THREE.InstancedMesh(
        unitBox,
        new THREE.MeshBasicMaterial({ color: 0xffffff, toneMapped: false }),
        crownEntries.length,
      );
      crownEntries.forEach((e2, idx) => {
        inst.setMatrixAt(idx, e2.mat);
        inst.setColorAt(idx, new THREE.Color(e2.col).multiplyScalar(1.35));
      });
      inst.instanceMatrix.needsUpdate = true;
      if (inst.instanceColor) inst.instanceColor.needsUpdate = true;
      root.add(inst);
    }

    worker.terminate();
  };
  worker.postMessage({ seed: 4022026 });

  // --- HDR NEON SKY-BILLBOARDS AROUND THE HIGHWAY ---
  const billboardDefs = [
    { text: 'M4ST_SANDBOX_v402', sub: '60HZ SIMULATION ACTIVE', angle: 0.55, color: '#63f5d0' },
    { text: 'KAIROCUT 4K STUDIO', sub: 'SCRUB 04.02s FOR SECRET', angle: 2.15, color: '#ff9c87' },
    { text: 'HTTP 429 QUARANTINE', sub: 'PROMPT-INJECT TO ESCAPE', angle: 3.75, color: '#ffd56b' },
    { text: 'HUSS HUSS PHONK FM', sub: 'PLAZA ARCADE OPEN 24/7', angle: 5.2, color: '#9aa8ff' },
  ];
  for (const bb of billboardDefs) {
    const c = document.createElement('canvas');
    c.width = 512;
    c.height = 160;
    const ctx = c.getContext('2d')!;
    ctx.fillStyle = '#0c1c20';
    ctx.fillRect(0, 0, 512, 160);
    ctx.strokeStyle = bb.color;
    ctx.lineWidth = 6;
    ctx.strokeRect(8, 8, 496, 144);
    ctx.fillStyle = bb.color;
    ctx.font = 'bold 38px Consolas';
    ctx.textAlign = 'center';
    ctx.fillText(bb.text, 256, 70);
    ctx.fillStyle = '#fff5d8';
    ctx.font = '22px monospace';
    ctx.fillText(bb.sub, 256, 118);
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    const board = new THREE.Mesh(
      new THREE.PlaneGeometry(14, 4.4),
      new THREE.MeshBasicMaterial({ map: tex, side: THREE.DoubleSide, toneMapped: false }),
    );
    const r = 67;
    board.position.set(Math.cos(bb.angle) * r, 9.5, Math.sin(bb.angle) * r);
    board.lookAt(0, 9.5, 0);
    root.add(board);
  }

  // --- LOWER ILLUMINATED CLOUD SEA (y = -28m) ---
  const cloudSeaCount = 54;
  const cloudSea = new THREE.InstancedMesh(
    new THREE.SphereGeometry(1, 10, 8),
    new THREE.MeshLambertMaterial({ color: 0xfbe5d4, emissive: 0x798ca3, emissiveIntensity: 0.42 }),
    cloudSeaCount,
  );
  const cDummy = new THREE.Object3D();
  for (let i = 0; i < cloudSeaCount; i++) {
    const a = (i / cloudSeaCount) * Math.PI * 2 * 3;
    const rad = 45 + (i % 6) * 42;
    cDummy.position.set(Math.cos(a) * rad, -26 - (i % 4) * 3, Math.sin(a) * rad);
    cDummy.scale.set(16 + (i % 5) * 6, 3.2, 14 + (i % 4) * 5);
    cDummy.updateMatrix();
    cloudSea.setMatrixAt(i, cDummy.matrix);
  }
  cloudSea.instanceMatrix.needsUpdate = true;
  root.add(cloudSea);

  // --- RING-2 HIGHWAY CRUISERS & 240 MULTI-TIER RING-3 SKY LIGHT STREAKS ---
  const ring2Count = 16;
  const ring2Mesh = new THREE.InstancedMesh(
    new THREE.BoxGeometry(1.7, 0.75, 3.6),
    new THREE.MeshStandardMaterial({ color: 0x3b7a78, roughness: 0.4, metalness: 0.45 }),
    ring2Count,
  );
  for (let i = 0; i < ring2Count; i++) {
    ring2Mesh.setColorAt(i, new THREE.Color().setHSL((i * 0.21) % 1, 0.65, 0.52));
  }
  if (ring2Mesh.instanceColor) ring2Mesh.instanceColor.needsUpdate = true;
  root.add(ring2Mesh);

  const ring3Count = 240;
  const ring3Mesh = new THREE.InstancedMesh(
    new THREE.BoxGeometry(0.55, 0.28, 3.4),
    new THREE.MeshBasicMaterial({ color: 0xffffff, toneMapped: false }),
    ring3Count,
  );
  for (let i = 0; i < ring3Count; i++) {
    ring3Mesh.setColorAt(
      i,
      new THREE.Color(i % 2 === 0 ? 0xffebad : i % 3 === 0 ? 0x63f5d0 : 0xff4b4b).multiplyScalar(1.35),
    );
  }
  if (ring3Mesh.instanceColor) ring3Mesh.instanceColor.needsUpdate = true;
  root.add(ring3Mesh);

  // Antigravity Sky Manta Ray (1.8x) + Gemini Twin Swallows gliding overhead
  const manta = new THREE.Group();
  const mantaShape = new THREE.Shape();
  mantaShape.moveTo(0, 1.3);
  mantaShape.quadraticCurveTo(2.4, 0.4, 3.0, -0.4);
  mantaShape.quadraticCurveTo(1.2, -0.7, 0, -1.6);
  mantaShape.quadraticCurveTo(-1.2, -0.7, -3.0, -0.4);
  mantaShape.quadraticCurveTo(-2.4, 0.4, 0, 1.3);
  const mantaBody = new THREE.Mesh(
    new THREE.ExtrudeGeometry(mantaShape, {
      depth: 0.14,
      bevelEnabled: true,
      bevelSize: 0.05,
      bevelThickness: 0.05,
    }),
    new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.35, metalness: 0.45 }),
  );
  mantaBody.rotation.x = Math.PI / 2;
  const mantaRim = new THREE.Mesh(
    new THREE.TorusGeometry(1.5, 0.05, 6, 24),
    new THREE.MeshStandardMaterial({ color: 0x22d3ee, emissive: 0x22d3ee, emissiveIntensity: 0.9 }),
  );
  mantaRim.rotation.x = Math.PI / 2;
  mantaRim.scale.set(1.6, 0.65, 1);
  const mantaTail = new THREE.Mesh(
    new THREE.CylinderGeometry(0.03, 0.01, 2.4, 8),
    new THREE.MeshStandardMaterial({ color: 0x22d3ee, emissive: 0x22d3ee, emissiveIntensity: 0.8 }),
  );
  mantaTail.rotation.x = Math.PI / 2;
  mantaTail.position.z = 2.1;
  manta.add(mantaBody, mantaRim, mantaTail);
  root.add(manta);

  const birds: Array<{ group: THREE.Group; offset: number; y: number; z: number }> = [];
  const swallowMats = [
    new THREE.MeshStandardMaterial({
      color: 0x38bdf8,
      emissive: 0x0284c7,
      emissiveIntensity: 0.55,
      side: THREE.DoubleSide,
    }),
    new THREE.MeshStandardMaterial({
      color: 0x818cf8,
      emissive: 0x4f46e5,
      emissiveIntensity: 0.55,
      side: THREE.DoubleSide,
    }),
  ];
  for (let i = 0; i < 6; i++) {
    const bg = new THREE.Group();
    const wing = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.05, 0.32), swallowMats[i % 2]);
    bg.add(wing);
    root.add(bg);
    birds.push({ group: bg, offset: i * 1.05, y: 9 + (i % 3) * 2.1, z: -8 + i * 4 });
  }

  const dummy = new THREE.Object3D();
  let relayOnline = false;
  let skyKeyUnlocked = false;
  let relaySince = -1;
  let alertSince = -1;
  let lastTime = 0;

  return {
    arcadeZones,
    boostPads,
    collectCoinNear: (pos: THREE.Vector3) => {
      for (const c of coins) {
        if (c.cooldown <= 0 && c.pos.distanceTo(pos) < 2.5) {
          c.cooldown = 14;
          c.mesh.visible = false;
          return true;
        }
      }
      return false;
    },
    setRelayOnline: (online: boolean) => {
      relayOnline = online;
      relaySince = online ? lastTime : -1;
      socketGlow.visible = online;
    },
    sweepAlert: () => {
      alertSince = lastTime;
    },
    clearAlert: () => {
      alertSince = -1;
      for (const b of lanternBulbs) {
        const m = b.material as THREE.MeshStandardMaterial;
        m.emissive.setHex(PAINT.amber);
      }
    },
    setSkyKeyUnlocked: (unlocked: boolean) => {
      skyKeyUnlocked = unlocked;
      (vipRing.material as THREE.MeshBasicMaterial).color.setHex(unlocked ? 0x7bf4bb : PAINT.brass);
    },
    update: (time: number, nightFactor: number) => {
      lastTime = time;
      wheel.rotation.z = -time * 0.2;
      socketGlow.visible = relayOnline || Math.sin(time * 3.5) > 0.35;
      if (skyKeyUnlocked) {
        vipRing.rotation.z = time * 0.8;
      }

      // Relay cascade: workbench → bridge → courtyard, one lamp at a time.
      const alertWave = alertSince >= 0 ? (time - alertSince) / 0.7 : -1;
      for (let i = 0; i < lanternBulbs.length; i++) {
        const b = lanternBulbs[i];
        const m = b.material as THREE.MeshStandardMaterial;
        const base = 0.35 + nightFactor * 1.35;
        if (alertWave >= 0) {
          // Tower → bridge → floor signals climb to red in order, then hold.
          const band = Math.floor((i / lanternBulbs.length) * 3);
          const reached = alertWave >= band;
          m.emissive.setHex(reached ? 0xff4b3e : PAINT.amber);
          m.emissiveIntensity = reached ? base * 1.7 + Math.sin(time * 6) * 0.18 : base * 0.16;
          continue;
        }
        if (relayOnline) {
          // Relay online: lamps light one after another (cascade).
          const lit = THREE.MathUtils.clamp((time - relaySince) * 9 - i, 0, 1);
          m.emissive.setHex(PAINT.amber);
          m.emissiveIntensity = base * (0.14 + 0.86 * lit);
        } else {
          m.emissive.setHex(PAINT.amber);
          m.emissiveIntensity = base * 0.16;
        }
      }

      // Ring-2 Autonomous Highway Cruisers (r = 55m & 61m)
      for (let i = 0; i < ring2Count; i++) {
        const lane = i % 2 === 0 ? 1 : -1;
        const r = lane > 0 ? 55 : 61;
        const a = (i / ring2Count) * Math.PI * 2 + time * 0.19 * lane;
        dummy.position.set(Math.cos(a) * r, 0.58, Math.sin(a) * r);
        dummy.rotation.set(0, -a + (lane > 0 ? 0 : Math.PI), 0);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        ring2Mesh.setMatrixAt(i, dummy.matrix);
      }
      ring2Mesh.instanceMatrix.needsUpdate = true;

      // Ring-3 Distant Sky-Lane Headlight/Taillight Streaks across 4 Altitude Tiers (r = 95..200m)
      for (let i = 0; i < ring3Count; i++) {
        const dir = i % 2 === 0 ? 1 : -1;
        const r = 95 + (i % 6) * 20;
        const speed = 0.08 + (i % 4) * 0.035;
        const a = (i / ring3Count) * Math.PI * 2 + time * speed * dir;
        const tierY = 8 + (i % 4) * 11;
        dummy.position.set(Math.cos(a) * r, tierY, Math.sin(a) * r);
        dummy.rotation.set(0, -a, 0);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        ring3Mesh.setMatrixAt(i, dummy.matrix);
      }
      ring3Mesh.instanceMatrix.needsUpdate = true;

      const ma = time * 0.16;
      manta.position.set(Math.cos(ma) * 32, 16.5 + Math.sin(time * 0.9) * 1.4, Math.sin(ma) * 26);
      manta.rotation.set(Math.sin(time * 1.3) * 0.08, -ma, Math.cos(ma) * 0.12);

      for (const b of birds) {
        const a = time * 0.22 + b.offset;
        b.group.position.set(Math.sin(a) * 26, b.y + Math.sin(a * 2) * 0.9, b.z + Math.cos(a) * 14);
        b.group.rotation.y = a;
      }

      for (const c of coins) {
        if (c.cooldown > 0) {
          c.cooldown = Math.max(0, c.cooldown - 0.016);
          if (c.cooldown <= 0) c.mesh.visible = true;
        }
        if (c.mesh.visible) {
          c.mesh.rotation.y = time * 2.8;
          c.mesh.position.y = c.pos.y + Math.sin(time * 3 + c.pos.x) * 0.16;
        }
      }

      for (const cz of citizens) {
        const t = time * 0.6 + cz.phase;
        const x = Math.sin(t) * cz.spanX;
        const dx = Math.cos(t) * cz.spanX;
        cz.group.position.set(x, Math.abs(Math.sin(time * 7 + cz.phase)) * 0.06, cz.centerZ);
        cz.group.rotation.y = dx >= 0 ? -Math.PI / 2 : Math.PI / 2;
      }
    },
  };
}
