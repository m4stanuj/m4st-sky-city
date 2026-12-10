import * as THREE from 'three';

export interface ShaderUniformRegistry {
  uTime: { value: number };
  uWetness: { value: number };
  uNightMix: { value: number };
}

export function createWaterShaderMaterial(shared: ShaderUniformRegistry): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    transparent: true,
    uniforms: {
      uTime: shared.uTime,
      uNightMix: shared.uNightMix,
    },
    vertexShader: `
      varying vec2 vUv;
      varying vec3 vWorldPos;
      uniform float uTime;
      void main() {
        vUv = uv;
        vec3 pos = position;
        pos.z += sin(pos.x * 1.4 + uTime * 2.5) * 0.04 + cos(pos.y * 1.8 - uTime * 2.1) * 0.04;
        vec4 wp = modelMatrix * vec4(pos, 1.0);
        vWorldPos = wp.xyz;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: `
      varying vec2 vUv;
      varying vec3 vWorldPos;
      uniform float uTime;
      uniform float uNightMix;
      void main() {
        float wave1 = sin(vWorldPos.x * 2.2 + uTime * 2.4) * cos(vWorldPos.z * 2.0 - uTime * 1.9);
        float wave2 = sin((vWorldPos.x + vWorldPos.z) * 4.5 - uTime * 3.1);
        float foam = smoothstep(0.68, 0.98, wave1 * 0.5 + wave2 * 0.5);
        vec3 deep = mix(vec3(0.16, 0.52, 0.58), vec3(0.04, 0.16, 0.25), uNightMix);
        vec3 bright = mix(vec3(0.45, 0.84, 0.82), vec3(0.14, 0.42, 0.54), uNightMix);
        vec3 col = mix(deep, bright, 0.45 + 0.35 * wave1);
        col = mix(col, vec3(0.92, 0.98, 0.96), foam * 0.65);
        gl_FragColor = vec4(col, 0.88);
      }
    `,
  });
}

/**
 * Fake 3D furnished skyscraper interior shader (Parallax Cubemap-style room illusion on 1 quad).
 */
export function createParallaxWindowMaterial(
  shared: ShaderUniformRegistry,
  accentHex = '#ffd685',
): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uTime: shared.uTime,
      uNightMix: shared.uNightMix,
      uAccent: { value: new THREE.Color(accentHex) },
    },
    vertexShader: `
      varying vec2 vUv;
      varying vec3 vViewPos;
      varying vec3 vWorldNormal;
      varying vec3 vWorldPos;
      void main() {
        vUv = uv;
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldPos = wp.xyz;
        vWorldNormal = normalize(mat3(modelMatrix) * normal);
        vec4 mv = viewMatrix * wp;
        vViewPos = -mv.xyz;
        gl_Position = projectionMatrix * mv;
      }
    `,
    fragmentShader: `
      varying vec2 vUv;
      varying vec3 vViewPos;
      varying vec3 vWorldNormal;
      varying vec3 vWorldPos;
      uniform float uTime;
      uniform float uNightMix;
      uniform vec3 uAccent;

      float hash(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }

      void main() {
        vec2 grid = vUv * vec2(4.0, 8.0);
        vec2 cell = floor(grid);
        vec2 f = fract(grid);

        float seed = hash(cell + floor(vWorldPos.xz * 0.2));
        float lit = step(0.32, fract(seed * 13.7 + uNightMix * 0.45));

        // Window frame border
        float frame = step(0.08, f.x) * step(f.x, 0.92) * step(0.10, f.y) * step(f.y, 0.90);
        vec3 frameCol = mix(vec3(0.18, 0.25, 0.29), vec3(0.07, 0.11, 0.15), uNightMix);

        // Parallax ray inside pseudo-3D room box
        vec3 viewDir = normalize(vWorldPos - cameraPosition);
        vec2 local = f * 2.0 - 1.0;
        vec2 depthUv = local - viewDir.xy * 0.45;

        float ceiling = smoothstep(0.65, 0.95, depthUv.y);
        float floorBand = smoothstep(-0.65, -0.95, depthUv.y);
        float backWall = 1.0 - max(ceiling, floorBand);

        vec3 roomCol = mix(vec3(0.12, 0.19, 0.22), uAccent * (0.85 + 0.55 * seed), lit * (0.35 + uNightMix * 1.15));
        roomCol *= mix(0.65, 1.15, ceiling * 0.7 + backWall * 0.9);

        // Fake window blinds & moving silhouette
        float blinds = 0.85 + 0.15 * sin(f.y * 45.0);
        float person = smoothstep(0.18, 0.12, abs(depthUv.x - sin(uTime * 0.4 + seed * 10.0) * 0.35)) * step(depthUv.y, 0.25);
        roomCol *= mix(1.0, 0.35, person * lit);
        roomCol *= blinds;

        // Exterior sky reflection on glass
        float fresnel = pow(1.0 - max(0.0, dot(-viewDir, normalize(vWorldNormal))), 2.5);
        vec3 skyRef = mix(vec3(0.55, 0.82, 0.88), vec3(0.10, 0.24, 0.38), uNightMix);
        vec3 glass = mix(roomCol, skyRef, fresnel * 0.55);

        vec3 finalCol = mix(frameCol, glass, frame);
        gl_FragColor = vec4(finalCol, 1.0);
      }
    `,
  });
}

/**
 * Wet-asphalt puddle shader: shifts road roughness & adds specular sheen + neon pools when uWetness > 0.
 */
export function createWetRoadMaterial(shared: ShaderUniformRegistry): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uTime: shared.uTime,
      uWetness: shared.uWetness,
      uNightMix: shared.uNightMix,
    },
    vertexShader: `
      varying vec3 vWorldPos;
      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldPos = wp.xyz;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: `
      varying vec3 vWorldPos;
      uniform float uTime;
      uniform float uWetness;
      uniform float uNightMix;

      float hash(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      float noise(vec2 p){
        vec2 i = floor(p); vec2 f = fract(p);
        f = f * f * (3.0 - 2.0 * f);
        return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x),
                   mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x), f.y);
      }

      void main() {
        vec3 asphalt = mix(vec3(0.18, 0.21, 0.24), vec3(0.06, 0.08, 0.11), uNightMix);
        float grain = noise(vWorldPos.xz * 3.5) * 0.04;
        asphalt += grain;

        // Dashed yellow center & white edge markings on roads (ring radius ~58)
        float r = length(vWorldPos.xz);
        float onRing = smoothstep(52.0, 52.3, r) * (1.0 - smoothstep(63.7, 64.0, r));
        float angle = atan(vWorldPos.z, vWorldPos.x);
        float dash = step(0.45, fract(angle * 24.0));
        float centerLine = smoothstep(0.18, 0.05, abs(r - 58.0)) * dash;
        asphalt = mix(asphalt, vec3(0.92, 0.74, 0.30), centerLine * onRing * 0.85);

        // Puddle mask driven by uWetness
        float puddleNoise = noise(vWorldPos.xz * 0.22);
        float puddle = smoothstep(0.55 - uWetness * 0.35, 0.72 - uWetness * 0.25, puddleNoise) * uWetness;

        vec3 viewDir = normalize(cameraPosition - vWorldPos);
        float fresnel = pow(1.0 - max(0.0, viewDir.y), 3.0);

        // Fake neon city bounce inside puddles
        float ripple = sin(length(vWorldPos.xz * 4.0) - uTime * 7.0) * 0.5 + 0.5;
        vec3 neonBounce = mix(vec3(0.28, 0.78, 0.75), vec3(0.95, 0.52, 0.32), noise(vWorldPos.xz * 0.09));
        vec3 refl = mix(vec3(0.45, 0.65, 0.75), neonBounce, uNightMix * 0.85) * (0.45 + 0.25 * ripple * puddle);

        vec3 col = mix(asphalt, asphalt * 0.45 + refl * (0.35 + fresnel * 0.65), puddle * 0.85 + uWetness * 0.15);
        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });
}

export function createStonePbrMaps(): { roughnessMap: THREE.CanvasTexture; bumpMap: THREE.CanvasTexture } {
  const size = 256;
  const cRough = document.createElement('canvas');
  cRough.width = size;
  cRough.height = size;
  const rCtx = cRough.getContext('2d')!;

  const cBump = document.createElement('canvas');
  cBump.width = size;
  cBump.height = size;
  const bCtx = cBump.getContext('2d')!;

  rCtx.fillStyle = '#a8a8a8';
  rCtx.fillRect(0, 0, size, size);
  bCtx.fillStyle = '#c8c8c8';
  bCtx.fillRect(0, 0, size, size);

  const step = 64;
  for (let y = 0; y < size; y += step) {
    for (let x = 0; x < size; x += step) {
      const shade = 145 + ((x * 7 + y * 13) % 55);
      rCtx.fillStyle = `rgb(${shade},${shade},${shade})`;
      rCtx.fillRect(x + 2, y + 2, step - 4, step - 4);
      bCtx.fillStyle = '#e0e0e0';
      bCtx.fillRect(x + 3, y + 3, step - 6, step - 6);
    }
  }

  // Grout lines
  rCtx.strokeStyle = '#ffffff';
  rCtx.lineWidth = 3;
  bCtx.strokeStyle = '#555555';
  bCtx.lineWidth = 4;
  for (let i = 0; i <= size; i += step) {
    rCtx.beginPath();
    rCtx.moveTo(i, 0);
    rCtx.lineTo(i, size);
    rCtx.moveTo(0, i);
    rCtx.lineTo(size, i);
    rCtx.stroke();

    bCtx.beginPath();
    bCtx.moveTo(i, 0);
    bCtx.lineTo(i, size);
    bCtx.moveTo(0, i);
    bCtx.lineTo(size, i);
    bCtx.stroke();
  }

  const roughnessMap = new THREE.CanvasTexture(cRough);
  roughnessMap.wrapS = roughnessMap.wrapT = THREE.RepeatWrapping;
  roughnessMap.repeat.set(8, 8);

  const bumpMap = new THREE.CanvasTexture(cBump);
  bumpMap.wrapS = bumpMap.wrapT = THREE.RepeatWrapping;
  bumpMap.repeat.set(8, 8);

  return { roughnessMap, bumpMap };
}
