import * as THREE from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";

const material = (color, roughness = 0.75, metalness = 0) =>
  new THREE.MeshStandardMaterial({ color, roughness, metalness });

const ink = material("#222f54");
const brass = material("#dbaa51", 0.48, 0.28);
const glass = material("#122b43", 0.5, 0.14);
const cloud = material("#909de6");
const teal = material("#4f9191");
const softCopper = material("#c98252");
const litMint = new THREE.MeshStandardMaterial({
  color: "#90f9de", emissive: "#42c5ad", emissiveIntensity: 0.85, roughness: 0.66
});
const eyeMaterial = new THREE.MeshBasicMaterial({ color: "#b3fff3" });
const shadowMaterial = new THREE.MeshBasicMaterial({
  color: "#173234", transparent: true, opacity: 0.16, depthWrite: false, polygonOffset: true,
  polygonOffsetFactor: -1, polygonOffsetUnits: -2
});
const unitSphere = new THREE.SphereGeometry(1, 18, 12);
const unitBox = new THREE.BoxGeometry(1, 1, 1);
const Y_AXIS = new THREE.Vector3(0, 1, 0);
const bench = new THREE.Vector3(0, 0, -12);

function part(parent, geometry, surface, position, scale) {
  const shape = new THREE.Mesh(geometry, surface);
  shape.position.set(...position);
  shape.scale.set(...scale);
  shape.castShadow = false;
  shape.receiveShadow = true;
  parent.add(shape);
  return shape;
}

const ball = (p, m, x, y, z, rx, ry, rz) => part(p, unitSphere, m, [x, y, z], [rx, ry, rz]);
const box = (p, m, x, y, z, w, h, d) => part(p, unitBox, m, [x, y, z], [w, h, d]);

function groundShadow(parent, radius) {
  const shadow = part(parent, new THREE.CircleGeometry(radius, 22), shadowMaterial, [0, 0.012, 0], [1, 0.62, 1]);
  shadow.rotation.x = -Math.PI / 2;
  shadow.castShadow = false;
  shadow.receiveShadow = false;
}

function identification(parent, name, accent, y) {
  const image = document.createElement("canvas");
  image.width = 256;
  image.height = 58;
  const context = image.getContext("2d");
  context.fillStyle = "#1f3b40";
  context.fillRect(28, 4, 200, 49);
  context.strokeStyle = accent;
  context.lineWidth = 3;
  context.strokeRect(29.5, 5.5, 197, 46);
  context.fillStyle = "#fff2cb";
  context.font = "bold 27px Georgia";
  context.textAlign = "center";
  context.textBaseline = "middle";
  context.fillText(name, 128, 29);
  const texture = new THREE.CanvasTexture(image);
  texture.colorSpace = THREE.SRGBColorSpace;
  const label = new THREE.Sprite(new THREE.SpriteMaterial({ map: texture, depthWrite: false, fog: true }));
  label.position.set(0, y, 0);
  label.scale.set(1.37, 0.31, 1);
  parent.add(label);
}

function bootPair(parent, sx, length, height, surface = ink) {
  return [-1, 1].map(side => {
    const foot = new THREE.Group();
    foot.position.set(side * sx, height * 0.5, 0.025);
    parent.add(foot);
    ball(foot, ink, 0, height * 0.97, -0.016, sx * 0.33, height * 0.80, length * 0.37);
    ball(foot, surface, 0, 0.01, 0.034, sx * 0.53, height * 0.58, length);
    ball(foot, brass, 0, -height * 0.22, 0.06, sx * 0.5, height * 0.27, length * 0.9);
    return foot;
  });
}

function stepFeet(feet, phase, amplitude) {
  feet.forEach((foot, index) => {
    const swing = Math.sin(phase + index * Math.PI);
    foot.position.z = 0.025 + swing * amplitude;
    foot.position.y = foot.userData.baseHeight + Math.max(0, Math.cos(phase + index * Math.PI)) * amplitude * 0.28;
    foot.rotation.x = -swing * amplitude * 1.1;
  });
}

function arm(parent, side) {
  const shoulder = ball(parent, brass, side * 0.43, 0.52, 0.02, 0.092, 0.092, 0.092);
  const sleeve = ball(parent, ink, 0, 0, 0, 0.085, 0.16, 0.088);
  const hand = ball(parent, cloud, 0, 0, 0, 0.105, 0.105, 0.11);
  return { shoulder, sleeve, hand };
}

function positionArm(limb, handPosition) {
  const offset = handPosition.clone().sub(limb.shoulder.position);
  limb.hand.position.copy(handPosition);
  limb.sleeve.position.copy(limb.shoulder.position).addScaledVector(offset, 0.5);
  limb.sleeve.quaternion.setFromUnitVectors(Y_AXIS, offset.clone().normalize());
  limb.sleeve.scale.y = Math.max(0.05, offset.length() * 0.56);
}

function connector(parent) {
  const shell = new THREE.Group();
  parent.add(shell);
  box(shell, brass, 0, 0, 0, 0.31, 0.18, 0.31);
  box(shell, ink, 0, 0.085, 0, 0.23, 0.034, 0.24);
  box(shell, litMint, 0, 0.103, 0, 0.13, 0.02, 0.14);
  for (const x of [-0.085, 0, 0.085]) box(shell, brass, x, 0, 0.194, 0.03, 0.05, 0.085);
  return shell;
}

function fallbackGuide(holder) {
  const body = new THREE.Group();
  holder.add(body);
  ball(body, ink, 0, 0.5, 0, 0.4, 0.32, 0.28);
  ball(body, cloud, 0, 0.93, 0, 0.63, 0.48, 0.45);
  for (const x of [-0.35, 0.34]) {
    ball(body, cloud, x, 1.12, 0, 0.34, 0.41, 0.35);
    ball(body, ink, x * 1.83, 0.94, 0, 0.13, 0.24, 0.23);
  }
  ball(body, glass, 0, 0.9, 0.31, 0.43, 0.285, 0.18);
  for (const x of [-0.15, 0.15]) ball(body, eyeMaterial, x, 0.93, 0.48, 0.044, 0.074, 0.028);
  const halo = part(body, new THREE.TorusGeometry(0.36, 0.035, 10, 28), brass, [0, 1.57, 0], [1, 1, 1]);
  halo.rotation.x = Math.PI / 2;
  return body;
}

function buildGuide(scene) {
  const root = new THREE.Group();
  root.position.set(0.8, 0, 7);
  root.name = "M4ST · Guide";
  root.userData.guide=true;
  scene.add(root);
  groundShadow(root, 0.62);
  const contactShadow=root.children[root.children.length-1];
  const skiff=new THREE.Group();
  root.add(skiff);
  ball(skiff,brass,0,-.035,0,.81,.09,.49);
  ball(skiff,teal,0,.016,0,.74,.07,.43);
  for(const side of [-1,1]){
    const wing=box(skiff,brass,side*.71,-.018,-.10,.68,.045,.19);
    wing.rotation.y=side*.28;
    ball(skiff,litMint,side*.86,-.05,-.06,.12,.05,.16);
  }
  skiff.visible=false;
  identification(root, "M4ST", "#ddbb72", 1.83);
  const feet = bootPair(root, 0.235, 0.143, 0.158);
  for (const foot of feet) foot.userData.baseHeight = foot.position.y;

  const body = new THREE.Group();
  root.add(body);
  const fallback = fallbackGuide(body);
  let head, halo, eyes;
  new GLTFLoader().load("./assets/m4st-pet.glb", ({ scene: model }) => {
    model.name = "M4ST authored headset model";
    model.scale.setScalar(0.77);
    model.position.y = 0.59;
    model.traverse(object => {
      if (!object.isMesh) return;
      object.castShadow = false;
      object.receiveShadow = true;
      if (object.material.emissive && (object.name.includes("Eyes") || object.name.includes("LED"))) {
        object.material.emissive = new THREE.Color("#2dafa2");
        object.material.emissiveIntensity = 0.7;
      }
    });
    head = model.getObjectByName("Head");
    halo = model.getObjectByName("Halo");
    eyes = model.getObjectByName("VisorEyes");
    const tablet = model.getObjectByName("Tablet");
    if (tablet) tablet.visible = false;
    fallback.visible = false;
    body.add(model);
  }, undefined, () => { /* The built-in guide retains every movement if the optional model cannot load. */ });

  const left = arm(body, -1), right = arm(body, 1);
  const tool = connector(body);
  tool.visible = false;
  const handTarget = new THREE.Vector3(), slot = new THREE.Vector3(), armLeft = new THREE.Vector3();
  let stride = 0, yaw = 0, previousWork = -1;

  function update(time, dt, x, z, work, reduce,altitude,visitor) {
    const flying=altitude!==undefined;
    skiff.visible=flying && altitude>.12;
    contactShadow.visible=!skiff.visible;
    root.position.y=flying?altitude:0;
    const amount = reduce||flying ? 1 : 1 - Math.exp(-3.5 * dt);
    const dx = (x - root.position.x) * amount;
    const dz = (z - root.position.z) * amount;
    root.position.x += dx;
    root.position.z += dz;

    const distance = Math.hypot(dx, dz);
    const speed = dt > 0 ? distance / dt : 0;
    const walking = !flying && !reduce && speed > 0.07;
    if (walking) stride += distance * 13;
    const turningToBench = work >= 0 && Math.hypot(root.position.x - 0.5, root.position.z + 10.7) < 0.7;
    const meet=visitor && !flying && !walking && work<0;
    if (walking || turningToBench || reduce || meet) {
      const heading = turningToBench ? Math.atan2(bench.x - root.position.x, bench.z - root.position.z) :
        meet ? Math.atan2(visitor.x-root.position.x,visitor.z-root.position.z) : distance > 0.001 ? Math.atan2(dx, dz) : yaw;
      const turn = Math.atan2(Math.sin(heading - yaw), Math.cos(heading - yaw));
      yaw += turn * (reduce ? 1 : 1 - Math.exp(-9 * dt));
      root.rotation.y = yaw;
    }
    const gait = walking ? THREE.MathUtils.clamp(speed * 0.18, 0.018, 0.18) : 0;
    stepFeet(feet, stride, gait);
    body.position.y = walking ? Math.abs(Math.cos(stride)) * gait * 0.20 : reduce ? 0 : Math.sin(time * 2.3) * 0.024;
    body.rotation.z = walking ? Math.cos(stride) * 0.034 : 0;
    // Head and visor are independently authored nodes. A short glance also exposes the silhouette.
    if (head) head.rotation.y = reduce ? 0 : walking ? Math.sin(stride * 0.5) * 0.10 : Math.sin(time * 1.7) * 0.14;
    if (halo) halo.rotation.z = reduce ? 0 : Math.sin(time * 2.2) * 0.07;
    if (eyes) eyes.scale.y = reduce ? 1 : (time + 2) % 4.1 < 0.1 ? 0.24 : 1;

    armLeft.set(-0.51, 0.35, 0.08 + Math.sin(stride) * gait);
    if(flying){root.rotation.y=.15+Math.sin(time*.75)*.12;armLeft.set(-.68,.95+Math.sin(time*4)*.06,.16)}
    handTarget.set(0.51, 0.35, 0.08 - Math.sin(stride) * gait);
    const active = work >= 0;
    tool.visible = active;
    if (active) {
      const reach = THREE.MathUtils.smoothstep(work, 0.28, 0.76);
      const release = THREE.MathUtils.smoothstep(work, 0.78, 0.98);
      handTarget.set(0.37, 0.53, 0.36);
      if (turningToBench) {
        body.updateWorldMatrix(true, false);
        slot.set(0.55, 1.17, -11.41);
        body.worldToLocal(slot);
      } else {
        slot.set(0.19, 0.54, 0.57);
      }
      handTarget.lerp(slot, reach);
      tool.position.copy(handTarget);
      if (release > 0) handTarget.lerp(right.shoulder.position, release * 0.82);
      armLeft.set(-0.32, 0.49, 0.30 - release * 0.22);
      tool.rotation.set(0.11 - reach * 0.11, 0, Math.sin(Math.PI * reach) * 0.1);
      if (previousWork < 0 && reduce) tool.rotation.z = 0;
    }
    previousWork = work;
    positionArm(left, armLeft);
    positionArm(right, handTarget);
  }
  return { update };
}

function buildHelper(scene, { name, coat, color, x, z, workX, workZ, cycleDelay, visor = true }) {
  const npc = new THREE.Group();
  npc.name = name;
  scene.add(npc);
  groundShadow(npc, 0.44);
  identification(npc, name, "#b4dfbd", 1.47);
  const torso = new THREE.Group();
  npc.add(torso);
  ball(torso, coat, 0, 0.54, 0, 0.30, 0.35, 0.22);
  ball(torso, ink, 0, 0.95, 0, 0.34, 0.32, 0.26);
  ball(torso, coat, 0, 0.96, -0.02, 0.345, 0.29, 0.265);
  if (visor) ball(torso, glass, 0, 0.96, 0.185, 0.27, 0.20, 0.137);
  else ball(torso, brass, 0, 0.76, 0.19, 0.30, 0.088, 0.17);
  for (const side of [-1, 1]) {
    ball(torso, visor ? eyeMaterial : ink, side * 0.106, 0.974, visor ? 0.302 : 0.22, 0.037, 0.052, 0.029);
    if (visor) ball(torso, brass, side * 0.30, 0.98, 0.11, 0.051, 0.087, 0.095);
    ball(torso, coat, side * 0.30, 0.56, 0.07, 0.078, 0.15, 0.08);
  }
  if (!visor) {
    const cap = ball(torso, ink, 0, 1.17, -0.023, 0.265, 0.12, 0.24);
    cap.rotation.z = 0.18;
    ball(torso, brass, 0.07, 1.16, 0.20, 0.04, 0.046, 0.018);
  }
  box(torso, brass, 0, 0.69, 0.204, 0.127, 0.095, 0.02);
  box(torso, color, 0, 0.69, 0.223, 0.074, 0.044, 0.024);
  const cargo = new THREE.Group();
  torso.add(cargo);
  box(cargo, ink, 0, 0, 0, 0.30, 0.165, 0.26);
  box(cargo, brass, 0, 0.082, 0, 0.32, 0.023, 0.27);
  box(cargo, color, 0, 0.095, 0, 0.21, 0.019, 0.18);
  for (const side of [-1, 1]) {
    ball(cargo, coat, side * 0.17, -0.052, 0, 0.064, 0.063, 0.073);
  }
  const feet = bootPair(npc, 0.152, 0.128, 0.142);
  for (const foot of feet) foot.userData.baseHeight = foot.position.y;
  const course = Math.atan2(workX - x, workZ - z);
  const source = new THREE.Group(), destination = new THREE.Group();
  for (const [crate, sx, sz] of [[source, x - 0.57, z], [destination, workX + 0.58, workZ]]) {
    crate.position.set(sx, 0, sz);
    scene.add(crate);
    box(crate, coat, 0, 0.20, 0, 0.65, 0.37, 0.54);
    box(crate, brass, 0, 0.39, 0, 0.67, 0.05, 0.56);
    box(crate, ink, 0, 0.22, 0.28, 0.40, 0.11, 0.025);
    box(crate, color, 0, 0.22, 0.30, 0.18, 0.035, 0.012);
  }
  function update(time, reduce) {
    const phase = reduce ? 4 : (time + cycleDelay) % 15;
    const outbound = THREE.MathUtils.smoothstep(phase, 1.1, 5.8);
    const inbound = THREE.MathUtils.smoothstep(phase, 8.2, 13.4);
    const traveled = outbound - inbound;
    const walking = !reduce && ((phase > 1.1 && phase < 5.8) || (phase > 8.2 && phase < 13.4));
    npc.position.set(THREE.MathUtils.lerp(x, workX, traveled), 0, THREE.MathUtils.lerp(z, workZ, traveled));
    npc.rotation.y = walking ? course + (phase > 8.2 ? Math.PI : 0) : phase < 3 ? Math.PI * 0.3 : -Math.PI * 0.43;
    stepFeet(feet, time * 8.7, walking ? 0.09 : 0);
    torso.position.y = walking ? Math.abs(Math.cos(time * 8.7)) * 0.023 : 0;
    const lift = THREE.MathUtils.smoothstep(phase, 0.35, 1.1);
    const lower = THREE.MathUtils.smoothstep(phase, 5.8, 7.7);
    cargo.position.set(0, THREE.MathUtils.lerp(0.27, 0.49, lift - lower), 0.28);
    cargo.visible = phase >= 0.35 && phase < 7.7;
    destination.children[3].visible = phase >= 7.7;
  }
  return { update };
}

export function buildActors(scene) {
  const guide = buildGuide(scene);
  const helpers = [
    buildHelper(scene, { name: "Codex", coat: teal, color: litMint, x: -4.8, z: 6.5, workX: -3.3, workZ: 2, cycleDelay: 0 }),
    buildHelper(scene, { name: "Clawd", coat: softCopper, color: brass, x: 4.8, z: 7.1, workX: 3.4, workZ: 0.7, cycleDelay: 5.1, visor: false })
  ];
  let reducedMotion = false;
  return {
    setReducedMotion(value) { reducedMotion = value; },
    update(time, dt, guideX, guideZ, workProgress,altitude,visitor) {
      guide.update(time, dt, guideX, guideZ, workProgress, reducedMotion,altitude,visitor);
      for (const helper of helpers) helper.update(time, reducedMotion);
    }
  };
}
