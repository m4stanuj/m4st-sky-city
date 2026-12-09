import * as THREE from "three";

const paint = {
  limestone: 0xe5bd86, pale: 0xf7dcb1, cream: 0xfbe5bd, mortar: 0x805e51,
  rose: 0xbd805e, ochre: 0xab7752, shade: 0x805949, stair: 0xc69365,
  copper: 0xcc9051, brass: 0xe8b45d, metal: 0x624c42, dark: 0x283b3d,
  teal: 0x41857e, jade: 0x377671, lightJade: 0x68a99b, deepJade: 0x25524f,
  led: 0xafe9a7, amber: 0xf6be61, red: 0xd96a51, skyInk: 0x375b66,
  moss: 0x61825c, grass: 0x91a66c, grassLight: 0xbac589,
  roseLeaf: 0xd7a1a6, peachLeaf: 0xf1bdac, leafShadow: 0xae7d8a,
  oak: 0x7b5140, woodTop: 0xbd8756, woodEdge: 0x946547,
  aqua: 0x77c9c5, fresh: 0xa2e1d7, blue: 0x448d9c, foam: 0xe2f4dd,
};

const floorColors = [0xceaa82, 0xe2bd92, 0xd9b28a, 0xecc59e, 0xdfb88c, 0xcdaa82];
const rockColors = [0xac8f7c, 0x9d8272, 0x968579, 0xb89e81, 0xc4a586, 0x8c7972];
const jadeColors = [0x3b817b, 0x40877f, 0x4f9889, 0x347371, 0x58a493];

export function buildWorld(scene) {
  const root = new THREE.Group();
  root.name = "Floating MAST atelier";
  scene.add(root);
  const hemi = new THREE.HemisphereLight(0xfff3db, 0xc1b6ac, 2.1);
  const sun = new THREE.DirectionalLight(0xffe0ad, 2.4);
  const rim = new THREE.DirectionalLight(0xbde5ea, 1.05);
  sun.position.set(-30, 38, 22);
  sun.castShadow=true;
  sun.shadow.mapSize.set(1024,1024);
  Object.assign(sun.shadow.camera,{left:-32,right:32,top:34,bottom:-34,near:1,far:110});
  sun.shadow.camera.updateProjectionMatrix();
  sun.shadow.normalBias=.055;
  sun.shadow.bias=-.0002;
  sun.shadow.autoUpdate=false;
  sun.shadow.needsUpdate=true;
  rim.position.set(18, 13, -40);
  root.add(hemi, sun, rim);

  const cube = new THREE.BoxGeometry(1, 1, 1);
  const rockGeometry = new THREE.DodecahedronGeometry(1, 0);
  const leafGeometry = new THREE.IcosahedronGeometry(1, 1);
  const pole = new THREE.CylinderGeometry(1, 1, 1, 8);
  const point = new THREE.CylinderGeometry(.23, 1, 1, 7);
  const sphere = new THREE.SphereGeometry(1, 12, 8);
  const batches = new Map();
  const surfaces = new Map();
  const stamp = new THREE.Object3D();
  const spin = [];
  const current = [];
  const spray = [];
  const wings = [];
  const clouds = [];
  const lit = [];
  let seed = 171;
  const random = () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
  const pick = palette => palette[Math.floor(random() * palette.length)];

  function material(color, glow = false) {
    const key = color + ":" + glow;
    if (!surfaces.has(key)) {
      surfaces.set(key, new THREE.MeshStandardMaterial({
        color,
        roughness: .9,
        metalness: 0,
        emissive: glow ? color : 0,
        emissiveIntensity: glow ? .38 : 0,
        flatShading: true,
      }));
    }
    return surfaces.get(key);
  }

  function solid(shape, color, pos, size, rotation = [0, 0, 0], glow = false) {
    const key = shape.uuid + ":" + color + ":" + glow;
    if (!batches.has(key)) batches.set(key, { shape, material: material(color, glow), matrices: [] });
    stamp.position.set(...pos);
    stamp.scale.set(...size);
    stamp.rotation.set(...rotation);
    stamp.updateMatrix();
    batches.get(key).matrices.push(stamp.matrix.clone());
  }

  const box = (color, x, y, z, w, h, d, rz = 0) => solid(cube, color, [x, y, z], [w, h, d], [0, 0, rz]);
  const cylinder = (color, x, y, z, r, h, rz = 0) => solid(pole, color, [x, y, z], [r, h, r], [0, 0, rz]);

  function moving(shape, color, pos, size, parent = root, glow = false) {
    const mesh = new THREE.Mesh(shape, material(color, glow));
    mesh.position.set(...pos);
    mesh.scale.set(...size);
    parent.add(mesh);
    return mesh;
  }

  function rod(a, b, width, color, parent = null) {
    const p = new THREE.Vector3(...a);
    const q = new THREE.Vector3(...b);
    const length = p.distanceTo(q);
    stamp.position.copy(p).lerp(q, .5);
    stamp.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), q.sub(p).normalize());
    const size = [width, length, width];
    if (parent) {
      const mesh = moving(pole, color, stamp.position.toArray(), size, parent);
      mesh.quaternion.copy(stamp.quaternion);
    } else {
      solid(pole, color, stamp.position.toArray(), size, stamp.rotation.toArray().slice(0, 3));
    }
  }

  function paving(x, z, width, depth) {
    box(paint.mortar, x, -.21, z, width, .39, depth);
    const nx = Math.ceil(width / 1.15);
    const nz = Math.ceil(depth / 1.52);
    const w = width / nx;
    const d = depth / nz;
    for (let row = 0; row < nz; row++) {
      const centerZ = z - depth / 2 + (row + .5) * d;
      for (let col = 0; col < nx; col++) {
        const centerX = x - width / 2 + (col + .5) * w;
        box(pick(floorColors), centerX, -.037, centerZ, w - .032, .071, d - .035);
        if (random() > .76) {
          box(paint.ochre, centerX + (random() - .5) * w * .44, .001, centerZ, .23 + random() * .22, .003, .027);
        }
      }
    }
  }

  function cliff(x, top, z, width, depth, height, green = true) {
    for (let i = 0; i < 20; i++) {
      const angle = i * 2.399;
      const reach = Math.sqrt((i + 2) / 22);
      const scale = .53 + random() * .28;
      solid(rockGeometry, pick(rockColors), [
        x + Math.cos(angle) * width * .46 * reach,
        top - height * (.29 + reach * .13),
        z + Math.sin(angle) * depth * .46 * reach,
      ], [width * scale * .48, height * (.35 + random() * .28), depth * scale * .52],
      [random() * .36, random() * 1.7, random() * .55 - .27]);
    }
    if (green) {
      for (let i = 0; i < 15; i++) {
        const a = i * 2.399;
        const r = Math.sqrt((i + .6) / 16);
        solid(rockGeometry, pick([paint.grass, paint.moss, paint.grassLight]), [
          x + Math.cos(a) * width * .45 * r, top - .25, z + Math.sin(a) * depth * .46 * r,
        ], [width * .195, .4 + random() * .43, depth * .19], [0, a, 0]);
      }
    }
  }

  function blossom(x, y, z, scale, pink = true) {
    const colors = pink ? [paint.roseLeaf, paint.peachLeaf, paint.leafShadow] : [paint.grass, paint.grassLight, paint.moss];
    const top = [x + scale * .22, y + scale * 1.65, z];
    rod([x, y, z], top, scale * .12, paint.oak);
    for (let i = 0; i < 8; i++) {
      const a = i * 2.4;
      const r = scale * (.44 + random() * .35);
      const fork = [top[0] + Math.cos(a) * r, top[1] + (i % 3 - 1) * scale * .32, z + Math.sin(a) * r];
      rod([x, y + scale * .81, z], fork, scale * .056, paint.oak);
      solid(leafGeometry, pick(colors), fork, [scale * .72, scale * .48, scale * .73], [0, a, 0]);
    }
  }

  function flatArch(x, z, spring, inner, outer, depth) {
    const count = 15;
    for (let i = 0; i < count; i++) {
      const start = i * Math.PI / count + .011;
      const end = (i + 1) * Math.PI / count - .011;
      const profile = new THREE.Shape();
      profile.moveTo(Math.cos(start) * inner, Math.sin(start) * inner);
      profile.lineTo(Math.cos(start) * outer, Math.sin(start) * outer);
      profile.lineTo(Math.cos(end) * outer, Math.sin(end) * outer);
      profile.lineTo(Math.cos(end) * inner, Math.sin(end) * inner);
      profile.closePath();
      const stone = new THREE.Mesh(new THREE.ExtrudeGeometry(profile, { bevelEnabled: false, depth }), material(i === 7 ? paint.ochre : i % 3 ? paint.pale : paint.limestone));
      stone.position.set(x, spring, z - depth / 2);
      root.add(stone);
    }
  }

  function lantern(x, y, z, color = paint.amber) {
    box(paint.metal, x, y - .225, z, .38, .065, .38);
    box(paint.metal, x, y + .22, z, .41, .083, .41);
    solid(cube, color, [x, y, z], [.254, .39, .254], [0, 0, 0], true);
    for (const a of [-1, 1]) for (const b of [-1, 1]) {
      box(paint.copper, x + a * .151, y, z + b * .151, .034, .43, .034);
    }
    solid(point, paint.deepJade, [x, y + .31, z], [.28, .15, .28], [0, Math.PI / 4, 0]);
  }

  function pillar(x, y, z, h, wide = .93) {
    box(paint.shade, x, y + .15, z, wide * 1.39, .3, wide * 1.42);
    box(paint.pale, x, y + .37, z, wide * 1.26, .16, wide * 1.29);
    for (let k = 0; k < Math.ceil(h / .68); k++) {
      const segment = h / Math.ceil(h / .68);
      box(k % 3 ? paint.limestone : paint.pale, x, y + (k + .5) * segment, z, wide, segment - .024, wide);
    }
    box(paint.rose, x, y + h -.14, z, wide * 1.2, .14, wide * 1.18);
    box(paint.pale, x, y + h, z, wide * 1.32, .16, wide * 1.28);
  }

  function banner(x, y, z, width, color) {
    const cloth = new THREE.Group();
    cloth.position.set(x, y, z);
    root.add(cloth);
    const panels = [];
    for (let i = 0; i < 7; i++) {
      const panel = moving(cube, color, [0, -i * .23, 0], [width, .25, .038], cloth);
      panels.push(panel);
      moving(cube, paint.brass, [-width * .46, 0, .03], [.045, .25, .02], panelGuard(panel, cloth, i));
      moving(cube, paint.brass, [width * .46, 0, .03], [.045, .25, .02], panelGuard(panel, cloth, i));
    }
    moving(cube, paint.brass, [0, -.66, .07], [.17, .17, .029], cloth).rotation.z = Math.PI / 4;
    box(paint.brass, x, y + .16, z, width + .23, .09, .09);
    current.push(time => {
      panels.forEach((panel, i) => {
        panel.position.z = Math.sin(time * 2.2 + i * .71 + x) * i * .018;
        panel.rotation.x = .04 * Math.sin(time * 2.2 + i * .71 + x) * i;
      });
    });
  }

  function panelGuard(panel, parent, row) {
    const mount = new THREE.Group();
    mount.position.set(0, -row * .23, .02);
    parent.add(mount);
    current.push(() => {
      mount.position.z = panel.position.z + .025;
      mount.rotation.x = panel.rotation.x;
    });
    return mount;
  }

  paving(0, 35.5, 5.6, 35.6);
  for (const x of [-2.86, 2.86]) {
    box(paint.rose, x, -.25, 35.5, .23, .49, 35.4);
    box(paint.cream, x, .075, 35.5, .26, .15, 35.4);
    for (let z = 19.6; z < 53.3; z += 3.7) {
      pillar(x, .02, z, .69, .24);
      if (z < 50) box(paint.copper, x, .58, z + 1.77, .07, .085, 3.57);
      if (Math.round(z * 10) % 3 !== 1) lantern(x, 1.04, z);
    }
  }
  cliff(0, -4.8, 28.7, 6.6, 14, 8, false);
  cliff(0, -6.8, 3, 21, 32, 12.1);
  paving(0, 11.2, 7.4, 14.2);
  paving(0, 1.2, 16.6, 15);
  for (const side of [-1, 1]) {
    box(paint.pale, side * 8.26, .062, 1.2, .22, .124, 15.1);
    box(paint.deepJade, side * 8.29, .37, 1.2, .08, .12, 15);
    for (const z of [-5.6, -3.4, 1.8, 5.9, 8.3]) pillar(side * 8.19, 0, z, .54, .26);
    for (const z of [-3.3, 4.8, 8]) {
      box(paint.rose, side * 6.39, .19, z, 1.15, .38, 1.43);
      box(paint.cream, side * 6.39, .38, z, 1.23, .19, 1.5);
      blossom(side * 6.38, .42, z, z < 0 ? .86 : .6, z !== 4.8);
    }
    rod([side * 2.8, .016, 7.8], [side * 2.8, .016, -4.7], .029, paint.pale);
  }
  for (let r = 0; r < 2; r++) {
    solid(new THREE.RingGeometry(1, 1.035, 40), r ? paint.rose : paint.pale, [0, .014, 4.3], [1 + r * .67, 1 + r * .67, 1], [-Math.PI / 2, 0, 0]);
  }

  // The entrance is freestanding, so the atelier remains visible through it from the bridge.
  for (const side of [-1, 1]) {
    pillar(side * 3.37, 0, 18, 4.03, .93);
    pillar(side * 4.12, 0, 18, 5.05, .66);
    box(paint.teal, side * 4.12, 5.21, 18, .91, .17, .91);
    solid(point, paint.brass, [side * 4.12, 5.63, 18], [.47, .72, .47]);
    lantern(side * 3.42, 2.68, 18.67);
    banner(side * 3.72, 3.85, 18.62, .64, paint.deepJade);
  }
  flatArch(0, 18, 4.03, 2.93, 3.88, .9);
  flatArch(0, 18.48, 4.03, 2.87, 3, .085);
  for (const side of [-1, 1]) box(paint.brass, side * 3.25, 4.05, 18.49, .55, .1, .08);
  solid(cube, paint.brass, [0, 7.37, 18.49], [.39, .39, .04], [0, 0, Math.PI / 4], true);

  cliff(12.9, 3.85, 30, 12.5, 12.1, 15);
  cliff(15.8, 6.1, 24.7, 9.8, 9.2, 12.8);
  cliff(-13.1, 1.6, 36.2, 9.1, 10.4, 10.5);
  blossom(12, 3.86, 30.5, 1.48);
  blossom(16.6, 6.22, 24.7, 1.3);
  blossom(-13.2, 1.7, 36.4, 1.68);
  blossom(-11.4, 1.82, 35.3, .76, false);

  // Two continuous waterfall ribbons and drifting foam pools.
  function waterfall(x, y, z, width, height) {
    for (let strip = 0; strip < 10; strip++) {
      const t = strip / 9;
      const aqua = pick([paint.aqua, paint.blue, paint.fresh]);
      const sheet = moving(cube, aqua, [x + (t - .5) * width, y - height * .45, z + (random() - .5) * .18], [width * .126, height * (1.01 - .18 * Math.abs(t - .5)), .042]);
      sheet.rotation.x = -.08;
    }
    for (let i = 0; i < 34; i++) {
      const xOffset = (random() - .5) * width;
      const offset = random();
      const flow = moving(cube, pick([paint.foam, paint.fresh, paint.aqua]), [x + xOffset, y, z + .3], [.024 + random() * .051, .28 + random() * .59, .018], root, i % 3 === 0);
      spray.push({ flow, x: x + xOffset, y, z, offset, height, speed: .48 + random() * .37 });
    }
    for (let i = 0; i < 11; i++) {
      solid(leafGeometry, paint.foam, [x + (random() - .5) * width * 1.7, y - height + (random() - .5) * .67, z + 1 + random() * .65], [.27 + random() * .43, .21 + random() * .21, .41 + random() * .5]);
    }
  }
  waterfall(7.85, 3.85, 37.4, 3.35, 11.8);
  waterfall(-11.6, 1.9, 41.9, 4.35, 11.9);
  waterfall(14.28, 6.19, 26.5, 1.13, 5.3);

  for (let i = 0; i < 17; i++) {
    const side = i % 2 ? 1 : -1;
    const x = side * (20 + random() * 48), z = 28 - random() * 123, y = -4 + random() * 10;
    cliff(x, y, z, 3 + random() * 10, 4 + random() * 6, 3 + random() * 9);
    if (i % 3 === 0) {
      blossom(x, y, z, .92 + random() * .71, i % 2 === 0);
      if (i % 2 === 0) waterfall(x - 1.05, y, z + 1.1, .64, 6);
    }
  }

  // Open street-level workshop. Decorations frame the entrance without colliding with it.
  paving(0, -10.5, 14, 11);
  for (const side of [-1, 1]) {
    box(paint.pale, side * 6.94, 2.53, -10.57, .31, 5.05, 10.9);
    box(paint.shade, side * 6.77, .29, -10.55, .28, .58, 10.7);
    for (const x of [3.7, 6.64]) pillar(side * x, 0, -5.2, 4.42, .55);
    for (const z of [-8.04, -11.1, -14.2]) {
      pillar(side * 6.68, 0, z, 4.37, .55);
      lantern(side * 6.35, 2.7, z, z < -10 ? paint.led : paint.amber);
    }
    for (const z of [-7.9, -10.7, -13.5]) {
      const x = side * 6.67;
      box(paint.skyInk, x, 2.59, z, .18, 1.8, 1.75);
      box(paint.teal, x - side * .11, 2.57, z, .04, 1.57, 1.51);
      box(paint.brass, x - side * .15, 2.59, z, .04, 1.74, .089);
      box(paint.brass, x - side * .15, 2.57, z, .045, .065, 1.74);
      box(paint.pale, x, 1.66, z, .45, .11, 1.89);
    }
    lantern(side * 4.18, 2.49, -4.91);
    banner(side * 5.16, 4.0, -4.82, .87, side === 1 ? paint.rose : paint.deepJade);
    box(paint.oak, side * 5.45, .46, -10.87, 1.9, .11, 3.2);
    for (const z of [-12.23, -9.45]) box(paint.oak, side * 5.94, .22, z, .18, .44, .18);
    for (let i = 0; i < 10; i++) {
      box(pick([paint.teal, paint.rose, paint.ochre, paint.brass]), side * (5.17 + random() * .94), .61 + random() * .21, -12.12 + random() * 2.51, .13 + random() * .24, .14 + random() * .21, .14 + random() * .24);
    }
  }
  box(paint.limestone, 0, 2.69, -16, 14.1, 5.36, .42);
  for (let row = 0; row < 6; row++) for (let col = 0; col < 12; col++) {
    box(row % 2 ? paint.limestone : paint.pale, -6.5 + col * 1.175, .4 + row * .8, -15.77, 1.14, .77, .115);
  }
  box(paint.metal, 0, 4.62, -10.67, 14.51, .31, 11.6);
  box(paint.deepJade, 0, 4.78, -10.64, 14.81, .16, 11.82);
  box(paint.pale, 0, 4.59, -4.84, 14.75, .17, .68);
  flatArch(0, -5.04, 2.63, 2.76, 3.08, .42);
  box(paint.cream, 0, 5.74, -5.23, 14.27, .16, .91);
  for (let side of [-1, 1]) {
    for (let col = 0; col < 13; col++) {
      for (let row = 0; row < 5; row++) {
        const x = col * 1.117 - 6.7;
        const z = -10.5 + side * (row + .45) * 1.21;
        const y = 6.43 - row * .365 - (row === 4 ? .16 : 0);
        solid(cube, pick(jadeColors), [x, y, z], [1.12, .15, 1.39], [-side * .26, 0, 0]);
      }
    }
    box(paint.brass, 0, 4.86, -10.5 + side * 5.63, 14.7, .08, .31);
  }
  box(paint.brass, 0, 6.61, -10.5, 14.45, .11, .23);
  for (const x of [-6.9, 6.9]) {
    solid(point, paint.brass, [x, 6.88, -10.44], [.21, .6, .21]);
  }

  // Bench socket aligns to the guide's handoff animation at (0.55, 1.17, -11.58).
  box(paint.woodTop, 0, .82, -12.1, 3.82, .13, .92);
  box(paint.woodEdge, 0, .72, -11.61, 3.87, .14, .11);
  for (const x of [-1.61, 1.61]) {
    for (const z of [-12.45, -11.76]) {
      box(paint.oak, x, .39, z, .14, .76, .15);
      box(paint.metal, x, .086, z, .18, .12, .19);
    }
  }
  box(paint.rose, -.83, .55, -11.72, 1.15, .16, .15);
  for (const x of [-1.18, -.58]) box(paint.brass, x, .56, -11.618, .15, .035, .055);
  for (const x of [-1.61, -.9, -.41, 1.4]) {
    box(pick([paint.woodEdge, paint.teal, paint.rose]), x, .96, -12.3, .29, .16, .3);
    box(paint.brass, x, 1.047, -12.3, .14, .019, .164);
  }
  box(paint.dark, .55, 1.05, -11.81, .45, .342, .41);
  box(paint.copper, .55, 1.17, -11.60, .41, .29, .065);
  box(paint.deepJade, .55, 1.17, -11.563, .297, .165, .018);
  const socketGlow = moving(cube, paint.led, [.55, 1.17, -11.552], [.245, .106, .009], root, true);
  lit.push(socketGlow);

  // Workshop equipment is offset to leave the recorded demo's sightline clear.
  for (const side of [-1, 1]) {
    const x = side * 3.7;
    box(paint.dark, x, 1.28, -14.19, 2.14, 2.57, 1.09);
    box(paint.copper, x, 2.62, -14.09, 2.26, .14, 1.23);
    box(paint.woodEdge, x, .14, -14.07, 2.25, .25, 1.21);
    for (const xRail of [-.94, .94]) box(paint.copper, x + xRail, 1.39, -13.55, .13, 2.39, .14);
    for (let row = 0; row < 4; row++) {
      const y = .61 + row * .48;
      box(paint.deepJade, x, y, -13.59, 1.71, .35, .16);
      for (let col = 0; col < 4; col++) {
        const light = moving(cube, col % 3 ? paint.led : paint.amber, [x + (col - 1.5) * .39, y, -13.492], [.14, .061, .014], root, true);
        lit.push(light);
      }
    }
    rod([x, 2.79, -14.06], [x, 3.72, -14.06], .08, paint.copper);
    rod([x, 3.72, -14.06], [side * 6.32, 3.72, -14.06], .08, paint.copper);
    rod([side * 6.32, 3.72, -14.06], [side * 6.32, 3.72, -7.7], .08, paint.copper);
  }

  // Observatory drum and copper ribs crown the workshop.
  const towerX = 1.68;
  const towerZ = -12.57;
  const towerRing = (radius, thickness, y, color) => cylinder(color, towerX, y, towerZ, radius, thickness);
  towerRing(3.84, .29, 6.53, paint.rose);
  towerRing(3.77, .13, 6.74, paint.brass);
  towerRing(3.52, 1.69, 7.57, paint.pale);
  towerRing(3.65, .14, 8.46, paint.brass);
  for (let i = 0; i < 12; i++) {
    const a = i * Math.PI / 6;
    solid(cube, paint.deepJade, [towerX + Math.sin(a) * 3.53, 7.58, towerZ + Math.cos(a) * 3.53], [.58, .91, .082], [0, a, 0]);
    solid(cube, paint.amber, [towerX + Math.sin(a) * 3.58, 7.58, towerZ + Math.cos(a) * 3.58], [.39, .72, .024], [0, a, 0], true);
  }
  const dome = new THREE.SphereGeometry(1, 24, 10, 0, Math.PI * 2, 0, Math.PI / 2);
  solid(dome, paint.jade, [towerX, 8.5, towerZ], [3.61, 3.01, 3.61]);
  for (let rib = 0; rib < 16; rib++) {
    const a = rib * Math.PI / 8;
    for (let step = 0; step < 10; step++) {
      const mark = angle => [towerX + Math.cos(a) * Math.sin(angle) * 3.62, 8.5 + Math.cos(angle) * 3, towerZ + Math.sin(a) * Math.sin(angle) * 3.62];
      rod(mark(step * Math.PI / 20), mark((step + 1) * Math.PI / 20), .045, paint.brass);
    }
  }
  towerRing(.55, .23, 11.47, paint.brass);
  towerRing(.18, .92, 12.02, paint.copper);
  solid(sphere, paint.brass, [towerX, 12.52, towerZ], [.24, .25, .24]);
  solid(point, paint.brass, [towerX, 12.87, towerZ], [.133, .5, .133]);

  const wheel = new THREE.Group();
  wheel.position.set(towerX, 9.65, -8.93);
  root.add(wheel);
  const hoop = new THREE.TorusGeometry(1, .034, 6, 44);
  for (const [r, color] of [[1.75, paint.brass], [1.52, paint.copper], [1.13, paint.brass]]) {
    moving(hoop, color, [0, 0, .01], [r, r, r], wheel);
  }
  for (let i = 0; i < 12; i++) {
    const a = i * Math.PI / 6;
    const at = r => [Math.cos(a) * r, Math.sin(a) * r, .12];
    rod(at(1.23), at(1.73), .036, paint.brass, wheel);
    moving(sphere, i % 3 ? paint.copper : paint.cream, at(1.51), [.095, .095, .095], wheel);
  }
  rod([-1.17, -.37, .12], [1.31, .42, .12], .071, paint.copper, wheel);
  moving(sphere, paint.amber, [0, 0, .14], [.22, .22, .16], wheel, true);
  spin.push(wheel);

  // A small wind indicator and floating terraces keep the skyline asymmetric.
  for (const [x, z, h] of [[-5.5, -13.8, 8.9], [5.61, -14.4, 7.81]]) {
    pillar(x, 4.8, z, h - 4.8, 1.04);
    cylinder(paint.teal, x, h + .21, z, .65, .32);
    solid(point, paint.jade, [x, h + .92, z], [.73, 1.25, .73], [0, Math.PI / 4, 0]);
    solid(point, paint.brass, [x, h + 1.54, z], [.13, .3, .13]);
    lantern(x, h - .62, z + .72);
  }
  const vane = new THREE.Group();
  vane.position.set(-5.48, 8.76, -12.59);
  root.add(vane);
  moving(sphere, paint.brass, [0, 0, .1], [.21, .21, .16], vane);
  for (let i = 0; i < 4; i++) {
    const a = i * Math.PI / 2;
    const blade = moving(cube, paint.copper, [Math.cos(a) * .69, Math.sin(a) * .69, .09], [1.09, .18, .059], vane);
    blade.rotation.z = a + .14;
  }
  spin.push(vane);

  // Soft horizon, made from depth-separated banks rather than a screen overlay.
  const cloudMaterial = new THREE.MeshLambertMaterial({ color: 0xffe8cf, emissive: 0xc2c2cd, emissiveIntensity: .43, flatShading: false });
  const cloudGeometry = new THREE.SphereGeometry(1, 12, 8);
  for (let i = 0; i < 18; i++) {
    const g = new THREE.Group();
    const x = -83 + random() * 166, z = 42 - random() * 176, y = -15 - random() * 8;
    g.position.set(x, y, z);
    root.add(g);
    for (let j = 0; j < 6; j++) {
      const puff = new THREE.Mesh(cloudGeometry, cloudMaterial);
      puff.position.set((random() - .5) * 25, (random() - .5) * 2.2, (random() - .5) * 9);
      puff.scale.set(5 + random() * 10, 2 + random() * 3.3, 5 + random() * 8);
      g.add(puff);
    }
    clouds.push({ g, x, phase: random() * 7 });
  }

  for (let i = 0; i < 9; i++) {
    const bird = new THREE.Group();
    const feather = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(0, 0, 0), new THREE.Vector3(.7, .014, -.09), new THREE.Vector3(.29, -.02, .27)]);
    feather.computeVertexNormals();
    const birdMaterial = new THREE.MeshBasicMaterial({ color: i % 2 ? 0x68717b : 0xf6e0c2, side: THREE.DoubleSide });
    const right = new THREE.Mesh(feather, birdMaterial), left = new THREE.Mesh(feather, birdMaterial);
    left.scale.x = -1;
    bird.add(right, left);
    root.add(bird);
    wings.push({ bird, right, left, offset: i * .73, y: 4.5 + random() * 8.5, z: 2 - random() * 38 });
  }

  for (const { shape, material: surface, matrices } of batches.values()) {
    const objects = new THREE.InstancedMesh(shape, surface, matrices.length);
    objects.castShadow=true;
    objects.receiveShadow=true;
    matrices.forEach((matrix, i) => objects.setMatrixAt(i, matrix));
    objects.instanceMatrix.needsUpdate = true;
    objects.computeBoundingSphere();
    root.add(objects);
  }

  let online = false;
  return {
    update(time) {
      spin[0].rotation.z = -time * .16;
      spin[1].rotation.z = time * .81;
      current.forEach(animate => animate(time));
      for (const { flow, x, y, z, offset, height, speed } of spray) {
        const pass = (time * speed + offset) % 1;
        flow.position.set(x + Math.sin(time + offset * 14) * .043, y - pass * height, z + .095 + pass * .73);
      }
      for (const { g, x, phase } of clouds) g.position.x = x + Math.sin(time * .084 + phase) * 3.6;
      for (const { bird, right, left, offset, y, z } of wings) {
        const a = time * .24 + offset;
        bird.position.set(Math.sin(a) * 21, y + Math.sin(a * 2) * .75, z + Math.cos(a) * 12);
        bird.rotation.y = a;
        right.rotation.z = Math.sin(time * 6 + offset) * .49;
        left.rotation.z = -right.rotation.z;
      }
      lit.forEach((light, ix) => { light.visible = online || (ix !== 0 && Math.sin(time * 3.5 + ix * 1.2) > .41); });
    },
    setRelay(connected) {
      online = Boolean(connected);
      lit.forEach(light => { light.visible = online; });
    }
  };
}
