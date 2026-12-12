import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { clone as cloneSkinned } from 'three/addons/utils/SkeletonUtils.js';

const loader = new GLTFLoader();
const cache = new Map<string, Promise<{ scene: THREE.Group; animations: THREE.AnimationClip[] }>>();

export function loadGlbCached(
  file: string,
): Promise<{ scene: THREE.Group; animations: THREE.AnimationClip[] }> {
  const url = `${import.meta.env.BASE_URL}assets/models/${file}`;
  let p = cache.get(url);
  if (!p) {
    p = loader.loadAsync(url).then((gltf) => ({
      scene: gltf.scene,
      animations: gltf.animations ?? [],
    }));
    cache.set(url, p);
  }
  return p;
}

export interface NormalizedModelOpts {
  targetLength: number;
  yawOffset?: number;
  baseY?: number;
  castShadow?: boolean;
}

/**
 * Attaches a normalized CC0 GLB model into `container`, replacing its fallback
 * children once loaded while preserving real-time scale & ground alignment.
 */
export function attachGlbTo(
  file: string,
  container: THREE.Group,
  opts: NormalizedModelOpts,
  onLoaded?: (model: THREE.Object3D, animations: THREE.AnimationClip[]) => void,
): void {
  loadGlbCached(file)
    .then(({ scene, animations }) => {
      const inst = animations.length ? (cloneSkinned(scene) as THREE.Group) : scene.clone(true);
      if (opts.yawOffset) inst.rotation.y = opts.yawOffset;
      inst.updateMatrixWorld(true);

      const box = new THREE.Box3().setFromObject(inst);
      const size = box.getSize(new THREE.Vector3());
      const maxSpan = Math.max(size.x, size.y, size.z, 0.01);
      const scale = opts.targetLength / maxSpan;
      inst.scale.setScalar(scale);
      inst.updateMatrixWorld(true);

      const scaledBox = new THREE.Box3().setFromObject(inst);
      const center = scaledBox.getCenter(new THREE.Vector3());
      inst.position.set(-center.x, (opts.baseY ?? 0) - scaledBox.min.y, -center.z);

      inst.traverse((obj) => {
        if ((obj as THREE.Mesh).isMesh) {
          const m = obj as THREE.Mesh;
          m.castShadow = opts.castShadow ?? true;
          m.receiveShadow = true;
        }
      });

      // Keep spotlights / non-mesh helpers if any; remove fallback geometry meshes
      const toRemove: THREE.Object3D[] = [];
      for (const ch of container.children) {
        if (ch.userData.keepOnGlb) continue;
        toRemove.push(ch);
      }
      for (const ch of toRemove) container.remove(ch);

      container.add(inst);
      onLoaded?.(inst, animations);
    })
    .catch(() => {
      // Keep fallback procedural mesh if asset fails to load
    });
}
