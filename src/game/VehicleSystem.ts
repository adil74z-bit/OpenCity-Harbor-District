import * as THREE from 'three';
import { AssetManager, attachLod } from '../engine/AssetManager';
import { SpatialGrid } from '../engine/SpatialGrid';
import { createContactShadowTexture } from '../engine/Textures';
import {
  BEACH_X1,
  HALF,
  N,
  VEHICLE_DEFS,
  blockCenter,
  roadCenter,
  type VehicleDef,
} from './worldData';

export interface VehicleInstance {
  id: number;
  def: VehicleDef;
  group: THREE.Group;
  fallback: THREE.Group;
  shadow: THREE.Mesh;
  pos: THREE.Vector3;
  vel: THREE.Vector3;
  heading: number;
  speed: number;
  steer: number;
  wheelAngle: number;
  nitro: number;
  nitroActive: boolean;
  headlightsOn: boolean;
  sirenOn: boolean;
  doorsOpen: boolean;
  isTraffic: boolean;
  isPolicePursuit: boolean;
  trafficAxis: 'x' | 'z';
  trafficDir: 1 | -1;
  trafficLaneCoord: number;
  health: number;
  maxHealth: number;
  rotorSpeed: number;
  // Loaded GLB refs
  assetRoot?: THREE.Object3D;
  wheels: THREE.Object3D[];
  steeringNode?: THREE.Object3D;
  leanNode?: THREE.Object3D;
  mainRotor?: THREE.Object3D;
  tailRotor?: THREE.Object3D;
  sharpBladeMats: THREE.MeshStandardMaterial[];
  blurBladeMats: THREE.MeshStandardMaterial[];
  panels: Array<{ node: THREE.Object3D; axis: 'x' | 'y' | 'z'; angle: number; closed: number }>;
  emissiveMats: THREE.MeshStandardMaterial[];
  flashTimer: number;
  ready: boolean;
}

export class VehicleSystem {
  vehicles: VehicleInstance[] = [];
  private nextId = 1;
  private shadowTex: THREE.CanvasTexture;
  private _fwd = new THREE.Vector3();
  private _right = new THREE.Vector3();

  constructor(private scene: THREE.Scene, private assets: AssetManager) {
    this.shadowTex = createContactShadowTexture();
  }

  spawnVehicle(
    type: keyof typeof VEHICLE_DEFS,
    x: number,
    y: number,
    z: number,
    heading = 0,
    options: { isTraffic?: boolean; isPolicePursuit?: boolean; color?: string } = {}
  ): VehicleInstance {
    const def = VEHICLE_DEFS[type];
    const group = new THREE.Group();
    group.position.set(x, y, z);
    group.rotation.y = heading;

    const shadow = new THREE.Mesh(
      new THREE.PlaneGeometry(def.bike ? 1.8 : 3.4, def.bike ? 3.2 : 5.8),
      new THREE.MeshBasicMaterial({
        map: this.shadowTex,
        transparent: true,
        depthWrite: false,
        opacity: 0.68,
      })
    );
    shadow.rotation.x = -Math.PI / 2;
    shadow.position.y = 0.04;
    group.add(shadow);

    // Lightweight procedural fallback while GLB streams
    const fallback = new THREE.Group();
    const bodyColor = options.color ?? def.defaultColor;
    const bodyGeo = def.heli
      ? new THREE.BoxGeometry(2.4, 1.8, 6.2)
      : def.bike
      ? new THREE.BoxGeometry(0.7, 0.9, 1.9)
      : new THREE.BoxGeometry(1.9, 1.1, 4.3);
    const bodyMesh = new THREE.Mesh(
      bodyGeo,
      new THREE.MeshStandardMaterial({ color: bodyColor, roughness: 0.35, metalness: 0.5 })
    );
    bodyMesh.position.y = def.heli ? 1.4 : 0.7;
    fallback.add(bodyMesh);
    group.add(fallback);

    this.scene.add(group);

    const inst: VehicleInstance = {
      id: this.nextId++,
      def,
      group,
      fallback,
      shadow,
      pos: new THREE.Vector3(x, y, z),
      vel: new THREE.Vector3(),
      heading,
      speed: 0,
      steer: 0,
      wheelAngle: 0,
      nitro: 100,
      nitroActive: false,
      headlightsOn: true,
      sirenOn: Boolean(options.isPolicePursuit),
      doorsOpen: false,
      isTraffic: Boolean(options.isTraffic),
      isPolicePursuit: Boolean(options.isPolicePursuit),
      trafficAxis: Math.abs(Math.sin(heading)) > 0.7 ? 'x' : 'z',
      trafficDir: (Math.cos(heading) >= 0 && Math.sin(heading) >= 0) ? 1 : -1,
      trafficLaneCoord: Math.abs(Math.sin(heading)) > 0.7 ? z : x,
      health: def.heli ? 180 : 120,
      maxHealth: def.heli ? 180 : 120,
      rotorSpeed: 0,
      wheels: [],
      sharpBladeMats: [],
      blurBladeMats: [],
      panels: [],
      emissiveMats: [],
      flashTimer: 0,
      ready: false,
    };

    this.vehicles.push(inst);
    void this.attachModel(inst, options.color);
    return inst;
  }

  private async attachModel(inst: VehicleInstance, customColor?: string): Promise<void> {
    try {
      const root = await this.assets.cloneStatic(inst.def.url, true);
      const mats: THREE.MeshStandardMaterial[] = [];

      root.traverse((obj) => {
        if ((obj as THREE.Light).isLight) {
          obj.visible = false;
          (obj as THREE.Light).intensity = 0;
        }
        const mesh = obj as THREE.Mesh;
        if (!mesh.isMesh) return;
        mesh.castShadow = true;
        mesh.receiveShadow = true;
        const list = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
        for (const m of list) {
          if (m && (m as THREE.MeshStandardMaterial).isMeshStandardMaterial) {
            const sm = m as THREE.MeshStandardMaterial;
            if (!mats.includes(sm)) mats.push(sm);
          }
        }
      });

      if (customColor) {
        for (const m of mats) {
          if (m.name === inst.def.paintMaterial) {
            m.color.set(customColor);
          }
        }
      }

      if (inst.def.heli) {
        inst.mainRotor = root.getObjectByName('Rotor_Main') ?? undefined;
        inst.tailRotor = root.getObjectByName('Rotor_Tail') ?? undefined;
        for (const m of mats) {
          if (m.name === 'OC_Rotor_Blade') {
            m.transparent = true;
            m.depthWrite = false;
            inst.sharpBladeMats.push(m);
          } else if (m.name === 'OC_Rotor_Blur') {
            m.transparent = true;
            m.depthWrite = false;
            m.opacity = 0;
            inst.blurBladeMats.push(m);
          }
        }
        attachLod(root, [0, 180, 320]);
      } else {
        for (const wName of inst.def.wheels) {
          const w = root.getObjectByName(wName);
          if (w) {
            w.rotation.order = 'YXZ';
            inst.wheels.push(w);
          }
        }
        if (inst.def.steering) {
          inst.steeringNode = root.getObjectByName(inst.def.steering) ?? undefined;
        }
        if (inst.def.lean) {
          inst.leanNode = root.getObjectByName(inst.def.lean) ?? undefined;
        }
        for (const pDef of Object.values(inst.def.panels)) {
          const node = root.getObjectByName(pDef.node);
          if (node) {
            inst.panels.push({
              node,
              axis: pDef.axis,
              angle: pDef.angle,
              closed: node.rotation[pDef.axis],
            });
          }
        }
        attachLod(root, [0, 65, 140]);
      }

      // Hide any Damage_* nodes on clean vehicles
      root.traverse((n) => {
        if (/^Damage_/.test(n.name)) n.visible = false;
      });

      inst.emissiveMats = mats;
      inst.assetRoot = root;
      inst.fallback.visible = false;
      inst.group.add(root);
      inst.ready = true;
    } catch (err) {
      console.warn('Vehicle model fallback:', inst.def.id, err);
    }
  }

  spawnInitialFleet(): void {
    // Showcase fleet across Flamingo District, Car Showroom, Luxury Villas, Police HQ, Mall, Night Club & Sea Side
    this.spawnVehicle('exotic', 114, 0.24, -19, Math.PI / 2, { color: '#e63946' });
    this.spawnVehicle('exotic', blockCenter(7), 0.24, blockCenter(6) + 21, 0, { color: '#f59e0b' });
    this.spawnVehicle('exotic', blockCenter(12), 0.24, blockCenter(2) + 22, Math.PI / 2, { color: '#06b6d4' });
    this.spawnVehicle('sedan', 176, 0.24, 30, Math.PI, { color: '#2563eb' });
    this.spawnVehicle('sedan', blockCenter(5), 0.24, blockCenter(4) + 24, -Math.PI / 2, { color: '#ec4899' });
    this.spawnVehicle('hatch', 98, 0.24, 44, -Math.PI / 2, { color: '#10b981' });
    this.spawnVehicle('hatch', blockCenter(7), 0.24, blockCenter(8) + 22, Math.PI / 2, { color: '#8b5cf6' });
    this.spawnVehicle('scooter', HALF + 14, 0.24, -12, Math.PI / 4, { color: '#06b6d4' });
    this.spawnVehicle('scooter', 184, 0.24, -24, -Math.PI / 3, { color: '#f43f5e' });
    this.spawnVehicle('police', 146, 0.24, 24, 0);
    this.spawnVehicle('police', blockCenter(8), 0.24, blockCenter(8) + 22, Math.PI / 2);
    // Flyable Police Helicopters (Flamingo Plaza + OCPD HQ roof)
    this.spawnVehicle('heli', 113, 0.24, -6, 0);
    this.spawnVehicle('heli', blockCenter(8) + 8, 16.0, blockCenter(8) - 4, 0);

    // Ambient traffic cruising along the 14x14 grid avenues
    const trafficTypes: Array<keyof typeof VEHICLE_DEFS> = ['sedan', 'hatch', 'scooter', 'exotic'];
    const trafficColors = ['#3b82f6', '#64748b', '#e11d48', '#14b8a6', '#eab308', '#f8fafc'];
    for (let i = 1; i < N; i += 2) {
      const rx = roadCenter(i);
      const laneOffset = 3.6;
      const t1 = trafficTypes[i % trafficTypes.length];
      this.spawnVehicle(t1, rx + laneOffset, 0.1, -340 + i * 48, 0, {
        isTraffic: true,
        color: trafficColors[i % trafficColors.length],
      });
      const t2 = trafficTypes[(i + 1) % trafficTypes.length];
      this.spawnVehicle(t2, -320 + i * 46, 0.1, rx - laneOffset, Math.PI / 2, {
        isTraffic: true,
        color: trafficColors[(i + 2) % trafficColors.length],
      });
    }
  }

  updatePlayerVehicle(
    v: VehicleInstance,
    dt: number,
    axes: { x: number; y: number },
    handbrake: boolean,
    nitroHeld: boolean,
    descendHeld: boolean,
    grid: SpatialGrid
  ): { crashed: number } {
    let crashed = 0;

    if (v.def.heli) {
      // Helicopter flight physics
      const throttleUp = handbrake ? 1 : 0; // Space = climb
      const throttleDown = descendHeld ? 1 : 0; // Shift = descend
      const targetRotor = v.pos.y > 0.6 || throttleUp ? 1 : 0.45;
      v.rotorSpeed = THREE.MathUtils.damp(v.rotorSpeed, targetRotor, 3.2, dt);

      const lift = (throttleUp - throttleDown) * 18;
      const hoverVy = v.pos.y > 0.35 ? -1.8 : 0;
      v.vel.y = THREE.MathUtils.damp(v.vel.y, lift + hoverVy, 4.5, dt);

      v.heading -= axes.x * v.def.turnRate * dt;
      this._fwd.set(Math.sin(v.heading), 0, Math.cos(v.heading));
      const desiredSpd = axes.y * v.def.maxSpeed * v.rotorSpeed;
      v.speed = THREE.MathUtils.damp(v.speed, desiredSpd, 2.8, dt);
      v.vel.x = this._fwd.x * v.speed;
      v.vel.z = this._fwd.z * v.speed;

      v.pos.addScaledVector(v.vel, dt);
      const ground = grid.groundHeight(v.pos, 1.4, v.pos.y);
      if (v.pos.y < ground + 0.15) {
        v.pos.y = ground + 0.15;
        if (v.vel.y < -4) crashed = Math.abs(v.vel.y) * 0.1;
        v.vel.y = Math.max(0, v.vel.y);
        v.speed *= 0.92;
      }
      v.pos.x = THREE.MathUtils.clamp(v.pos.x, -HALF - 40, HALF + 160);
      v.pos.z = THREE.MathUtils.clamp(v.pos.z, -HALF - 40, HALF + 40);

      v.group.position.copy(v.pos);
      v.group.rotation.y = v.heading;
      v.group.rotation.x = THREE.MathUtils.damp(v.group.rotation.x, (v.speed / v.def.maxSpeed) * 0.24, 6, dt);
      v.group.rotation.z = THREE.MathUtils.damp(v.group.rotation.z, -axes.x * 0.22, 6, dt);
      v.shadow.position.y = Math.max(0.05, ground - v.pos.y + 0.05);
      v.shadow.scale.setScalar(Math.max(0.4, 1 - (v.pos.y - ground) * 0.015));

      this.animateVehicleVisuals(v, dt, true, false);
      return { crashed };
    }

    // Ground vehicle arcade-sim physics
    const useNitro = nitroHeld && v.nitro > 1 && axes.y > 0.1;
    v.nitroActive = useNitro;
    if (useNitro) {
      v.nitro = Math.max(0, v.nitro - 28 * dt);
    } else {
      v.nitro = Math.min(100, v.nitro + 7 * dt);
    }

    const topSpeed = v.def.maxSpeed * (useNitro ? 1.42 : 1);
    const accel = v.def.accel * (useNitro ? 1.65 : 1);

    if (axes.y > 0.05) {
      v.speed += accel * axes.y * dt;
    } else if (axes.y < -0.05) {
      const decel = v.speed > 0 ? accel * 1.6 : accel * 0.55;
      v.speed += decel * axes.y * dt;
    } else {
      v.speed = THREE.MathUtils.damp(v.speed, 0, 1.8, dt);
    }
    if (handbrake) {
      v.speed = THREE.MathUtils.damp(v.speed, 0, 5.2, dt);
    }
    v.speed = THREE.MathUtils.clamp(v.speed, -topSpeed * 0.35, topSpeed);

    const steerTarget = -axes.x;
    v.steer = THREE.MathUtils.damp(v.steer, steerTarget, 10, dt);
    const speedFactor = Math.min(1, Math.abs(v.speed) / 6);
    const revSign = v.speed >= -0.2 ? 1 : -1;
    v.heading += v.steer * v.def.turnRate * speedFactor * revSign * dt;

    this._fwd.set(Math.sin(v.heading), 0, Math.cos(v.heading));
    this._right.set(Math.cos(v.heading), 0, -Math.sin(v.heading));

    const grip = handbrake ? 2.5 : 9.5;
    const targetVx = this._fwd.x * v.speed;
    const targetVz = this._fwd.z * v.speed;
    v.vel.x = THREE.MathUtils.damp(v.vel.x, targetVx, grip, dt);
    v.vel.z = THREE.MathUtils.damp(v.vel.z, targetVz, grip, dt);

    v.pos.x += v.vel.x * dt;
    v.pos.z += v.vel.z * dt;

    // Boundary clamp (allow driving onto Sea Side beach & Pier)
    const maxEastX = Math.abs(v.pos.z) < 7.5 ? HALF + 124 : BEACH_X1 - 8;
    v.pos.x = THREE.MathUtils.clamp(v.pos.x, -HALF + 4, maxEastX);
    v.pos.z = THREE.MathUtils.clamp(v.pos.z, -HALF + 4, HALF - 4);

    // Building collisions
    const radius = v.def.bike ? 0.85 : 1.75;
    const hit = grid.resolveCircle(v.pos, radius, v.pos.y, 1.6);
    if (hit) {
      const vn = v.vel.x * hit.nx + v.vel.z * hit.nz;
      if (vn < -3) {
        crashed = Math.min(2, Math.abs(vn) / 14);
      }
      if (vn < 0) {
        v.vel.x -= 1.35 * vn * hit.nx;
        v.vel.z -= 1.35 * vn * hit.nz;
        v.speed *= 0.55;
      }
    }

    const gY = grid.groundHeight(v.pos, 0.5, v.pos.y + 0.5);
    v.pos.y = THREE.MathUtils.damp(v.pos.y, Math.max(0.1, gY), 14, dt);

    v.group.position.copy(v.pos);
    v.group.rotation.y = v.heading;
    this.animateVehicleVisuals(v, dt, true, handbrake || axes.y < -0.1);
    return { crashed };
  }

  updateAmbientAndPursuit(
    dt: number,
    activeVehicle: VehicleInstance | null,
    playerPos: THREE.Vector3,
    wantedStars: number,
    grid: SpatialGrid
  ): void {
    for (let i = 0; i < this.vehicles.length; i++) {
      const v = this.vehicles[i];
      if (v === activeVehicle) continue;

      if (v.def.heli) {
        if (v.isPolicePursuit && wantedStars >= 3) {
          v.rotorSpeed = THREE.MathUtils.damp(v.rotorSpeed, 1, 2.5, dt);
          const dx = playerPos.x - v.pos.x;
          const dz = playerPos.z - v.pos.z;
          const dist = Math.hypot(dx, dz);
          const targetHeading = Math.atan2(dx, dz);
          v.heading = targetHeading;
          if (dist > 28) {
            v.pos.x += (dx / dist) * 18 * dt;
            v.pos.z += (dz / dist) * 18 * dt;
          }
          v.pos.y = THREE.MathUtils.damp(v.pos.y, Math.max(28, playerPos.y + 24), 2, dt);
          v.group.position.copy(v.pos);
          v.group.rotation.y = v.heading;
        } else {
          v.rotorSpeed = THREE.MathUtils.damp(v.rotorSpeed, 0, 1.5, dt);
        }
        this.animateVehicleVisuals(v, dt, false, false);
        continue;
      }

      if (v.isPolicePursuit && wantedStars > 0) {
        v.sirenOn = true;
        const dx = playerPos.x - v.pos.x;
        const dz = playerPos.z - v.pos.z;
        const dist = Math.hypot(dx, dz);
        const desiredHeading = Math.atan2(dx, dz);
        let diff = desiredHeading - v.heading;
        while (diff > Math.PI) diff -= Math.PI * 2;
        while (diff < -Math.PI) diff += Math.PI * 2;
        v.steer = THREE.MathUtils.clamp(diff * 1.4, -1, 1);
        v.heading += v.steer * 2.1 * dt;
        const chaseSpeed = dist > 12 ? 22 + wantedStars * 3 : 6;
        v.speed = THREE.MathUtils.damp(v.speed, chaseSpeed, 3, dt);
        v.pos.x += Math.sin(v.heading) * v.speed * dt;
        v.pos.z += Math.cos(v.heading) * v.speed * dt;
        const hit = grid.resolveCircle(v.pos, 1.75, v.pos.y, 1.6);
        if (hit) {
          v.heading += 1.1;
          v.speed *= 0.4;
        }
        v.group.position.copy(v.pos);
        v.group.rotation.y = v.heading;
        this.animateVehicleVisuals(v, dt, false, false);
        continue;
      }

      if (v.isTraffic) {
        v.speed = 11.5;
        if (v.trafficAxis === 'z') {
          v.pos.z += v.trafficDir * v.speed * dt;
          if (v.pos.z > HALF - 16) v.pos.z = -HALF + 16;
          if (v.pos.z < -HALF + 16) v.pos.z = HALF - 16;
        } else {
          v.pos.x += v.trafficDir * v.speed * dt;
          if (v.pos.x > HALF - 16) v.pos.x = -HALF + 16;
          if (v.pos.x < -HALF + 16) v.pos.x = HALF - 16;
        }
        v.group.position.copy(v.pos);
      } else {
        v.speed = THREE.MathUtils.damp(v.speed, 0, 4, dt);
      }

      this.animateVehicleVisuals(v, dt, false, false);
    }

    // Separate overlapping ground vehicles quickly
    for (let i = 0; i < this.vehicles.length; i++) {
      const a = this.vehicles[i];
      if (a.def.heli) continue;
      for (let j = i + 1; j < this.vehicles.length; j++) {
        const b = this.vehicles[j];
        if (b.def.heli) continue;
        const dx = b.pos.x - a.pos.x;
        const dz = b.pos.z - a.pos.z;
        const minDist = (a.def.bike ? 1.1 : 2.1) + (b.def.bike ? 1.1 : 2.1);
        const d2 = dx * dx + dz * dz;
        if (d2 > 0.0001 && d2 < minDist * minDist) {
          const d = Math.sqrt(d2);
          const push = (minDist - d) * 0.5;
          const nx = dx / d;
          const nz = dz / d;
          if (!a.isTraffic) {
            a.pos.x -= nx * push;
            a.pos.z -= nz * push;
            a.group.position.copy(a.pos);
          }
          if (!b.isTraffic) {
            b.pos.x += nx * push;
            b.pos.z += nz * push;
            b.group.position.copy(b.pos);
          }
        }
      }
    }
  }

  private animateVehicleVisuals(
    v: VehicleInstance,
    dt: number,
    driving: boolean,
    braking: boolean
  ): void {
    if (!v.ready) return;

    if (v.def.heli) {
      if (v.mainRotor) v.mainRotor.rotation.y += v.rotorSpeed * 28 * dt;
      if (v.tailRotor) v.tailRotor.rotation.x += v.rotorSpeed * 38 * dt;
      const blend = THREE.MathUtils.clamp((v.rotorSpeed - 0.2) / 0.5, 0, 1);
      for (const m of v.sharpBladeMats) m.opacity = 1 - blend;
      for (const m of v.blurBladeMats) m.opacity = blend * 0.65;
      return;
    }

    if (v.def.wheelRadius > 0) {
      v.wheelAngle = (v.wheelAngle + (v.speed / v.def.wheelRadius) * dt) % (Math.PI * 2);
      for (let i = 0; i < v.wheels.length; i++) {
        const w = v.wheels[i];
        w.rotation.x = v.wheelAngle;
        if (!v.def.bike && i < 2) {
          w.rotation.y = v.steer * 0.42;
        }
      }
    }

    if (v.steeringNode) v.steeringNode.rotation.y = v.steer * 0.45;
    if (v.leanNode) {
      const targetLean = -v.steer * Math.min(1, Math.abs(v.speed) / 14) * 0.34;
      v.leanNode.rotation.z = THREE.MathUtils.damp(v.leanNode.rotation.z, targetLean, 9, dt);
    }

    for (const p of v.panels) {
      const target = v.doorsOpen ? p.angle : p.closed;
      p.node.rotation[p.axis] = THREE.MathUtils.damp(p.node.rotation[p.axis], target, 9, dt);
    }

    v.flashTimer = (v.flashTimer + dt) % 0.5;
    for (const m of v.emissiveMats) {
      if (v.def.emergencyLights?.includes(m.name)) {
        const phase = v.def.emergencyLights.indexOf(m.name) === 0;
        m.emissiveIntensity = v.sirenOn && (v.flashTimer < 0.25) === phase ? 5.0 : 0.08;
      } else if (m.name === v.def.headlightMaterial) {
        m.emissiveIntensity = v.headlightsOn ? 2.6 : 0;
      } else if (m.name === v.def.tailMaterial) {
        m.emissiveIntensity = driving && braking ? 3.2 : v.headlightsOn ? 0.65 : 0;
      }
    }
  }
}
