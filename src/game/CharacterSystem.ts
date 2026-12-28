import * as THREE from 'three';
import { AssetManager } from '../engine/AssetManager';
import { createContactShadowTexture } from '../engine/Textures';
import { CHARACTER_GLBS } from './worldData';

interface ClipLibrary {
  clips: Map<string, THREE.AnimationClip>;
  additives: Map<string, THREE.AnimationClip>;
}

const UPPER_BONE = /^(Spine_|Neck|Head|Shoulder_|Arm_|Hand_|Fingers_|Thumb_|Attach_Hand_)/;

function zeroBased(clip: THREE.AnimationClip): THREE.AnimationClip {
  const copy = clip.clone();
  const times = copy.tracks.map((t) => t.times[0]).filter(Number.isFinite);
  const start = times.length ? Math.min(...times) : 0;
  if (start > 0) {
    for (const track of copy.tracks) track.shift(-start);
  }
  copy.resetDuration();
  return copy;
}

function inPlace(clip: THREE.AnimationClip): THREE.AnimationClip {
  const copy = clip.clone();
  for (const track of copy.tracks) {
    if (track.name === 'Root.position') {
      for (let i = 0; i < track.values.length; i += 3) {
        track.values[i] = track.values[0];
        track.values[i + 2] = track.values[2];
      }
    }
    if (track.name === 'Root.quaternion') {
      for (let i = 4; i < track.values.length; i++) {
        track.values[i] = track.values[i % 4];
      }
    }
  }
  return copy;
}

function upperOnly(clip: THREE.AnimationClip): THREE.AnimationClip {
  const result = clip.clone();
  result.tracks = result.tracks.filter((t) => UPPER_BONE.test(t.name.split('.')[0]));
  return result;
}

export interface CharacterActor {
  group: THREE.Group;
  shadow: THREE.Mesh;
  fallback: THREE.Group;
  mixer: THREE.AnimationMixer | null;
  library: ClipLibrary | null;
  actions: Map<string, THREE.AnimationAction>;
  additives: Map<string, THREE.AnimationAction>;
  currentName: string;
  currentAction: THREE.AnimationAction | null;
  nodes: Record<string, THREE.Object3D>;
  materials: THREE.MeshStandardMaterial[];
  weaponGroup: THREE.Group | null;
  aimCorrection: THREE.Quaternion | null;
  ready: boolean;
}

export class CharacterSystem {
  private clipLibPromise: Promise<ClipLibrary> | null = null;
  private shadowTex: THREE.CanvasTexture;
  private weaponTemplate: THREE.Object3D | null = null;

  constructor(private assets: AssetManager) {
    this.shadowTex = createContactShadowTexture();
  }

  private getClipLibrary(): Promise<ClipLibrary> {
    if (!this.clipLibPromise) {
      this.clipLibPromise = this.assets.loadGLTF(CHARACTER_GLBS.humanoid).then((gltf) => {
        const clips = new Map<string, THREE.AnimationClip>();
        for (const c of gltf.animations) {
          clips.set(c.name, inPlace(zeroBased(c)));
        }
        const additives = new Map<string, THREE.AnimationClip>();
        const additivePairs: Array<[string, string]> = [
          ['car_steer_L', 'car_sit_idle'],
          ['car_steer_R', 'car_sit_idle'],
          ['bike_lean_L', 'bike_ride_idle'],
          ['bike_lean_R', 'bike_ride_idle'],
          ['weapon_aim', 'weapon_idle'],
        ];
        for (const [name, refName] of additivePairs) {
          const clip = clips.get(name);
          const ref = clips.get(refName);
          if (clip && ref) {
            const copy = clip.clone();
            THREE.AnimationUtils.makeClipAdditive(copy, 0, ref);
            additives.set(name, copy);
          }
        }
        return { clips, additives };
      });
    }
    return this.clipLibPromise;
  }

  createActor(
    url: string,
    colors: { shirt: string; pants: string; skin: string; hair?: string },
    withWeapon = false
  ): CharacterActor {
    const group = new THREE.Group();

    // Soft radial contact shadow
    const shadow = new THREE.Mesh(
      new THREE.PlaneGeometry(1.15, 1.15),
      new THREE.MeshBasicMaterial({
        map: this.shadowTex,
        transparent: true,
        depthWrite: false,
        opacity: 0.72,
      })
    );
    shadow.rotation.x = -Math.PI / 2;
    shadow.position.y = 0.03;
    group.add(shadow);

    // Lightweight procedural fallback while GLB streams
    const fallback = new THREE.Group();
    const torso = new THREE.Mesh(
      new THREE.CapsuleGeometry(0.24, 0.52, 4, 8),
      new THREE.MeshStandardMaterial({ color: colors.shirt, roughness: 0.7 })
    );
    torso.position.y = 1.05;
    const head = new THREE.Mesh(
      new THREE.SphereGeometry(0.18, 10, 8),
      new THREE.MeshStandardMaterial({ color: colors.skin, roughness: 0.65 })
    );
    head.position.y = 1.56;
    const legs = new THREE.Mesh(
      new THREE.CylinderGeometry(0.18, 0.16, 0.76, 8),
      new THREE.MeshStandardMaterial({ color: colors.pants, roughness: 0.8 })
    );
    legs.position.y = 0.38;
    fallback.add(torso, head, legs);
    group.add(fallback);

    const actor: CharacterActor = {
      group,
      shadow,
      fallback,
      mixer: null,
      library: null,
      actions: new Map(),
      additives: new Map(),
      currentName: 'idle',
      currentAction: null,
      nodes: {},
      materials: [],
      weaponGroup: null,
      aimCorrection: null,
      ready: false,
    };

    void Promise.all([this.assets.cloneSkinned(url), this.getClipLibrary()])
      .then(([{ root }, library]) => {
        const nodes: Record<string, THREE.Object3D> = {};
        const materials: THREE.MeshStandardMaterial[] = [];
        const matMap = new Map<THREE.Material, THREE.Material>();

        root.traverse((node) => {
          if (node.name) nodes[node.name] = node;
          if ((node as THREE.Light).isLight) {
            node.visible = false;
          }
          const mesh = node as THREE.Mesh;
          if (!mesh.isMesh) return;
          mesh.castShadow = true;
          mesh.receiveShadow = true;
          const cloneMat = (m: THREE.Material) => {
            if (!matMap.has(m)) {
              const cloned = m.clone();
              matMap.set(m, cloned);
              if ((cloned as THREE.MeshStandardMaterial).isMeshStandardMaterial) {
                materials.push(cloned as THREE.MeshStandardMaterial);
              }
            }
            return matMap.get(m)!;
          };
          mesh.material = Array.isArray(mesh.material)
            ? mesh.material.map(cloneMat)
            : cloneMat(mesh.material);
        });

        let scale = 1;
        root.traverse((n) => {
          if (typeof n.userData?.game_scale === 'number') scale = n.userData.game_scale;
        });
        root.scale.multiplyScalar(scale);

        actor.nodes = nodes;
        actor.materials = materials;
        actor.library = library;
        actor.mixer = new THREE.AnimationMixer(root);
        this.applyColors(actor, colors);

        fallback.visible = false;
        group.add(root);
        actor.ready = true;
        this.playClip(actor, 'idle', 0);

        if (withWeapon) {
          void this.attachWeapon(actor);
        }
      })
      .catch((err) => {
        console.warn('Character GLB fallback used:', url, err);
      });

    return actor;
  }

  private async attachWeapon(actor: CharacterActor): Promise<void> {
    if (!this.weaponTemplate) {
      const gltf = await this.assets.loadGLTF(CHARACTER_GLBS.weapon);
      this.weaponTemplate = gltf.scene;
    }
    const weapon = this.weaponTemplate.clone(true);
    const holder = new THREE.Group();
    holder.add(weapon);
    holder.visible = false;
    actor.weaponGroup = holder;
    const socket = actor.nodes.Attach_Hand_R || actor.nodes.Attach_Hip || actor.group;
    socket.add(holder);
  }

  applyColors(
    actor: CharacterActor,
    colors: { shirt: string; pants: string; skin: string; hair?: string }
  ): void {
    for (const mat of actor.materials) {
      if (/OC_Kai_Shirt|OC_Char_Top/.test(mat.name)) mat.color.set(colors.shirt);
      else if (/OC_Kai_Trousers|OC_Char_Bottom/.test(mat.name)) mat.color.set(colors.pants);
      else if (/OC_Kai_Skin|OC_Char_Skin|OC_Officer_Skin/.test(mat.name)) mat.color.set(colors.skin);
      else if (colors.hair && /OC_Kai_Hair|OC_Char_Hair/.test(mat.name)) mat.color.set(colors.hair);
    }
  }

  private playClip(actor: CharacterActor, name: string, fade = 0.14): void {
    if (!actor.mixer || !actor.library) return;
    if (actor.currentName === name && actor.currentAction) return;

    const clip = actor.library.clips.get(name) ?? actor.library.clips.get('idle');
    if (!clip) return;

    let action = actor.actions.get(name);
    if (!action) {
      action = actor.mixer.clipAction(clip);
      actor.actions.set(name, action);
    }
    const prev = actor.currentAction;
    const loopOnce = name === 'jump_start' || name === 'jump_land';
    action.reset().setEffectiveWeight(1).setEffectiveTimeScale(1);
    action.setLoop(loopOnce ? THREE.LoopOnce : THREE.LoopRepeat, loopOnce ? 1 : Infinity);
    action.clampWhenFinished = loopOnce;
    action.play();
    if (prev && prev !== action && fade > 0) {
      prev.crossFadeTo(action, fade, false);
    } else if (prev && prev !== action) {
      prev.stop();
    }
    actor.currentName = name;
    actor.currentAction = action;
  }

  private setAdditive(actor: CharacterActor, name: string, weight: number): void {
    if (!actor.mixer || !actor.library) return;
    let action = actor.additives.get(name);
    if (!action && weight <= 0) return;
    if (!action) {
      const clip = actor.library.additives.get(name);
      if (!clip) return;
      action = actor.mixer.clipAction(clip);
      actor.additives.set(name, action);
      action.play();
      action.paused = true;
      action.time = 0;
    }
    action.enabled = weight > 0;
    action.setEffectiveWeight(weight);
  }

  updateActor(
    actor: CharacterActor,
    dt: number,
    state: {
      speed: number;
      grounded: boolean;
      verticalSpeed?: number;
      inVehicle?: boolean;
      isBike?: boolean;
      steer?: number;
      aiming?: boolean;
      pitch?: number;
      talking?: boolean;
    }
  ): void {
    if (!actor.ready || !actor.mixer || !actor.library) return;

    if (actor.aimCorrection && actor.nodes.Spine_03) {
      actor.nodes.Spine_03.quaternion.copy(actor.aimCorrection);
      actor.aimCorrection = null;
    }

    let clipName = 'idle';
    if (state.inVehicle) {
      clipName = state.isBike ? 'bike_ride_idle' : 'car_sit_idle';
    } else if (!state.grounded) {
      clipName = (state.verticalSpeed ?? 0) > 1 ? 'jump_start' : 'jump_air';
    } else if (state.speed > 7.5) {
      clipName = 'sprint';
    } else if (state.speed > 3.2) {
      clipName = 'run';
    } else if (state.speed > 0.35) {
      clipName = 'walk';
    } else if (state.talking) {
      clipName = 'talk_neutral';
    }

    this.playClip(actor, clipName);

    // Steering / leaning additives
    const steer = THREE.MathUtils.clamp(state.steer ?? 0, -1, 1);
    this.setAdditive(
      actor,
      'car_steer_L',
      state.inVehicle && !state.isBike ? Math.max(0, steer) : 0
    );
    this.setAdditive(
      actor,
      'car_steer_R',
      state.inVehicle && !state.isBike ? Math.max(0, -steer) : 0
    );
    this.setAdditive(
      actor,
      'bike_lean_L',
      state.inVehicle && state.isBike ? Math.max(0, steer) : 0
    );
    this.setAdditive(
      actor,
      'bike_lean_R',
      state.inVehicle && state.isBike ? Math.max(0, -steer) : 0
    );

    const armed = Boolean(state.aiming && !state.inVehicle);
    const upperKey = 'weapon_idle:upper';
    let upperAction = actor.actions.get(upperKey);
    if (armed && !upperAction) {
      const baseClip = actor.library.clips.get('weapon_idle');
      if (baseClip) {
        upperAction = actor.mixer.clipAction(upperOnly(baseClip));
        actor.actions.set(upperKey, upperAction);
      }
    }
    if (upperAction) {
      upperAction.enabled = armed;
      if (armed) upperAction.setEffectiveWeight(1).play();
    }
    this.setAdditive(actor, 'weapon_aim', armed ? 1 : 0);

    actor.mixer.update(dt);

    if (armed && actor.nodes.Spine_03) {
      actor.aimCorrection = actor.nodes.Spine_03.quaternion.clone();
      actor.nodes.Spine_03.rotateX(THREE.MathUtils.clamp(state.pitch ?? 0, -1.0, 1.0));
    }

    if (actor.weaponGroup) {
      const targetSocket = armed
        ? actor.nodes.Attach_Hand_R || actor.group
        : actor.nodes.Attach_Hip || actor.group;
      if (actor.weaponGroup.parent !== targetSocket) {
        targetSocket.add(actor.weaponGroup);
      }
      actor.weaponGroup.visible = armed;
    }

    actor.shadow.visible = !state.inVehicle && state.grounded;
  }
}
