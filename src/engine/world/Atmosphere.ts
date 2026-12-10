import * as THREE from 'three';

export type WeatherKind = 'clear' | 'rain';

export class Atmosphere {
  readonly sun: THREE.DirectionalLight;
  readonly hemi: THREE.HemisphereLight;
  readonly rim: THREE.DirectionalLight;
  readonly fog: THREE.FogExp2;
  readonly skyUniforms: {
    uTime: { value: number };
    uSunDir: { value: THREE.Vector3 };
    uNightMix: { value: number };
    uWetness: { value: number };
  };

  timeOfDay = 10.5; // 0..24 hours (starts sunlit morning)
  autoCycle = false;
  weather: WeatherKind = 'clear';
  wetness = 0;

  private readonly rainPoints: THREE.Points;
  private readonly rainPos: Float32Array;
  private readonly rainCount = 1200;
  private readonly dayFog = new THREE.Color('#d7e7d6');
  private readonly sunsetFog = new THREE.Color('#eab49a');
  private readonly nightFog = new THREE.Color('#132238');
  private readonly rainFog = new THREE.Color('#475c6c');

  constructor(scene: THREE.Scene) {
    this.fog = new THREE.FogExp2('#d7e7d6', 0.0022);
    scene.fog = this.fog;
    scene.background = new THREE.Color('#9cd5dc');

    this.skyUniforms = {
      uTime: { value: 0 },
      uSunDir: { value: new THREE.Vector3(-0.49, 0.45, -0.85).normalize() },
      uNightMix: { value: 0 },
      uWetness: { value: 0 },
    };

    const skyDome = new THREE.Mesh(
      new THREE.SphereGeometry(680, 40, 24),
      new THREE.ShaderMaterial({
        side: THREE.BackSide,
        depthWrite: false,
        fog: false,
        uniforms: this.skyUniforms,
        vertexShader: `
          varying vec3 worldDir;
          void main() {
            worldDir = position;
            gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
          }
        `,
        fragmentShader: `
          varying vec3 worldDir;
          uniform float uTime;
          uniform vec3 uSunDir;
          uniform float uNightMix;
          uniform float uWetness;

          float hash(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
          float noise(vec2 p){
            vec2 i = floor(p); vec2 f = fract(p);
            f = f * f * (3.0 - 2.0 * f);
            return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x),
                       mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x), f.y);
          }
          float fbm(vec2 p){
            return noise(p) * 0.55 + noise(p * 2.1 + 7.0) * 0.27 + noise(p * 4.3) * 0.13 + noise(p * 8.7) * 0.05;
          }

          void main() {
            vec3 d = normalize(worldDir);
            float y = d.y;
            float a = atan(d.x, -d.z);

            vec3 dayHorizon = vec3(0.95, 0.88, 0.70);
            vec3 dayZenith = vec3(0.28, 0.65, 0.75);
            vec3 nightHorizon = vec3(0.11, 0.17, 0.29);
            vec3 nightZenith = vec3(0.02, 0.04, 0.11);

            vec3 horizon = mix(dayHorizon, nightHorizon, uNightMix);
            vec3 zenith = mix(dayZenith, nightZenith, uNightMix);
            vec3 col = mix(horizon, zenith, smoothstep(-0.08, 0.62, y));

            // Rain overcast tint
            col = mix(col, vec3(0.27, 0.34, 0.40) * (1.0 - uNightMix * 0.65), uWetness * 0.65);

            // Animated clouds
            vec2 cloudUv = vec2(a * 2.6 + uTime * 0.008, y * 5.6);
            float puff = fbm(cloudUv * 3.0 + vec2(2.4, 1.0));
            float cloud = smoothstep(0.46, 0.72, puff) * smoothstep(0.02, 0.18, y) * (1.0 - smoothstep(0.55, 0.95, y));
            vec3 cloudCol = mix(vec3(0.99, 0.95, 0.84), vec3(0.22, 0.28, 0.40), uNightMix);
            col = mix(col, cloudCol, cloud * (0.75 + uWetness * 0.15));

            // Stars at night
            if (uNightMix > 0.2 && y > 0.05) {
              float starVal = hash(floor(vec2(a * 120.0, y * 120.0)));
              float twinkle = 0.65 + 0.35 * sin(uTime * 3.0 + starVal * 40.0);
              float star = smoothstep(0.993, 0.999, starVal) * uNightMix * (1.0 - uWetness) * twinkle;
              col += vec3(0.9, 0.95, 1.0) * star * 1.4;
            }

            // Sun disc & glow
            float s = max(0.0, dot(d, normalize(uSunDir)));
            col += mix(vec3(0.22, 0.14, 0.06), vec3(0.04, 0.05, 0.09), uNightMix) * pow(s, 36.0);
            col = mix(col, vec3(1.0, 0.93, 0.72), smoothstep(0.9985, 0.9994, s) * (1.0 - uNightMix * 0.85));

            // Distant horizon mountain ridges
            float ridge = -0.07 + fbm(vec2(a * 6.0, 21.0)) * 0.24;
            vec3 ridgeCol = mix(vec3(0.62, 0.75, 0.71), vec3(0.08, 0.13, 0.21), uNightMix);
            col = mix(col, ridgeCol, (1.0 - smoothstep(ridge - 0.01, ridge + 0.004, y)) * 0.72);

            float fore = -0.14 + fbm(vec2(a * 8.0, 93.0)) * 0.22;
            vec3 foreCol = mix(vec3(0.50, 0.66, 0.63), vec3(0.05, 0.09, 0.15), uNightMix);
            col = mix(col, foreCol, (1.0 - smoothstep(fore - 0.008, fore + 0.003, y)) * 0.68);

            gl_FragColor = vec4(col, 1.0);
          }
        `,
      }),
    );
    skyDome.renderOrder = -10;
    skyDome.frustumCulled = false;
    scene.add(skyDome);

    this.hemi = new THREE.HemisphereLight(0xfff3db, 0xc1b6ac, 1.55);
    this.sun = new THREE.DirectionalLight(0xffe0ad, 2.15);
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(2048, 2048);
    Object.assign(this.sun.shadow.camera, {
      left: -58,
      right: 58,
      top: 58,
      bottom: -58,
      near: 1,
      far: 160,
    });
    this.sun.shadow.normalBias = 0.05;
    this.sun.shadow.bias = -0.0002;
    this.rim = new THREE.DirectionalLight(0xbde5ea, 0.65);
    this.rim.position.set(20, 15, -45);
    scene.add(this.hemi, this.sun, this.rim);

    // Rain particle pool following camera
    this.rainPos = new Float32Array(this.rainCount * 3);
    for (let i = 0; i < this.rainCount; i++) {
      this.rainPos[i * 3] = (Math.random() - 0.5) * 44;
      this.rainPos[i * 3 + 1] = Math.random() * 24;
      this.rainPos[i * 3 + 2] = (Math.random() - 0.5) * 44;
    }
    const rainGeo = new THREE.BufferGeometry();
    rainGeo.setAttribute('position', new THREE.BufferAttribute(this.rainPos, 3));
    this.rainPoints = new THREE.Points(
      rainGeo,
      new THREE.PointsMaterial({
        color: 0xb9e3f5,
        size: 0.13,
        transparent: true,
        opacity: 0.55,
      }),
    );
    this.rainPoints.visible = false;
    this.rainPoints.frustumCulled = false;
    scene.add(this.rainPoints);

    this.applyAtmosphere();
  }

  setPreset(preset: 'dawn' | 'noon' | 'sunset' | 'night'): void {
    this.timeOfDay = { dawn: 6.2, noon: 12.2, sunset: 18.1, night: 22.5 }[preset];
    this.applyAtmosphere();
  }

  setWeather(weather: WeatherKind): void {
    this.weather = weather;
  }

  getNightFactor(): number {
    return this.skyUniforms.uNightMix.value;
  }

  update(dt: number, elapsedSec: number, camPos: THREE.Vector3): void {
    this.skyUniforms.uTime.value = elapsedSec;
    if (this.autoCycle) {
      this.timeOfDay = (this.timeOfDay + dt * 0.25) % 24;
    }
    const targetWet = this.weather === 'rain' ? 1 : 0;
    this.wetness = THREE.MathUtils.lerp(this.wetness, targetWet, 1 - Math.exp(-1.5 * dt));
    this.skyUniforms.uWetness.value = this.wetness;

    this.applyAtmosphere();

    // Update rain around camera
    this.rainPoints.visible = this.wetness > 0.15;
    if (this.rainPoints.visible) {
      this.rainPoints.position.set(camPos.x, Math.max(0, camPos.y - 6), camPos.z);
      for (let i = 0; i < this.rainCount; i++) {
        const yIdx = i * 3 + 1;
        this.rainPos[yIdx] -= 26 * dt;
        if (this.rainPos[yIdx] < -6) {
          this.rainPos[yIdx] = 18 + Math.random() * 6;
        }
      }
      this.rainPoints.geometry.attributes.position.needsUpdate = true;
    }
  }

  private applyAtmosphere(): void {
    const angle = ((this.timeOfDay - 6) / 24) * Math.PI * 2;
    const sunY = Math.sin(angle);
    const sunX = -Math.cos(angle) * 0.72;
    const sunZ = -0.55;
    this.skyUniforms.uSunDir.value.set(sunX, sunY, sunZ).normalize();

    const nightMix = THREE.MathUtils.clamp(1 - (sunY + 0.12) * 2.2, 0, 1);
    const sunsetMix = THREE.MathUtils.clamp(1 - Math.abs(sunY - 0.08) * 4.5, 0, 1);
    this.skyUniforms.uNightMix.value = nightMix;

    this.sun.position.set(sunX * 55, Math.max(8, sunY * 55), sunZ * 55);
    this.sun.intensity = THREE.MathUtils.lerp(2.15, 0.32, nightMix) * (1 - this.wetness * 0.45);
    this.sun.color
      .setHex(0xffe0ad)
      .lerp(new THREE.Color(0xff945e), sunsetMix * 0.65)
      .lerp(new THREE.Color(0x7aa4e8), nightMix);

    this.hemi.intensity = THREE.MathUtils.lerp(1.55, 0.55, nightMix);
    this.rim.intensity = THREE.MathUtils.lerp(0.65, 0.25, nightMix);
    this.hemi.color.setHex(0xfff3db).lerp(new THREE.Color(0x3a547d), nightMix);
    this.hemi.groundColor.setHex(0xc1b6ac).lerp(new THREE.Color(0x162230), nightMix);

    this.fog.color
      .copy(this.dayFog)
      .lerp(this.sunsetFog, sunsetMix * 0.55)
      .lerp(this.nightFog, nightMix)
      .lerp(this.rainFog, this.wetness * 0.55);
    this.fog.density = 0.0021 + this.wetness * 0.0026 + nightMix * 0.0008;
  }
}
