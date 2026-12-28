import * as THREE from 'three';
import { AssetManager } from '../engine/AssetManager';
import { AudioEngine } from '../engine/AudioEngine';
import { EnvironmentRig, type WeatherMode } from '../engine/Environment';
import { InputManager } from '../engine/InputManager';
import {
  BEACH_X1,
  CHARACTER_GLBS,
  CHARACTER_PRESETS,
  CITY_LANDMARKS,
  CONTACTS,
  HALF,
  ROAD,
  roadCenter,
  type CharacterPreset,
  type ContactDef,
} from './worldData';
import { buildCityWorld, type CityWorld } from './CityBuilder';
import { CharacterSystem, type CharacterActor } from './CharacterSystem';
import { VehicleSystem, type VehicleInstance } from './VehicleSystem';

export type GameMode = 'title' | 'playing' | 'paused' | 'gameover';
export type QualityTier = 'auto' | 'high' | 'balanced' | 'performance';

export interface ActiveContract {
  contact: ContactDef;
  checkpoints: THREE.Vector3[];
  currentIndex: number;
  timeLeft: number;
  enemiesRemaining: number;
}

export interface HudSnapshot {
  mode: GameMode;
  health: number;
  maxHealth: number;
  stamina: number;
  cash: number;
  score: number;
  wantedStars: number;
  timeHours: number;
  weather: WeatherMode;
  district: string;
  speedKmh: number;
  inVehicle: boolean;
  isHeli: boolean;
  vehicleName: string;
  nitro: number;
  promptText: string;
  toastText: string;
  contract: {
    title: string;
    desc: string;
    progress: string;
    timeLeft: number;
    reward: number;
  } | null;
  minimap: {
    playerX: number;
    playerZ: number;
    playerYaw: number;
    targetX: number | null;
    targetZ: number | null;
  };
  fps: number;
  isTouch: boolean;
  muted: boolean;
}

interface HostileNpc {
  actor: CharacterActor;
  pos: THREE.Vector3;
  vel: THREE.Vector3;
  health: number;
  shootCooldown: number;
  isPolice: boolean;
  isContractTarget: boolean;
}

interface PedestrianNpc {
  actor: CharacterActor;
  pos: THREE.Vector3;
  yaw: number;
  speed: number;
  turnTimer: number;
}

interface TracerBolt {
  mesh: THREE.Mesh;
  vel: THREE.Vector3;
  life: number;
  fromPlayer: boolean;
}

const SAVE_KEY = 'opencity.harbor.local.v1';

interface LocalProgress {
  cash: number;
  score: number;
  completedContracts: string[];
}

function loadLocalProgress(): LocalProgress {
  try {
    const raw = localStorage.getItem(SAVE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<LocalProgress>;
      return {
        cash: Number.isFinite(parsed.cash) ? Math.max(0, parsed.cash!) : 2500,
        score: Number.isFinite(parsed.score) ? Math.max(0, parsed.score!) : 0,
        completedContracts: Array.isArray(parsed.completedContracts)
          ? parsed.completedContracts
          : [],
      };
    }
  } catch {
    // Ignore storage read failures
  }
  return { cash: 2500, score: 0, completedContracts: [] };
}

function saveLocalProgress(data: LocalProgress): void {
  try {
    localStorage.setItem(SAVE_KEY, JSON.stringify(data));
  } catch {
    // Ignore quota errors
  }
}

function detectSoftwareGl(): boolean {
  try {
    const canvas = document.createElement('canvas');
    const gl = canvas.getContext('webgl2') || canvas.getContext('webgl');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param) || '');
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

export class GameEngine {
  readonly isSoftwareGl: boolean;
  renderer: THREE.WebGLRenderer;
  scene: THREE.Scene;
  camera: THREE.PerspectiveCamera;
  assets: AssetManager;
  audio: AudioEngine;
  input: InputManager;
  env: EnvironmentRig;
  city: CityWorld;
  chars: CharacterSystem;
  vehicles: VehicleSystem;

  private mode: GameMode = 'title';
  private preset: CharacterPreset = CHARACTER_PRESETS[0];
  private quality: QualityTier = 'auto';
  private weather: WeatherMode = 'clear';
  private timeHours = 10.5;

  // Player state
  private playerActor: CharacterActor;
  private playerPos = new THREE.Vector3(144, 0.24, -18);
  private playerVel = new THREE.Vector3();
  private playerYaw = Math.PI;
  private camYaw = Math.PI;
  private camPitch = 0.22;
  private camDist = 6.2;
  private grounded = true;
  private health = 100;
  private stamina = 100;
  private activeVehicle: VehicleInstance | null = null;

  // Web swinging
  private webAnchor: THREE.Vector3 | null = null;
  private webLine: THREE.Line;
  private webLinePos = new Float32Array(6);

  // Camera shake & hitstop
  private hitstopTimer = 0;
  private shakeAmp = 0;
  private camActualPos = new THREE.Vector3(144, 8, -30);
  private camActualLook = new THREE.Vector3(144, 2, -18);

  // Progression (pure localStorage — zero database)
  private progress: LocalProgress;
  private wantedStars = 0;
  private wantedDecay = 0;
  private toastText = '';
  private toastTimer = 0;

  // World entities
  private contactActors: Array<{ def: ContactDef; actor: CharacterActor; ring: THREE.Mesh }> = [];
  private peds: PedestrianNpc[] = [];
  private hostiles: HostileNpc[] = [];
  private tracers: TracerBolt[] = [];
  private checkpointBeacon: THREE.Group;
  private activeContract: ActiveContract | null = null;
  private shootCooldown = 0;

  // Loop & callbacks
  private frameId = 0;
  private disposed = false;
  private lastTime = performance.now();
  private elapsed = 0;
  private fpsAccum = 0;
  private fpsFrames = 0;
  private currentFps = 60;
  private hudTimer = 0;
  private onHudUpdate: (snap: HudSnapshot) => void;
  private minimapCanvas: HTMLCanvasElement | null = null;

  // Reusable scratch math (zero GC in loop)
  private _v1 = new THREE.Vector3();
  private _v2 = new THREE.Vector3();
  private _v3 = new THREE.Vector3();

  constructor(
    private container: HTMLElement,
    onHudUpdate: (snap: HudSnapshot) => void
  ) {
    this.onHudUpdate = onHudUpdate;
    this.isSoftwareGl = detectSoftwareGl();
    this.progress = loadLocalProgress();

    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      powerPreference: 'high-performance',
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.08;
    this.renderer.shadowMap.enabled = !this.isSoftwareGl;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.applyQualityPixelRatio();
    this.renderer.setSize(container.clientWidth || window.innerWidth, container.clientHeight || window.innerHeight);

    container.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(
      62,
      (container.clientWidth || window.innerWidth) / (container.clientHeight || window.innerHeight),
      0.2,
      1800
    );

    this.assets = new AssetManager();
    this.audio = new AudioEngine();
    this.input = new InputManager(this.renderer.domElement);
    this.env = new EnvironmentRig(this.scene, this.renderer, this.isSoftwareGl);
    this.city = buildCityWorld(this.scene, this.env, this.assets, this.isSoftwareGl);
    this.chars = new CharacterSystem(this.assets);
    this.vehicles = new VehicleSystem(this.scene, this.assets);

    // Spawn player (Kai Dena)
    this.playerActor = this.chars.createActor(
      CHARACTER_GLBS.kai,
      this.preset.colors,
      true
    );
    this.playerActor.group.position.copy(this.playerPos);
    this.scene.add(this.playerActor.group);

    // Web line visual
    const webGeo = new THREE.BufferGeometry();
    webGeo.setAttribute('position', new THREE.BufferAttribute(this.webLinePos, 3));
    this.webLine = new THREE.Line(
      webGeo,
      new THREE.LineBasicMaterial({ color: 0xe2f1ff, transparent: true, opacity: 0.92 })
    );
    this.webLine.visible = false;
    this.webLine.frustumCulled = false;
    this.scene.add(this.webLine);

    // Checkpoint pillar beacon
    this.checkpointBeacon = new THREE.Group();
    const ring = new THREE.Mesh(
      new THREE.TorusGeometry(2.4, 0.16, 10, 28),
      new THREE.MeshBasicMaterial({ color: 0x38bdf8 })
    );
    ring.rotation.x = Math.PI / 2;
    ring.position.y = 0.35;
    const beam = new THREE.Mesh(
      new THREE.CylinderGeometry(1.4, 1.4, 48, 16, 1, true),
      new THREE.MeshBasicMaterial({
        color: 0x38bdf8,
        transparent: true,
        opacity: 0.22,
        side: THREE.DoubleSide,
        depthWrite: false,
      })
    );
    beam.position.y = 24;
    this.checkpointBeacon.add(ring, beam);
    this.checkpointBeacon.visible = false;
    this.scene.add(this.checkpointBeacon);

    this.vehicles.spawnInitialFleet();
    this.spawnContacts();
    this.spawnPedestrians();

    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }

    window.addEventListener('resize', this.onResize);
    this.startLoop();
  }

  private spawnContacts(): void {
    const ringGeo = new THREE.RingGeometry(0.95, 1.15, 24);
    ringGeo.rotateX(-Math.PI / 2);
    const ringMat = new THREE.MeshBasicMaterial({
      color: 0x22d3ee,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.85,
    });

    for (const c of CONTACTS) {
      const actor = this.chars.createActor(c.url, {
        shirt: '#334155',
        pants: '#1e293b',
        skin: '#c98e63',
      });
      const y = this.city.grid.groundHeight(this._v1.set(c.x, 1, c.z), 0.3, 1);
      actor.group.position.set(c.x, Math.max(0.24, y), c.z);
      this.scene.add(actor.group);

      const ring = new THREE.Mesh(ringGeo, ringMat);
      ring.position.set(c.x, Math.max(0.27, y + 0.03), c.z);
      this.scene.add(ring);

      this.contactActors.push({ def: c, actor, ring });
    }
  }

  private spawnPedestrians(): void {
    const shirts = ['#ef4444', '#3b82f6', '#10b981', '#f59e0b', '#8b5cf6', '#ec4899'];
    const pants = ['#1e293b', '#334155', '#1f2937'];
    const skins = ['#c98e63', '#8d5a3a', '#e6b88f'];
    for (let i = 0; i < 24; i++) {
      const isBeachPed = i >= 18;
      const rx = isBeachPed ? HALF + 14 + (i % 3) * 6 : roadCenter(3 + (i % 8)) + (i % 2 === 0 ? 10 : -10);
      const rz = isBeachPed ? -180 + (i - 18) * 65 : -240 + i * 24;
      const actor = this.chars.createActor(CHARACTER_GLBS.kai, {
        shirt: shirts[i % shirts.length],
        pants: pants[i % pants.length],
        skin: skins[i % skins.length],
      });
      actor.group.position.set(rx, 0.24, rz);
      this.scene.add(actor.group);
      this.peds.push({
        actor,
        pos: new THREE.Vector3(rx, 0.24, rz),
        yaw: (i * 1.1) % (Math.PI * 2),
        speed: 1.55,
        turnTimer: 3 + (i % 5),
      });
    }
  }

  setMinimapCanvas(canvas: HTMLCanvasElement | null): void {
    this.minimapCanvas = canvas;
  }

  setPreset(key: CharacterPreset['key']): void {
    const found = CHARACTER_PRESETS.find((p) => p.key === key);
    if (!found) return;
    this.preset = found;
    this.health = found.maxHealth;
    this.chars.applyColors(this.playerActor, found.colors);
  }

  setQuality(tier: QualityTier): void {
    this.quality = tier;
    this.applyQualityPixelRatio();
  }

  setWeather(w: WeatherMode): void {
    this.weather = w;
    if (w === 'sunset') this.timeHours = 18.2;
    else if (w === 'night') this.timeHours = 22.5;
    else if (w === 'clear') this.timeHours = 11.0;
  }

  toggleMute(): boolean {
    const next = !this.audio.isMuted();
    this.audio.setMuted(next);
    this.emitHud();
    return next;
  }

  startGame(): void {
    this.audio.unlock();
    this.mode = 'playing';
    this.health = this.preset.maxHealth;
    this.stamina = 100;
    this.wantedStars = 0;
    this.input.setGameplayActive(true);
    this.input.requestPointerLock();
    this.showToast('Welcome to OpenCity — Explore or visit a cyan Contact beacon');
    this.emitHud();
  }

  resumeGame(): void {
    this.audio.unlock();
    this.mode = 'playing';
    this.input.setGameplayActive(true);
    this.input.requestPointerLock();
    this.emitHud();
  }

  pauseGame(): void {
    if (this.mode !== 'playing') return;
    this.mode = 'paused';
    this.input.setGameplayActive(false);
    this.audio.updateContinuous(0.016, false, 0, false, false);
    this.emitHud();
  }

  respawnPlayer(): void {
    this.activeVehicle = null;
    this.playerPos.set(144, 0.24, -18);
    this.playerVel.set(0, 0, 0);
    this.health = this.preset.maxHealth;
    this.stamina = 100;
    this.wantedStars = 0;
    this.clearHostiles();
    this.activeContract = null;
    this.checkpointBeacon.visible = false;
    this.mode = 'playing';
    this.input.setGameplayActive(true);
    this.showToast('Dispatched at Flamingo Plaza');
    this.emitHud();
  }

  setWaypoint(x: number, z: number): void {
    this.checkpointBeacon.position.set(x, 0.25, z);
    this.checkpointBeacon.visible = true;
    this.showToast('Map waypoint placed');
  }

  teleportTo(x: number, z: number, label?: string): void {
    if (this.activeVehicle) {
      this.exitVehicle();
    }
    // Offset slightly south toward nearest road/plaza so we don't spawn inside a building core
    const target = new THREE.Vector3(x, 0.25, z + 32);
    if (x > HALF) {
      target.set(x, 0.35, z);
    }
    target.x = THREE.MathUtils.clamp(target.x, -HALF + 6, BEACH_X1 - 6);
    target.z = THREE.MathUtils.clamp(target.z, -HALF + 6, HALF - 6);
    this.city.grid.resolveCircle(target, 0.6, 0.25, 1.8);
    const groundY = Math.max(0.24, this.city.grid.groundHeight(target, 0.2, 2));
    this.playerPos.set(target.x, groundY, target.z);
    this.playerVel.set(0, 0, 0);
    this.camActualPos.set(target.x, groundY + 5, target.z + 10);
    this.camActualLook.copy(this.playerPos);
    this.playerActor.group.position.copy(this.playerPos);
    this.checkpointBeacon.position.set(x, 0.25, z);
    this.checkpointBeacon.visible = true;
    this.showToast(label ? `Arrived at ${label}` : 'Fast travel complete');
    this.emitHud();
  }

  private showToast(msg: string): void {
    this.toastText = msg;
    this.toastTimer = 3.5;
  }

  private applyQualityPixelRatio(): void {
    if (this.isSoftwareGl) {
      this.renderer.setPixelRatio(1);
      return;
    }
    const dpr = window.devicePixelRatio || 1;
    if (this.quality === 'performance') {
      this.renderer.setPixelRatio(1);
      this.renderer.shadowMap.enabled = false;
    } else if (this.quality === 'balanced') {
      this.renderer.setPixelRatio(Math.min(dpr, 1.35));
      this.renderer.shadowMap.enabled = true;
    } else {
      this.renderer.setPixelRatio(Math.min(dpr, 2));
      this.renderer.shadowMap.enabled = true;
    }
  }

  private onResize = (): void => {
    const w = this.container.clientWidth || window.innerWidth;
    const h = this.container.clientHeight || window.innerHeight;
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
  };

  private startLoop(): void {
    const afterDraw = (cb: () => void) => {
      const gl = this.renderer.getContext() as WebGL2RenderingContext;
      const sync = typeof gl.fenceSync === 'function'
        ? gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0)
        : null;
      if (!sync) {
        this.frameId = window.setTimeout(cb, 80);
        return;
      }
      gl.flush?.();
      const poll = () => {
        if (this.disposed) {
          gl.deleteSync(sync);
          return;
        }
        const state = gl.getSyncParameter(sync, gl.SYNC_STATUS);
        if (state === gl.UNSIGNALED) {
          this.frameId = window.setTimeout(poll, 5);
        } else {
          gl.deleteSync(sync);
          this.frameId = window.setTimeout(cb, 80);
        }
      };
      this.frameId = window.setTimeout(poll, 5);
    };

    const tick = () => {
      if (this.disposed) return;
      const now = performance.now();
      const rawDt = (now - this.lastTime) / 1000;
      this.lastTime = now;
      const dt = Math.min(Math.max(rawDt, 0.001), 0.05);

      this.fpsAccum += rawDt;
      this.fpsFrames++;
      if (this.fpsAccum >= 0.5) {
        this.currentFps = Math.round(this.fpsFrames / this.fpsAccum);
        this.fpsAccum = 0;
        this.fpsFrames = 0;
      }

      this.step(dt);
      this.renderer.render(this.scene, this.camera);

      if (this.isSoftwareGl) {
        afterDraw(tick);
      } else {
        this.frameId = requestAnimationFrame(tick);
      }
    };

    if (this.isSoftwareGl) {
      afterDraw(tick);
    } else {
      this.frameId = requestAnimationFrame(tick);
    }
  }

  private step(dt: number): void {
    this.elapsed += dt;

    if (this.mode === 'title') {
      // Live orbiting showcase camera around Flamingo District & The Spire
      const orbitAngle = this.elapsed * 0.14;
      const centerX = 148;
      const centerZ = -12;
      const radius = 78;
      this.camera.position.set(
        centerX + Math.cos(orbitAngle) * radius,
        32 + Math.sin(orbitAngle * 0.7) * 6,
        centerZ + Math.sin(orbitAngle) * radius
      );
      this.camera.lookAt(centerX - 10, 10, centerZ);
      this.chars.updateActor(this.playerActor, dt, { speed: 0, grounded: true });
      this.city.update(this.elapsed, dt, this.playerPos);
      this.env.applyTimeAndWeather(
        this.scene,
        this.timeHours,
        this.weather,
        this.playerPos,
        this.camera,
        dt
      );
      return;
    }

    if (this.mode === 'paused' || this.mode === 'gameover') {
      if (this.input.consumeJustPressed('Escape') || this.input.consumeJustPressed('KeyP')) {
        if (this.mode === 'paused') this.resumeGame();
      }
      this.input.endFrame();
      return;
    }

    if (this.input.consumeJustPressed('Escape') || this.input.consumeJustPressed('KeyP')) {
      this.pauseGame();
      this.input.endFrame();
      return;
    }

    if (this.hitstopTimer > 0) {
      this.hitstopTimer -= dt;
      this.input.endFrame();
      return;
    }

    // Advance clock subtly (1 real min = 1 game hour)
    this.timeHours = (this.timeHours + dt / 60) % 24;
    if (this.toastTimer > 0) this.toastTimer = Math.max(0, this.toastTimer - dt);

    // Camera look
    this.camYaw -= this.input.lookDeltaX * 0.0028;
    this.camPitch = THREE.MathUtils.clamp(
      this.camPitch + this.input.lookDeltaY * 0.0024,
      -0.45,
      1.15
    );
    if (this.input.wheelDelta !== 0) {
      this.camDist = THREE.MathUtils.clamp(this.camDist + this.input.wheelDelta * 0.7, 3.2, 13);
    }
    if (this.input.consumeJustPressed('KeyC')) {
      this.camDist = this.camDist > 8 ? 5.2 : this.camDist + 3.0;
    }

    // Vehicle enter/exit or Contact interaction
    const interactPressed =
      this.input.consumeJustPressed('KeyE') || this.input.touch.action;
    this.input.touch.action = false;

    const nearestContact = this.findNearestContact();
    const nearestVehicle = this.findNearestVehicle();

    if (interactPressed) {
      if (this.activeVehicle) {
        this.exitVehicle();
      } else if (nearestContact && nearestContact.dist < 4.5) {
        this.startContract(nearestContact.def);
      } else if (nearestVehicle && nearestVehicle.dist < 5.0) {
        this.enterVehicle(nearestVehicle.v);
      }
    }

    // Vehicle controls
    const axes = this.input.getMoveAxes();
    const jumpHeld = this.input.held.has('Space') || this.input.touch.jump;
    const jumpPressed = this.input.consumeJustPressed('Space');
    const sprintHeld =
      this.input.held.has('ShiftLeft') ||
      this.input.held.has('ShiftRight') ||
      this.input.touch.sprint;

    if (this.activeVehicle) {
      if (this.input.consumeJustPressed('BracketLeft')) {
        this.activeVehicle.doorsOpen = !this.activeVehicle.doorsOpen;
      }
      if (this.input.consumeJustPressed('KeyL')) {
        this.activeVehicle.headlightsOn = !this.activeVehicle.headlightsOn;
      }
      const res = this.vehicles.updatePlayerVehicle(
        this.activeVehicle,
        dt,
        axes,
        jumpHeld,
        sprintHeld,
        sprintHeld,
        this.city.grid
      );
      if (res.crashed > 0.25) {
        this.audio.playImpact(res.crashed);
        this.shakeAmp = Math.max(this.shakeAmp, res.crashed * 0.35);
      }

      // Follow vehicle transform for player
      this.playerPos.copy(this.activeVehicle.pos);
      this.playerActor.group.position.copy(this.activeVehicle.pos);
      this.playerActor.group.rotation.y = this.activeVehicle.heading;
      this.playerActor.group.visible = !this.activeVehicle.def.heli;
      if (!this.activeVehicle.def.heli) {
        this.chars.updateActor(this.playerActor, dt, {
          speed: 0,
          grounded: true,
          inVehicle: true,
          isBike: this.activeVehicle.def.bike,
          steer: this.activeVehicle.steer,
        });
      }
      this.webLine.visible = false;
      this.webAnchor = null;
    } else {
      this.playerActor.group.visible = true;
      this.updatePlayerOnFoot(dt, axes, jumpPressed, sprintHeld);
    }

    // Update ambient vehicles, police, pedestrians, contacts, tracers, contracts
    this.vehicles.updateAmbientAndPursuit(
      dt,
      this.activeVehicle,
      this.playerPos,
      this.wantedStars,
      this.city.grid
    );
    this.updateContacts(dt);
    this.updatePedestrians(dt);
    this.updateHostiles(dt);
    this.updateTracers(dt);
    this.updateContract(dt);
    this.city.update(this.elapsed, dt, this.playerPos);

    // Wanted decay when no cops nearby
    if (this.wantedStars > 0) {
      this.wantedDecay += dt;
      if (this.wantedDecay > 22) {
        this.wantedStars = Math.max(0, this.wantedStars - 1);
        this.wantedDecay = 0;
      }
    }

    // Audio continuous update
    const spdRatio = this.activeVehicle
      ? Math.min(1, Math.abs(this.activeVehicle.speed) / this.activeVehicle.def.maxSpeed)
      : 0;
    this.audio.updateContinuous(
      dt,
      Boolean(this.activeVehicle),
      spdRatio,
      Boolean(this.activeVehicle?.def.heli),
      this.wantedStars > 0 || Boolean(this.activeVehicle?.sirenOn)
    );

    // Smooth third-person camera with dynamic FOV
    this.updateCamera(dt);

    // Environment & shadows
    this.env.applyTimeAndWeather(
      this.scene,
      this.timeHours,
      this.weather,
      this.playerPos,
      this.camera,
      dt
    );

    // HUD & Minimap at ~20Hz
    this.hudTimer += dt;
    if (this.hudTimer >= 0.05) {
      this.hudTimer = 0;
      this.drawMinimap();
      this.emitHud();
    }

    this.input.endFrame();
  }

  private updatePlayerOnFoot(
    dt: number,
    axes: { x: number; y: number },
    jumpPressed: boolean,
    sprintHeld: boolean
  ): void {
    const webHeld =
      this.input.pointerDownRight ||
      this.input.held.has('KeyQ') ||
      this.input.touch.web;
    const webJust =
      this.input.justClickedRight || this.input.consumeJustPressed('KeyQ');

    if (webJust && !this.webAnchor) {
      this.camera.getWorldDirection(this._v1);
      this._v1.y = Math.max(0.25, this._v1.y + 0.35);
      this._v1.normalize();
      const anchor = this.city.grid.findGrappleAnchor(this.playerPos, this._v1, 88);
      if (anchor) {
        this.webAnchor = anchor;
        this.audio.playWebZip();
        this.playerVel.y = Math.max(this.playerVel.y, 11 * this.preset.webReelMul);
      }
    }
    if (!webHeld) {
      this.webAnchor = null;
    }

    // Horizontal movement relative to camera yaw
    const sin = Math.sin(this.camYaw);
    const cos = Math.cos(this.camYaw);
    const moveX = axes.x * cos - axes.y * sin;
    const moveZ = -axes.x * sin - axes.y * cos;
    const moveLen = Math.hypot(moveX, moveZ);

    const isSprinting = sprintHeld && this.stamina > 2 && moveLen > 0.1;
    if (isSprinting) {
      this.stamina = Math.max(0, this.stamina - 22 * dt);
    } else {
      this.stamina = Math.min(100, this.stamina + 18 * dt);
    }

    const baseSpeed = (isSprinting ? 13.5 : 7.6) * this.preset.speedMul;

    if (this.webAnchor) {
      // Pendulum + reel boost toward anchor
      this._v1.copy(this.webAnchor).sub(this.playerPos);
      const dist = this._v1.length();
      if (dist > 3) {
        this._v1.divideScalar(dist);
        this.playerVel.addScaledVector(this._v1, 34 * this.preset.webReelMul * dt);
      }
      if (moveLen > 0.1) {
        this.playerVel.x += (moveX / moveLen) * 18 * dt;
        this.playerVel.z += (moveZ / moveLen) * 18 * dt;
      }
      this.playerVel.y -= 16 * dt;

      // Update web line geometry
      this.webLinePos[0] = this.playerPos.x;
      this.webLinePos[1] = this.playerPos.y + 1.45;
      this.webLinePos[2] = this.playerPos.z;
      this.webLinePos[3] = this.webAnchor.x;
      this.webLinePos[4] = this.webAnchor.y;
      this.webLinePos[5] = this.webAnchor.z;
      this.webLine.geometry.attributes.position.needsUpdate = true;
      this.webLine.visible = true;
    } else {
      this.webLine.visible = false;
      const targetVx = moveLen > 0.05 ? (moveX / moveLen) * baseSpeed : 0;
      const targetVz = moveLen > 0.05 ? (moveZ / moveLen) * baseSpeed : 0;
      const accel = this.grounded ? 14 : 5;
      this.playerVel.x = THREE.MathUtils.damp(this.playerVel.x, targetVx, accel, dt);
      this.playerVel.z = THREE.MathUtils.damp(this.playerVel.z, targetVz, accel, dt);

      if (jumpPressed && this.grounded) {
        this.playerVel.y = 12.2 * this.preset.jumpMul;
        this.grounded = false;
        this.audio.playJump();
      }
      this.playerVel.y -= 26 * dt;
    }

    const prevY = this.playerPos.y;
    this.playerPos.addScaledVector(this.playerVel, dt);
    const maxEastX = Math.abs(this.playerPos.z) < 7.5 ? HALF + 128 : BEACH_X1 - 3;
    this.playerPos.x = THREE.MathUtils.clamp(this.playerPos.x, -HALF + 2, maxEastX);
    this.playerPos.z = THREE.MathUtils.clamp(this.playerPos.z, -HALF + 2, HALF - 2);

    this.city.grid.resolveCircle(this.playerPos, 0.45, this.playerPos.y, 1.75);
    const groundY = Math.max(0.24, this.city.grid.groundHeight(this.playerPos, 0.15, prevY));

    if (this.playerPos.y <= groundY) {
      this.playerPos.y = groundY;
      this.playerVel.y = 0;
      this.grounded = true;
    } else {
      this.grounded = false;
    }

    const horizSpeed = Math.hypot(this.playerVel.x, this.playerVel.z);
    if (horizSpeed > 0.4) {
      const targetYaw = Math.atan2(this.playerVel.x, this.playerVel.z);
      let diff = targetYaw - this.playerYaw;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      this.playerYaw += diff * Math.min(1, 12 * dt);
    }

    // Shooting (Left click or F or touch fire)
    this.shootCooldown = Math.max(0, this.shootCooldown - dt);
    const fireHeld =
      this.input.pointerDownLeft || this.input.held.has('KeyF') || this.input.touch.fire;
    const aiming = fireHeld && !this.webAnchor;
    if (aiming) {
      this.playerYaw = this.camYaw + Math.PI;
      if (this.shootCooldown <= 0) {
        this.shootCooldown = 0.18;
        this.firePlayerWeapon();
      }
    }

    this.playerActor.group.position.copy(this.playerPos);
    this.playerActor.group.rotation.y = this.playerYaw;
    this.chars.updateActor(this.playerActor, dt, {
      speed: horizSpeed,
      grounded: this.grounded,
      verticalSpeed: this.playerVel.y,
      aiming,
      pitch: -this.camPitch,
    });
  }

  private firePlayerWeapon(): void {
    this.audio.playShot();
    this.shakeAmp = Math.max(this.shakeAmp, 0.08);
    this.camera.getWorldDirection(this._v1);
    const origin = this._v2
      .copy(this.playerPos)
      .add(this._v3.set(0, 1.45, 0))
      .addScaledVector(this._v1, 0.8);

    const mesh = new THREE.Mesh(
      new THREE.BoxGeometry(0.08, 0.08, 0.65),
      new THREE.MeshBasicMaterial({ color: 0xfef08a })
    );
    mesh.position.copy(origin);
    mesh.lookAt(origin.clone().add(this._v1));
    this.scene.add(mesh);

    this.tracers.push({
      mesh,
      vel: this._v1.clone().multiplyScalar(85),
      life: 0.75,
      fromPlayer: true,
    });
  }

  private enterVehicle(v: VehicleInstance): void {
    this.activeVehicle = v;
    v.isTraffic = false;
    this.audio.unlock();
    this.showToast(`Driving ${v.def.name}`);
    if (v.def.police && this.wantedStars === 0) {
      this.addCrime(1);
    }
  }

  private exitVehicle(): void {
    if (!this.activeVehicle) return;
    const v = this.activeVehicle;
    this.activeVehicle = null;
    this.playerPos.set(
      v.pos.x + Math.cos(v.heading) * 2.4,
      Math.max(0.24, v.pos.y + 0.2),
      v.pos.z - Math.sin(v.heading) * 2.4
    );
    this.playerVel.set(0, 0, 0);
    this.playerActor.group.visible = true;
    this.playerActor.group.position.copy(this.playerPos);
  }

  private addCrime(stars: number): void {
    this.wantedStars = Math.min(5, Math.max(this.wantedStars, stars));
    this.wantedDecay = 0;
    // Ensure pursuit police spawn nearby
    const activeCops = this.vehicles.vehicles.filter((v) => v.isPolicePursuit && !v.def.heli);
    if (activeCops.length < this.wantedStars) {
      const angle = Math.random() * Math.PI * 2;
      const sx = THREE.MathUtils.clamp(this.playerPos.x + Math.cos(angle) * 58, -HALF + 10, HALF - 10);
      const sz = THREE.MathUtils.clamp(this.playerPos.z + Math.sin(angle) * 58, -HALF + 10, HALF - 10);
      this.vehicles.spawnVehicle('police', sx, 0.24, sz, angle + Math.PI, {
        isPolicePursuit: true,
      });
    }
    if (this.wantedStars >= 3) {
      const heli = this.vehicles.vehicles.find((v) => v.def.heli);
      if (heli && heli !== this.activeVehicle) heli.isPolicePursuit = true;
    }
  }

  private findNearestContact(): { def: ContactDef; dist: number } | null {
    let best: { def: ContactDef; dist: number } | null = null;
    for (let i = 0; i < this.contactActors.length; i++) {
      const c = this.contactActors[i];
      const d = Math.hypot(c.def.x - this.playerPos.x, c.def.z - this.playerPos.z);
      if (!best || d < best.dist) best = { def: c.def, dist: d };
    }
    return best;
  }

  private findNearestVehicle(): { v: VehicleInstance; dist: number } | null {
    let best: { v: VehicleInstance; dist: number } | null = null;
    for (let i = 0; i < this.vehicles.vehicles.length; i++) {
      const v = this.vehicles.vehicles[i];
      const d = v.pos.distanceTo(this.playerPos);
      if (!best || d < best.dist) best = { v, dist: d };
    }
    return best;
  }

  private startContract(def: ContactDef): void {
    this.clearHostiles();
    const checkpoints: THREE.Vector3[] = [];
    if (def.contractKind === 'race' || def.contractKind === 'delivery') {
      const count = def.contractKind === 'race' ? 5 : 3;
      for (let i = 0; i < count; i++) {
        const rx = roadCenter(3 + ((i * 2) % 6));
        const rz = roadCenter(2 + ((i * 3) % 7));
        checkpoints.push(new THREE.Vector3(rx, 0.3, rz));
      }
    } else if (def.contractKind === 'beacon') {
      checkpoints.push(
        new THREE.Vector3(130, 14.3, 47),
        new THREE.Vector3(114, 21.8, -43),
        new THREE.Vector3(this.city.spirePos.x, 150.5, this.city.spirePos.z)
      );
    } else {
      // Bounty: spawn hostile syndicate guards near target plaza
      const base = new THREE.Vector3(def.x + 28, 0.24, def.z + 18);
      checkpoints.push(base);
      const count = 4;
      for (let i = 0; i < count; i++) {
        const hx = base.x + Math.cos(i * 1.5) * 8;
        const hz = base.z + Math.sin(i * 1.5) * 8;
        const actor = this.chars.createActor(CHARACTER_GLBS.officer, {
          shirt: '#7f1d1d',
          pants: '#111827',
          skin: '#c98e63',
        }, true);
        actor.group.position.set(hx, 0.24, hz);
        this.scene.add(actor.group);
        this.hostiles.push({
          actor,
          pos: new THREE.Vector3(hx, 0.24, hz),
          vel: new THREE.Vector3(),
          health: 45,
          shootCooldown: 1 + i * 0.4,
          isPolice: false,
          isContractTarget: true,
        });
      }
    }

    this.activeContract = {
      contact: def,
      checkpoints,
      currentIndex: 0,
      timeLeft: def.contractKind === 'beacon' ? 140 : 95,
      enemiesRemaining: def.contractKind === 'bounty' ? this.hostiles.length : 0,
    };

    const first = checkpoints[0];
    this.checkpointBeacon.position.copy(first);
    this.checkpointBeacon.visible = true;
    this.audio.playPickup();
    this.showToast(`Contract started: ${def.contractTitle}`);
  }

  private updateContract(dt: number): void {
    if (!this.activeContract) return;
    this.activeContract.timeLeft -= dt;
    if (this.activeContract.timeLeft <= 0) {
      this.showToast('Contract expired');
      this.activeContract = null;
      this.checkpointBeacon.visible = false;
      this.clearHostiles();
      return;
    }

    this.checkpointBeacon.rotation.y += dt * 1.8;

    if (this.activeContract.contact.contractKind === 'bounty') {
      const alive = this.hostiles.filter((h) => h.isContractTarget).length;
      this.activeContract.enemiesRemaining = alive;
      if (alive === 0) {
        this.completeContract();
      }
      return;
    }

    const target = this.activeContract.checkpoints[this.activeContract.currentIndex];
    const dist = Math.hypot(target.x - this.playerPos.x, target.z - this.playerPos.z);
    const dy = Math.abs(target.y - this.playerPos.y);
    if (dist < 6.5 && dy < 5.5) {
      this.audio.playPickup();
      this.activeContract.currentIndex++;
      if (this.activeContract.currentIndex >= this.activeContract.checkpoints.length) {
        this.completeContract();
      } else {
        const next = this.activeContract.checkpoints[this.activeContract.currentIndex];
        this.checkpointBeacon.position.copy(next);
      }
    }
  }

  private completeContract(): void {
    if (!this.activeContract) return;
    const reward = this.activeContract.contact.reward;
    this.progress.cash += reward;
    this.progress.score += Math.round(reward + this.activeContract.timeLeft * 15);
    if (!this.progress.completedContracts.includes(this.activeContract.contact.key)) {
      this.progress.completedContracts.push(this.activeContract.contact.key);
    }
    saveLocalProgress(this.progress);
    this.audio.playMissionComplete();
    this.showToast(`Contract complete! +$${reward.toLocaleString()}`);
    this.activeContract = null;
    this.checkpointBeacon.visible = false;
  }

  private clearHostiles(): void {
    for (const h of this.hostiles) {
      this.scene.remove(h.actor.group);
    }
    this.hostiles.length = 0;
  }

  private updateContacts(dt: number): void {
    for (let i = 0; i < this.contactActors.length; i++) {
      const c = this.contactActors[i];
      const d = Math.hypot(c.def.x - this.playerPos.x, c.def.z - this.playerPos.z);
      if (d < 45) {
        c.actor.group.rotation.y = Math.atan2(
          this.playerPos.x - c.def.x,
          this.playerPos.z - c.def.z
        );
        this.chars.updateActor(c.actor, dt, {
          speed: 0,
          grounded: true,
          talking: d < 5,
        });
      }
      c.ring.scale.setScalar(1 + Math.sin(this.elapsed * 3 + i) * 0.08);
    }
  }

  private updatePedestrians(dt: number): void {
    for (let i = 0; i < this.peds.length; i++) {
      const p = this.peds[i];
      p.turnTimer -= dt;
      if (p.turnTimer <= 0) {
        p.yaw += (Math.random() - 0.5) * 1.8;
        p.turnTimer = 2.5 + Math.random() * 4;
      }
      p.pos.x += Math.sin(p.yaw) * p.speed * dt;
      p.pos.z += Math.cos(p.yaw) * p.speed * dt;
      if (Math.abs(p.pos.x) > HALF - 10 || Math.abs(p.pos.z) > HALF - 10) {
        p.yaw += Math.PI;
      }
      const hit = this.city.grid.resolveCircle(p.pos, 0.4, p.pos.y, 1.7);
      if (hit) p.yaw += 1.5;

      p.actor.group.position.copy(p.pos);
      p.actor.group.rotation.y = p.yaw;
      if (p.pos.distanceToSquared(this.playerPos) < 4200) {
        this.chars.updateActor(p.actor, dt, { speed: p.speed, grounded: true });
      }
    }
  }

  private updateHostiles(dt: number): void {
    for (let i = this.hostiles.length - 1; i >= 0; i--) {
      const h = this.hostiles[i];
      const dx = this.playerPos.x - h.pos.x;
      const dz = this.playerPos.z - h.pos.z;
      const dist = Math.hypot(dx, dz);
      const yaw = Math.atan2(dx, dz);
      h.actor.group.rotation.y = yaw;

      let speed = 0;
      if (dist > 14 && dist < 85) {
        speed = 4.2;
        h.pos.x += (dx / dist) * speed * dt;
        h.pos.z += (dz / dist) * speed * dt;
        this.city.grid.resolveCircle(h.pos, 0.45, h.pos.y, 1.7);
      }
      h.actor.group.position.copy(h.pos);
      this.chars.updateActor(h.actor, dt, {
        speed,
        grounded: true,
        aiming: dist < 42,
      });

      h.shootCooldown -= dt;
      if (dist < 42 && h.shootCooldown <= 0) {
        h.shootCooldown = 1.4 + Math.random() * 0.8;
        const origin = h.pos.clone().add(new THREE.Vector3(0, 1.4, 0));
        const dir = this.playerPos
          .clone()
          .add(new THREE.Vector3(0, 1.2, 0))
          .sub(origin)
          .normalize();
        const mesh = new THREE.Mesh(
          new THREE.BoxGeometry(0.08, 0.08, 0.6),
          new THREE.MeshBasicMaterial({ color: 0xf87171 })
        );
        mesh.position.copy(origin);
        mesh.lookAt(origin.clone().add(dir));
        this.scene.add(mesh);
        this.tracers.push({ mesh, vel: dir.multiplyScalar(54), life: 1.0, fromPlayer: false });
      }
    }
  }

  private updateTracers(dt: number): void {
    for (let i = this.tracers.length - 1; i >= 0; i--) {
      const t = this.tracers[i];
      t.life -= dt;
      t.mesh.position.addScaledVector(t.vel, dt);

      let remove = t.life <= 0 || this.city.grid.pointBlocked(t.mesh.position, 0.1);
      if (!remove && t.fromPlayer) {
        for (let j = this.hostiles.length - 1; j >= 0; j--) {
          const h = this.hostiles[j];
          if (t.mesh.position.distanceToSquared(h.pos.clone().setY(h.pos.y + 1.1)) < 1.2) {
            h.health -= 24 * this.preset.damageMul;
            this.audio.playImpact(0.7);
            this.hitstopTimer = 0.032;
            remove = true;
            if (h.health <= 0) {
              this.scene.remove(h.actor.group);
              this.hostiles.splice(j, 1);
              this.progress.cash += 150;
              this.progress.score += 200;
              saveLocalProgress(this.progress);
            }
            break;
          }
        }
        if (!remove) {
          for (let p = this.peds.length - 1; p >= 0; p--) {
            const ped = this.peds[p];
            if (t.mesh.position.distanceToSquared(ped.pos.clone().setY(ped.pos.y + 1.1)) < 0.9) {
              this.addCrime(this.wantedStars + 1);
              remove = true;
              break;
            }
          }
        }
      } else if (!remove && !t.fromPlayer) {
        if (
          t.mesh.position.distanceToSquared(
            this.playerPos.clone().setY(this.playerPos.y + 1.1)
          ) < (this.activeVehicle ? 2.5 : 0.85)
        ) {
          this.health = Math.max(0, this.health - (this.activeVehicle ? 3 : 8));
          this.shakeAmp = Math.max(this.shakeAmp, 0.25);
          remove = true;
          if (this.health <= 0) {
            this.mode = 'gameover';
            this.input.setGameplayActive(false);
            this.emitHud();
          }
        }
      }

      if (remove) {
        this.scene.remove(t.mesh);
        t.mesh.geometry.dispose();
        (t.mesh.material as THREE.Material).dispose();
        this.tracers.splice(i, 1);
      }
    }
  }

  private updateCamera(dt: number): void {
    const focus = this._v1.copy(this.playerPos);
    focus.y += this.activeVehicle ? (this.activeVehicle.def.heli ? 2.4 : 1.7) : 1.55;

    const dist = this.activeVehicle
      ? this.activeVehicle.def.heli
        ? 14
        : this.camDist + 2.4
      : this.camDist;

    const horiz = Math.cos(this.camPitch) * dist;
    const desiredPos = this._v2.set(
      focus.x + Math.sin(this.camYaw) * horiz,
      focus.y + Math.sin(this.camPitch) * dist,
      focus.z + Math.cos(this.camYaw) * horiz
    );

    if (desiredPos.y < 1.1) desiredPos.y = 1.1;

    const dampK = this.activeVehicle ? 10 : 14;
    const alpha = 1 - Math.exp(-dampK * dt);
    this.camActualPos.lerp(desiredPos, alpha);
    this.camActualLook.lerp(focus, alpha);

    // Dynamic FOV widening at high speed
    const speed = this.activeVehicle
      ? Math.abs(this.activeVehicle.speed)
      : Math.hypot(this.playerVel.x, this.playerVel.z);
    const targetFov = THREE.MathUtils.clamp(60 + speed * 0.35, 60, 78);
    if (Math.abs(this.camera.fov - targetFov) > 0.05) {
      this.camera.fov = THREE.MathUtils.damp(this.camera.fov, targetFov, 7, dt);
      this.camera.updateProjectionMatrix();
    }

    this.camera.position.copy(this.camActualPos);
    if (this.shakeAmp > 0.005) {
      this.camera.position.x += (Math.random() - 0.5) * this.shakeAmp;
      this.camera.position.y += (Math.random() - 0.5) * this.shakeAmp;
      this.shakeAmp = THREE.MathUtils.damp(this.shakeAmp, 0, 12, dt);
    }
    this.camera.lookAt(this.camActualLook);
  }

  private getDistrictName(): string {
    if (this.playerPos.x > HALF - 4) return 'Sea Side Beach & Pier';
    let bestName = '';
    let bestDist = 56;
    for (let i = 0; i < CITY_LANDMARKS.length; i++) {
      const lm = CITY_LANDMARKS[i];
      const d = Math.hypot(this.playerPos.x - lm.x, this.playerPos.z - lm.z);
      if (d < bestDist) {
        bestDist = d;
        bestName = lm.name;
      }
    }
    if (bestName) return bestName;
    if (this.playerPos.x > 80 && this.playerPos.x < 240 && Math.abs(this.playerPos.z) < 95) {
      return 'Flamingo · Harbour District';
    }
    if (this.playerPos.x > 290 && this.playerPos.z < -220) {
      return 'Oceanview Luxury Estates';
    }
    if (this.playerPos.x < -220) {
      return 'Westside Residential';
    }
    if (Math.abs(this.playerPos.x) < 160 && Math.abs(this.playerPos.z) < 160) {
      return 'Downtown Metropolis';
    }
    return 'OpenCity Grid';
  }

  private drawMinimap(): void {
    const c = this.minimapCanvas;
    if (!c) return;
    const g = c.getContext('2d');
    if (!g) return;
    const w = c.width;
    const h = c.height;
    const scale = 0.62; // px per metre

    g.fillStyle = '#09111d';
    g.fillRect(0, 0, w, h);

    g.save();
    g.translate(w / 2, h / 2);
    g.rotate(this.camYaw);
    g.translate(-this.playerPos.x * scale, -this.playerPos.z * scale);

    // Sea Side Beach + Ocean + Pier
    g.fillStyle = '#8b734b';
    g.fillRect(HALF * scale, -HALF * scale, (BEACH_X1 - HALF) * scale, HALF * 2 * scale);
    g.fillStyle = '#0c3b56';
    g.fillRect(BEACH_X1 * scale, -HALF * scale, 360 * scale, HALF * 2 * scale);
    g.fillStyle = '#9a6b3e';
    g.fillRect(HALF * scale, -8 * scale, 132 * scale, 16 * scale);

    // Road grid
    g.strokeStyle = '#1f2d42';
    g.lineWidth = ROAD * scale;
    for (const rx of this.city.roadXs) {
      g.beginPath();
      g.moveTo(rx * scale, -HALF * scale);
      g.lineTo(rx * scale, HALF * scale);
      g.stroke();
    }
    for (const rz of this.city.roadZs) {
      g.beginPath();
      g.moveTo(-HALF * scale, rz * scale);
      g.lineTo(HALF * scale, rz * scale);
      g.stroke();
    }

    // Buildings
    for (const b of this.city.buildings) {
      g.fillStyle = b.zoneColor ?? (b.authored ? '#2c4c6b' : '#182436');
      g.fillRect(
        (b.x - b.w / 2) * scale,
        (b.z - b.d / 2) * scale,
        b.w * scale,
        b.d * scale
      );
    }

    // Contacts
    g.fillStyle = '#22d3ee';
    for (const contact of CONTACTS) {
      g.beginPath();
      g.arc(contact.x * scale, contact.z * scale, 3.2, 0, Math.PI * 2);
      g.fill();
    }

    // Active contract target
    if (this.checkpointBeacon.visible) {
      g.fillStyle = '#f59e0b';
      g.beginPath();
      g.arc(
        this.checkpointBeacon.position.x * scale,
        this.checkpointBeacon.position.z * scale,
        5.5,
        0,
        Math.PI * 2
      );
      g.fill();
    }

    g.restore();

    // Center player chevron
    g.fillStyle = '#f8fafc';
    g.beginPath();
    g.moveTo(w / 2, h / 2 - 6);
    g.lineTo(w / 2 - 4.5, h / 2 + 5);
    g.lineTo(w / 2 + 4.5, h / 2 + 5);
    g.closePath();
    g.fill();
  }

  private emitHud(): void {
    const nearestContact = !this.activeVehicle ? this.findNearestContact() : null;
    const nearestVehicle = !this.activeVehicle ? this.findNearestVehicle() : null;
    let promptText = '';
    if (this.activeVehicle) {
      promptText = `[E] Exit ${this.activeVehicle.def.name}`;
    } else if (nearestContact && nearestContact.dist < 4.5) {
      promptText = `[E] ${nearestContact.def.name} · ${nearestContact.def.contractTitle}`;
    } else if (nearestVehicle && nearestVehicle.dist < 5.0) {
      promptText = `[E] Enter ${nearestVehicle.v.def.name}`;
    }

    const contractSnap = this.activeContract
      ? {
          title: this.activeContract.contact.contractTitle,
          desc: this.activeContract.contact.contractDesc,
          progress:
            this.activeContract.contact.contractKind === 'bounty'
              ? `${this.activeContract.enemiesRemaining} Hostiles Remaining`
              : `Checkpoint ${this.activeContract.currentIndex + 1} / ${this.activeContract.checkpoints.length}`,
          timeLeft: Math.max(0, Math.ceil(this.activeContract.timeLeft)),
          reward: this.activeContract.contact.reward,
        }
      : null;

    const speedMps = this.activeVehicle
      ? Math.abs(this.activeVehicle.speed)
      : Math.hypot(this.playerVel.x, this.playerVel.z);

    this.onHudUpdate({
      mode: this.mode,
      health: Math.round(this.health),
      maxHealth: this.preset.maxHealth,
      stamina: Math.round(this.stamina),
      cash: this.progress.cash,
      score: this.progress.score,
      wantedStars: this.wantedStars,
      timeHours: this.timeHours,
      weather: this.weather,
      district: this.getDistrictName(),
      speedKmh: Math.round(speedMps * 3.6),
      inVehicle: Boolean(this.activeVehicle),
      isHeli: Boolean(this.activeVehicle?.def.heli),
      vehicleName: this.activeVehicle?.def.name ?? '',
      nitro: Math.round(this.activeVehicle?.nitro ?? 100),
      promptText,
      toastText: this.toastTimer > 0 ? this.toastText : '',
      contract: contractSnap,
      minimap: {
        playerX: this.playerPos.x,
        playerZ: this.playerPos.z,
        playerYaw: this.playerYaw,
        targetX: this.checkpointBeacon.visible ? this.checkpointBeacon.position.x : null,
        targetZ: this.checkpointBeacon.visible ? this.checkpointBeacon.position.z : null,
      },
      fps: this.currentFps,
      isTouch: this.input.isTouchDevice,
      muted: this.audio.isMuted(),
    });
  }

  dispose(): void {
    this.disposed = true;
    cancelAnimationFrame(this.frameId);
    clearTimeout(this.frameId);
    window.removeEventListener('resize', this.onResize);
    this.input.dispose();
    this.audio.dispose();
    this.env.dispose();
    this.assets.dispose();
    this.renderer.dispose();
    this.renderer.domElement.remove();
  }
}
