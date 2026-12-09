import * as THREE from "three";
import {films,addMarquee,getPoster} from "./poster.js";

const palettes = {
  m4stclaw: {
    title: "M4STCLAW", subtitle: "MEMORY ARCHIVE   /   TASK DISPATCH",
    air: "#65443b", wall: "#47372e", floor: "#634234", trim: "#ae754c", gold: "#e2b676",
    light: "#ffb97a", ink: "#183837", signal: "#aee5bb", tiles: "#85533c"
  },
  router: {
    title: "mast-llm-router", subtitle: "CROSSBAR   /   CACHE AND FALLBACK",
    air: "#36575e", wall: "#234a4f", floor: "#254a4c", trim: "#589487", gold: "#dfbf79",
    light: "#a4fff0", ink: "#102f36", signal: "#94eade", tiles: "#42706c"
  },
  kairocut: {
    title: "KairoCut", subtitle: "EDITING STUDIO   /   SHOWCASE SCREEN",
    air: "#603c54", wall: "#492a3e", floor: "#43283e", trim: "#a35960", gold: "#efaa87",
    light: "#ffbbb3", ink: "#251d37", signal: "#f7b1bd", tiles: "#683952"
  },
  oracle: {
    title: "M4ST Oracle 24/7", subtitle: "JARVIS NIGHT SHIFT   /   SAMPLE OPERATIONS",
    air: "#242a4e", wall: "#26314d", floor: "#292a47", trim: "#4b5982", gold: "#ecca80",
    light: "#a7b8ff", ink: "#172234", signal: "#9feaca", tiles: "#414567"
  },
};

const ELLIPSOID = new THREE.SphereGeometry(1, 16, 12);
const BLOCK = new THREE.BoxGeometry(1, 1, 1);
const CYLINDER = new THREE.CylinderGeometry(1, 1, 1, 18);
const labelSize = [1024, 160];
const lerp = THREE.MathUtils.lerp;
const smoothstep = THREE.MathUtils.smoothstep;

function surface(color, glow = 0) {
  return new THREE.MeshStandardMaterial({
    color, roughness: 0.78,
    emissive: glow ? color : "#000",
    emissiveIntensity: glow
  });
}

function shape(root, geometry, appearance, x, y, z, a, b, c) {
  const mesh = new THREE.Mesh(geometry, appearance);
  mesh.position.set(x, y, z);
  mesh.scale.set(a, b, c);
  root.add(mesh);
  return mesh;
}

const box = (root, appearance, x, y, z, w, h, d) => shape(root, BLOCK, appearance, x, y, z, w, h, d);
const ball = (root, appearance, x, y, z, rx, ry, rz) => shape(root, ELLIPSOID, appearance, x, y, z, rx, ry, rz);
const cylinder = (root, appearance, x, y, z, radius, height, depth = radius) =>
  shape(root, CYLINDER, appearance, x, y, z, radius, height, depth);

function sign(root, theme, x, y, z, width, height, text, subtitle = "") {
  const board = document.createElement("canvas");
  [board.width, board.height] = labelSize;
  const ink = board.getContext("2d");
  function update(title, description) {
    ink.fillStyle = theme.ink;
    ink.fillRect(0, 0, board.width, board.height);
    ink.strokeStyle = theme.gold;
    ink.lineWidth = 5;
    ink.strokeRect(10, 10, board.width - 20, board.height - 20);
    ink.fillStyle = "#ffedca";
    ink.textAlign = "center";
    ink.textBaseline = "middle";
    ink.font = description ? "bold 65px Georgia" : "bold 80px Georgia";
    ink.fillText(title, board.width / 2, description ? 61 : 80, board.width - 62);
    if (description) {
      ink.fillStyle = theme.signal;
      ink.font = "bold 27px Consolas";
      ink.fillText(description, board.width / 2, 120, board.width - 65);
    }
    tex.needsUpdate = true;
  }
  const tex = new THREE.CanvasTexture(board);
  tex.colorSpace = THREE.SRGBColorSpace;
  const plate = new THREE.Mesh(new THREE.PlaneGeometry(width, height), new THREE.MeshBasicMaterial({ map: tex }));
  plate.position.set(x, y, z);
  root.add(plate);
  update(text, subtitle);
  return update;
}

function shell(scene, theme, slug, kit) {
  const { wall, floor, trim, gold, ink, light, tiles } = kit;
  box(scene, floor, 0, -0.115, -0.8, 9.6, 0.22, 14.6);
  for (let row = -7; row <= 5; row++) {
    for (let col = -4; col <= 4; col++) {
      if ((row + col + 12) % 2 === 0) box(scene, tiles, col * 1.06, 0.004, row, 1.038, 0.012, 0.98);
    }
  }
  box(scene, wall, 0, 2.75, -7.45, 9.7, 5.55, 0.30);
  for (const side of [-1, 1]) {
    const x = side * 4.7;
    box(scene, wall, x, 2.75, -0.7, 0.23, 5.55, 13.5);
    box(scene, trim, x - side * 0.13, 0.28, -0.7, 0.13, 0.48, 13.6);
    box(scene, gold, x - side * 0.14, 0.56, -0.7, 0.13, 0.065, 13.6);
    for (const z of [-5.9, -2.7, 0.7, 4.2]) {
      box(scene, trim, x - side * 0.13, 2.7, z, 0.21, 5.42, 0.23);
      box(scene, gold, x - side * 0.21, 3.48, z, 0.20, 0.08, 0.48);
      ball(scene, light, x - side * 0.24, 3.64, z, 0.098, 0.16, 0.119);
    }
    for (const xPost of [2.8, 4.35]) {
      box(scene, trim, side * xPost, 2.78, -7.24, 0.26, 5.3, 0.32);
      box(scene, gold, side * xPost, 0.64, -7.06, 0.25, 0.09, 0.34);
      box(scene, gold, side * xPost, 3.63, -7.03, 0.31, 0.11, 0.38);
    }
    box(scene, gold, side * 1.86, 0.014, -1.0, 0.032, 0.015, 10.5);
  }
  box(scene, trim, 0, 4.81, -7.17, 9.3, 0.31, 0.37);
  box(scene, gold, 0, 4.62, -7.1, 9.3, 0.063, 0.40);
  box(scene, ink, 0, 0.013, -1.31, 3.63, 0.015, 10.2);
  for (let j = 0; j < 7; j++) box(scene, trim, 0, 0.024, 3.15 - j * 1.43, 3.42, 0.015, 0.017);
  sign(scene, theme, 0, 4.06, -6.98, 5.7, 0.85, theme.title, theme.subtitle);
  const overhead = new THREE.HemisphereLight("#ffedd3", theme.air, 2.12);
  scene.add(overhead);
  const key = new THREE.DirectionalLight(theme.light, slug === "oracle" ? 1.54 : 1.82);
  key.position.set(-2.5, 5.2, 2.6);
  scene.add(key);
}

function bench(scene, kit, x, z, width, depth = 0.87) {
  const { trim, gold, wall, ink } = kit;
  box(scene, trim, x, 0.94, z, width, 0.16, depth);
  box(scene, gold, x, 1.031, z, width + 0.03, 0.035, depth + 0.02);
  box(scene, ink, x, 0.77, z + depth * 0.46, width * 0.91, 0.19, 0.06);
  for (const side of [-1, 1]) {
    box(scene, wall, x + side * (width * 0.41), 0.45, z, 0.20, 0.88, depth * 0.96);
    box(scene, gold, x + side * (width * 0.41), 0.08, z, 0.23, 0.12, depth * 0.98);
  }
}

function operator(scene, theme, kit, type, x, z) {
  const character = new THREE.Group();
  character.position.set(x, 0, z);
  character.name = type;
  scene.add(character);
  const look = {
    "OpenClaw": ["#e18359", "#b54d50"],
    "Codex": ["#92cfd7", "#458592"],
    "Claude Code": ["#e9a07b", "#b86d67"],
    "M4ST": ["#aeb9f8", "#6271ae"],
    "Jarvis": ["#7ebdb2", "#437779"]
  }[type];
  const coat = surface(look[0]), fabric = surface(look[1]), eyes = surface("#eaffeb", 0.53);
  const body = new THREE.Group();
  character.add(body);
  ball(body, coat, 0, 0.60, 0, 0.33, 0.35, 0.23);
  if (type === "Jarvis") {
    box(body, fabric, 0, 1.02, 0, 0.69, 0.51, 0.43);
    box(body, kit.ink, 0, 1.02, 0.23, 0.56, 0.34, 0.046);
    ball(body, kit.gold, 0.14, 1.35, 0, 0.065, 0.088, 0.057);
  } else {
    ball(body, fabric, 0, 1.05, 0, 0.39, 0.31, 0.27);
    ball(body, type === "OpenClaw" ? coat : kit.ink, 0, 1.05, 0.174, 0.30, 0.218, 0.13);
  }
  for (const side of [-1, 1]) {
    ball(body, type === "OpenClaw" ? kit.ink : eyes, side * 0.11, 1.08, type === "Jarvis" ? 0.26 : 0.30, 0.040, 0.052, 0.021);
    ball(body, kit.gold, side * 0.344, 1.02, 0, 0.065, 0.12, 0.12);
  }
  if (type === "OpenClaw") {
    for (const side of [-1, 1]) {
      const feeler = cylinder(body, fabric, 0.15 * side, 1.342, 0.01, 0.022, 0.18);
      feeler.rotation.z = -side * 0.34;
      ball(body, kit.gold, 0.18 * side, 1.42, 0.014, 0.045, 0.043, 0.039);
    }
  }
  if (type === "M4ST") {
    shape(body, new THREE.TorusGeometry(0.265, 0.018, 8, 28), kit.gold, 0, 1.44, 0, 1, 1, 1).rotation.x = Math.PI / 2;
  }
  const feet = [-1, 1].map(side => ball(character, fabric, side * 0.17, 0.10, 0.053, 0.15, 0.1, 0.223));
  const hands = [-1, 1].map(side => ball(body, coat, side * 0.35, 0.63, 0.12, 0.11, 0.12, 0.11));
  for (const side of [-1, 1]) ball(body, fabric, side * 0.305, 0.665, 0.075, 0.065, 0.13, 0.065);
  sign(character, theme, 0, 1.62, 0.01, 1.15, 0.22, type);
  function animate(time, moving, working) {
    body.position.y = moving ? Math.abs(Math.sin(time * 8)) * 0.045 : Math.sin(time * 2) * 0.011;
    for (let i = 0; i < 2; i++) {
      const stride = Math.sin(time * 10 + i * Math.PI);
      feet[i].position.z = 0.06 + (moving ? stride * 0.115 : 0);
      feet[i].position.y = 0.10 + (moving ? Math.max(0, stride) * 0.052 : 0);
      hands[i].position.z = working ? 0.22 + Math.sin(time * 8 + i * 2) * 0.045 : 0.11;
      hands[i].position.y = working ? 0.69 + Math.sin(time * 7 + i * 2) * 0.047 : 0.58;
    }
  }
  return { node: character, animate };
}

function drawer(scene, kit, x, y, z, color) {
  const { gold, trim } = kit;
  const drawerNode = new THREE.Group();
  drawerNode.position.set(x, y, z);
  scene.add(drawerNode);
  box(drawerNode, trim, 0, 0, 0, 0.79, 0.28, 0.49);
  box(drawerNode, color, 0, 0, 0.252, 0.67, 0.19, 0.028);
  box(drawerNode, gold, 0, 0, 0.284, 0.17, 0.055, 0.035);
  return drawerNode;
}

function archive(scene, theme, kit) {
  const volumes = ["#48685a", "#9e6547", "#c69662", "#a85e54", "#5b7b82"].map(color => surface(color));
  for (const side of [-1, 1]) {
    const x = side * 3.1;
    box(scene, kit.trim, x, 1.83, -6.14, 2.58, 3.63, 0.70);
    box(scene, kit.ink, x, 1.83, -5.76, 2.38, 3.43, 0.07);
    for (let shelf = 0; shelf < 4; shelf++) {
      const y = 0.5 + shelf * 0.81;
      box(scene, kit.gold, x, y, -5.5, 2.54, 0.075, 0.53);
      for (let j = 0; j < 9; j++) {
        const height = 0.29 + ((shelf * 5 + j * 7) % 6) * 0.048;
        const v = x - 1.04 + j * 0.26;
        box(scene, volumes[(j + shelf) % volumes.length], v, y + height * 0.5 + 0.05, -5.5, 0.19, height, 0.37);
        box(scene, kit.gold, v, y + 0.14, -5.30, 0.14, 0.016, 0.018);
      }
    }
  }
  const drawers = [-0.84, 0, 0.84].map((x, i) => drawer(scene, kit, x, 1.36 + i * 0.60, -5.75, volumes[i]));
  for (let i = 0; i < drawers.length; i++) {
    const position = drawers[i].position;
    sign(scene, theme, position.x, position.y + 0.25, -5.44, 0.78, 0.12, ["WORKING", "EPISODIC", "SEMANTIC"][i]);
  }
  bench(scene, kit, 0, -4.55, 3.7);
  const cargo = box(scene, surface("#eed5a2"), 0, 1.09, -4.34, 0.56, 0.10, 0.37);
  const seal = cylinder(scene, surface("#cb7565"), 0, 1.155, -4.34, 0.073, 0.035);
  const clawd = operator(scene, theme, kit, "OpenClaw", -1.86, -3.25);
  const codex = operator(scene, theme, kit, "Codex", 1.76, -3.35);
  const board = sign(scene, theme, 0, 1.71, -4.91, 1.44, 0.34, "TASK DISPATCH", "MEMORY RECALL");
  return (time, work) => {
    const p = work >= 0 ? work : (time % 9) / 9;
    const outgoing = smoothstep(p, 0.0, 0.35) - smoothstep(p, 0.76, 1.0);
    clawd.node.position.set(lerp(-1.86, -0.63, outgoing), 0, lerp(-3.15, -4.12, outgoing));
    clawd.node.rotation.y = lerp(1.23, 2.28, outgoing);
    clawd.animate(time, p < 0.35 || p > 0.76, p >= 0.35 && p <= 0.76);
    codex.node.rotation.y = -0.73;
    codex.animate(time, false, p > 0.52);
    cargo.position.x = -1.07 + smoothstep(p, 0.36, 0.83) * 2.20;
    seal.position.x = cargo.position.x;
    drawers.forEach((component, i) => {
      component.position.z = -5.75 + Math.max(0, 1 - Math.abs(p * 4 - i - 0.8) * 1.75) * 0.33;
    });
    const status = p < 0.28 ? "TASK IN" : p < 0.61 ? "CONTEXT RECALL" : "HANDOFF READY";
    if (scene.userData.lastBoard !== status) {
      scene.userData.lastBoard = status;
      board("TASK DISPATCH", status);
    }
  };
}

function pipe(scene, points, appearance, radius) {
  const vectors = points.map(vertex => new THREE.Vector3(...vertex));
  const path = new THREE.CatmullRomCurve3(vectors, false, "centripetal");
  scene.add(new THREE.Mesh(new THREE.TubeGeometry(path, 28, radius, 7, false), appearance));
  return path;
}

function crossbar(scene, theme, kit) {
  const copper = surface("#bb8465");
  const hot = surface("#edd289", 0.65), cool = surface("#92e5bf", 0.61), error = surface("#db7775", 0.67);
  for (const x of [-3.8, -2.65, 2.65, 3.8]) {
    box(scene, kit.trim, x, 1.75, -6.7, 0.88, 2.75, 0.64);
    for (let i = 0; i < 7; i++) {
      box(scene, kit.ink, x, 0.76 + i * 0.295, -6.36, 0.65, 0.21, 0.035);
      box(scene, i % 3 ? kit.light : kit.gold, x - 0.22, 0.76 + i * 0.295, -6.325, 0.075, 0.045, 0.03);
    }
  }
  bench(scene, kit, 0, -4.72, 5.25);
  const origin = [-2.15, 1.95, -4.93], join = [0, 1.94, -5.62], end = [2.14, 1.96, -4.92];
  const intake = pipe(scene, [origin, [-1.25, 1.95, -5.52], join], copper, 0.06);
  const direct = pipe(scene, [join, [0.85, 2.68, -5.67], end], kit.gold, 0.06);
  const alternate = pipe(scene, [join, [0.82, 1.13, -5.34], end], kit.trim, 0.085);
  for (const [position, color] of [[origin, kit.gold], [join, kit.trim], [end, kit.gold]]) {
    ball(scene, color, ...position, 0.17, 0.17, 0.17);
  }
  const packet = ball(scene, hot, ...origin, 0.109, 0.109, 0.109);
  const workerSpots = [
    ["M4ST", -2.20, -3.04], ["Codex", -0.76, -3.54],
    ["Claude Code", 0.78, -3.50], ["OpenClaw", 2.21, -3.00]
  ];
  const workers = workerSpots.map(([name, x, z]) => operator(scene, theme, kit, name, x, z));
  const board = sign(scene, theme, 0, 3.12, -5.8, 3.0, 0.48, "REQUEST ROUTE", "CACHE LOOKUP");
  return (time, work) => {
    const p = work >= 0 ? work : scene.userData.repaired ? .635+.365*((time%3)/3) : Math.min(.51,(time%12)/5);
    const active = Math.min(3, Math.floor(p * 4));
    workers.forEach((operator, index) => {
      operator.animate(time + index * 0.38, false, index === active);
      operator.node.rotation.y = (index < 2 ? 1 : -1) * 0.41;
    });
    if (p < 0.4) {
      packet.position.copy(intake.getPointAt(p / 0.4));
      packet.material = hot;
    } else if (p < 0.63) {
      packet.position.copy(direct.getPointAt((p - 0.4) / 0.23 * 0.60));
      packet.material = error;
    } else {
      packet.position.copy(alternate.getPointAt(Math.min(1, (p - 0.63) / 0.37)));
      packet.material = cool;
    }
    const status = p < 0.4 ? "CACHE MISS" : p < 0.63 ? "HTTP 429 · PRIMARY BUSY" : p < 0.95 ? "FALLBACK LANE" : "REPLY CACHED";
    if (scene.userData.lastBoard !== status) {
      scene.userData.lastBoard = status;
      board("REQUEST ROUTE", status);
    }
  };
}

function cinema(scene, theme, kit, resources) {
  const curtain = surface("#984e68");
  const trim = surface("#e09e86");
  for (const side of [-1, 1]) {
    for (let i = 0; i < 6; i++) {
      const x = side * (3.05 + i * 0.148);
      cylinder(scene, curtain, x, 2.17, -6.65 + (i % 2) * 0.055, 0.11, 3.63, 0.135);
      cylinder(scene, trim, x, 1.24, -6.48, 0.104, 0.07);
    }
  }
  box(scene, curtain, 0, 3.64, -6.72, 6.13, 0.23, 0.16);
  box(scene, kit.gold, 0, 2.26, -6.91, 4.72, 2.56, 0.12);
  box(scene, kit.ink, 0, 2.26, -6.82, 4.58, 2.45, 0.09);
  const video = document.createElement("video");
  let objectURL, loadId=0;
  async function loadFilm(film){
    const id=++loadId;
    video.removeAttribute('src');
    video.load();
    try{
      const response=await fetch('./assets/proof/'+film.toLowerCase()+'.mp4');
      if(!response.ok)throw new Error('Clip unavailable');
      const file=await response.blob();
      if(id!==loadId)return;
      if(objectURL)URL.revokeObjectURL(objectURL);
      objectURL=URL.createObjectURL(file);
      video.src=objectURL;
      requested=false;
    }catch{if(id===loadId)slate('FILM UNAVAILABLE','SELECT ANOTHER REEL')}
  }
  video.muted = true;
  video.playsInline = true;
  video.loop = true;
  video.preload = "metadata";
  const texture = new THREE.VideoTexture(video);
  texture.colorSpace = THREE.SRGBColorSpace;
  const screen = new THREE.Mesh(
    new THREE.PlaneGeometry(4.45, 2.39),
    new THREE.MeshBasicMaterial({ map: texture })
  );
  screen.position.set(0, 2.26, -6.762);
  scene.add(screen);
  let requested = false;
  resources.dispose.push(() => {
    loadId++;
    if(objectURL)URL.revokeObjectURL(objectURL);
    video.pause();
    video.removeAttribute("src");
    video.load();
    texture.dispose();
  });
  bench(scene, kit, 0, -4.45, 3.85, 0.95);
  for (let i = 0; i < 6; i++) box(scene, i % 2 ? kit.light : trim, -1.40 + i * 0.46, 1.065, -4.39, 0.34, 0.04, 0.29);
  const playhead = box(scene, kit.gold, -1.55, 1.1, -4.39, 0.043, 0.08, 0.33);
  const editor = operator(scene, theme, kit, "Claude Code", -1.26, -3.51);
  const reels = [];
  for (const side of [-1, 1]) {
    const reel = new THREE.Group();
    reel.position.set(side * 2.71, 1.08, -5.74);
    scene.add(reel);
    cylinder(reel, kit.trim, 0, 0, 0, 0.31, 0.09).rotation.x = Math.PI * 0.5;
    for (let i = 0; i < 5; i++) {
      const angle = i * Math.PI * 2 / 5;
      ball(reel, kit.ink, Math.sin(angle) * 0.19, Math.cos(angle) * 0.19, 0.054, 0.059, 0.059, 0.025);
    }
    reels.push(reel);
  }
  const slate=sign(scene, theme, 0, 0.75, -6.7, 3.08, 0.24, "ORBIT · RECORDED KAIROCUT SHOWCASE");
  loadFilm('Orbit');
  scene.userData.projector=video;
  scene.userData.selectFilm=(film)=>{
    if(!films.includes(film))return;
    delete video.dataset.held;
    loadFilm(film);
    requested=false;
    screen.scale.x=film==='Beat'?0.304:1;
    slate(film.toUpperCase()+' · RECORDED KAIROCUT SHOWCASE');
  };
  return (time, work, dt) => {
    if (dt > 0 && video.src && !requested && !video.dataset.held) {
      requested = true;
      video.play().catch(() => {});
    } else if (dt === 0 && requested) {
      requested = false;
      video.pause();
    }
    const p = video.duration ? video.currentTime/video.duration : 0;
    editor.node.position.x = lerp(-1.32, 1.04, smoothstep(p, 0.04, 0.60) - smoothstep(p, 0.86, 1));
    editor.node.rotation.y = -0.55 - p * 0.34;
    editor.animate(time, p < 0.60 || p > 0.86, true);
    playhead.position.x = lerp(-1.60, 1.55, p);
    for (const reel of reels) reel.rotation.z = time * 1.46;
  };
}

function operations(scene, theme, kit) {
  for (const side of [-1, 1]) {
    for (let rack = 0; rack < 2; rack++) {
      const x = side * (2.79 + rack * 0.96);
      box(scene, kit.ink, x, 1.83, -6.7, 0.84, 3.28, 0.79);
      box(scene, kit.gold, x, 3.50, -6.64, 0.91, 0.076, 0.89);
      for (let i = 0; i < 10; i++) {
        const y = 0.48 + i * 0.294;
        box(scene, kit.trim, x, y, -6.27, 0.72, 0.205, 0.054);
        box(scene, i % 4 ? kit.light : kit.gold, x - 0.21, y, -6.228, 0.072, 0.060, 0.035);
      }
    }
  }
  bench(scene, kit, 0, -4.62, 3.90);
  const monitor = box(scene, kit.ink, 0, 2.18, -5.99, 3.03, 1.22, 0.19);
  const glow = surface("#a6e0c1", 0.79);
  const bars = [];
  for (let i = 0; i < 16; i++) {
    bars.push(box(scene, glow, -1.15 + i * 0.15, 2.15, monitor.position.z + 0.12, 0.049, 0.19, 0.038));
  }
  const label = sign(scene, theme, 0, 1.38, -5.83, 2.90, 0.36, "NIGHT SHIFT", "HEARTBEAT   /   SAMPLE");
  box(scene, kit.trim, 1.28, 1.24, -4.59, 0.76, 0.35, 0.50);
  cylinder(scene, kit.gold, 1.28, 1.45, -4.59, 0.15, 0.45).rotation.z = Math.PI / 2;
  const receipt = box(scene, surface("#fff0c5"), 1.28, 1.13, -4.38, 0.32, 0.012, 0.29);
  const stamp = box(scene, kit.gold, 1.28, 1.18, -4.52, 0.17, 0.08, 0.17);
  const jarvis = operator(scene, theme, kit, "Jarvis", -1.2, -3.48);
  return (time, work) => {
    const p = work >= 0 ? work : (time % 9.6) / 9.6;
    jarvis.node.position.x = lerp(-1.23, 1.20, smoothstep(p, 0.19, 0.53) - smoothstep(p, 0.78, 1));
    jarvis.node.rotation.y = p < 0.53 ? 0.61 : -0.81;
    jarvis.animate(time, (p > 0.19 && p < 0.53) || p > 0.78, p > 0.48 && p < 0.79);
    for (let i = 0; i < bars.length; i++) {
      const position = (i + time * 10) % bars.length;
      const beat = Math.exp(-Math.pow((position - 8.0) / 1.72, 2));
      bars[i].scale.y = 0.090 + beat * 0.58;
    }
    receipt.position.z = lerp(-4.38, -4.21, smoothstep(p, 0.45, 0.81));
    stamp.position.y = 1.18 + Math.sin(time * 6) * (p > 0.5 && p < 0.72 ? 0.033 : 0);
    const status = ["HEARTBEAT   /   SAMPLE", "RECEIPT QUEUED   /   SAMPLE", "PRINTING   /   SAMPLE", "COMPLETE   /   SAMPLE"][Math.min(3, Math.floor(p * 4))];
    if (scene.userData.lastBoard !== status) {
      scene.userData.lastBoard = status;
      label("NIGHT SHIFT", status);
    }
  };
}

const buildRoom = { m4stclaw: archive, router: crossbar, kairocut: cinema, oracle: operations };

export function buildInterior(slug) {
  const id = slug === "mast-llm-router" ? "router" : slug.toLowerCase();
  const theme = palettes[id];
  if (!theme) throw new Error("Unrecognized workroom: " + slug);
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(theme.air);
  scene.fog = new THREE.Fog(theme.air, 13.8, 25);
  const kit = {};
  for (const name of ["wall", "floor", "trim", "gold", "ink", "light", "tiles"]) {
    kit[name] = surface(name === "light" ? theme.signal : theme[name], name === "light" ? 0.76 : 0);
  }
  const resources = { dispose: [] };
  shell(scene, theme, id, kit);
  if(id==='oracle' && getPoster())resources.dispose.push(addMarquee(scene,2.9,2.65,-5.98,2));
  const animate = buildRoom[id](scene, theme, kit, resources);
  function update(time, dt, workProgress = -1) {
    animate(time, workProgress, dt);
  }
  function dispose() {
    for (const cleanup of resources.dispose) cleanup();
    const materials = new Set(), geometries = new Set();
    scene.traverse(object => {
      if (!object.isMesh) return;
      if (![ELLIPSOID, BLOCK, CYLINDER].includes(object.geometry)) geometries.add(object.geometry);
      materials.add(object.material);
    });
    for (const geometry of geometries) geometry.dispose();
    for (const material of materials) {
      if (material.map && !material.map.isVideoTexture) material.map.dispose();
      material.dispose();
    }
    scene.clear();
  }
  return { scene, update, dispose };
}
