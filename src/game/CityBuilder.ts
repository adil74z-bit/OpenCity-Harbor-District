import * as THREE from 'three';
import { AssetManager, attachLod } from '../engine/AssetManager';
import { SpatialGrid, type ColliderBox } from '../engine/SpatialGrid';
import {
  asphaltPBR,
  createBuildingFacadeTextures,
  createHelipadTexture,
  createSignTexture,
} from '../engine/Textures';
import { EnvironmentRig } from '../engine/Environment';
import {
  AUTHORED_WORLD_LOTS,
  BEACH_X0,
  BEACH_X1,
  BLOCK,
  CHARACTER_GLBS,
  CITY,
  CITY_LANDMARKS,
  HALF,
  N,
  ROAD,
  WATER_X0,
  WATER_X1,
  WATER_Y,
  WATER_Z,
  WORLD_ASSETS,
  blockCenter,
  blockStart,
  getAuthoredPlacements,
  roadCenter,
} from './worldData';

export interface BuildingFootprint {
  x: number;
  z: number;
  w: number;
  d: number;
  h: number;
  authored?: boolean;
  label?: string;
  zoneColor?: string;
}

export interface CityWorld {
  grid: SpatialGrid;
  buildings: BuildingFootprint[];
  roadXs: number[];
  roadZs: number[];
  helipads: THREE.Vector3[];
  parks: THREE.Vector3[];
  spirePos: THREE.Vector3;
  stadiumPos: THREE.Vector3;
  showroomDoorL?: THREE.Object3D;
  showroomDoorR?: THREE.Object3D;
  showroomPos: THREE.Vector3;
  nitroPos: THREE.Vector3;
  waterMesh: THREE.Mesh;
  update: (time: number, dt: number, playerPos: THREE.Vector3) => void;
}

function seededRandom(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s += 0x6d2b79f5;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function buildCityWorld(
  scene: THREE.Scene,
  env: EnvironmentRig,
  assets: AssetManager,
  isSoftwareGl: boolean
): CityWorld {
  const colliders: ColliderBox[] = [];
  const grid = new SpatialGrid(colliders);
  const buildings: BuildingFootprint[] = [];
  const roadXs: number[] = [];
  const roadZs: number[] = [];
  const helipads: THREE.Vector3[] = [];
  const parks: THREE.Vector3[] = [];

  const reservedLots = new Set<string>(
    AUTHORED_WORLD_LOTS.map(([bi, bj]) => `${bi}:${bj}`)
  );
  for (const lm of CITY_LANDMARKS) {
    if (lm.bi >= 0 && lm.bj >= 0) {
      reservedLots.add(`${lm.bi}:${lm.bj}`);
    }
  }
  // Reserve Nitro Station (7,7) + extra Luxury Villas blocks + Residential hero lots
  reservedLots.add('7:7');
  const luxuryLots = new Set<string>([
    '11:2',
    '12:2',
    '13:2',
    '11:3',
    '12:3',
    '13:3',
  ]);
  for (const k of luxuryLots) reservedLots.add(k);

  // Helper to add a readable 3D illuminated sign board
  const addSign = (
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    rotY: number,
    title: string,
    subtitle: string,
    bgHex: string,
    accentHex: string
  ) => {
    const tex = createSignTexture(title, subtitle, bgHex, accentHex);
    const mat = new THREE.MeshStandardMaterial({
      map: tex,
      emissiveMap: tex,
      emissive: new THREE.Color(0xffffff),
      emissiveIntensity: 0.72,
      roughness: 0.35,
    });
    const board = new THREE.Mesh(new THREE.BoxGeometry(w, h, 0.35), [
      new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.7 }),
      new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.7 }),
      new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.7 }),
      new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.7 }),
      mat,
      mat,
    ]);
    board.position.set(x, y, z);
    board.rotation.y = rotY;
    scene.add(board);
  };

  const addBox = (
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    mat: THREE.Material | THREE.Material[],
    options: { collide?: boolean; walkable?: boolean; shadow?: boolean } = {}
  ) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
    m.position.set(x, y, z);
    m.castShadow = options.shadow ?? (!isSoftwareGl && h > 4);
    m.receiveShadow = true;
    scene.add(m);
    if (options.collide !== false) {
      colliders.push({
        x0: x - w / 2,
        x1: x + w / 2,
        z0: z - d / 2,
        z1: z + d / 2,
        y0: y - h / 2,
        h: y + h / 2,
        walkable: options.walkable !== false,
        roofY: y + h / 2,
      });
    }
    return m;
  };

  // Outer terrain ground extending far to horizon fog
  const ground = new THREE.Mesh(
    new THREE.PlaneGeometry(CITY * 4, CITY * 4),
    new THREE.MeshStandardMaterial({ color: 0x3a4a30, roughness: 0.96, metalness: 0 })
  );
  ground.rotation.x = -Math.PI / 2;
  ground.position.y = -0.14;
  ground.receiveShadow = true;
  scene.add(ground);

  // Asphalt city base slab
  const slab = new THREE.Mesh(
    new THREE.PlaneGeometry(CITY, CITY),
    new THREE.MeshStandardMaterial({ color: 0x262930, roughness: 0.92 })
  );
  slab.rotation.x = -Math.PI / 2;
  slab.receiveShadow = true;
  scene.add(slab);

  // Procedural PBR asphalt roads
  const asphalt = asphaltPBR({ size: 256, anisotropy: isSoftwareGl ? 1 : 6 });
  const repY = CITY / ROAD;
  for (const t of [asphalt.map, asphalt.normalMap, asphalt.roughnessMap]) {
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(3, repY * 0.5);
  }
  const roadGeo = new THREE.PlaneGeometry(ROAD, CITY);
  roadGeo.rotateX(-Math.PI / 2);

  const makeRoadMat = () => {
    const m = new THREE.MeshStandardMaterial({
      map: asphalt.map,
      normalMap: asphalt.normalMap,
      roughnessMap: asphalt.roughnessMap,
      roughness: 0.96,
      metalness: 0,
      envMapIntensity: 0.35,
    });
    m.normalScale.set(0.8, 0.8);
    env.roadMats.push(m);
    return m;
  };
  const roadMatV = makeRoadMat();
  const roadMatH = makeRoadMat();

  for (let i = 0; i <= N; i++) {
    const cx = roadCenter(i);
    roadXs.push(cx);
    roadZs.push(cx);

    const v = new THREE.Mesh(roadGeo, roadMatV);
    v.position.set(cx, 0.04, 0);
    v.receiveShadow = true;
    scene.add(v);

    const h = new THREE.Mesh(roadGeo, roadMatH);
    h.position.set(0, 0.07, cx);
    h.rotation.y = Math.PI / 2;
    h.receiveShadow = true;
    scene.add(h);
  }

  // ---- SEA SIDE COAST: BOARDWALK, GOLDEN BEACH, OCEAN PIER & WATER ----
  const sandMat = new THREE.MeshStandardMaterial({ color: 0xdec48e, roughness: 0.94 });
  const boardwalkMat = new THREE.MeshStandardMaterial({ color: 0x9b7349, roughness: 0.82 });
  const pierWoodMat = new THREE.MeshStandardMaterial({ color: 0x7c5836, roughness: 0.84 });
  const concreteMat = new THREE.MeshStandardMaterial({ color: 0x8b93a0, roughness: 0.86 });

  // Coastal promenade boardwalk along east edge of city
  const boardwalk = new THREE.Mesh(
    new THREE.BoxGeometry(10, 0.35, CITY + 40),
    boardwalkMat
  );
  boardwalk.position.set(HALF + 4, 0.16, 0);
  boardwalk.receiveShadow = true;
  scene.add(boardwalk);

  // Golden Sandy Beach (walkable & drivable)
  const beachWidth = BEACH_X1 - BEACH_X0;
  const beachGeo = new THREE.BoxGeometry(beachWidth, 0.55, CITY + 160);
  const beach = new THREE.Mesh(beachGeo, sandMat);
  beach.position.set((BEACH_X0 + BEACH_X1) * 0.5, -0.02, 0);
  beach.receiveShadow = true;
  scene.add(beach);

  // Gentle shoreline sandbar tapering into ocean
  const shallowSand = new THREE.Mesh(
    new THREE.PlaneGeometry(34, CITY + 160),
    new THREE.MeshStandardMaterial({ color: 0xc9b07a, roughness: 0.95 })
  );
  shallowSand.rotation.x = -Math.PI / 2;
  shallowSand.position.set(BEACH_X1 + 14, 0.1, 0);
  scene.add(shallowSand);

  // Iconic Sea Side Ocean Pier (x = HALF..HALF+135 at z = 0)
  const pierLen = 132;
  const pierDeck = new THREE.Mesh(new THREE.BoxGeometry(pierLen, 0.8, 16), pierWoodMat);
  pierDeck.position.set(HALF + pierLen / 2, 1.35, 0);
  pierDeck.receiveShadow = true;
  scene.add(pierDeck);
  colliders.push({
    x0: HALF,
    x1: HALF + pierLen,
    z0: -8,
    z1: 8,
    y0: 0,
    h: 1.75,
    step: true,
    walkable: true,
    roofY: 1.75,
  });

  // Pier entry ramp from beach/road
  const pierRamp = new THREE.Mesh(new THREE.BoxGeometry(10, 0.6, 16), pierWoodMat);
  pierRamp.position.set(HALF + 2, 0.65, 0);
  pierRamp.rotation.z = 0.12;
  scene.add(pierRamp);

  // Pier end pavilion & glowing Sea Side sign
  const pierPavilionMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.55 });
  const pierRoofMat = new THREE.MeshStandardMaterial({ color: 0x0284c7, roughness: 0.4 });
  addBox(HALF + pierLen - 10, 3.8, 0, 12, 4.2, 12, pierPavilionMat, { collide: true });
  const pavRoof = new THREE.Mesh(new THREE.ConeGeometry(9.5, 3.5, 4), pierRoofMat);
  pavRoof.position.set(HALF + pierLen - 10, 7.6, 0);
  pavRoof.rotation.y = Math.PI / 4;
  scene.add(pavRoof);
  addSign(
    HALF + 12,
    5.4,
    0,
    9,
    2.4,
    -Math.PI / 2,
    'SEA SIDE PIER',
    'OCEANFRONT BOARDWALK',
    '#082f49',
    '#38bdf8'
  );

  // Ocean water surface
  const waterGeo = new THREE.PlaneGeometry(WATER_X1 - WATER_X0, WATER_Z * 2, 24, 32);
  waterGeo.rotateX(-Math.PI / 2);
  const waterMat = new THREE.MeshStandardMaterial({
    color: 0x0d6b8e,
    roughness: 0.14,
    metalness: 0.68,
    envMapIntensity: 1.25,
  });
  const waterMesh = new THREE.Mesh(waterGeo, waterMat);
  waterMesh.position.set((WATER_X0 + WATER_X1) * 0.5, WATER_Y, 0);
  waterMesh.receiveShadow = true;
  scene.add(waterMesh);

  // Sidewalk blocks (N * N -> single InstancedMesh)
  const walkGeo = new THREE.BoxGeometry(BLOCK, 0.24, BLOCK);
  const walkMat = new THREE.MeshStandardMaterial({ color: 0x6d727c, roughness: 0.88 });
  const walkInst = new THREE.InstancedMesh(walkGeo, walkMat, N * N);
  walkInst.receiveShadow = true;
  const dummy = new THREE.Object3D();
  let walkIdx = 0;

  // Facade material palette
  const palette = ['#6c737d', '#7b7163', '#5c6975', '#7f7761', '#676f78', '#736b5e'];
  const facadeMats = palette.map((hex, idx) => {
    const tex = createBuildingFacadeTextures(hex, 100 + idx * 37);
    const mat = new THREE.MeshStandardMaterial({
      map: tex.map,
      emissiveMap: tex.emissiveMap,
      emissive: new THREE.Color(0xffb44c),
      emissiveIntensity: 0.12,
      roughness: 0.72,
      metalness: 0.14,
    });
    env.windowMats.push(mat);
    return mat;
  });
  const roofMat = new THREE.MeshStandardMaterial({ color: 0x42454c, roughness: 0.88 });
  const grassMat = new THREE.MeshStandardMaterial({ color: 0x3f6434, roughness: 0.94 });
  const padTex = createHelipadTexture();
  const padMat = new THREE.MeshStandardMaterial({ map: padTex, roughness: 0.7 });

  // Collect instances for trees, palms, beach umbrellas, suburban houses, ACs, antennas, lamps
  const treePositions: Array<{ x: number; z: number; s: number }> = [];
  const palmPositions: Array<{ x: number; z: number; s: number }> = [];
  const umbrellaPositions: Array<{ x: number; z: number; color: number }> = [];
  const houseInstances: Array<{
    x: number;
    z: number;
    w: number;
    h: number;
    d: number;
    rotY: number;
    bodyColor: number;
    roofColor: number;
  }> = [];
  const acPositions: Array<{ x: number; y: number; z: number }> = [];
  const antPositions: Array<{ x: number; y: number; z: number }> = [];
  const lampPositions: Array<{ x: number; z: number }> = [];

  const houseWallColors = [0xe8dcc8, 0xd8d2c7, 0xd9c2a3, 0xcad6d8, 0xead7c3];
  const houseRoofColors = [0x8b4536, 0x4b5563, 0x6b4c35, 0x3b4958];

  for (let bi = 0; bi < N; bi++) {
    for (let bj = 0; bj < N; bj++) {
      const sx = blockStart(bi);
      const sz = blockStart(bj);
      const cx = sx + BLOCK / 2;
      const cz = sz + BLOCK / 2;

      dummy.position.set(cx, 0.12, cz);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      walkInst.setMatrixAt(walkIdx++, dummy.matrix);

      if (reservedLots.has(`${bi}:${bj}`)) continue;

      const rand = seededRandom(17623 + bi * N + bj);
      const isResidentialZone =
        (bi <= 3 && bj <= 5) || (bi <= 2 && bj >= 6 && bj <= 10);
      const isApartmentCorridor =
        (bi === 2 || bi === 3) && (bj === 10 || bj === 11);
      const isDowntownCore = bi >= 4 && bi <= 7 && bj >= 5 && bj <= 9;

      // Occasional neighborhood parks
      const isPark = !isDowntownCore && (bi + bj * N) % 13 === 4;
      if (isPark) {
        const lawn = new THREE.Mesh(
          new THREE.BoxGeometry(BLOCK - 6, 0.16, BLOCK - 6),
          grassMat
        );
        lawn.position.set(cx, 0.28, cz);
        lawn.receiveShadow = true;
        scene.add(lawn);
        parks.push(new THREE.Vector3(cx, 0.36, cz));
        for (let t = 0; t < 8; t++) {
          treePositions.push({
            x: cx + (rand() - 0.5) * (BLOCK - 14),
            z: cz + (rand() - 0.5) * (BLOCK - 14),
            s: 0.88 + rand() * 0.32,
          });
        }
        continue;
      }

      if (isResidentialZone && !isApartmentCorridor) {
        // Suburban residential lawns + 4 pitched-roof homes per block (instanced!)
        const lawn = new THREE.Mesh(
          new THREE.BoxGeometry(BLOCK - 2, 0.1, BLOCK - 2),
          grassMat
        );
        lawn.position.set(cx, 0.26, cz);
        lawn.receiveShadow = true;
        scene.add(lawn);

        const subSize = (BLOCK - 8) / 2;
        for (let li = 0; li < 2; li++) {
          for (let lj = 0; lj < 2; lj++) {
            const lotX = sx + 4 + subSize / 2 + li * subSize;
            const lotZ = sz + 4 + subSize / 2 + lj * subSize;
            const w = 11 + rand() * 3.5;
            const d = 10 + rand() * 3.5;
            const h = 4.6 + rand() * 2.2;
            const rotY = li === 0 ? -Math.PI / 2 : Math.PI / 2;
            houseInstances.push({
              x: lotX,
              z: lotZ,
              w,
              h,
              d,
              rotY,
              bodyColor: houseWallColors[(rand() * houseWallColors.length) | 0],
              roofColor: houseRoofColors[(rand() * houseRoofColors.length) | 0],
            });
            buildings.push({ x: lotX, z: lotZ, w, d, h, zoneColor: '#1f4d3a' });
            colliders.push({
              x0: lotX - w / 2,
              z0: lotZ - d / 2,
              x1: lotX + w / 2,
              z1: lotZ + d / 2,
              h: h + 2.4,
            });
            if (rand() < 0.7) {
              treePositions.push({
                x: lotX + (li === 0 ? 7.5 : -7.5),
                z: lotZ + (rand() - 0.5) * 6,
                s: 0.85 + rand() * 0.25,
              });
            }
          }
        }
        continue;
      }

      // Commercial / Downtown / Mid-rise / Apartment blocks (2x2 sub-lots)
      const subSize = (BLOCK - 10) / 2;
      for (let li = 0; li < 2; li++) {
        for (let lj = 0; lj < 2; lj++) {
          const lotX = sx + 5 + subSize / 2 + li * subSize;
          const lotZ = sz + 5 + subSize / 2 + lj * subSize;
          if (rand() < 0.14) {
            if (bi >= 11) {
              palmPositions.push({ x: lotX, z: lotZ, s: 0.95 + rand() * 0.3 });
            } else {
              treePositions.push({ x: lotX, z: lotZ, s: 0.9 + rand() * 0.25 });
            }
            continue;
          }
          const w = 15 + rand() * (subSize - 17);
          const d = 15 + rand() * (subSize - 17);
          const distDowntown = Math.hypot(bi - 5.5, bj - 6.8);
          let baseH = 14 + rand() * 24;
          if (isDowntownCore || distDowntown < 2.6) {
            baseH = 44 + rand() * 62; // Tall downtown skyscrapers!
          } else if (isApartmentCorridor) {
            baseH = 22 + rand() * 18;
          }
          const hgt = Math.round(baseH);

          const geo = new THREE.BoxGeometry(w, hgt, d);
          const sideMat = facadeMats[(rand() * facadeMats.length) | 0];
          const mesh = new THREE.Mesh(geo, [
            sideMat,
            sideMat,
            roofMat,
            roofMat,
            sideMat,
            sideMat,
          ]);
          mesh.position.set(lotX, hgt / 2 + 0.24, lotZ);
          mesh.castShadow = !isSoftwareGl && hgt > 20;
          mesh.receiveShadow = true;
          scene.add(mesh);

          buildings.push({
            x: lotX,
            z: lotZ,
            w,
            d,
            h: hgt,
            zoneColor: isDowntownCore ? '#243b55' : '#182436',
          });
          colliders.push({
            x0: lotX - w / 2,
            z0: lotZ - d / 2,
            x1: lotX + w / 2,
            z1: lotZ + d / 2,
            h: hgt + 0.24,
            roofY: hgt + 0.24,
          });

          const top = hgt + 0.24;
          if (rand() < 0.6) {
            acPositions.push({
              x: lotX + (rand() - 0.5) * (w - 5),
              y: top + 0.7,
              z: lotZ + (rand() - 0.5) * (d - 5),
            });
          }
          if (rand() < 0.32) {
            antPositions.push({
              x: lotX + (rand() - 0.5) * (w - 6),
              y: top + 3.5,
              z: lotZ + (rand() - 0.5) * (d - 6),
            });
          }
          if (hgt >= 65 && helipads.length < 4 && rand() < 0.25) {
            const pad = new THREE.Mesh(new THREE.PlaneGeometry(11, 11), padMat);
            pad.rotation.x = -Math.PI / 2;
            pad.position.set(lotX, top + 0.04, lotZ);
            scene.add(pad);
            helipads.push(new THREE.Vector3(lotX, top + 0.2, lotZ));
          }
        }
      }
    }
  }
  walkInst.computeBoundingSphere();
  scene.add(walkInst);

  // ---- SEA SIDE PALM TREES & BEACH UMBRELLAS ----
  for (let z = -HALF + 20; z <= HALF - 20; z += 28) {
    palmPositions.push({ x: HALF + 7, z, s: 1.05 + ((Math.abs(z) % 5) * 0.06) });
    if (Math.abs(z) > 16) {
      const colPalette = [0xef4444, 0x06b6d4, 0xf59e0b, 0xec4899, 0x10b981];
      umbrellaPositions.push({
        x: HALF + 24 + ((Math.abs(z) % 3) * 5),
        z,
        color: colPalette[Math.abs(Math.round(z)) % colPalette.length],
      });
    }
  }

  // ---- INSTANCED SUBURBAN RESIDENTIAL HOUSES ----
  if (houseInstances.length > 0) {
    const bodyGeo = new THREE.BoxGeometry(1, 1, 1);
    const bodyMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.85 });
    const roofGeo = new THREE.ConeGeometry(0.76, 1, 4);
    roofGeo.rotateY(Math.PI / 4);
    const hRoofMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.78 });

    const bodies = new THREE.InstancedMesh(bodyGeo, bodyMat, houseInstances.length);
    const roofs = new THREE.InstancedMesh(roofGeo, hRoofMat, houseInstances.length);
    bodies.receiveShadow = true;

    const c = new THREE.Color();
    houseInstances.forEach((hi, idx) => {
      dummy.position.set(hi.x, hi.h / 2 + 0.3, hi.z);
      dummy.rotation.set(0, hi.rotY, 0);
      dummy.scale.set(hi.w, hi.h, hi.d);
      dummy.updateMatrix();
      bodies.setMatrixAt(idx, dummy.matrix);
      c.setHex(hi.bodyColor);
      bodies.setColorAt(idx, c);

      dummy.position.set(hi.x, hi.h + 1.45, hi.z);
      dummy.rotation.set(0, hi.rotY, 0);
      dummy.scale.set(hi.w * 1.06, 2.3, hi.d * 1.06);
      dummy.updateMatrix();
      roofs.setMatrixAt(idx, dummy.matrix);
      c.setHex(hi.roofColor);
      roofs.setColorAt(idx, c);
    });
    bodies.computeBoundingSphere();
    roofs.computeBoundingSphere();
    scene.add(bodies, roofs);
  }

  // ---- LUXURY HOUSES ESTATE (North-East Coast: 11:2, 12:2, 13:2, 11:3, 12:3, 13:3) ----
  {
    const villaStucco = new THREE.MeshStandardMaterial({ color: 0xf4f1ea, roughness: 0.65 });
    const villaWood = new THREE.MeshStandardMaterial({ color: 0x8b5a2b, roughness: 0.7 });
    const villaGlass = new THREE.MeshStandardMaterial({
      color: 0x7dd3fc,
      roughness: 0.15,
      metalness: 0.6,
    });
    const poolWaterMat = new THREE.MeshStandardMaterial({
      color: 0x06b6d4,
      emissive: 0x0891b2,
      emissiveIntensity: 0.35,
      roughness: 0.1,
    });
    const estateWallMat = new THREE.MeshStandardMaterial({ color: 0xd6d3cd, roughness: 0.85 });

    for (const lotKey of luxuryLots) {
      const [biStr, bjStr] = lotKey.split(':');
      const bi = Number(biStr);
      const bj = Number(bjStr);
      const cx = blockCenter(bi);
      const cz = blockCenter(bj);

      // Lawn & patio base
      addBox(cx, 0.28, cz, BLOCK - 4, 0.12, BLOCK - 4, grassMat, { collide: false, shadow: false });
      // Modern Two-Tier Villa
      addBox(cx - 8, 3.4, cz - 8, 22, 6.2, 16, villaStucco, { collide: true });
      addBox(cx + 4, 6.8, cz - 10, 14, 4.4, 12, villaWood, { collide: true });
      addBox(cx - 8, 3.2, cz + 0.3, 14, 4.0, 0.6, villaGlass, { collide: false, shadow: false });
      // Infinity swimming pool
      addBox(cx + 12, 0.42, cz + 12, 16, 0.25, 10, poolWaterMat, { collide: false, shadow: false });
      // Perimeter privacy fence
      addBox(cx, 1.3, cz - 26, BLOCK - 6, 2.1, 0.6, estateWallMat, { collide: true, shadow: false });
      addBox(cx - 26, 1.3, cz, 0.6, 2.1, BLOCK - 6, estateWallMat, { collide: true, shadow: false });
      palmPositions.push({ x: cx - 20, z: cz + 18, s: 1.1 });
      palmPositions.push({ x: cx + 21, z: cz - 18, s: 1.15 });
      buildings.push({ x: cx - 4, z: cz - 8, w: 26, d: 18, h: 9, authored: true, zoneColor: '#715c1b' });
    }
    addSign(
      blockCenter(12),
      9.8,
      blockCenter(2) + 12,
      14,
      3.0,
      0,
      'LUXURY VILLAS',
      'OCEANVIEW ESTATES',
      '#1e293b',
      '#facc15'
    );
  }

  // ---- HELPER FOR COMPOSITE NAMED GTA LANDMARKS ----
  const lmSign = (bi: number, bj: number, title: string, sub: string, bg: string, acc: string, y = 11, zOff = 24) => {
    addSign(blockCenter(bi), y, blockCenter(bj) + zOff, 14, 3.2, 0, title, sub, bg, acc);
  };

  // 1. DOWNTOWN CITY CENTER (6,6)
  {
    const x = blockCenter(6);
    const z = blockCenter(6);
    const dtGlass = new THREE.MeshStandardMaterial({ color: 0x3b6e9c, roughness: 0.25, metalness: 0.65 });
    const dtStone = new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.6 });
    addBox(x - 13, 36, z - 8, 18, 72, 18, dtGlass);
    addBox(x + 13, 44, z + 6, 18, 88, 18, dtGlass);
    addBox(x, 26, z, 28, 6, 10, dtStone); // Skybridge
    lmSign(6, 6, 'DOWNTOWN CITY', 'FINANCIAL PLAZA', '#0f172a', '#38bdf8', 12, 22);
    buildings.push({ x, z, w: 46, d: 34, h: 88, authored: true, label: 'Downtown City' });
  }

  // 2. SKYSCRAPERS MONOLITH (5,7)
  {
    const x = blockCenter(5);
    const z = blockCenter(7);
    const skMat = new THREE.MeshStandardMaterial({ color: 0x1e3a5f, roughness: 0.22, metalness: 0.72 });
    const skGlow = new THREE.MeshStandardMaterial({
      color: 0x38bdf8,
      emissive: 0x0284c7,
      emissiveIntensity: 1.0,
    });
    addBox(x, 52, z, 28, 104, 28, skMat);
    addBox(x, 108, z, 18, 16, 18, skMat);
    addBox(x, 117, z, 19, 1.2, 19, skGlow, { collide: false });
    lmSign(5, 7, 'SKYSCRAPER CORRIDOR', 'APEX TOWERS', '#0f172a', '#60a5fa', 12, 20);
    buildings.push({ x, z, w: 28, d: 28, h: 120, authored: true, label: 'Skyscrapers' });
  }

  // 3. THE SPIRE 150m (4,9)
  const spireX = blockCenter(4);
  const spireZ = blockCenter(9);
  const spirePos = new THREE.Vector3(spireX, 150.2, spireZ);
  {
    const spireMat = new THREE.MeshStandardMaterial({ color: 0x35404e, metalness: 0.68, roughness: 0.28 });
    const trimMat = new THREE.MeshStandardMaterial({
      color: 0x82d4f5,
      emissive: 0x1a759f,
      emissiveIntensity: 0.85,
      metalness: 0.4,
      roughness: 0.2,
    });
    for (const t of [
      { w: 24, h: 60, y: 30.2 },
      { w: 17, h: 50, y: 85.2 },
      { w: 11, h: 40, y: 130.2 },
    ]) {
      addBox(spireX, t.y, spireZ, t.w, t.h, t.w, spireMat, { collide: false });
      addBox(spireX, t.y + t.h / 2 - 0.5, spireZ, t.w + 0.4, 0.8, t.w + 0.4, trimMat, { collide: false, shadow: false });
    }
    const antenna = new THREE.Mesh(
      new THREE.CylinderGeometry(0.35, 0.85, 30, 8),
      new THREE.MeshStandardMaterial({ color: 0x94a3b8, metalness: 0.8, roughness: 0.25 })
    );
    antenna.position.set(spireX, 165.2, spireZ);
    scene.add(antenna);
    const beacon = new THREE.Mesh(new THREE.SphereGeometry(1.15, 10, 8), new THREE.MeshBasicMaterial({ color: 0xff3b30 }));
    beacon.position.set(spireX, 180.5, spireZ);
    scene.add(beacon);

    buildings.push({ x: spireX, z: spireZ, w: 24, d: 24, h: 150, authored: true, label: 'The Spire' });
    colliders.push({
      x0: spireX - 12,
      z0: spireZ - 12,
      x1: spireX + 12,
      z1: spireZ + 12,
      h: 150.24,
      roofY: 150.24,
    });
  }

  // 4. POLICE STATION (8,8)
  {
    const x = blockCenter(8);
    const z = blockCenter(8);
    const polBody = new THREE.MeshStandardMaterial({ color: 0x24344d, roughness: 0.6 });
    const polTrim = new THREE.MeshStandardMaterial({
      color: 0x3b82f6,
      emissive: 0x1d4ed8,
      emissiveIntensity: 0.9,
    });
    addBox(x, 7.5, z - 4, 34, 15, 22, polBody);
    addBox(x, 15.4, z - 4, 35, 0.9, 23, polTrim, { collide: false, shadow: false });
    addBox(x - 12, 3.2, z + 12, 10, 6.4, 8, concreteMat); // Garage wing
    const pad = new THREE.Mesh(new THREE.PlaneGeometry(11, 11), padMat);
    pad.rotation.x = -Math.PI / 2;
    pad.position.set(x + 8, 15.9, z - 4);
    scene.add(pad);
    helipads.push(new THREE.Vector3(x + 8, 16.0, z - 4));
    lmSign(8, 8, 'POLICE STATION', 'OCPD HEADQUARTERS', '#0f172a', '#3b82f6', 10, 12);
    buildings.push({ x, z: z - 4, w: 34, d: 22, h: 15, authored: true, label: 'Police Station' });
  }

  // 5. HOSPITAL (9,8)
  {
    const x = blockCenter(9);
    const z = blockCenter(8);
    const hospWhite = new THREE.MeshStandardMaterial({ color: 0xf1f5f9, roughness: 0.55 });
    const hospTeal = new THREE.MeshStandardMaterial({ color: 0x0d9488, roughness: 0.45 });
    const crossRed = new THREE.MeshStandardMaterial({
      color: 0xef4444,
      emissive: 0xdc2626,
      emissiveIntensity: 1.0,
    });
    addBox(x, 13, z - 4, 36, 26, 22, hospWhite);
    addBox(x, 3, z + 11, 14, 5, 10, hospTeal); // ER Canopy
    // Glowing Red Cross on facade
    addBox(x, 19, z + 7.2, 7.5, 2.2, 0.5, crossRed, { collide: false, shadow: false });
    addBox(x, 19, z + 7.2, 2.2, 7.5, 0.5, crossRed, { collide: false, shadow: false });
    const pad = new THREE.Mesh(new THREE.PlaneGeometry(12, 12), padMat);
    pad.rotation.x = -Math.PI / 2;
    pad.position.set(x, 26.05, z - 4);
    scene.add(pad);
    helipads.push(new THREE.Vector3(x, 26.2, z - 4));
    lmSign(9, 8, 'HOSPITAL', 'EMERGENCY MEDICAL CENTER', '#064e3b', '#34d399', 9, 17);
    buildings.push({ x, z: z - 4, w: 36, d: 22, h: 26, authored: true, label: 'Hospital' });
  }

  // 6. FIRE STATION (10,8)
  {
    const x = blockCenter(10);
    const z = blockCenter(8);
    const fireRed = new THREE.MeshStandardMaterial({ color: 0xb91c1c, roughness: 0.55 });
    const bayDark = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.7 });
    addBox(x - 4, 6.2, z, 28, 12, 24, fireRed);
    addBox(x + 14, 12, z - 4, 9, 24, 9, fireRed); // Hose drying tower
    addBox(x - 4, 3.2, z + 12.1, 20, 5.5, 0.4, bayDark, { collide: false, shadow: false });
    lmSign(10, 8, 'FIRE STATION', 'RESCUE ENGINE 07', '#450a0a', '#f87171', 10.5, 13);
    buildings.push({ x, z, w: 36, d: 24, h: 24, authored: true, label: 'Fire Station' });
  }

  // 7. SHOPPING MALL (5,4)
  {
    const x = blockCenter(5);
    const z = blockCenter(4);
    const mallBody = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.5 });
    const mallGlass = new THREE.MeshStandardMaterial({
      color: 0x93c5fd,
      roughness: 0.18,
      metalness: 0.55,
    });
    const mallAccent = new THREE.MeshStandardMaterial({
      color: 0xf472b6,
      emissive: 0xdb2777,
      emissiveIntensity: 0.6,
    });
    addBox(x, 8.5, z, 46, 17, 36, mallBody);
    addBox(x, 18.2, z, 30, 3.5, 22, mallGlass); // Skylight atrium
    addBox(x, 17.2, z + 18.2, 46, 1.0, 0.6, mallAccent, { collide: false, shadow: false });
    lmSign(5, 4, 'SHOPPING MALL', 'GRAND ATRIUM GALLERY', '#3b0764', '#f472b6', 11, 19);
    buildings.push({ x, z, w: 46, d: 36, h: 20, authored: true, label: 'Shopping Mall' });
  }

  // 8. SUPERMARKET (9,4)
  {
    const x = blockCenter(9);
    const z = blockCenter(4);
    const smWall = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.65 });
    const smOrange = new THREE.MeshStandardMaterial({ color: 0xea580c, roughness: 0.45 });
    addBox(x, 5.5, z - 4, 42, 11, 28, smWall);
    addBox(x, 11.4, z + 9, 42, 2.2, 4, smOrange, { collide: false });
    lmSign(9, 4, 'SUPERMARKET', 'FRESHMART HYPERMARKET', '#431407', '#fb923c', 9, 12);
    buildings.push({ x, z: z - 4, w: 42, d: 28, h: 11, authored: true, label: 'Supermarket' });
  }

  // 9. SCHOOL & UNIVERSITY (4,4)
  {
    const x = blockCenter(4);
    const z = blockCenter(4);
    const brickMat = new THREE.MeshStandardMaterial({ color: 0x9a4a3a, roughness: 0.8 });
    const stoneTrim = new THREE.MeshStandardMaterial({ color: 0xe2dcd0, roughness: 0.7 });
    addBox(x, 0.28, z, BLOCK - 4, 0.14, BLOCK - 4, grassMat, { collide: false, shadow: false });
    addBox(x, 8, z - 10, 38, 16, 16, brickMat); // Main Academic Hall
    addBox(x - 16, 6, z + 8, 14, 12, 18, brickMat); // Science wing
    addBox(x + 15, 14, z + 6, 8, 28, 8, stoneTrim); // Clock tower
    lmSign(4, 4, 'UNIVERSITY', 'OPENCITY SCHOOL & CAMPUS', '#1e1b4b', '#a78bfa', 11, 0);
    buildings.push({ x, z, w: 44, d: 34, h: 28, authored: true, label: 'University' });
  }

  // 10. CINEMA (6,8)
  {
    const x = blockCenter(6);
    const z = blockCenter(8);
    const cinBody = new THREE.MeshStandardMaterial({ color: 0x27192d, roughness: 0.65 });
    const cinGold = new THREE.MeshStandardMaterial({
      color: 0xfbbf24,
      emissive: 0xd97706,
      emissiveIntensity: 0.9,
    });
    addBox(x, 9, z, 36, 18, 30, cinBody);
    addBox(x, 6.2, z + 16, 22, 2.2, 4, cinGold, { collide: false });
    lmSign(6, 8, 'CINEMA', 'STARLIGHT IMAX MULTIPLEX', '#4c0519', '#fbbf24', 12, 16);
    buildings.push({ x, z, w: 36, d: 30, h: 18, authored: true, label: 'Cinema' });
  }

  // 11. NIGHT CLUB (7,8)
  {
    const x = blockCenter(7);
    const z = blockCenter(8);
    const clubBody = new THREE.MeshStandardMaterial({ color: 0x111827, roughness: 0.45, metalness: 0.4 });
    const neonPink = new THREE.MeshStandardMaterial({
      color: 0xf0abfc,
      emissive: 0xd946ef,
      emissiveIntensity: 1.4,
    });
    const neonCyan = new THREE.MeshStandardMaterial({
      color: 0x67e8f9,
      emissive: 0x06b6d4,
      emissiveIntensity: 1.3,
    });
    addBox(x, 7.5, z, 32, 15, 28, clubBody);
    addBox(x, 15.2, z, 32.6, 0.8, 28.6, neonPink, { collide: false, shadow: false });
    addBox(x, 4.5, z + 14.3, 14, 0.6, 0.6, neonCyan, { collide: false, shadow: false });
    lmSign(7, 8, 'NIGHT CLUB', 'CLUB MIRAGE · VIP LOUNGE', '#2e1065', '#e879f9', 10.5, 15);
    buildings.push({ x, z, w: 32, d: 28, h: 15, authored: true, label: 'Night Club' });
  }

  // 12. GYM (7,5)
  {
    const x = blockCenter(7);
    const z = blockCenter(5);
    const gymWall = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.6 });
    const gymOrange = new THREE.MeshStandardMaterial({
      color: 0xf97316,
      emissive: 0xc2410c,
      emissiveIntensity: 0.7,
    });
    addBox(x, 6.5, z, 34, 13, 28, gymWall);
    addBox(x, 13.3, z, 34.5, 0.9, 28.5, gymOrange, { collide: false, shadow: false });
    lmSign(7, 5, 'APEX IRON GYM', 'ATHLETIC FITNESS CLUB', '#0f172a', '#fb923c', 9.5, 15);
    buildings.push({ x, z, w: 34, d: 28, h: 13, authored: true, label: 'Gym' });
  }

  // 13. PARKING PLAZA (8,5) - Multi-Level Concrete Deck
  {
    const x = blockCenter(8);
    const z = blockCenter(5);
    const deckMat = new THREE.MeshStandardMaterial({ color: 0x64748b, roughness: 0.85 });
    const pillarMat = new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.8 });
    for (let lvl = 0; lvl < 4; lvl++) {
      addBox(x, 0.5 + lvl * 4.2, z, 42, 0.7, 36, deckMat, { collide: true, walkable: true });
    }
    for (const px of [-19, 0, 19]) {
      for (const pz of [-16, 16]) {
        addBox(x + px, 7, z + pz, 1.4, 14, 1.4, pillarMat, { collide: true });
      }
    }
    lmSign(8, 5, 'PARKING PLAZA', '4-LEVEL PUBLIC GARAGE', '#0f172a', '#94a3b8', 15.5, 18.5);
    buildings.push({ x, z, w: 42, d: 36, h: 14, authored: true, label: 'Parking Plaza' });
  }

  // 14. GRAND SEASIDE HOTEL (12,6)
  {
    const x = blockCenter(12);
    const z = blockCenter(6);
    const hotelCream = new THREE.MeshStandardMaterial({ color: 0xfef3c7, roughness: 0.5 });
    const hotelTeal = new THREE.MeshStandardMaterial({
      color: 0x14b8a6,
      emissive: 0x0f766e,
      emissiveIntensity: 0.6,
    });
    addBox(x, 22, z - 4, 34, 44, 24, hotelCream);
    addBox(x, 3, z + 12, 16, 5, 10, hotelTeal);
    palmPositions.push({ x: x - 18, z: z + 16, s: 1.1 });
    palmPositions.push({ x: x + 18, z: z + 16, s: 1.1 });
    lmSign(12, 6, 'GRAND HOTEL', 'SEASIDE OCEAN RESORT', '#042f2e', '#2dd4bf', 10, 18);
    buildings.push({ x, z: z - 4, w: 34, d: 24, h: 44, authored: true, label: 'Hotels' });
  }

  // 15. RESTAURANTS (12,7)
  {
    const x = blockCenter(12);
    const z = blockCenter(7);
    const bistroWall = new THREE.MeshStandardMaterial({ color: 0x7c2d12, roughness: 0.72 });
    const bistroAwning = new THREE.MeshStandardMaterial({ color: 0xf43f5e, roughness: 0.6 });
    addBox(x, 5.5, z - 4, 30, 11, 22, bistroWall);
    addBox(x, 3.8, z + 9, 24, 0.5, 6, bistroAwning, { collide: false });
    lmSign(12, 7, 'RESTAURANTS', 'OCEANVIEW BISTRO & GRILL', '#4c0519', '#fb7185', 9.5, 8);
    buildings.push({ x, z: z - 4, w: 30, d: 22, h: 11, authored: true, label: 'Restaurants' });
  }

  // 16. CAFES (11,7)
  {
    const x = blockCenter(11);
    const z = blockCenter(7);
    const cafeWall = new THREE.MeshStandardMaterial({ color: 0x78350f, roughness: 0.75 });
    const cafeTrim = new THREE.MeshStandardMaterial({ color: 0xfdba74, roughness: 0.5 });
    addBox(x, 4.5, z - 3, 24, 9, 20, cafeWall);
    addBox(x, 3.4, z + 9, 20, 0.4, 5, cafeTrim, { collide: false });
    lmSign(11, 7, 'SUNSET CAFE', 'ARTISAN COFFEE & PATIO', '#451a03', '#fdba74', 8, 8);
    buildings.push({ x, z: z - 3, w: 24, d: 20, h: 9, authored: true, label: 'Cafes' });
  }

  // 17. WESTGATE APARTMENTS (3,9) - GLB + Twin Towers
  {
    const x = blockCenter(3);
    const z = blockCenter(9);
    const aptMat = new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.7 });
    addBox(x - 14, 14, z - 8, 16, 28, 18, aptMat);
    addBox(x + 14, 18, z - 6, 16, 36, 18, aptMat);
    lmSign(3, 9, 'APARTMENTS', 'WESTGATE RESIDENCES', '#064e3b', '#34d399', 10, 12);
    buildings.push({ x, z: z - 7, w: 44, d: 20, h: 36, authored: true, label: 'Apartments' });
  }

  // 18. STADIUM (10,3)
  const stadX = blockCenter(10);
  const stadZ = blockCenter(3);
  const stadiumPos = new THREE.Vector3(stadX, 0.4, stadZ);
  {
    const ring = new THREE.Mesh(
      new THREE.CylinderGeometry(24, 26, 17, 36, 1, true),
      new THREE.MeshStandardMaterial({
        color: 0xb0b8c4,
        roughness: 0.65,
        metalness: 0.2,
        side: THREE.DoubleSide,
      })
    );
    ring.position.set(stadX, 8.7, stadZ);
    ring.scale.z = 0.72;
    ring.castShadow = !isSoftwareGl;
    scene.add(ring);

    const field = new THREE.Mesh(
      new THREE.CircleGeometry(22, 32),
      new THREE.MeshStandardMaterial({ color: 0x2b6e35, roughness: 0.9 })
    );
    field.rotation.x = -Math.PI / 2;
    field.position.set(stadX, 0.32, stadZ);
    field.scale.y = 0.72;
    field.receiveShadow = true;
    scene.add(field);

    buildings.push({ x: stadX, z: stadZ, w: 50, d: 36, h: 17, authored: true, label: 'Stadium' });
    colliders.push({
      x0: stadX - 26,
      z0: stadZ - 19,
      x1: stadX + 26,
      z1: stadZ + 19,
      h: 17.2,
      walkable: false,
    });
  }

  // 19. CENTRAL PARK (6,7)
  const parkX = blockCenter(6);
  const parkZ = blockCenter(7);
  {
    const lawn = new THREE.Mesh(new THREE.CircleGeometry(26, 36), grassMat);
    lawn.rotation.x = -Math.PI / 2;
    lawn.position.set(parkX, 0.27, parkZ);
    lawn.receiveShadow = true;
    scene.add(lawn);
    parks.push(new THREE.Vector3(parkX, 0.3, parkZ));

    const basin = new THREE.Mesh(
      new THREE.CylinderGeometry(5.5, 6.0, 0.9, 20),
      new THREE.MeshStandardMaterial({ color: 0x9ca3af, roughness: 0.65 })
    );
    basin.position.set(parkX, 0.65, parkZ);
    scene.add(basin);

    const pool = new THREE.Mesh(
      new THREE.CircleGeometry(4.8, 20),
      new THREE.MeshStandardMaterial({ color: 0x2299cc, roughness: 0.12, metalness: 0.45 })
    );
    pool.rotation.x = -Math.PI / 2;
    pool.position.set(parkX, 1.12, parkZ);
    scene.add(pool);

    for (let a = 0; a < 8; a++) {
      const ang = (a / 8) * Math.PI * 2;
      treePositions.push({
        x: parkX + Math.cos(ang) * 18,
        z: parkZ + Math.sin(ang) * 18,
        s: 1.05,
      });
    }
  }

  // ---- STREET LAMPS ----
  for (let i = 0; i <= N; i += 2) {
    for (let j = 0; j <= N; j += 2) {
      lampPositions.push({
        x: roadCenter(i) + ROAD / 2 + 1.2,
        z: roadCenter(j) + ROAD / 2 + 1.2,
      });
    }
  }

  // ---- INSTANCED TREES ----
  if (treePositions.length > 0) {
    const trunkGeo = new THREE.CylinderGeometry(0.22, 0.32, 1.8, 6);
    const trunkMat = new THREE.MeshStandardMaterial({ color: 0x5a4128, roughness: 0.92 });
    const leafGeo = new THREE.ConeGeometry(1.8, 3.8, 7);
    const leafMat = new THREE.MeshStandardMaterial({ color: 0x35622a, roughness: 0.84 });

    const trunks = new THREE.InstancedMesh(trunkGeo, trunkMat, treePositions.length);
    const leaves = new THREE.InstancedMesh(leafGeo, leafMat, treePositions.length);
    const tint = new THREE.Color();
    treePositions.forEach((tp, idx) => {
      dummy.position.set(tp.x, 0.9 * tp.s + 0.2, tp.z);
      dummy.rotation.set(0, idx * 0.7, 0);
      dummy.scale.setScalar(tp.s);
      dummy.updateMatrix();
      trunks.setMatrixAt(idx, dummy.matrix);

      dummy.position.set(tp.x, 3.3 * tp.s + 0.2, tp.z);
      dummy.updateMatrix();
      leaves.setMatrixAt(idx, dummy.matrix);
      tint.setHSL(0.29 + ((idx % 5) - 2) * 0.015, 0.42, 0.26 + (idx % 3) * 0.03);
      leaves.setColorAt(idx, tint);

      colliders.push({
        x0: tp.x - 0.45,
        z0: tp.z - 0.45,
        x1: tp.x + 0.45,
        z1: tp.z + 0.45,
        h: 4.5,
      });
    });
    trunks.computeBoundingSphere();
    leaves.computeBoundingSphere();
    scene.add(trunks, leaves);
  }

  // ---- INSTANCED SEA SIDE PALMS ----
  if (palmPositions.length > 0) {
    const pTrunkGeo = new THREE.CylinderGeometry(0.18, 0.34, 6.2, 6);
    const pTrunkMat = new THREE.MeshStandardMaterial({ color: 0x7c5a3a, roughness: 0.9 });
    const pCrownGeo = new THREE.ConeGeometry(2.8, 1.8, 7);
    const pCrownMat = new THREE.MeshStandardMaterial({ color: 0x2f8545, roughness: 0.8 });

    const pTrunks = new THREE.InstancedMesh(pTrunkGeo, pTrunkMat, palmPositions.length);
    const pCrowns = new THREE.InstancedMesh(pCrownGeo, pCrownMat, palmPositions.length);
    palmPositions.forEach((pp, idx) => {
      dummy.position.set(pp.x, 3.1 * pp.s, pp.z);
      dummy.rotation.set(0.06, idx * 0.8, 0);
      dummy.scale.setScalar(pp.s);
      dummy.updateMatrix();
      pTrunks.setMatrixAt(idx, dummy.matrix);

      dummy.position.set(pp.x, 6.3 * pp.s, pp.z);
      dummy.rotation.set(0, idx * 0.8, 0);
      dummy.updateMatrix();
      pCrowns.setMatrixAt(idx, dummy.matrix);
    });
    pTrunks.computeBoundingSphere();
    pCrowns.computeBoundingSphere();
    scene.add(pTrunks, pCrowns);
  }

  // ---- INSTANCED BEACH UMBRELLAS ----
  if (umbrellaPositions.length > 0) {
    const uPoleGeo = new THREE.CylinderGeometry(0.06, 0.06, 2.5, 5);
    const uPoleMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.5 });
    const uTopGeo = new THREE.ConeGeometry(2.1, 0.9, 8);
    const uTopMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.6 });

    const uPoles = new THREE.InstancedMesh(uPoleGeo, uPoleMat, umbrellaPositions.length);
    const uTops = new THREE.InstancedMesh(uTopGeo, uTopMat, umbrellaPositions.length);
    const c = new THREE.Color();
    umbrellaPositions.forEach((up, idx) => {
      dummy.position.set(up.x, 1.45, up.z);
      dummy.rotation.set(0, idx * 0.5, 0.06);
      dummy.scale.setScalar(1);
      dummy.updateMatrix();
      uPoles.setMatrixAt(idx, dummy.matrix);

      dummy.position.set(up.x, 2.75, up.z);
      dummy.updateMatrix();
      uTops.setMatrixAt(idx, dummy.matrix);
      c.setHex(up.color);
      uTops.setColorAt(idx, c);
    });
    uPoles.computeBoundingSphere();
    uTops.computeBoundingSphere();
    scene.add(uPoles, uTops);
  }

  // ---- INSTANCED ROOFTOP AC, ANTENNAS & STREET LAMPS ----
  if (acPositions.length > 0) {
    const acInst = new THREE.InstancedMesh(
      new THREE.BoxGeometry(2.2, 1.4, 2.2),
      new THREE.MeshStandardMaterial({ color: 0x565a62, roughness: 0.75, metalness: 0.3 }),
      acPositions.length
    );
    acPositions.forEach((p, idx) => {
      dummy.position.set(p.x, p.y, p.z);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.setScalar(1);
      dummy.updateMatrix();
      acInst.setMatrixAt(idx, dummy.matrix);
    });
    acInst.computeBoundingSphere();
    scene.add(acInst);
  }
  if (antPositions.length > 0) {
    const antInst = new THREE.InstancedMesh(
      new THREE.CylinderGeometry(0.08, 0.1, 7, 5),
      new THREE.MeshStandardMaterial({ color: 0x737982, roughness: 0.45, metalness: 0.6 }),
      antPositions.length
    );
    antPositions.forEach((p, idx) => {
      dummy.position.set(p.x, p.y, p.z);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.setScalar(1);
      dummy.updateMatrix();
      antInst.setMatrixAt(idx, dummy.matrix);
    });
    antInst.computeBoundingSphere();
    scene.add(antInst);
  }
  if (lampPositions.length > 0) {
    const poles = new THREE.InstancedMesh(
      new THREE.CylinderGeometry(0.11, 0.15, 5.4, 6),
      new THREE.MeshStandardMaterial({ color: 0x262930, roughness: 0.5, metalness: 0.6 }),
      lampPositions.length
    );
    const bulbs = new THREE.InstancedMesh(
      new THREE.SphereGeometry(0.32, 8, 6),
      new THREE.MeshStandardMaterial({
        color: 0xffe0a3,
        emissive: 0xffb347,
        emissiveIntensity: 1.4,
      }),
      lampPositions.length
    );
    lampPositions.forEach((lp, idx) => {
      dummy.position.set(lp.x, 2.7, lp.z);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.setScalar(1);
      dummy.updateMatrix();
      poles.setMatrixAt(idx, dummy.matrix);

      dummy.position.set(lp.x, 5.5, lp.z);
      dummy.updateMatrix();
      bulbs.setMatrixAt(idx, dummy.matrix);
    });
    poles.computeBoundingSphere();
    bulbs.computeBoundingSphere();
    scene.add(poles, bulbs);
  }

  // ---- AUTHORED GLB HARBOUR / FLAMINGO DISTRICT (centered at 152, 0) ----
  const authoredPlacements = getAuthoredPlacements();
  const authoredGroup = new THREE.Group();
  authoredGroup.name = 'AuthoredDistrict';
  scene.add(authoredGroup);

  const authoredRoadMat = new THREE.MeshStandardMaterial({
    map: asphalt.map,
    normalMap: asphalt.normalMap,
    roughnessMap: asphalt.roughnessMap,
    roughness: 0.96,
    metalness: 0,
    envMapIntensity: 0.35,
  });
  env.roadMats.push(authoredRoadMat);

  const placeholderMat = new THREE.MeshStandardMaterial({ color: 0x8b95a5, roughness: 0.85 });

  for (const placement of authoredPlacements) {
    const def = WORLD_ASSETS[placement.assetId];
    if (!def) continue;

    const root = new THREE.Group();
    root.position.set(...placement.position);
    root.rotation.y = placement.rotationY;
    if (placement.scale) root.scale.set(...placement.scale);
    authoredGroup.add(root);

    const sx = placement.scale?.[0] ?? 1;
    const sy = placement.scale?.[1] ?? 1;
    const sz = placement.scale?.[2] ?? 1;
    const cos = Math.round(Math.cos(placement.rotationY));
    const sin = Math.round(Math.sin(placement.rotationY));

    for (const box of def.collision.boxes) {
      const pts = [
        [box.min[0] * sx, box.min[2] * sz],
        [box.max[0] * sx, box.max[2] * sz],
      ];
      const wx = pts.map(([lx, lz]) => placement.position[0] + lx * cos + lz * sin);
      const wz = pts.map(([lx, lz]) => placement.position[2] - lx * sin + lz * cos);
      colliders.push({
        x0: Math.min(wx[0], wx[1]),
        x1: Math.max(wx[0], wx[1]),
        z0: Math.min(wz[0], wz[1]),
        z1: Math.max(wz[0], wz[1]),
        y0: placement.position[1] + box.min[1] * sy,
        h: placement.position[1] + box.max[1] * sy,
        roofY: placement.position[1] + box.max[1] * sy,
        step: box.step === true || box.max[1] <= 0.16,
        walkable: box.walkable !== false,
      });
    }

    if (!placement.road && def.bounds.max[1] > 3) {
      const bw = (def.bounds.max[0] - def.bounds.min[0]) * sx;
      const bd = (def.bounds.max[2] - def.bounds.min[2]) * sz;
      buildings.push({
        x: placement.position[0],
        z: placement.position[2],
        w: Math.abs(cos) > 0.5 ? bw : bd,
        d: Math.abs(cos) > 0.5 ? bd : bw,
        h: def.bounds.max[1],
        authored: true,
        label: placement.id,
      });
    }

    const placeholder = new THREE.Group();
    if (!placement.road && def.bounds.max[1] > 2) {
      const firstBox = def.collision.boxes[0];
      if (firstBox) {
        const pw = firstBox.max[0] - firstBox.min[0];
        const ph = firstBox.max[1] - firstBox.min[1];
        const pd = firstBox.max[2] - firstBox.min[2];
        const m = new THREE.Mesh(new THREE.BoxGeometry(pw, ph, pd), placeholderMat);
        m.position.set(
          (firstBox.min[0] + firstBox.max[0]) * 0.5,
          (firstBox.min[1] + firstBox.max[1]) * 0.5,
          (firstBox.min[2] + firstBox.max[2]) * 0.5
        );
        placeholder.add(m);
      }
    }
    root.add(placeholder);

    void assets
      .cloneStatic(def.url, false)
      .then((model) => {
        model.traverse((obj) => {
          const mesh = obj as THREE.Mesh;
          if (!mesh.isMesh) return;
          mesh.castShadow = !isSoftwareGl && !placement.road;
          mesh.receiveShadow = true;
          const swapAsphalt = (mat: THREE.Material) =>
            mat?.name === 'OC_Asphalt' ? authoredRoadMat : mat;
          if (Array.isArray(mesh.material)) {
            mesh.material = mesh.material.map(swapAsphalt);
          } else if (mesh.material) {
            mesh.material = swapAsphalt(mesh.material);
          }
        });
        if (def.poses) {
          for (const [nodeName, rot] of Object.entries(def.poses)) {
            const node = model.getObjectByName(nodeName);
            if (node) node.rotation.y = rot;
          }
        }
        attachLod(model, [0, 95, 220]);
        root.add(model);
        placeholder.visible = false;
      })
      .catch((err) => {
        console.warn('Authored asset fallback:', placement.id, err);
      });
  }

  // ---- SHOWROOM (7,6) & NITRO STATION (7,7) ----
  const showroomPos = new THREE.Vector3(blockCenter(7), 0.24, blockCenter(6));
  const nitroPos = new THREE.Vector3(blockCenter(7), 0.24, blockCenter(7));
  lmSign(7, 6, 'CAR SHOWROOM', 'APEX EXOTIC MOTORS', '#0f172a', '#fbbf24', 9.5, 12);
  buildings.push({ x: showroomPos.x, z: showroomPos.z, w: 20, d: 15, h: 7, authored: true, label: 'Car Showroom' });

  const worldResult: CityWorld = {
    grid,
    buildings,
    roadXs,
    roadZs,
    helipads,
    parks,
    spirePos,
    stadiumPos,
    showroomPos,
    nitroPos,
    waterMesh,
    update(time, dt, playerPos) {
      waterMesh.position.y = WATER_Y + Math.sin(time * 1.4) * 0.06;

      const distShowroom = Math.hypot(
        playerPos.x - showroomPos.x,
        playerPos.z - (showroomPos.z + 8)
      );
      const openDoors = distShowroom < 6.5;
      if (worldResult.showroomDoorL) {
        worldResult.showroomDoorL.rotation.y = THREE.MathUtils.damp(
          worldResult.showroomDoorL.rotation.y,
          openDoors ? -1.4 : 0,
          6,
          dt
        );
      }
      if (worldResult.showroomDoorR) {
        worldResult.showroomDoorR.rotation.y = THREE.MathUtils.damp(
          worldResult.showroomDoorR.rotation.y,
          openDoors ? 1.4 : 0,
          6,
          dt
        );
      }
    },
  };

  void assets
    .cloneStatic(CHARACTER_GLBS.showroom, false)
    .then((model) => {
      model.position.copy(showroomPos);
      model.traverse((obj) => {
        const mesh = obj as THREE.Mesh;
        if (mesh.isMesh) {
          mesh.castShadow = !isSoftwareGl;
          mesh.receiveShadow = true;
        }
        if (/^Door_L/.test(obj.name)) worldResult.showroomDoorL = obj;
        if (/^Door_R/.test(obj.name)) worldResult.showroomDoorR = obj;
      });
      scene.add(model);
      colliders.push({
        x0: showroomPos.x - 10,
        x1: showroomPos.x + 10,
        z0: showroomPos.z - 8,
        z1: showroomPos.z + 7,
        h: 7,
      });
    })
    .catch(() => {});

  void assets
    .cloneStatic(CHARACTER_GLBS.nitroStation, false)
    .then((model) => {
      model.position.copy(nitroPos);
      model.traverse((obj) => {
        const mesh = obj as THREE.Mesh;
        if (mesh.isMesh) {
          mesh.castShadow = !isSoftwareGl;
          mesh.receiveShadow = true;
        }
      });
      scene.add(model);
      colliders.push({
        x0: nitroPos.x - 4,
        x1: nitroPos.x + 4,
        z0: nitroPos.z - 3,
        z1: nitroPos.z + 3,
        h: 4,
      });
    })
    .catch(() => {});

  grid.invalidate();
  return worldResult;
}
