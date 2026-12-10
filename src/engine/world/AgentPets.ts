import * as THREE from 'three';

export type AgentPetKind = 'openclaw' | 'claude' | 'codex' | 'jarvis' | 'enforcer';

export interface AgentPetInstance {
  root: THREE.Group;
  body: THREE.Group;
  head: THREE.Group;
  halo?: THREE.Object3D;
  eyes?: THREE.Object3D;
  leftLimb?: THREE.Object3D;
  rightLimb?: THREE.Object3D;
  animate: (time: number, moving: boolean, working: boolean, awakened?: boolean) => void;
}

const pbr = (color: string | number, roughness = 0.3, metalness = 0.15) =>
  new THREE.MeshStandardMaterial({ color, roughness, metalness });

const emissiveMat = (color: string | number, intensity = 0.95) =>
  new THREE.MeshStandardMaterial({
    color,
    emissive: color,
    emissiveIntensity: intensity,
    roughness: 0.2,
    metalness: 0.08,
  });

const visorGlass = new THREE.MeshStandardMaterial({
  color: '#090e1a',
  roughness: 0.08,
  metalness: 0.32,
});

function createRoundedBoxGeometry(
  width: number,
  height: number,
  depth: number,
  radius: number,
  bevel = 0.03,
): THREE.ExtrudeGeometry {
  const w = width - bevel * 2;
  const h = height - bevel * 2;
  const r = Math.min(radius, w / 2, h / 2);
  const hw = w / 2;
  const hh = h / 2;

  const shape = new THREE.Shape();
  shape.moveTo(-hw + r, -hh);
  shape.lineTo(hw - r, -hh);
  shape.quadraticCurveTo(hw, -hh, hw, -hh + r);
  shape.lineTo(hw, hh - r);
  shape.quadraticCurveTo(hw, hh, hw - r, hh);
  shape.lineTo(-hw + r, hh);
  shape.quadraticCurveTo(-hw, hh, -hw, hh - r);
  shape.lineTo(-hw, -hh + r);
  shape.quadraticCurveTo(-hw, -hh, -hw + r, -hh);

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: Math.max(0.02, depth - bevel * 2),
    bevelEnabled: true,
    bevelSegments: 5,
    steps: 1,
    bevelSize: bevel,
    bevelThickness: bevel,
  });
  geo.center();
  return geo;
}

function makeNameplate(name: string, accent: string, y: number): THREE.Sprite {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 58;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#14292c';
  ctx.fillRect(18, 4, 220, 49);
  ctx.strokeStyle = accent;
  ctx.lineWidth = 3;
  ctx.strokeRect(20, 6, 216, 45);
  ctx.fillStyle = '#fff2cb';
  ctx.font = 'bold 23px Georgia';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(name, 128, 29);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, depthWrite: false, fog: true }));
  sp.position.set(0, y, 0);
  sp.scale.set(1.38, 0.31, 1);
  return sp;
}

/**
 * Builds official M4ST Universe 3D Mascot Pets matching Relative_Size_And_Cast_Lineup.svg,
 * clawd_mochi_3_4.jpeg, and preview_3d_render.jpg (OpenClaw Molty).
 */
export function buildAgentPet(kind: AgentPetKind, label?: string): AgentPetInstance {
  const root = new THREE.Group();
  const body = new THREE.Group();
  const head = new THREE.Group();
  root.add(body);
  body.add(head);

  let halo: THREE.Object3D | undefined;
  let eyes: THREE.Object3D | undefined;
  let leftLimb: THREE.Object3D | undefined;
  let rightLimb: THREE.Object3D | undefined;
  const legs: THREE.Object3D[] = [];

  if (kind === 'openclaw') {
    // Official Molty / OpenClaw Space Lobster (matches preview_3d_render.jpg & openclaw-mascot.svg)
    const redBody = pbr('#f14647', 0.34, 0.08);
    const darkEye = pbr('#121a26', 0.08, 0.35);
    const cyanPupil = emissiveMat('#22d3ee', 1.2);

    const torso = new THREE.Mesh(new THREE.SphereGeometry(0.44, 28, 22), redBody);
    torso.scale.set(1.0, 1.08, 0.92);
    torso.position.y = 0.64;
    torso.castShadow = true;
    body.add(torso);

    // 2 cute stubby red feet
    for (const side of [-1, 1]) {
      const foot = new THREE.Mesh(new THREE.CapsuleGeometry(0.085, 0.14, 8, 12), redBody);
      foot.position.set(side * 0.15, 0.15, 0.02);
      foot.castShadow = true;
      root.add(foot);
      legs.push(foot);
    }

    // 2 plump mitten lobster claws on sides
    const makeMittenClaw = (side: number) => {
      const claw = new THREE.Group();
      claw.position.set(side * 0.48, 0.62, 0.08);
      const mitt = new THREE.Mesh(new THREE.SphereGeometry(0.16, 18, 14), redBody);
      mitt.scale.set(1.15, 0.95, 0.85);
      mitt.castShadow = true;
      const thumb = new THREE.Mesh(new THREE.SphereGeometry(0.08, 12, 10), redBody);
      thumb.position.set(-side * 0.04, 0.1, 0.09);
      claw.add(mitt, thumb);
      body.add(claw);
      return claw;
    };
    leftLimb = makeMittenClaw(-1);
    rightLimb = makeMittenClaw(1);

    // Glossy eyes with glowing cyan pupils + curved red antennae
    const eyeGroup = new THREE.Group();
    for (const side of [-1, 1]) {
      const eyeOrb = new THREE.Mesh(new THREE.SphereGeometry(0.085, 16, 14), darkEye);
      eyeOrb.position.set(side * 0.145, 0.72, 0.36);
      const pupil = new THREE.Mesh(new THREE.SphereGeometry(0.036, 12, 10), cyanPupil);
      pupil.position.set(side * 0.145, 0.72, 0.432);
      eyeGroup.add(eyeOrb, pupil);

      const curve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(side * 0.14, 1.04, 0.08),
        new THREE.Vector3(side * 0.24, 1.24, 0.12),
        new THREE.Vector3(side * 0.35, 1.29, 0.16),
      ]);
      const ant = new THREE.Mesh(new THREE.TubeGeometry(curve, 12, 0.024, 8, false), redBody);
      head.add(ant);
    }
    head.add(eyeGroup);
    eyes = eyeGroup;

    root.add(makeNameplate(label ?? 'OpenClaw', '#f87171', 1.56));
  } else if (kind === 'claude') {
    // Official Clawd / Claude Code Mochi Crab (matches clawd_3D_3_4.png & clawd_mochi_3_4.jpeg!)
    const orange = pbr('#e06d2c', 0.42, 0.05);
    const mochiGlow = emissiveMat('#ff9f2e', 0.75);
    const pixelEye = pbr('#14110f', 0.2, 0.1);

    // Wide beveled blocky-crab body
    const shell = new THREE.Mesh(createRoundedBoxGeometry(0.84, 0.54, 0.52, 0.06, 0.035), orange);
    shell.position.y = 0.58;
    shell.castShadow = true;
    body.add(shell);

    // Recessed glowing Mochi LCD face plate + tall rectangular black pixel eyes
    const lcd = new THREE.Mesh(createRoundedBoxGeometry(0.56, 0.36, 0.04, 0.03, 0.01), mochiGlow);
    lcd.position.set(0, 0.58, 0.25);
    head.add(lcd);

    const eyeGroup = new THREE.Group();
    for (const side of [-1, 1]) {
      const eye = new THREE.Mesh(new THREE.BoxGeometry(0.085, 0.14, 0.05), pixelEye);
      eye.position.set(side * 0.14, 0.62, 0.275);
      eyeGroup.add(eye);
    }
    head.add(eyeGroup);
    eyes = eyeGroup;

    // 2 stubby side arm nubs
    const armGeo = createRoundedBoxGeometry(0.16, 0.18, 0.22, 0.03, 0.015);
    leftLimb = new THREE.Mesh(armGeo, orange);
    leftLimb.position.set(-0.48, 0.58, 0);
    rightLimb = new THREE.Mesh(armGeo, orange);
    rightLimb.position.set(0.48, 0.58, 0);
    body.add(leftLimb, rightLimb);

    // 4 iconic rectangular crab legs
    const legGeo = createRoundedBoxGeometry(0.11, 0.28, 0.36, 0.02, 0.012);
    for (const xOff of [-0.31, -0.11, 0.11, 0.31]) {
      const leg = new THREE.Mesh(legGeo, orange);
      leg.position.set(xOff, 0.18, 0);
      leg.castShadow = true;
      root.add(leg);
      legs.push(leg);
    }

    root.add(makeNameplate(label ?? 'Claude Code', '#fb923c', 1.32));
  } else if (kind === 'codex') {
    // Official Codex Blue Builder Bot (matches Relative_Size_And_Cast_Lineup.svg lines 27-35!)
    const blue = pbr('#3b82f6', 0.28, 0.18);
    const blueRim = pbr('#1e3a8a', 0.35, 0.35);
    const eyeBlue = emissiveMat('#60a5fa', 1.15);
    const antennaOrbMat = emissiveMat('#93c5fd', 1.25);

    const pillBody = new THREE.Mesh(createRoundedBoxGeometry(0.76, 0.7, 0.56, 0.22, 0.04), blue);
    pillBody.position.y = 0.68;
    pillBody.castShadow = true;
    const rim = new THREE.Mesh(createRoundedBoxGeometry(0.79, 0.73, 0.46, 0.22, 0.03), blueRim);
    rim.position.set(0, 0.68, -0.04);
    body.add(pillBody, rim);

    // Dark recessed rounded visor screen + 2 round glowing sky-blue eyes
    const screen = new THREE.Mesh(createRoundedBoxGeometry(0.52, 0.28, 0.06, 0.09, 0.015), visorGlass);
    screen.position.set(0, 0.72, 0.265);
    head.add(screen);

    const eyeGroup = new THREE.Group();
    for (const side of [-1, 1]) {
      const e = new THREE.Mesh(new THREE.SphereGeometry(0.058, 14, 12), eyeBlue);
      e.scale.set(1, 1, 0.5);
      e.position.set(side * 0.11, 0.72, 0.3);
      eyeGroup.add(e);
    }
    head.add(eyeGroup);
    eyes = eyeGroup;

    // Top antenna stem + glowing orb
    const antGroup = new THREE.Group();
    const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.03, 0.24, 10), eyeBlue);
    stem.position.set(0, 1.14, 0);
    const orb = new THREE.Mesh(new THREE.SphereGeometry(0.075, 16, 14), antennaOrbMat);
    orb.position.set(0, 1.28, 0);
    antGroup.add(stem, orb);
    head.add(antGroup);
    halo = antGroup;

    // 2 rounded blue feet
    for (const side of [-1, 1]) {
      const leg = new THREE.Mesh(new THREE.CapsuleGeometry(0.09, 0.18, 8, 12), pbr('#2563eb', 0.3, 0.2));
      leg.position.set(side * 0.18, 0.18, 0);
      leg.castShadow = true;
      root.add(leg);
      legs.push(leg);
    }

    root.add(makeNameplate(label ?? 'Codex', '#60a5fa', 1.66));
  } else if (kind === 'jarvis') {
    // Smooth Indigo & Brass Floating Astrolabe Drone Pet
    const indigo = pbr('#3f5596', 0.24, 0.38);
    const brass = pbr('#e5b45c', 0.25, 0.75);
    const mintArc = emissiveMat('#9ef7d4', 1.15);

    const orb = new THREE.Mesh(new THREE.SphereGeometry(0.38, 24, 20), indigo);
    orb.position.y = 0.74;
    orb.castShadow = true;
    const band = new THREE.Mesh(new THREE.TorusGeometry(0.38, 0.035, 10, 28), brass);
    band.rotation.x = Math.PI / 2;
    band.position.y = 0.74;
    const visor = new THREE.Mesh(createRoundedBoxGeometry(0.44, 0.24, 0.08, 0.08, 0.015), visorGlass);
    visor.position.set(0, 0.76, 0.33);
    const monoEye = new THREE.Mesh(new THREE.TorusGeometry(0.072, 0.022, 10, 20), mintArc);
    monoEye.position.set(0, 0.76, 0.38);
    body.add(orb, band);
    head.add(visor, monoEye);
    eyes = monoEye;

    const thruster = new THREE.Mesh(new THREE.ConeGeometry(0.14, 0.22, 12), mintArc);
    thruster.rotation.x = Math.PI;
    thruster.position.y = 0.26;
    body.add(thruster);

    const gyro = new THREE.Group();
    gyro.position.y = 0.74;
    const r1 = new THREE.Mesh(new THREE.TorusGeometry(0.52, 0.025, 10, 32), brass);
    const r2 = new THREE.Mesh(new THREE.TorusGeometry(0.46, 0.018, 10, 32), mintArc);
    r2.rotation.y = Math.PI / 2;
    gyro.add(r1, r2);
    head.add(gyro);
    halo = gyro;

    root.add(makeNameplate(label ?? 'Jarvis', '#ecca80', 1.62));
  } else {
    // Warden-429 Security Enforcer Pet: Smooth beveled tactical pill + siren beacon
    const gunmetal = pbr('#1e2636', 0.3, 0.55);
    const redGlow = emissiveMat('#ff3b30', 1.35);
    const blueGlow = emissiveMat('#3b82f6', 1.2);

    const pill = new THREE.Mesh(createRoundedBoxGeometry(0.7, 0.68, 0.52, 0.18, 0.035), gunmetal);
    pill.position.y = 0.68;
    pill.castShadow = true;
    const screen = new THREE.Mesh(createRoundedBoxGeometry(0.5, 0.2, 0.06, 0.06, 0.012), visorGlass);
    screen.position.set(0, 0.74, 0.24);
    const scanner = new THREE.Mesh(new THREE.CapsuleGeometry(0.035, 0.26, 6, 10), redGlow);
    scanner.rotation.z = Math.PI / 2;
    scanner.position.set(0, 0.74, 0.275);
    body.add(pill);
    head.add(screen, scanner);
    eyes = scanner;

    const sirenGroup = new THREE.Group();
    sirenGroup.position.set(0, 1.12, 0);
    const sirenR = new THREE.Mesh(new THREE.SphereGeometry(0.075, 12, 10), redGlow);
    sirenR.position.x = -0.09;
    const sirenB = new THREE.Mesh(new THREE.SphereGeometry(0.075, 12, 10), blueGlow);
    sirenB.position.x = 0.09;
    sirenGroup.add(sirenR, sirenB);
    head.add(sirenGroup);
    halo = sirenGroup;

    for (const side of [-1, 1]) {
      const boot = new THREE.Mesh(new THREE.CapsuleGeometry(0.09, 0.16, 8, 10), gunmetal);
      boot.position.set(side * 0.17, 0.18, 0);
      root.add(boot);
      legs.push(boot);
    }

    root.add(makeNameplate(label ?? 'Warden-429', '#ff5a52', 1.58));
  }

  const animate = (time: number, moving: boolean, working: boolean, awakened = false) => {
    const bounce = moving ? Math.abs(Math.sin(time * 9)) * 0.055 : Math.sin(time * 2.5) * 0.022;
    body.position.y = kind === 'jarvis' ? Math.sin(time * 3) * 0.075 : bounce;

    // Walk cycle for 2-legged or 4-legged pets (Clawd's 4 crab legs scuttle!)
    for (let i = 0; i < legs.length; i++) {
      const phase = time * 10 + (i % 2) * Math.PI;
      const s = moving ? Math.sin(phase) : 0;
      legs[i].position.z = s * 0.11;
      legs[i].position.y = (kind === 'claude' ? 0.18 : 0.17) + Math.max(0, s) * 0.05;
    }

    if (leftLimb && rightLimb) {
      const wave = working
        ? Math.sin(time * 8) * 0.28
        : moving
          ? Math.sin(time * 9) * 0.22
          : Math.sin(time * 2.2) * 0.06;
      leftLimb.rotation.x = wave;
      rightLimb.rotation.x = -wave;
      if (kind === 'openclaw') {
        leftLimb.rotation.z = Math.sin(time * 3.2) * 0.12;
        rightLimb.rotation.z = -Math.sin(time * 3.2) * 0.12;
      }
    }

    if (halo) {
      if (kind === 'codex') {
        halo.rotation.z = Math.sin(time * (awakened ? 6 : 2.5)) * 0.09;
      } else {
        halo.rotation.y = time * (awakened ? 3.5 : 1.5);
        if (kind === 'jarvis') halo.rotation.x = Math.sin(time * 1.6) * 0.35;
      }
    }

    if (eyes) {
      eyes.scale.y = (time + 1.5) % 4.3 < 0.09 ? 0.2 : 1;
    }

    head.rotation.y = awakened ? Math.sin(time * 5) * 0.12 : Math.sin(time * 1.4) * 0.06;
  };

  return { root, body, head, halo, eyes, leftLimb, rightLimb, animate };
}
