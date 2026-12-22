import * as THREE from 'three';

/**
 * 절차적 PBR 텍스처 생성기 — AI 텍스처가 들어오기 전까지 쓰는 "임시 아트".
 * 높이장(height)·밝기(albedo 배수)·거칠기를 캔버스에 그리고, 높이에서 노멀맵을 뽑는다.
 * 모두 가장자리가 이어지게(seamless) 그려서 반복 타일링해도 이음새가 없다.
 */

export type ProcKind = 'panels' | 'panelsFine' | 'armor' | 'fabric' | 'sandstone';

export interface ProcTextures {
  albedo: THREE.Texture;
  normal: THREE.Texture;
  roughness: THREE.Texture;
}

const S = 512;
const cache = new Map<ProcKind, ProcTextures>();

export function getProcTextures(kind: ProcKind): ProcTextures {
  let t = cache.get(kind);
  if (!t) {
    t = build(kind);
    cache.set(kind, t);
  }
  return t;
}

// ───────────────────────────────────────── field & helpers
class Field {
  h = new Float32Array(S * S).fill(0.5);
  a = new Float32Array(S * S).fill(1);
  r = new Float32Array(S * S).fill(0.85);

  idx(x: number, y: number) {
    return (((y % S) + S) % S) * S + (((x % S) + S) % S);
  }
  rect(x0: number, y0: number, w: number, h: number, fn: (i: number) => void) {
    for (let y = y0; y < y0 + h; y++) for (let x = x0; x < x0 + w; x++) fn(this.idx(x, y));
  }
  disc(cx: number, cy: number, rad: number, fn: (i: number, t: number) => void) {
    const R = Math.ceil(rad);
    for (let y = -R; y <= R; y++)
      for (let x = -R; x <= R; x++) {
        const d = Math.hypot(x, y) / rad;
        if (d <= 1) fn(this.idx(Math.round(cx + x), Math.round(cy + y)), d);
      }
  }
}

function rng(seed: number) {
  let s = seed;
  return () => (s = (s * 16807) % 2147483647) / 2147483647;
}

/** 타일링되는 value noise + fbm */
function fbm(rand: () => number) {
  const layer = (cells: number) => {
    const g = Float32Array.from({ length: cells * cells }, () => rand());
    const v = (i: number, j: number) => g[(((j % cells) + cells) % cells) * cells + (((i % cells) + cells) % cells)];
    return (x: number, y: number) => {
      const fx = (x / S) * cells, fy = (y / S) * cells;
      const x0 = Math.floor(fx), y0 = Math.floor(fy);
      let tx = fx - x0, ty = fy - y0;
      tx = tx * tx * (3 - 2 * tx);
      ty = ty * ty * (3 - 2 * ty);
      const a = v(x0, y0) + (v(x0 + 1, y0) - v(x0, y0)) * tx;
      const b = v(x0, y0 + 1) + (v(x0 + 1, y0 + 1) - v(x0, y0 + 1)) * tx;
      return a + (b - a) * ty;
    };
  };
  const L = [layer(4), layer(8), layer(16), layer(48)];
  return (x: number, y: number) => L[0](x, y) * 0.45 + L[1](x, y) * 0.25 + L[2](x, y) * 0.18 + L[3](x, y) * 0.12;
}

// ───────────────────────────────────────── patterns
interface PanelOpts {
  minSize: number;
  maxDepth: number;
  seam: number;
  rivets: boolean;
  vents: boolean;
}

function panels(f: Field, rand: () => number, o: PanelOpts) {
  const panel = (x: number, y: number, w: number, h: number) => {
    const lift = (rand() - 0.5) * 0.08;
    const bright = 0.88 + rand() * 0.12;
    const rough = 0.78 + rand() * 0.22;
    f.rect(x, y, w, h, (i) => {
      f.h[i] = 0.5 + lift;
      f.a[i] = bright;
      f.r[i] = rough;
    });
    // 이음새는 위·왼쪽만: 이웃 패널과 공유되므로 모든 경계가 한 번씩 그려진다
    const seam = (i: number) => {
      f.h[i] = 0.08;
      f.a[i] = 0.42;
      f.r[i] = 1;
    };
    f.rect(x, y, w, o.seam, seam);
    f.rect(x, y, o.seam, h, seam);

    if (o.rivets && rand() < 0.45 && w > 30 && h > 30) {
      const rivet = (cx: number, cy: number) =>
        f.disc(cx, cy, 1.6, (i, t) => {
          f.h[i] = 0.5 + lift + 0.3 * (1 - t);
          f.a[i] = 0.78;
          f.r[i] = 0.55;
        });
      for (let px = x + 7; px < x + w - 4; px += 11) {
        rivet(px, y + 6);
        rivet(px, y + h - 5);
      }
    }
    if (o.vents && w > 70 && h > 44 && rand() < 0.16) {
      for (let vy = y + 12; vy < y + h - 12; vy += 6)
        f.rect(x + 12, vy, w - 24, 3, (i) => {
          f.h[i] = 0.12;
          f.a[i] = 0.35;
        });
    } else if (w > 50 && h > 50 && rand() < 0.12) {
      // 점검 해치: 안쪽 사각 홈
      const ix = x + 8, iy = y + 8, iw = Math.min(w - 16, 40 + rand() * 40), ih = Math.min(h - 16, 30 + rand() * 30);
      const groove = (i: number) => {
        f.h[i] = 0.2;
        f.a[i] = 0.6;
      };
      f.rect(ix, iy, iw | 0, 1, groove);
      f.rect(ix, iy + (ih | 0), iw | 0, 1, groove);
      f.rect(ix, iy, 1, ih | 0, groove);
      f.rect(ix + (iw | 0), iy, 1, (ih | 0) + 1, groove);
    }
  };

  const split = (x: number, y: number, w: number, h: number, d: number) => {
    const canV = w >= o.minSize * 2, canH = h >= o.minSize * 2;
    if (d >= o.maxDepth || (!canV && !canH) || (d > 1 && rand() < 0.22)) return panel(x, y, w, h);
    const vertical = canV && (!canH || w > h || (w === h && rand() < 0.5));
    if (vertical) {
      const c = Math.round(w * (0.3 + rand() * 0.4));
      split(x, y, c, h, d + 1);
      split(x + c, y, w - c, h, d + 1);
    } else {
      const c = Math.round(h * (0.3 + rand() * 0.4));
      split(x, y, w, c, d + 1);
      split(x, y + c, w, h - c, d + 1);
    }
  };
  split(0, 0, S, S, 0);
}

function grime(f: Field, rand: () => number, amount: number) {
  const n = fbm(rand);
  const n2 = fbm(rand);
  for (let y = 0; y < S; y++)
    for (let x = 0; x < S; x++) {
      const i = y * S + x;
      const g = n(x, y);
      f.a[i] *= 1 - amount + amount * g * 1.2;
      f.r[i] = Math.min(1, f.r[i] * (0.8 + 0.4 * n2(x, y)));
    }
}

function scratches(f: Field, rand: () => number, count: number) {
  for (let k = 0; k < count; k++) {
    let x = rand() * S, y = rand() * S;
    const a = rand() * Math.PI * 2, len = 8 + rand() * 40;
    for (let s = 0; s < len; s++) {
      x += Math.cos(a);
      y += Math.sin(a);
      const i = f.idx(Math.round(x), Math.round(y));
      f.a[i] = Math.min(1.1, f.a[i] + 0.12);
      f.r[i] *= 0.6;
      f.h[i] -= 0.03;
    }
  }
}

function fabric(f: Field, rand: () => number) {
  const n = fbm(rand);
  for (let y = 0; y < S; y++)
    for (let x = 0; x < S; x++) {
      const i = y * S + x;
      const weave = Math.sin((x * Math.PI) / 2) * Math.sin((y * Math.PI) / 2);
      f.h[i] = 0.5 + 0.05 * weave;
      f.a[i] = 0.9 + 0.06 * weave + 0.08 * (n(x, y) - 0.5);
      f.r[i] = 0.92 + 0.08 * n(x, y);
    }
  // 누빔 이음선 + 바느질 점선
  for (let row = 0; row < S; row += 128) {
    f.rect(0, row, S, 3, (i) => {
      f.h[i] = 0.32;
      f.a[i] = 0.82;
    });
    for (let x = 0; x < S; x += 8) {
      for (const off of [-5, 7]) f.rect(x, row + off, 4, 1, (i) => (f.h[i] = 0.62));
    }
  }
}

/** 사암: 물결치는 지층, 얽은 구멍, 갈라진 금. */
function sandstone(f: Field, rand: () => number) {
  const warp = fbm(rand), grain = fbm(rand), blotch = fbm(rand);
  // 세로로 이어지는 층: 주기가 S의 약수인 파동만 더해 이음새가 없다
  const waves = [3, 7, 13, 29].map((k) => ({ k, ph: rand() * 6.28, w: 1 / Math.sqrt(k) }));
  for (let y = 0; y < S; y++)
    for (let x = 0; x < S; x++) {
      const i = y * S + x;
      const yy = (y / S) * Math.PI * 2 + (warp(x, y) - 0.5) * 0.5;
      let layer = 0;
      for (const w of waves) layer += Math.sin(yy * w.k + w.ph) * w.w;
      const g = grain(x, y) - 0.5, speck = rand() - 0.5;
      f.h[i] = 0.5 + layer * 0.055 + g * 0.35 + speck * 0.03;
      f.a[i] = 0.84 + layer * 0.045 + (blotch(x, y) - 0.5) * 0.22 + speck * 0.07;
      f.r[i] = 0.9 + g * 0.2;
    }
  for (let k = 0; k < 420; k++) {
    const deep = 0.05 + rand() * 0.14;
    f.disc(rand() * S, rand() * S, 1 + rand() * rand() * 6, (i, t) => {
      f.h[i] -= deep * (1 - t * t);
      f.a[i] *= 1 - 0.25 * (1 - t);
    });
  }
  for (let k = 0; k < 5; k++) {
    let x = rand() * S, y = rand() * S, a = rand() * Math.PI * 2;
    for (let s = 0, n = 120 + rand() * 200; s < n; s++) {
      a += (rand() - 0.5) * 0.45;
      x += Math.cos(a);
      y += Math.sin(a);
      f.disc(x, y, 1.1, (i, t) => {
        f.h[i] = Math.min(f.h[i], 0.28 + 0.2 * t);
        f.a[i] = Math.min(f.a[i], 0.66 + 0.15 * t);
      });
    }
  }
}

// ───────────────────────────────────────── build
function build(kind: ProcKind): ProcTextures {
  const f = new Field();
  let normalStrength = 6;
  switch (kind) {
    case 'panels': {
      const rand = rng(101);
      panels(f, rand, { minSize: 40, maxDepth: 6, seam: 2, rivets: true, vents: true });
      grime(f, rand, 0.22);
      scratches(f, rand, 60);
      break;
    }
    case 'panelsFine': {
      const rand = rng(202);
      panels(f, rand, { minSize: 22, maxDepth: 7, seam: 2, rivets: true, vents: true });
      grime(f, rand, 0.3);
      break;
    }
    case 'armor': {
      const rand = rng(303);
      panels(f, rand, { minSize: 140, maxDepth: 2, seam: 3, rivets: false, vents: false });
      grime(f, rand, 0.12);
      scratches(f, rand, 120);
      normalStrength = 4;
      break;
    }
    case 'fabric': {
      const rand = rng(404);
      fabric(f, rand);
      normalStrength = 3;
      break;
    }
    case 'sandstone': {
      sandstone(f, rng(505));
      normalStrength = 5;
      break;
    }
  }
  return toTextures(f, normalStrength);
}

function toTextures(f: Field, strength: number): ProcTextures {
  const make = (fill: (d: Uint8ClampedArray) => void) => {
    const c = document.createElement('canvas');
    c.width = c.height = S;
    const ctx = c.getContext('2d')!;
    const img = ctx.createImageData(S, S);
    fill(img.data);
    ctx.putImageData(img, 0, 0);
    const t = new THREE.CanvasTexture(c);
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.anisotropy = 8;
    return t;
  };
  const gray = (src: Float32Array) => (d: Uint8ClampedArray) => {
    for (let i = 0; i < S * S; i++) {
      const v = Math.max(0, Math.min(255, src[i] * 255));
      d[i * 4] = d[i * 4 + 1] = d[i * 4 + 2] = v;
      d[i * 4 + 3] = 255;
    }
  };
  const normal = (d: Uint8ClampedArray) => {
    for (let y = 0; y < S; y++)
      for (let x = 0; x < S; x++) {
        // OpenGL 규약(G = +V = 이미지 위쪽)
        const nx = (f.h[f.idx(x - 1, y)] - f.h[f.idx(x + 1, y)]) * strength;
        const ny = (f.h[f.idx(x, y + 1)] - f.h[f.idx(x, y - 1)]) * strength;
        const inv = 1 / Math.hypot(nx, ny, 1);
        const i = (y * S + x) * 4;
        d[i] = (nx * inv * 0.5 + 0.5) * 255;
        d[i + 1] = (ny * inv * 0.5 + 0.5) * 255;
        d[i + 2] = (inv * 0.5 + 0.5) * 255;
        d[i + 3] = 255;
      }
  };
  return { albedo: make(gray(f.a)), normal: make(normal), roughness: make(gray(f.r)) };
}
