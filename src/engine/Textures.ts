import * as THREE from 'three';

function makeCanvas(size: number): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  return c;
}

function heightField(size: number, seed: number, octaves = 4, persistence = 0.55): Float32Array {
  let s = seed >>> 0;
  const rand = () => {
    s += 0x6d2b79f5;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const out = new Float32Array(size * size);
  let amp = 1;
  let ampSum = 0;

  for (let o = 0; o < octaves; o++) {
    const cells = 2 << o;
    const g = new Float32Array((cells + 1) * (cells + 1));
    for (let y = 0; y <= cells; y++) {
      for (let x = 0; x <= cells; x++) {
        const gx = x % cells;
        const gy = y % cells;
        g[y * (cells + 1) + x] = g[gy * (cells + 1) + gx] || rand();
      }
    }
    const step = size / cells;
    for (let y = 0; y < size; y++) {
      const fy = y / step;
      const iy = Math.floor(fy);
      const ty = fy - iy;
      const sy = ty * ty * (3 - 2 * ty);
      for (let x = 0; x < size; x++) {
        const fx = x / step;
        const ix = Math.floor(fx);
        const tx = fx - ix;
        const sx = tx * tx * (3 - 2 * tx);
        const a = g[iy * (cells + 1) + ix];
        const b = g[iy * (cells + 1) + ix + 1];
        const c = g[(iy + 1) * (cells + 1) + ix];
        const d = g[(iy + 1) * (cells + 1) + ix + 1];
        const v = a * (1 - sx) * (1 - sy) + b * sx * (1 - sy) + c * (1 - sx) * sy + d * sx * sy;
        out[y * size + x] += v * amp;
      }
    }
    ampSum += amp;
    amp *= persistence;
  }
  for (let i = 0; i < out.length; i++) out[i] /= ampSum;
  return out;
}

function normalFromHeight(h: Float32Array, size: number, strength = 2.4): THREE.CanvasTexture {
  const c = makeCanvas(size);
  const g = c.getContext('2d')!;
  const img = g.createImageData(size, size);
  const at = (x: number, y: number) => h[((y + size) % size) * size + ((x + size) % size)];
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const dx = (at(x + 1, y) - at(x - 1, y)) * strength;
      const dy = (at(x, y + 1) - at(x, y - 1)) * strength;
      let nx = -dx;
      let ny = -dy;
      let nz = 1;
      const inv = 1 / Math.hypot(nx, ny, nz);
      nx *= inv;
      ny *= inv;
      nz *= inv;
      const i = (y * size + x) * 4;
      img.data[i] = Math.round((nx * 0.5 + 0.5) * 255);
      img.data[i + 1] = Math.round((ny * 0.5 + 0.5) * 255);
      img.data[i + 2] = Math.round((nz * 0.5 + 0.5) * 255);
      img.data[i + 3] = 255;
    }
  }
  g.putImageData(img, 0, 0);
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.needsUpdate = true;
  return tex;
}

function grayTexture(fn: (i: number) => number, size: number): THREE.CanvasTexture {
  const c = makeCanvas(size);
  const g = c.getContext('2d')!;
  const img = g.createImageData(size, size);
  for (let i = 0; i < size * size; i++) {
    const v = Math.round(fn(i) * 255);
    img.data[i * 4] = img.data[i * 4 + 1] = img.data[i * 4 + 2] = v;
    img.data[i * 4 + 3] = 255;
  }
  g.putImageData(img, 0, 0);
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.needsUpdate = true;
  return tex;
}

export function asphaltPBR({ size = 256, seed = 104, anisotropy = 4 } = {}) {
  const h = heightField(size, seed, 5, 0.5);
  const c = makeCanvas(size);
  const g = c.getContext('2d')!;
  const img = g.createImageData(size, size);
  let s = (seed * 2654435761) >>> 0;
  const rand = () => {
    s = Math.imul(s ^ (s >>> 15), 2246822519);
    s = (s ^ (s >>> 13)) >>> 0;
    return s / 4294967296;
  };
  for (let i = 0; i < size * size; i++) {
    const hv = h[i];
    let base = 44 + hv * 32;
    if (rand() > 0.994) base += 20;
    const tint = base + (rand() - 0.5) * 6;
    img.data[i * 4] = tint;
    img.data[i * 4 + 1] = tint + 2;
    img.data[i * 4 + 2] = tint + 5;
    img.data[i * 4 + 3] = 255;
  }
  g.putImageData(img, 0, 0);
  const map = new THREE.CanvasTexture(c);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  map.anisotropy = anisotropy;

  const normalMap = normalFromHeight(h, size, 2.5);
  normalMap.anisotropy = anisotropy;

  const roughnessMap = grayTexture((i) => 0.96 - h[i] * 0.28, size);
  roughnessMap.anisotropy = anisotropy;
  return { map, normalMap, roughnessMap };
}

export function createBuildingFacadeTextures(base: string, seed: number) {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 512;
  const g = c.getContext('2d')!;
  const e = document.createElement('canvas');
  e.width = 256;
  e.height = 512;
  const ge = e.getContext('2d')!;

  let s = seed >>> 0;
  const rand = () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };

  g.fillStyle = base;
  g.fillRect(0, 0, 256, 512);
  ge.fillStyle = '#000';
  ge.fillRect(0, 0, 256, 512);

  for (let i = 0; i < 650; i++) {
    g.fillStyle = `rgba(${rand() < 0.5 ? '255,255,255' : '0,0,0'},${rand() * 0.045})`;
    g.fillRect(rand() * 256, rand() * 512, 3, 3);
  }

  const office = rand() < 0.5;
  const glassTints = ['#5a7186', '#516478', '#62798e', '#46586a', '#6a8298'];
  if (office) {
    for (let y = 14; y < 492; y += 26) {
      g.fillStyle = 'rgba(0,0,0,0.35)';
      g.fillRect(8, y - 2, 240, 20);
      for (let x = 10; x < 244; x += 20) {
        g.fillStyle = glassTints[(rand() * glassTints.length) | 0];
        g.fillRect(x, y, 17, 16);
        if (rand() < 0.42) {
          ge.fillStyle = '#f5a638';
          ge.fillRect(x, y, 17, 16);
        }
      }
      g.fillStyle = 'rgba(0,0,0,0.3)';
      g.fillRect(0, y + 19, 256, 3);
    }
  } else {
    for (let y = 16; y < 490; y += 30) {
      for (let x = 14; x < 236; x += 26) {
        g.fillStyle = 'rgba(0,0,0,0.4)';
        g.fillRect(x - 2, y - 2, 20, 24);
        g.fillStyle = glassTints[(rand() * glassTints.length) | 0];
        g.fillRect(x, y, 16, 20);
        if (rand() < 0.42) {
          ge.fillStyle = '#f5a638';
          ge.fillRect(x, y, 16, 20);
        }
        g.fillStyle = 'rgba(255,255,255,0.12)';
        g.fillRect(x - 2, y + 20, 20, 2);
      }
    }
  }

  g.fillStyle = 'rgba(0,0,0,0.28)';
  g.fillRect(0, 0, 256, 8);
  const grime = g.createLinearGradient(0, 512, 0, 430);
  grime.addColorStop(0, 'rgba(10,10,8,0.4)');
  grime.addColorStop(1, 'rgba(10,10,8,0)');
  g.fillStyle = grime;
  g.fillRect(0, 430, 256, 82);

  const map = new THREE.CanvasTexture(c);
  map.colorSpace = THREE.SRGBColorSpace;
  const emissiveMap = new THREE.CanvasTexture(e);
  emissiveMap.colorSpace = THREE.SRGBColorSpace;
  return { map, emissiveMap };
}

export function createHelipadTexture(): THREE.CanvasTexture {
  const c = makeCanvas(128);
  const g = c.getContext('2d')!;
  g.fillStyle = '#262b33';
  g.fillRect(0, 0, 128, 128);
  g.strokeStyle = '#f59e0b';
  g.lineWidth = 7;
  g.beginPath();
  g.arc(64, 64, 48, 0, Math.PI * 2);
  g.stroke();
  g.fillStyle = '#f59e0b';
  g.font = 'bold 62px sans-serif';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText('H', 64, 66);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createContactShadowTexture(): THREE.CanvasTexture {
  const c = makeCanvas(64);
  const g = c.getContext('2d')!;
  const grad = g.createRadialGradient(32, 32, 4, 32, 32, 32);
  grad.addColorStop(0, 'rgba(0,0,0,0.58)');
  grad.addColorStop(0.55, 'rgba(0,0,0,0.22)');
  grad.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = grad;
  g.fillRect(0, 0, 64, 64);
  const tex = new THREE.CanvasTexture(c);
  return tex;
}

export function createSignTexture(
  title: string,
  subtitle: string,
  bgHex = '#0f172a',
  accentHex = '#38bdf8'
): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 128;
  const g = c.getContext('2d')!;

  g.fillStyle = bgHex;
  g.fillRect(0, 0, 512, 128);

  g.strokeStyle = accentHex;
  g.lineWidth = 6;
  g.strokeRect(5, 5, 502, 118);

  g.fillStyle = '#f8fafc';
  g.font = 'bold 46px "Chakra Petch", sans-serif';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText(title, 256, subtitle ? 50 : 64, 476);

  if (subtitle) {
    g.fillStyle = accentHex;
    g.font = '600 22px "Plus Jakarta Sans", sans-serif';
    g.fillText(subtitle, 256, 94, 476);
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

