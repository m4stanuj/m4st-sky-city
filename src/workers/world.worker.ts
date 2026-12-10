export interface CityBlockPlacement {
  x: number;
  y: number;
  z: number;
  w: number;
  h: number;
  d: number;
  rotY: number;
  kind: number; // 0=parallax tower, 1=podium, 2=neon crown, 3=mid/outer megatower, 4=outer sky island
  colorIdx: number;
}

function makeRng(seedStart: number) {
  let seed = seedStart >>> 0;
  return () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
}

/**
 * Multi-ring Metropolis Hallucination Generator (runs off-thread in Web Worker).
 * Generates 3 concentric city rings up to r = 320m:
 * - Inner Ring (74..112m): 36 Parallax-interior towers + podiums + neon crowns
 * - Mid Downtown Ring (125..195m): 60 tall instanced skyscrapers + neon spires
 * - Horizon Megatowers & Floating Islands (215..320m): 84 massive skyline silhouettes
 */
self.onmessage = (e: MessageEvent<{ seed: number }>) => {
  const rng = makeRng(e.data.seed || 4022026);
  const blocks: CityBlockPlacement[] = [];

  // Ring 1: Inner detailed Parallax Skyscrapers (36 buildings)
  const innerCount = 36;
  for (let i = 0; i < innerCount; i++) {
    const angle = (i / innerCount) * Math.PI * 2 + (rng() - 0.5) * 0.05;
    const radius = 74 + (i % 3) * 13 + rng() * 7;
    const x = Math.cos(angle) * radius;
    const z = Math.sin(angle) * radius;
    const w = 10 + rng() * 8;
    const d = 10 + rng() * 8;
    const h = 20 + rng() * 42;
    const rotY = -angle + Math.PI * 0.5;
    const baseY = -6 + (i % 4) * 1.8;

    blocks.push({ x, y: baseY - 2, z, w: w * 1.38, h: 4.5, d: d * 1.38, rotY, kind: 1, colorIdx: i % 4 });
    blocks.push({ x, y: baseY + h * 0.5, z, w, h, d, rotY, kind: 0, colorIdx: i % 5 });
    blocks.push({
      x,
      y: baseY + h + 0.9,
      z,
      w: w * 0.74,
      h: 1.6,
      d: d * 0.74,
      rotY,
      kind: 2,
      colorIdx: i % 3,
    });
  }

  // Ring 2: Mid Downtown Skyscrapers (60 tall towers -> batched via InstancedMesh!)
  const midCount = 60;
  for (let i = 0; i < midCount; i++) {
    const angle = (i / midCount) * Math.PI * 2 + (rng() - 0.5) * 0.04;
    const radius = 128 + (i % 4) * 16 + rng() * 12;
    const x = Math.cos(angle) * radius;
    const z = Math.sin(angle) * radius;
    const w = 13 + rng() * 11;
    const d = 13 + rng() * 11;
    const h = 42 + rng() * 68;
    const rotY = -angle + Math.PI * 0.5;
    const baseY = -14 + (i % 5) * 3;

    blocks.push({ x, y: baseY - 2.5, z, w: w * 1.4, h: 5, d: d * 1.4, rotY, kind: 1, colorIdx: i % 4 });
    blocks.push({ x, y: baseY + h * 0.5, z, w, h, d, rotY, kind: 3, colorIdx: i % 6 });
    blocks.push({
      x,
      y: baseY + h + 1.4,
      z,
      w: w * 0.5,
      h: 2.8,
      d: d * 0.5,
      rotY,
      kind: 2,
      colorIdx: i % 3,
    });
  }

  // Ring 3: Outer Horizon Megatowers & Floating Islands (84 silhouettes)
  const outerCount = 84;
  for (let i = 0; i < outerCount; i++) {
    const angle = (i / outerCount) * Math.PI * 2 + (rng() - 0.5) * 0.03;
    const radius = 215 + (i % 4) * 24 + rng() * 20;
    const x = Math.cos(angle) * radius;
    const z = Math.sin(angle) * radius;
    const w = 18 + rng() * 16;
    const d = 18 + rng() * 16;
    const h = 68 + rng() * 105;
    const rotY = -angle + Math.PI * 0.5;
    const baseY = -28 + (i % 5) * 6;

    blocks.push({ x, y: baseY - 4, z, w: w * 1.6, h: 9, d: d * 1.6, rotY, kind: 4, colorIdx: i % 4 });
    blocks.push({ x, y: baseY + h * 0.5, z, w, h, d, rotY, kind: 3, colorIdx: (i + 2) % 6 });
    if (i % 2 === 0) {
      blocks.push({
        x,
        y: baseY + h + 2.5,
        z,
        w: w * 0.35,
        h: 5.0,
        d: d * 0.35,
        rotY,
        kind: 2,
        colorIdx: i % 3,
      });
    }
  }

  const stride = 9;
  const buf = new Float32Array(blocks.length * stride);
  for (let i = 0; i < blocks.length; i++) {
    const b = blocks[i];
    const o = i * stride;
    buf[o] = b.x;
    buf[o + 1] = b.y;
    buf[o + 2] = b.z;
    buf[o + 3] = b.w;
    buf[o + 4] = b.h;
    buf[o + 5] = b.d;
    buf[o + 6] = b.rotY;
    buf[o + 7] = b.kind;
    buf[o + 8] = b.colorIdx;
  }

  self.postMessage({ buffer: buf.buffer, count: blocks.length }, { transfer: [buf.buffer] });
};
