import * as THREE from 'three';
import { GLTFLoader, type GLTF } from 'three/addons/loaders/GLTFLoader.js';
import { DRACOLoader } from 'three/addons/loaders/DRACOLoader.js';
import { clone as cloneSkeleton } from 'three/addons/utils/SkeletonUtils.js';

export class AssetManager {
  private loader: GLTFLoader;
  private draco: DRACOLoader;
  private cache = new Map<string, Promise<GLTF>>();

  constructor() {
    this.draco = new DRACOLoader();
    this.draco.setDecoderPath('/draco/gltf/');
    this.draco.preload();

    this.loader = new GLTFLoader();
    this.loader.setDRACOLoader(this.draco);

    // Strip KHR_animation_pointer channels unsupported by current GLTFLoader
    this.loader.register((parser) => ({
      name: 'OpenCityMaterialAnimationFallback',
      beforeRoot() {
        const json = parser.json as { animations?: Array<{ channels?: Array<{ target?: { path?: string } }> }> };
        if (!json.animations) return null;
        json.animations = json.animations
          .map((clip) => ({
            ...clip,
            channels: (clip.channels ?? []).filter((ch) => ch.target?.path !== 'pointer'),
          }))
          .filter((clip) => clip.channels.length > 0);
        return null;
      },
    }));
  }

  loadGLTF(url: string): Promise<GLTF> {
    const existing = this.cache.get(url);
    if (existing) return existing;
    const promise = this.loader.loadAsync(url).catch((err) => {
      this.cache.delete(url);
      throw err;
    });
    this.cache.set(url, promise);
    return promise;
  }

  async cloneStatic(url: string, cloneMaterials = false): Promise<THREE.Group> {
    const gltf = await this.loadGLTF(url);
    const root = gltf.scene.clone(true);
    if (cloneMaterials) {
      const mats = new Map<THREE.Material, THREE.Material>();
      root.traverse((obj) => {
        const mesh = obj as THREE.Mesh;
        if (!mesh.isMesh || !mesh.material) return;
        if (Array.isArray(mesh.material)) {
          mesh.material = mesh.material.map((m) => {
            if (!mats.has(m)) mats.set(m, m.clone());
            return mats.get(m)!;
          });
        } else {
          if (!mats.has(mesh.material)) mats.set(mesh.material, mesh.material.clone());
          mesh.material = mats.get(mesh.material)!;
        }
      });
    }
    return root;
  }

  async cloneSkinned(url: string): Promise<{ root: THREE.Object3D; animations: THREE.AnimationClip[] }> {
    const gltf = await this.loadGLTF(url);
    const root = cloneSkeleton(gltf.scene);
    return { root, animations: gltf.animations };
  }

  dispose(): void {
    this.draco.dispose();
    this.cache.clear();
  }
}

export function attachLod(root: THREE.Object3D, distances: [number, number, number] = [0, 55, 110]): THREE.LOD | null {
  const levels = ['LOD1', 'LOD2', 'LOD3'].map((name) => root.getObjectByName(name));
  if (!levels.every(Boolean) || !levels.every((node) => node!.parent === levels[0]!.parent)) {
    return null;
  }
  const parent = levels[0]!.parent!;
  const lod = new THREE.LOD();
  parent.add(lod);
  levels.forEach((node, idx) => {
    lod.addLevel(node!, distances[idx]);
  });
  levels[1]!.visible = false;
  levels[2]!.visible = false;
  return lod;
}
