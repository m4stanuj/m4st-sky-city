import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { FXAAPass } from 'three/addons/postprocessing/FXAAPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';

const HyperSharpenShader = {
  uniforms: {
    tDiffuse: { value: null },
    uResolution: { value: new THREE.Vector2(1280, 720) },
    uSharpness: { value: 0.48 },
    uSpeedWarp: { value: 0.0 },
  },
  vertexShader: `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,
  fragmentShader: `
    uniform sampler2D tDiffuse;
    uniform vec2 uResolution;
    uniform float uSharpness;
    uniform float uSpeedWarp;
    varying vec2 vUv;

    void main() {
      vec2 texel = 1.0 / max(uResolution, vec2(1.0));
      vec3 c = texture2D(tDiffuse, vUv).rgb;
      vec3 n = texture2D(tDiffuse, vUv + vec2(0.0, texel.y)).rgb;
      vec3 s = texture2D(tDiffuse, vUv - vec2(0.0, texel.y)).rgb;
      vec3 e = texture2D(tDiffuse, vUv + vec2(texel.x, 0.0)).rgb;
      vec3 w = texture2D(tDiffuse, vUv - vec2(texel.x, 0.0)).rgb;

      // Contrast Adaptive Sharpening (CAS-style anti-blur crispness)
      vec3 minCol = min(c, min(min(n, s), min(e, w)));
      vec3 maxCol = max(c, max(max(n, s), max(e, w)));
      vec3 contrast = maxCol - minCol;
      vec3 weight = clamp(1.0 - contrast * 1.4, 0.0, 1.0) * uSharpness;
      vec3 blur = (n + s + e + w) * 0.25;
      vec3 sharp = clamp(c + (c - blur) * weight * 1.45, 0.0, 1.0);

      // Subtle speed chromatic edge & cinematic vignette
      vec2 centered = vUv - 0.5;
      float dist = length(centered);
      if (uSpeedWarp > 0.01) {
        float ca = uSpeedWarp * 0.0028 * dist;
        sharp.r = mix(sharp.r, texture2D(tDiffuse, vUv + centered * ca).r, 0.55);
        sharp.b = mix(sharp.b, texture2D(tDiffuse, vUv - centered * ca).b, 0.55);
      }
      float vig = smoothstep(0.98, 0.4, dist);
      sharp *= mix(0.88, 1.02, vig);

      gl_FragColor = vec4(sharp, 1.0);
    }
  `,
};

export type GraphicsQuality = 'ultra' | 'perf';

export class PostPipeline {
  private readonly composer: EffectComposer | null = null;
  private readonly bloomPass: UnrealBloomPass | null = null;
  private readonly sharpenPass: ShaderPass | null = null;
  private readonly fxaaPass: FXAAPass | null = null;
  private readonly envRT: THREE.WebGLRenderTarget | null = null;
  quality: GraphicsQuality = 'ultra';

  constructor(
    private readonly renderer: THREE.WebGLRenderer,
    private readonly scene: THREE.Scene,
    private readonly camera: THREE.PerspectiveCamera,
  ) {
    try {
      // 1. Real-Time PMREM IBL Environment (subtle glossy reflections on cars, pets, brass, glass)
      const pmrem = new THREE.PMREMGenerator(renderer);
      const roomEnv = new RoomEnvironment();
      this.envRT = pmrem.fromScene(roomEnv, 0.04);
      scene.environment = this.envRT.texture;
      scene.environmentIntensity = 0.26;
      roomEnv.dispose();
      pmrem.dispose();

      // 2. HDR EffectComposer (HalfFloatType preserves HDR luminance for Bloom; FXAA handles AA cleanly across all GPUs)
      const rt = new THREE.WebGLRenderTarget(1280, 720, {
        type: THREE.HalfFloatType,
      });
      this.composer = new EffectComposer(renderer, rt);
      this.composer.addPass(new RenderPass(scene, camera));

      this.bloomPass = new UnrealBloomPass(new THREE.Vector2(1280, 720), 0.22, 0.42, 1.25);
      this.composer.addPass(this.bloomPass);

      this.composer.addPass(new OutputPass());

      this.sharpenPass = new ShaderPass(HyperSharpenShader);
      this.composer.addPass(this.sharpenPass);

      this.fxaaPass = new FXAAPass();
      this.composer.addPass(this.fxaaPass);
    } catch (err) {
      console.warn('PostPipeline fallback to perf:', err);
      this.quality = 'perf';
    }
  }

  setQuality(q: GraphicsQuality): void {
    this.quality = this.composer ? q : 'perf';
    this.scene.environmentIntensity = this.quality === 'ultra' ? 0.26 : 0.14;
    this.renderer.shadowMap.enabled = true;
  }

  resize(width: number, height: number, pixelRatio: number): void {
    if (!width || !height || !this.composer || !this.bloomPass || !this.sharpenPass || !this.fxaaPass) return;
    this.composer.setPixelRatio(pixelRatio);
    this.composer.setSize(width, height);
    this.bloomPass.setSize(width, height);
    this.sharpenPass.uniforms.uResolution.value.set(width * pixelRatio, height * pixelRatio);
    this.fxaaPass.material.uniforms.resolution.value.set(1 / (width * pixelRatio), 1 / (height * pixelRatio));
  }

  render(nightMix: number, speedRatio: number): void {
    if (this.quality === 'perf' || !this.composer || !this.bloomPass || !this.sharpenPass) {
      this.renderer.render(this.scene, this.camera);
      return;
    }
    try {
      this.bloomPass.strength = 0.22 + nightMix * 0.26;
      this.bloomPass.threshold = THREE.MathUtils.lerp(1.55, 1.04, nightMix);
      this.sharpenPass.uniforms.uSpeedWarp.value = THREE.MathUtils.clamp(speedRatio, 0, 1.4);
      this.composer.render();
    } catch (err) {
      console.warn('PostPipeline render error, falling back to native WebGL:', err);
      this.quality = 'perf';
      this.renderer.render(this.scene, this.camera);
    }
  }

  dispose(): void {
    this.envRT?.dispose();
    this.composer?.dispose();
  }
}
