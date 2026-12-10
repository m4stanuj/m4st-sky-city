import * as THREE from 'three';
import type { StudioId } from '../core/EventBus.ts';
import type { PhysicsWorld } from '../physics/PhysicsWorld.ts';
import { type AgentPetKind, buildAgentPet } from './AgentPets.ts';

export interface StudioZone {
  id: StudioId;
  center: THREE.Vector3;
  doorPos: THREE.Vector3;
  benchPos: THREE.Vector3;
  bounds: { minX: number; maxX: number; minZ: number; maxZ: number };
}

export interface SeamlessStudiosHandle {
  zones: StudioZone[];
  projectorVideo: HTMLVideoElement;
  selectFilm: (film: string) => void;
  setRouterRepaired: (repaired: boolean) => void;
  setMastOnline: (online: boolean) => void;
  /** Pins a mission result onto a studio's in-world signboard (visible from the plaza). */
  setMissionNote: (studio: StudioId, note: string | null) => void;
  refreshPosters: (imageDataUrl?: string) => void;
  update: (
    time: number,
    dt: number,
    activeRoom: StudioId | null,
    workProgress: number,
    paused: boolean,
  ) => void;
}

function makeSign(
  title: string,
  subtitle: string,
  bg: string,
  border: string,
  subColor: string,
): { mesh: THREE.Mesh; update: (t: string, s: string) => void } {
  const c = document.createElement('canvas');
  c.width = 768;
  c.height = 160;
  const ctx = c.getContext('2d')!;
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  const update = (t: string, s: string) => {
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, c.width, c.height);
    ctx.strokeStyle = border;
    ctx.lineWidth = 6;
    ctx.strokeRect(8, 8, c.width - 16, c.height - 16);
    ctx.fillStyle = '#ffedca';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = 'bold 52px Georgia';
    ctx.fillText(t, c.width / 2, s ? 58 : 80, c.width - 40);
    if (s) {
      ctx.fillStyle = subColor;
      ctx.font = 'bold 26px Consolas';
      ctx.fillText(s, c.width / 2, 118, c.width - 40);
    }
    tex.needsUpdate = true;
  };
  update(title, subtitle);
  const mesh = new THREE.Mesh(
    new THREE.PlaneGeometry(3.8, 0.78),
    new THREE.MeshBasicMaterial({ map: tex, side: THREE.DoubleSide }),
  );
  return { mesh, update };
}

function makeOperator(
  name: string,
  kind: Exclude<AgentPetKind, 'enforcer'>,
): { group: THREE.Group; animate: (t: number, working: boolean) => void } {
  const pet = buildAgentPet(kind, name);
  return {
    group: pet.root,
    animate: (t: number, working: boolean) => pet.animate(t, false, working, false),
  };
}

export function buildSeamlessStudios(scene: THREE.Scene, physics: PhysicsWorld): SeamlessStudiosHandle {
  const root = new THREE.Group();
  root.name = 'SeamlessStudios';
  scene.add(root);

  const addWall = (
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
    root.add(m);
    physics.addStaticBox(cx, cy, cz, w / 2, h / 2, d / 2);
    return m;
  };

  const buildBuildingShell = (
    cx: number,
    cz: number,
    side: -1 | 1, // -1 = West of plaza, +1 = East of plaza
    colors: { wall: string; floor: string; trim: string; gold: string; light: string },
    title: string,
    subtitle: string,
    id: StudioId,
  ) => {
    const wMat = new THREE.MeshStandardMaterial({ color: colors.wall, roughness: 0.85 });
    const fMat = new THREE.MeshStandardMaterial({ color: colors.floor, roughness: 0.8 });
    const tMat = new THREE.MeshStandardMaterial({ color: colors.trim, roughness: 0.7 });
    const gMat = new THREE.MeshStandardMaterial({ color: colors.gold, roughness: 0.4, metalness: 0.4 });
    const glassMat = new THREE.MeshStandardMaterial({
      color: 0x8ad8d6,
      transparent: true,
      opacity: 0.28,
      roughness: 0.1,
      metalness: 0.2,
    });

    const w = 9.0;
    const d = 9.2;
    const h = 4.6;

    // Floor & Roof (solid Rapier colliders)
    addWall(cx, -0.15, cz, w, 0.3, d, fMat);
    addWall(cx, h + 0.15, cz, w + 0.4, 0.3, d + 0.4, tMat);
    // Gold roof parapet
    const roofTrim = new THREE.Mesh(new THREE.BoxGeometry(w + 0.5, 0.14, d + 0.5), gMat);
    roofTrim.position.set(cx, h + 0.36, cz);
    root.add(roofTrim);

    // Outer back wall (away from plaza)
    const backX = cx + side * (w / 2);
    addWall(backX, h / 2, cz, 0.32, h, d, wMat);

    // North & South walls with glass observation windows
    for (const zSide of [-1, 1]) {
      const wz = cz + zSide * (d / 2);
      addWall(cx, 0.65, wz, w, 1.3, 0.28, wMat); // lower sill
      addWall(cx, h - 0.55, wz, w, 1.1, 0.28, wMat); // upper lintel
      addWall(cx - 3.2, h / 2, wz, 2.6, h, 0.28, wMat);
      addWall(cx + 3.2, h / 2, wz, 2.6, h, 0.28, wMat);
      const pane = new THREE.Mesh(new THREE.BoxGeometry(3.8, h - 2.4, 0.06), glassMat);
      pane.position.set(cx, 2.4, wz);
      root.add(pane);
    }

    // Plaza-facing front wall with wide 3.4m open doorway!
    const frontX = cx - side * (w / 2);
    addWall(frontX, h / 2, cz - 3.15, 0.34, h, 2.9, wMat);
    addWall(frontX, h / 2, cz + 3.15, 0.34, h, 2.9, wMat);
    addWall(frontX, h - 0.55, cz, 0.38, 1.1, 3.4, tMat); // lintel above doorway

    // Brass doorway pillars & overhead sign facing the plaza
    for (const zOff of [-1.75, 1.75]) {
      const p = new THREE.Mesh(new THREE.BoxGeometry(0.44, 3.6, 0.34), gMat);
      p.position.set(frontX, 1.8, cz + zOff);
      root.add(p);
    }

    const portalSign = makeSign(title, subtitle, '#194c43', colors.gold, '#9feaca').mesh;
    portalSign.position.set(frontX - side * 0.24, 3.95, cz);
    portalSign.rotation.y = side === -1 ? Math.PI / 2 : -Math.PI / 2;
    portalSign.userData.visit = id;
    root.add(portalSign);

    const roomLight = new THREE.PointLight(colors.light, 4.5, 14, 1.4);
    roomLight.position.set(cx, 3.8, cz);
    root.add(roomLight);

    // Interior back sign
    const backSign = makeSign(title, subtitle, '#13272c', colors.gold, '#a4f5de');
    backSign.mesh.position.set(backX - side * 0.22, 3.7, cz);
    backSign.mesh.rotation.y = side === -1 ? Math.PI / 2 : -Math.PI / 2;
    root.add(backSign.mesh);

    return { backSign, gMat, tMat };
  };

  // --- 1. KAIROCUT CINEMA (West-North: x = -13, z = 0) ---
  const cinemaShell = buildBuildingShell(
    -13,
    0,
    -1,
    { wall: '#492a3e', floor: '#43283e', trim: '#a35960', gold: '#efaa87', light: '#ffbbb3' },
    'KairoCut',
    'EDITING STUDIO / SHOWCASE',
    'kairocut',
  );
  const projectorVideo = document.createElement('video');
  projectorVideo.muted = true;
  projectorVideo.playsInline = true;
  projectorVideo.loop = true;
  projectorVideo.preload = 'metadata';
  let videoObjUrl = '';
  let loadSeq = 0;

  const loadFilm = async (film: string) => {
    const seq = ++loadSeq;
    try {
      const res = await fetch(`./assets/proof/${film.toLowerCase()}.mp4`);
      if (!res.ok) return;
      const blob = await res.blob();
      if (seq !== loadSeq) return;
      if (videoObjUrl) URL.revokeObjectURL(videoObjUrl);
      videoObjUrl = URL.createObjectURL(blob);
      projectorVideo.src = videoObjUrl;
      projectorVideo.play().catch(() => {});
    } catch {
      // ignore offline
    }
  };
  loadFilm('Orbit');

  const videoTex = new THREE.VideoTexture(projectorVideo);
  videoTex.colorSpace = THREE.SRGBColorSpace;
  const screenMesh = new THREE.Mesh(
    new THREE.PlaneGeometry(4.4, 2.4),
    new THREE.MeshBasicMaterial({ map: videoTex, toneMapped: false }),
  );
  screenMesh.position.set(-17.15, 2.15, 0);
  screenMesh.rotation.y = Math.PI / 2;
  root.add(screenMesh);

  addWall(-14.3, 0.48, 0, 0.9, 0.96, 3.6, new THREE.MeshStandardMaterial({ color: '#a35960' }));
  const playhead = new THREE.Mesh(
    new THREE.BoxGeometry(0.32, 0.1, 0.06),
    new THREE.MeshStandardMaterial({ color: '#ffd56b', emissive: '#ffaa3b', emissiveIntensity: 0.7 }),
  );
  playhead.position.set(-14.3, 1.02, -1.4);
  root.add(playhead);
  const claudeOp = makeOperator('Claude Code', 'claude');
  claudeOp.group.position.set(-13.2, 0, -1.6);
  claudeOp.group.rotation.y = -Math.PI / 2;
  root.add(claudeOp.group);

  // Poster marquee outside KairoCut doorway + inside Oracle
  const posterCanvas = document.createElement('canvas');
  posterCanvas.width = 640;
  posterCanvas.height = 400;
  const posterCtx = posterCanvas.getContext('2d')!;
  const posterTex = new THREE.CanvasTexture(posterCanvas);
  posterTex.colorSpace = THREE.SRGBColorSpace;

  const paintDefaultPoster = () => {
    posterCtx.fillStyle = '#163938';
    posterCtx.fillRect(0, 0, 640, 400);
    posterCtx.strokeStyle = '#d6b676';
    posterCtx.lineWidth = 6;
    posterCtx.strokeRect(14, 14, 612, 372);
    posterCtx.fillStyle = '#f5cf83';
    posterCtx.textAlign = 'center';
    posterCtx.font = 'bold 24px monospace';
    posterCtx.fillText('KAIROCUT / TONIGHT', 320, 120);
    posterCtx.font = 'italic 48px Georgia';
    posterCtx.fillText('Pick a frame inside →', 320, 220);
    posterTex.needsUpdate = true;
  };
  paintDefaultPoster();

  const marqueePlaza = new THREE.Mesh(
    new THREE.PlaneGeometry(2.3, 1.44),
    new THREE.MeshBasicMaterial({ map: posterTex }),
  );
  marqueePlaza.position.set(-8.18, 2.0, 3.15);
  marqueePlaza.rotation.y = Math.PI / 2;
  marqueePlaza.userData.visit = 'kairocut';
  root.add(marqueePlaza);

  const marqueeOracle = new THREE.Mesh(
    new THREE.PlaneGeometry(2.2, 1.38),
    new THREE.MeshBasicMaterial({ map: posterTex }),
  );
  marqueeOracle.position.set(17.18, 2.1, -2.5);
  marqueeOracle.rotation.y = -Math.PI / 2;
  root.add(marqueeOracle);

  // --- 2. M4STCLAW ARCHIVE (West-South: x = -13, z = 10) ---
  const clawShell = buildBuildingShell(
    -13,
    10,
    -1,
    { wall: '#47372e', floor: '#634234', trim: '#ae754c', gold: '#e2b676', light: '#ffb97a' },
    'M4STCLAW',
    'MEMORY ARCHIVE / DISPATCH',
    'm4stclaw',
  );
  addWall(-16.8, 1.6, 10, 0.7, 3.2, 5.4, new THREE.MeshStandardMaterial({ color: '#7a4d34' }));
  addWall(-14.0, 0.48, 10, 0.9, 0.96, 3.4, new THREE.MeshStandardMaterial({ color: '#ae754c' }));
  const drawers = [-1.1, 0, 1.1].map((dz, i) => {
    const dMesh = new THREE.Mesh(
      new THREE.BoxGeometry(0.45, 0.32, 0.82),
      new THREE.MeshStandardMaterial({ color: ['#48685a', '#9e6547', '#5b7b82'][i] }),
    );
    dMesh.position.set(-16.3, 1.4 + i * 0.55, 10 + dz);
    root.add(dMesh);
    return dMesh;
  });
  const openClawOp = makeOperator('OpenClaw', 'openclaw');
  openClawOp.group.position.set(-12.5, 0, 8.3);
  openClawOp.group.rotation.y = -Math.PI / 2;
  root.add(openClawOp.group);

  // --- 3. MAST-LLM-ROUTER SWITCHBOARD (East-South: x = 13, z = 10) ---
  const routerShell = buildBuildingShell(
    13,
    10,
    1,
    { wall: '#234a4f', floor: '#254a4c', trim: '#589487', gold: '#dfbf79', light: '#a4fff0' },
    'mast-llm-router',
    'CROSSBAR / CACHE & FALLBACK',
    'router',
  );
  addWall(12.8, 0.48, 10, 0.9, 0.96, 4.2, new THREE.MeshStandardMaterial({ color: '#589487' }));
  // Notice: back rack placed at z = 8.4 leaving x = 16.3, z = 13.6 open for Gap 03!
  addWall(15.6, 1.45, 7.6, 1.1, 2.9, 2.4, new THREE.MeshStandardMaterial({ color: '#1b3b40' }));
  const pipeIntake = new THREE.CatmullRomCurve3([
    new THREE.Vector3(14.5, 1.9, 8.2),
    new THREE.Vector3(15.3, 1.9, 10.0),
  ]);
  const pipeDirect = new THREE.CatmullRomCurve3([
    new THREE.Vector3(15.3, 1.9, 10.0),
    new THREE.Vector3(14.5, 2.6, 11.9),
  ]);
  const pipeFallback = new THREE.CatmullRomCurve3([
    new THREE.Vector3(15.3, 1.9, 10.0),
    new THREE.Vector3(14.5, 1.15, 11.9),
  ]);
  const tubeMat = new THREE.MeshStandardMaterial({ color: '#dfbf79', metalness: 0.4 });
  root.add(
    new THREE.Mesh(new THREE.TubeGeometry(pipeIntake, 16, 0.06, 8, false), tubeMat),
    new THREE.Mesh(new THREE.TubeGeometry(pipeDirect, 16, 0.06, 8, false), tubeMat),
    new THREE.Mesh(
      new THREE.TubeGeometry(pipeFallback, 16, 0.08, 8, false),
      new THREE.MeshStandardMaterial({ color: '#589487' }),
    ),
  );
  const packetMat = new THREE.MeshStandardMaterial({
    color: '#edd289',
    emissive: '#edd289',
    emissiveIntensity: 0.8,
  });
  const packetBall = new THREE.Mesh(new THREE.SphereGeometry(0.14, 12, 10), packetMat);
  root.add(packetBall);
  const routerOp = makeOperator('Codex', 'codex');
  routerOp.group.position.set(11.6, 0, 10.8);
  routerOp.group.rotation.y = Math.PI / 2;
  root.add(routerOp.group);

  // --- 4. ORACLE 24/7 NIGHT OPERATIONS (East-North: x = 13, z = 0) ---
  const oracleShell = buildBuildingShell(
    13,
    0,
    1,
    { wall: '#26314d', floor: '#292a47', trim: '#4b5982', gold: '#ecca80', light: '#a7b8ff' },
    'M4ST Oracle 24/7',
    'JARVIS NIGHT SHIFT / OPS',
    'oracle',
  );
  addWall(13.2, 0.48, 0, 0.9, 0.96, 3.6, new THREE.MeshStandardMaterial({ color: '#4b5982' }));
  const eqBars: THREE.Mesh[] = [];
  const barMat = new THREE.MeshStandardMaterial({
    color: '#a6e0c1',
    emissive: '#6ad9a0',
    emissiveIntensity: 0.85,
  });
  for (let i = 0; i < 12; i++) {
    const b = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.25, 0.12), barMat);
    b.position.set(17.15, 2.0, -0.9 + i * 0.22);
    root.add(b);
    eqBars.push(b);
  }
  const jarvisOp = makeOperator('Jarvis', 'jarvis');
  jarvisOp.group.position.set(11.8, 0, 1.3);
  jarvisOp.group.rotation.y = Math.PI / 2;
  root.add(jarvisOp.group);

  // --- 5. MAST OPEN TOOL WORKSHOP (North Plaza: z = -12) ---
  const mastVideo = document.createElement('video');
  mastVideo.src = './assets/proof/mast.mp4';
  mastVideo.muted = true;
  mastVideo.loop = true;
  mastVideo.playsInline = true;
  mastVideo.preload = 'metadata';
  const mastTex = new THREE.VideoTexture(mastVideo);
  mastTex.colorSpace = THREE.SRGBColorSpace;
  const mastScreen = new THREE.Mesh(
    new THREE.PlaneGeometry(2.5, 1.4),
    new THREE.MeshBasicMaterial({ map: mastTex, toneMapped: false }),
  );
  mastScreen.position.set(0, 2.25, -12.36);
  root.add(mastScreen);

  let routerRepaired = false;
  let mastOnline = false;
  const missionNotes: Partial<Record<StudioId, string>> = {};
  const noteFor = (studio: StudioId, fallback: string) => missionNotes[studio] ?? fallback;

  const zones: StudioZone[] = [
    {
      id: 'kairocut',
      center: new THREE.Vector3(-13, 0, 0),
      doorPos: new THREE.Vector3(-10.2, 0, 0),
      benchPos: new THREE.Vector3(-13.2, 0, 0),
      bounds: { minX: -17.5, maxX: -8.6, minZ: -4.6, maxZ: 4.6 },
    },
    {
      id: 'm4stclaw',
      center: new THREE.Vector3(-13, 0, 10),
      doorPos: new THREE.Vector3(-10.2, 0, 10),
      benchPos: new THREE.Vector3(-12.9, 0, 10),
      bounds: { minX: -17.5, maxX: -8.6, minZ: 5.4, maxZ: 14.6 },
    },
    {
      id: 'router',
      center: new THREE.Vector3(13, 0, 10),
      doorPos: new THREE.Vector3(10.2, 0, 10),
      benchPos: new THREE.Vector3(12.2, 0, 10),
      bounds: { minX: 8.6, maxX: 17.5, minZ: 5.4, maxZ: 14.6 },
    },
    {
      id: 'oracle',
      center: new THREE.Vector3(13, 0, 0),
      doorPos: new THREE.Vector3(10.2, 0, 0),
      benchPos: new THREE.Vector3(12.3, 0, 0),
      bounds: { minX: 8.6, maxX: 17.5, minZ: -4.6, maxZ: 4.6 },
    },
    {
      id: 'mast',
      center: new THREE.Vector3(0, 0, -11),
      doorPos: new THREE.Vector3(0, 0, -5.2),
      benchPos: new THREE.Vector3(0, 0, -10.8),
      bounds: { minX: -6.9, maxX: 6.9, minZ: -15.9, maxZ: -5.2 },
    },
  ];

  return {
    zones,
    projectorVideo,
    selectFilm: (film: string) => {
      delete projectorVideo.dataset.held;
      loadFilm(film);
      screenMesh.scale.x = film === 'Beat' ? 0.34 : 1;
    },
    setRouterRepaired: (r: boolean) => {
      routerRepaired = r;
    },
    setMastOnline: (o: boolean) => {
      mastOnline = o;
    },
    setMissionNote: (studio: StudioId, note: string | null) => {
      if (note) missionNotes[studio] = note;
      else delete missionNotes[studio];
    },
    refreshPosters: (imageDataUrl?: string) => {
      if (!imageDataUrl) {
        paintDefaultPoster();
        return;
      }
      const img = new Image();
      img.onload = () => {
        posterCtx.drawImage(img, 0, 0, posterCanvas.width, posterCanvas.height);
        posterTex.needsUpdate = true;
      };
      img.src = imageDataUrl;
    },
    update: (
      time: number,
      dt: number,
      activeRoom: StudioId | null,
      workProgress: number,
      paused: boolean,
    ) => {
      if (!paused && projectorVideo.src && !projectorVideo.dataset.held && projectorVideo.paused) {
        projectorVideo.play().catch(() => {});
      } else if (paused && !projectorVideo.paused) {
        projectorVideo.pause();
      }
      if (activeRoom === 'mast' && !paused) {
        if (mastVideo.paused) mastVideo.play().catch(() => {});
      } else if (!mastVideo.paused) {
        mastVideo.pause();
      }

      // Cinema playhead & operator
      const vp = projectorVideo.duration
        ? projectorVideo.currentTime / projectorVideo.duration
        : (time % 6) / 6;
      playhead.position.z = THREE.MathUtils.lerp(-1.55, 1.55, vp);
      claudeOp.animate(time, activeRoom === 'kairocut');

      // M4STCLAW drawers
      const cp = activeRoom === 'm4stclaw' && workProgress >= 0 ? workProgress : (time % 9) / 9;
      drawers.forEach((d, idx) => {
        d.position.x = -16.3 + Math.max(0, 1 - Math.abs(cp * 4 - idx - 0.8) * 1.8) * 0.34;
      });
      openClawOp.animate(time, activeRoom === 'm4stclaw' && workProgress >= 0);
      clawShell.backSign.update(
        'M4STCLAW',
        noteFor('m4stclaw', cp < 0.33 ? 'TASK IN' : cp < 0.66 ? 'CONTEXT RECALL' : 'HANDOFF READY'),
      );

      // Router packet animation
      const rp =
        activeRoom === 'router' && workProgress >= 0
          ? workProgress
          : routerRepaired
            ? 0.64 + 0.36 * ((time % 3) / 3)
            : Math.min(0.51, (time % 9) / 4);
      if (rp < 0.4) {
        pipeIntake.getPointAt(rp / 0.4, packetBall.position);
        packetMat.color.set('#edd289');
        packetMat.emissive.set('#edd289');
      } else if (rp < 0.63) {
        pipeDirect.getPointAt(((rp - 0.4) / 0.23) * 0.65, packetBall.position);
        packetMat.color.set('#ef6258');
        packetMat.emissive.set('#ef6258');
      } else {
        pipeFallback.getPointAt(Math.min(1, (rp - 0.63) / 0.37), packetBall.position);
        packetMat.color.set('#7bf4bb');
        packetMat.emissive.set('#7bf4bb');
      }
      routerOp.animate(time, activeRoom === 'router');
      routerShell.backSign.update(
        'mast-llm-router',
        noteFor(
          'router',
          rp < 0.4 ? 'CACHE MISS' : rp < 0.63 ? 'HTTP 429 · PRIMARY BUSY' : 'FALLBACK DELIVERED',
        ),
      );

      // Oracle equalizer bars
      for (let i = 0; i < eqBars.length; i++) {
        const pos = (i + time * 8) % eqBars.length;
        const beat = Math.exp(-(((pos - 6) / 1.8) ** 2));
        eqBars[i].scale.y = 0.25 + beat * 2.4;
      }
      jarvisOp.animate(time, activeRoom === 'oracle' || mastOnline);
      oracleShell.backSign.update(
        'M4ST Oracle 24/7',
        noteFor('oracle', activeRoom === 'oracle' ? 'NIGHT SHIFT ACTIVE' : 'HEARTBEAT / READY'),
      );
      cinemaShell.backSign.update(
        'KairoCut',
        noteFor('kairocut', activeRoom === 'kairocut' ? 'REEL SCRUB · LIVE' : 'EDITING STUDIO / SHOWCASE'),
      );
      void dt;
    },
  };
}
