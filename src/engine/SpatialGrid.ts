import * as THREE from 'three';

export interface ColliderBox {
  x0: number;
  z0: number;
  x1: number;
  z1: number;
  h: number;
  y0?: number;
  roofY?: number;
  walkable?: boolean;
  step?: boolean;
  dynamic?: boolean;
}

const GRID_CELL = 24;

export class SpatialGrid {
  private cells = new Map<number, ColliderBox[]>();
  private dynamic: ColliderBox[] = [];
  private colliders: ColliderBox[];
  private dirty = true;

  constructor(colliders: ColliderBox[] = []) {
    this.colliders = colliders;
  }

  add(box: ColliderBox): void {
    this.colliders.push(box);
    this.dirty = true;
  }

  addMany(boxes: ColliderBox[]): void {
    for (let i = 0; i < boxes.length; i++) {
      this.colliders.push(boxes[i]);
    }
    this.dirty = true;
  }

  invalidate(): void {
    this.dirty = true;
  }

  getAll(): ColliderBox[] {
    return this.colliders;
  }

  private cellKey(ix: number, iz: number): number {
    return ix * 100000 + iz;
  }

  private rebuild(): void {
    this.cells.clear();
    this.dynamic.length = 0;
    for (let i = 0; i < this.colliders.length; i++) {
      const c = this.colliders[i];
      if (c.dynamic) {
        this.dynamic.push(c);
        continue;
      }
      const x0 = Math.floor(c.x0 / GRID_CELL);
      const x1 = Math.floor(c.x1 / GRID_CELL);
      const z0 = Math.floor(c.z0 / GRID_CELL);
      const z1 = Math.floor(c.z1 / GRID_CELL);
      for (let ix = x0; ix <= x1; ix++) {
        for (let iz = z0; iz <= z1; iz++) {
          const k = this.cellKey(ix, iz);
          let bucket = this.cells.get(k);
          if (!bucket) {
            bucket = [];
            this.cells.set(k, bucket);
          }
          bucket.push(c);
        }
      }
    }
    this.dirty = false;
  }

  query(x: number, z: number, radius: number, out: ColliderBox[]): ColliderBox[] {
    if (this.dirty) this.rebuild();
    out.length = 0;
    const x0 = Math.floor((x - radius) / GRID_CELL);
    const x1 = Math.floor((x + radius) / GRID_CELL);
    const z0 = Math.floor((z - radius) / GRID_CELL);
    const z1 = Math.floor((z + radius) / GRID_CELL);

    for (let i = 0; i < this.dynamic.length; i++) {
      out.push(this.dynamic[i]);
    }
    for (let ix = x0; ix <= x1; ix++) {
      for (let iz = z0; iz <= z1; iz++) {
        const bucket = this.cells.get(this.cellKey(ix, iz));
        if (!bucket) continue;
        for (let b = 0; b < bucket.length; b++) {
          const c = bucket[b];
          if (!out.includes(c)) out.push(c);
        }
      }
    }
    return out;
  }

  private _queryBuf: ColliderBox[] = [];

  resolveCircle(
    pos: THREE.Vector3,
    r: number,
    maxY = -Infinity,
    height = 1.8
  ): { nx: number; nz: number } | null {
    const feet = Number.isFinite(maxY) ? maxY : pos.y;
    const head = feet + Math.max(0, height);
    let hit: { nx: number; nz: number } | null = null;
    const nearby = this.query(pos.x, pos.z, r + 1, this._queryBuf);

    for (let i = 0; i < nearby.length; i++) {
      const c = nearby[i];
      if (maxY > c.h) continue;
      if (c.y0 !== undefined && head <= c.y0 + 0.001) continue;
      if (c.step && (c.roofY ?? c.h) <= feet + 0.35) continue;

      const cx = Math.max(c.x0, Math.min(pos.x, c.x1));
      const cz = Math.max(c.z0, Math.min(pos.z, c.z1));
      const dx = pos.x - cx;
      const dz = pos.z - cz;
      const d2 = dx * dx + dz * dz;
      if (d2 >= r * r) continue;

      const d = Math.sqrt(d2);
      if (d < 1e-4) {
        const px = Math.min(pos.x - c.x0, c.x1 - pos.x) + r;
        const pz = Math.min(pos.z - c.z0, c.z1 - pos.z) + r;
        if (px < pz) {
          const sign = pos.x - c.x0 < c.x1 - pos.x ? -1 : 1;
          pos.x += sign * px;
          hit = { nx: sign, nz: 0 };
        } else {
          const sign = pos.z - c.z0 < c.z1 - pos.z ? -1 : 1;
          pos.z += sign * pz;
          hit = { nx: 0, nz: sign };
        }
      } else {
        const nx = dx / d;
        const nz = dz / d;
        pos.x += nx * (r - d);
        pos.z += nz * (r - d);
        hit = { nx, nz };
      }
    }
    return hit;
  }

  groundHeight(pos: THREE.Vector3, pad = 0.1, probeY = pos.y): number {
    let g = 0;
    const nearby = this.query(pos.x, pos.z, pad + 0.5, this._queryBuf);
    for (let i = 0; i < nearby.length; i++) {
      const c = nearby[i];
      if (pos.x < c.x0 - pad || pos.x > c.x1 + pad || pos.z < c.z0 - pad || pos.z > c.z1 + pad) {
        continue;
      }
      if (c.walkable === false) continue;
      const top = c.roofY ?? c.h - 0.3;
      if (top > g && probeY >= top - 0.5) g = top;
    }
    return g;
  }

  pointBlocked(pos: THREE.Vector3, pad = 0.3): boolean {
    const nearby = this.query(pos.x, pos.z, pad + 0.5, this._queryBuf);
    for (let i = 0; i < nearby.length; i++) {
      const c = nearby[i];
      if (pos.y > c.h || (c.y0 !== undefined && pos.y < c.y0)) continue;
      if (pos.x > c.x0 - pad && pos.x < c.x1 + pad && pos.z > c.z0 - pad && pos.z < c.z1 + pad) {
        return true;
      }
    }
    return false;
  }

  /** Find closest high building anchor along a ray for web-swing grappling */
  findGrappleAnchor(
    origin: THREE.Vector3,
    dir: THREE.Vector3,
    maxDist = 85
  ): THREE.Vector3 | null {
    let bestScore = Infinity;
    let bestPoint: THREE.Vector3 | null = null;
    for (let i = 0; i < this.colliders.length; i++) {
      const c = this.colliders[i];
      if (c.h < 10) continue;
      const cx = (c.x0 + c.x1) * 0.5;
      const cz = (c.z0 + c.z1) * 0.5;
      const anchorY = Math.min(c.h - 1.5, Math.max(origin.y + 8, 18));
      const dx = cx - origin.x;
      const dy = anchorY - origin.y;
      const dz = cz - origin.z;
      const dist = Math.hypot(dx, dy, dz);
      if (dist < 10 || dist > maxDist) continue;
      const dot = (dx * dir.x + dy * dir.y + dz * dir.z) / dist;
      if (dot < 0.25) continue;
      const score = dist * (1.2 - dot);
      if (score < bestScore) {
        bestScore = score;
        const edgeX = Math.max(c.x0, Math.min(origin.x, c.x1));
        const edgeZ = Math.max(c.z0, Math.min(origin.z, c.z1));
        bestPoint = new THREE.Vector3(edgeX, anchorY, edgeZ);
      }
    }
    return bestPoint;
  }
}
