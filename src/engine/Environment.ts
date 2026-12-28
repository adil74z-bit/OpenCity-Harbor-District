import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';

export type WeatherMode = 'clear' | 'sunset' | 'night' | 'rain';

interface SkyKeyframe {
  h: number;
  top: number;
  hor: number;
  sun: number;
  sunI: number;
  hemiI: number;
  glow: number;
}

const KEYS: SkyKeyframe[] = [
  { h: 0.0, top: 0x101a30, hor: 0x22304a, sun: 0x8fa4cc, sunI: 0.72, hemiI: 0.78, glow: 1.0 },
  { h: 4.5, top: 0x131e36, hor: 0x24324c, sun: 0x8fa4cc, sunI: 0.72, hemiI: 0.78, glow: 1.0 },
  { h: 6.0, top: 0x2c3a60, hor: 0xc97a4e, sun: 0xff9a55, sunI: 0.65, hemiI: 0.65, glow: 0.75 },
  { h: 7.5, top: 0x5d84b4, hor: 0xd9b08c, sun: 0xffd9a8, sunI: 1.05, hemiI: 0.82, glow: 0.25 },
  { h: 10.0, top: 0x679bd2, hor: 0xb4cce0, sun: 0xfff0d0, sunI: 1.35, hemiI: 0.95, glow: 0.0 },
  { h: 15.0, top: 0x6ea2d8, hor: 0xbccfe2, sun: 0xfff4dc, sunI: 1.35, hemiI: 0.95, glow: 0.0 },
  { h: 17.5, top: 0x5677ac, hor: 0xdda26e, sun: 0xffc080, sunI: 1.05, hemiI: 0.8, glow: 0.25 },
  { h: 19.0, top: 0x2b3355, hor: 0xd0723c, sun: 0xff823e, sunI: 0.68, hemiI: 0.66, glow: 0.72 },
  { h: 20.5, top: 0x141f38, hor: 0x26324c, sun: 0x8fa4cc, sunI: 0.72, hemiI: 0.78, glow: 1.0 },
  { h: 24.0, top: 0x101a30, hor: 0x22304a, sun: 0x8fa4cc, sunI: 0.72, hemiI: 0.78, glow: 1.0 },
];

export class EnvironmentRig {
  sun: THREE.DirectionalLight;
  hemi: THREE.HemisphereLight;
  skyDome: THREE.Mesh;
  stars: THREE.Points;
  windowMats: THREE.MeshStandardMaterial[] = [];
  roadMats: THREE.MeshStandardMaterial[] = [];
  private uniforms: {
    topColor: { value: THREE.Color };
    horizonColor: { value: THREE.Color };
    sunDir: { value: THREE.Vector3 };
    sunColor: { value: THREE.Color };
    sunHaze: { value: number };
  };
  private envRT: THREE.WebGLRenderTarget;
  private rainLines: THREE.LineSegments | null = null;
  private rainPositions: Float32Array | null = null;
  private shadowHalf = 65;
  private shadowMapSize = 1024;

  private _a = new THREE.Color();
  private _b = new THREE.Color();
  private _dir = new THREE.Vector3(-0.4, 0.85, -0.3).normalize();
  private _center = new THREE.Vector3();
  private _fwd = new THREE.Vector3();

  constructor(
    scene: THREE.Scene,
    renderer: THREE.WebGLRenderer,
    isSoftwareGl: boolean
  ) {
    // Procedural studio environment map so PBR metals & vehicle paint look crisp
    const pmrem = new THREE.PMREMGenerator(renderer);
    this.envRT = pmrem.fromScene(new RoomEnvironment(), 0.04);
    scene.environment = this.envRT.texture;
    pmrem.dispose();

    this.shadowMapSize = isSoftwareGl ? 512 : 1024;
    this.shadowHalf = isSoftwareGl ? 45 : 70;

    this.hemi = new THREE.HemisphereLight(0x9ac6f0, 0x3b444f, 0.92);
    this.hemi.position.set(0, 80, 0);
    scene.add(this.hemi);

    this.sun = new THREE.DirectionalLight(0xfff0d0, 1.35);
    this.sun.castShadow = !isSoftwareGl;
    this.sun.shadow.mapSize.set(this.shadowMapSize, this.shadowMapSize);
    this.sun.shadow.camera.left = -this.shadowHalf;
    this.sun.shadow.camera.right = this.shadowHalf;
    this.sun.shadow.camera.top = this.shadowHalf;
    this.sun.shadow.camera.bottom = -this.shadowHalf;
    this.sun.shadow.camera.near = 2;
    this.sun.shadow.camera.far = this.shadowHalf * 3.2;
    this.sun.shadow.bias = -0.00045;
    this.sun.shadow.normalBias = 0.03;
    scene.add(this.sun);
    scene.add(this.sun.target);

    scene.fog = new THREE.FogExp2(0xb4cce0, 0.00105);

    // Sky Dome
    this.uniforms = {
      topColor: { value: new THREE.Color(0x679bd2) },
      horizonColor: { value: new THREE.Color(0xb4cce0) },
      sunDir: { value: new THREE.Vector3(0.4, 0.85, 0.3).normalize() },
      sunColor: { value: new THREE.Color(0xfff0d0) },
      sunHaze: { value: 1 },
    };

    const skyMat = new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      fog: false,
      uniforms: this.uniforms,
      vertexShader: `
        varying vec3 vDir;
        void main() {
          vDir = position;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: `
        varying vec3 vDir;
        uniform vec3 topColor;
        uniform vec3 horizonColor;
        uniform vec3 sunColor;
        uniform vec3 sunDir;
        uniform float sunHaze;
        void main() {
          vec3 d = normalize(vDir);
          float h = clamp(d.y, 0.0, 1.0);
          vec3 col = mix(horizonColor, topColor, pow(h, 0.55));
          float s = max(dot(d, sunDir), 0.0);
          col += sunColor * (pow(s, 1100.0) * 2.1 + pow(s, 10.0) * 0.16 * sunHaze);
          gl_FragColor = vec4(col, 1.0);
        }
      `,
    });

    this.skyDome = new THREE.Mesh(new THREE.SphereGeometry(1500, 24, 14), skyMat);
    this.skyDome.frustumCulled = false;
    this.skyDome.renderOrder = -10;
    scene.add(this.skyDome);

    // Star field
    const starCount = 520;
    const starPos = new Float32Array(starCount * 3);
    for (let i = 0; i < starCount; i++) {
      const theta = Math.random() * Math.PI * 2;
      const phi = Math.acos(0.1 + Math.random() * 0.85);
      const r = 1420;
      starPos[i * 3] = r * Math.sin(phi) * Math.cos(theta);
      starPos[i * 3 + 1] = r * Math.cos(phi);
      starPos[i * 3 + 2] = r * Math.sin(phi) * Math.sin(theta);
    }
    const starGeo = new THREE.BufferGeometry();
    starGeo.setAttribute('position', new THREE.BufferAttribute(starPos, 3));
    const starMat = new THREE.PointsMaterial({
      color: 0xe6f0ff,
      size: 2.2,
      transparent: true,
      opacity: 0,
      fog: false,
      depthWrite: false,
    });
    this.stars = new THREE.Points(starGeo, starMat);
    this.stars.frustumCulled = false;
    scene.add(this.stars);

    // Rain particle pool (toggled when weather === 'rain')
    const dropCount = 700;
    this.rainPositions = new Float32Array(dropCount * 6);
    for (let i = 0; i < dropCount; i++) {
      const rx = (Math.random() - 0.5) * 90;
      const ry = Math.random() * 45;
      const rz = (Math.random() - 0.5) * 90;
      this.rainPositions[i * 6] = rx;
      this.rainPositions[i * 6 + 1] = ry;
      this.rainPositions[i * 6 + 2] = rz;
      this.rainPositions[i * 6 + 3] = rx - 0.15;
      this.rainPositions[i * 6 + 4] = ry - 1.4;
      this.rainPositions[i * 6 + 5] = rz;
    }
    const rainGeo = new THREE.BufferGeometry();
    rainGeo.setAttribute('position', new THREE.BufferAttribute(this.rainPositions, 3));
    const rainMat = new THREE.LineBasicMaterial({
      color: 0xb0d0ea,
      transparent: true,
      opacity: 0.36,
      depthWrite: false,
    });
    this.rainLines = new THREE.LineSegments(rainGeo, rainMat);
    this.rainLines.visible = false;
    this.rainLines.frustumCulled = false;
    scene.add(this.rainLines);
  }

  applyTimeAndWeather(
    scene: THREE.Scene,
    hours: number,
    weather: WeatherMode,
    focus: THREE.Vector3,
    camera: THREE.Camera,
    dt: number
  ): void {
    const h = ((hours % 24) + 24) % 24;
    let i = 0;
    while (i < KEYS.length - 2 && KEYS[i + 1].h <= h) i++;
    const k0 = KEYS[i];
    const k1 = KEYS[i + 1];
    const t = (h - k0.h) / (k1.h - k0.h);

    this._a.setHex(k0.top).lerp(this._b.setHex(k1.top), t);
    this.uniforms.topColor.value.copy(this._a);

    this._a.setHex(k0.hor).lerp(this._b.setHex(k1.hor), t);
    if (weather === 'rain') {
      this._b.setHex(0x4b5868);
      this._a.lerp(this._b, 0.55);
      this.uniforms.topColor.value.lerp(this._b, 0.5);
    }
    this.uniforms.horizonColor.value.copy(this._a);

    if (scene.fog instanceof THREE.FogExp2) {
      scene.fog.color.copy(this._a);
      scene.fog.density = weather === 'rain' ? 0.0022 : 0.00105;
    }

    const sunAngle = ((h - 6) / 12) * Math.PI;
    const elev = Math.max(0.22, Math.sin(sunAngle) * 0.85);
    this._dir.set(Math.cos(sunAngle) * 0.65, elev, -0.45).normalize();
    this.uniforms.sunDir.value.copy(this._dir);

    this._a.setHex(k0.sun).lerp(this._b.setHex(k1.sun), t);
    this.uniforms.sunColor.value.copy(this._a);
    this.sun.color.copy(this._a);

    const sunI = k0.sunI + (k1.sunI - k0.sunI) * t;
    const hemiI = k0.hemiI + (k1.hemiI - k0.hemiI) * t;
    const glow = k0.glow + (k1.glow - k0.glow) * t;

    this.sun.intensity = weather === 'rain' ? sunI * 0.62 : sunI;
    this.hemi.intensity = hemiI;
    this.uniforms.sunHaze.value = weather === 'rain' ? 0.2 : 1.0 - glow * 0.6;

    const starMat = this.stars.material as THREE.PointsMaterial;
    starMat.opacity = weather === 'rain' ? 0 : glow * 0.85;
    this.stars.position.copy(focus);
    this.skyDome.position.copy(focus);

    // Night emissive windows
    const winEmissive = 0.08 + glow * 1.15;
    for (let w = 0; w < this.windowMats.length; w++) {
      this.windowMats[w].emissiveIntensity = winEmissive;
    }

    // Wet roads during rain
    const targetRough = weather === 'rain' ? 0.34 : 0.96;
    for (let r = 0; r < this.roadMats.length; r++) {
      this.roadMats[r].roughness = targetRough;
    }

    // Rain particle update
    if (this.rainLines && this.rainPositions) {
      this.rainLines.visible = weather === 'rain';
      if (weather === 'rain') {
        this.rainLines.position.set(focus.x, 0, focus.z);
        const pos = this.rainPositions;
        const fall = 38 * dt;
        for (let idx = 0; idx < pos.length; idx += 6) {
          pos[idx + 1] -= fall;
          pos[idx + 4] -= fall;
          if (pos[idx + 1] < 0) {
            const ry = 40 + Math.random() * 6;
            pos[idx + 1] = ry;
            pos[idx + 4] = ry - 1.4;
          }
        }
        this.rainLines.geometry.attributes.position.needsUpdate = true;
      }
    }

    // Texel-snapped directional shadow frustum ahead of camera
    if (this.sun.castShadow) {
      camera.getWorldDirection(this._fwd);
      this._fwd.y = 0;
      if (this._fwd.lengthSq() > 1e-4) this._fwd.normalize();
      this._center.copy(focus).addScaledVector(this._fwd, this.shadowHalf * 0.45);
      const texel = (this.shadowHalf * 2) / this.shadowMapSize;
      this._center.x = Math.round(this._center.x / texel) * texel;
      this._center.z = Math.round(this._center.z / texel) * texel;
      this._center.y = 0;
      this.sun.position.copy(this._center).addScaledVector(this._dir, this.shadowHalf * 1.6);
      this.sun.target.position.copy(this._center);
      this.sun.target.updateMatrixWorld();
    }
  }

  dispose(): void {
    this.envRT.dispose();
    this.skyDome.geometry.dispose();
    (this.skyDome.material as THREE.Material).dispose();
    this.stars.geometry.dispose();
    (this.stars.material as THREE.Material).dispose();
    this.rainLines?.geometry.dispose();
    (this.rainLines?.material as THREE.Material | undefined)?.dispose();
  }
}
