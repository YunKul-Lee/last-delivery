import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

/**
 * 두인 유적 조각 도구. 모두 순수 지오메트리(position·normal·uv·color)라 한 메시로 합칠 수 있다.
 * 좌표는 밑동 중심이 원점, +y가 위, +z가 정면. UV는 미터 단위(TILE m마다 텍스처 한 장).
 */
const TILE = 7;

type V3 = [number, number, number];
type Shape = (p: THREE.Vector3, u: number, v: number) => void;

/** 단면 고리: 중심 (x,y,z), 반지름 a·b, 모서리 지수 n(2=타원, 클수록 네모). */
export interface Ring {
  c: V3;
  a: number;
  b: number;
  n?: number;
}

const clamp01 = (x: number) => Math.min(1, Math.max(0, x));
const bump = (x: number, y: number, sx: number, sy: number) => Math.exp(-((x / sx) ** 2) - (y / sy) ** 2);

function hash(x: number, y: number, z: number) {
  const s = Math.sin(x * 127.1 + y * 311.7 + z * 74.7) * 43758.5453;
  return s - Math.floor(s);
}

/** 매끄러운 3차원 value noise, -1..1 */
export function noise3(x: number, y: number, z: number) {
  const xi = Math.floor(x), yi = Math.floor(y), zi = Math.floor(z);
  const s = (t: number) => t * t * (3 - 2 * t);
  const tx = s(x - xi), ty = s(y - yi), tz = s(z - zi);
  const l = THREE.MathUtils.lerp;
  const row = (j: number, k: number) => l(hash(xi, yi + j, zi + k), hash(xi + 1, yi + j, zi + k), tx);
  return l(l(row(0, 0), row(1, 0), ty), l(row(0, 1), row(1, 1), ty), tz) * 2 - 1;
}

/** 고리들을 부드럽게 이어 만든 통. axis는 고리가 쌓이는 방향(단면은 나머지 두 축). 양 끝은 막는다. */
export function loft(rings: Ring[], o: { axis?: 'y' | 'z'; seg?: number; steps?: number; shape?: Shape } = {}) {
  const seg = o.seg ?? 20;
  const rows = (rings.length - 1) * (o.steps ?? 3);
  const zAxis = o.axis === 'z';
  const pos: number[] = [], uv: number[] = [], idx: number[] = [];
  const size = Math.max(...rings.map((r) => r.a + r.b)) * Math.PI;
  const around = Math.max(1, Math.round(size / TILE));
  const curve = (f: number, get: (r: Ring) => number) => {
    const i = Math.min(rings.length - 2, Math.floor(f)), t = f - i;
    const p0 = get(rings[Math.max(0, i - 1)]), p1 = get(rings[i]), p2 = get(rings[i + 1]), p3 = get(rings[Math.min(rings.length - 1, i + 2)]);
    const m1 = (p2 - p0) / 2, m2 = (p3 - p1) / 2;
    const t2 = t * t, t3 = t2 * t;
    const v = (2 * t3 - 3 * t2 + 1) * p1 + (t3 - 2 * t2 + t) * m1 + (3 * t2 - 2 * t3) * p2 + (t3 - t2) * m2;
    // 튀지 않게 두 고리 사이 값으로 묶는다
    return Math.min(Math.max(p1, p2), Math.max(Math.min(p1, p2), v));
  };
  const p = new THREE.Vector3(), last = new THREE.Vector3();
  let len = 0;
  for (let j = 0; j <= rows; j++) {
    const f = (j / rows) * (rings.length - 1);
    const c = new THREE.Vector3(curve(f, (r) => r.c[0]), curve(f, (r) => r.c[1]), curve(f, (r) => r.c[2]));
    const a = curve(f, (r) => r.a), b = curve(f, (r) => r.b), e = 2 / curve(f, (r) => r.n ?? 2);
    if (j) len += c.distanceTo(last);
    last.copy(c);
    for (let i = 0; i <= seg; i++) {
      const th = ((i % seg) / seg) * Math.PI * 2;
      const s = Math.sin(th), k = Math.cos(th);
      const X = Math.sign(s) * Math.abs(s) ** e * a, Y = Math.sign(k) * Math.abs(k) ** e * b;
      if (zAxis) p.set(c.x + X, c.y - Y, c.z);
      else p.set(c.x + X, c.y, c.z + Y);
      o.shape?.(p, i / seg, j / rows);
      pos.push(p.x, p.y, p.z);
      uv.push((i / seg) * around, len / TILE);
    }
  }
  const w = seg + 1;
  for (let j = 0; j < rows; j++)
    for (let i = 0; i < seg; i++) {
      const q = j * w + i;
      idx.push(q, q + 1, q + w, q + 1, q + w + 1, q + w);
    }
  // 뚜껑: 가장자리 정점을 따로 두어 모서리가 뭉개지지 않는다
  for (const [row, flip] of [[0, true], [rows, false]] as const) {
    const start = pos.length / 3;
    const mid = new THREE.Vector3();
    for (let i = 0; i < seg; i++) {
      const q = (row * w + i) * 3;
      p.set(pos[q], pos[q + 1], pos[q + 2]);
      mid.add(p);
      pos.push(p.x, p.y, p.z);
      uv.push(p.x / TILE, (zAxis ? p.y : p.z) / TILE);
    }
    mid.divideScalar(seg);
    pos.push(mid.x, mid.y, mid.z);
    uv.push(mid.x / TILE, (zAxis ? mid.y : mid.z) / TILE);
    for (let i = 0; i < seg; i++) {
      const q = start + i, r = start + ((i + 1) % seg);
      idx.push(...(flip ? [r, q, start + seg] : [q, r, start + seg]));
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  // 옆면 이음매(첫 열·마지막 열)의 법선을 맞춘다
  const n = g.attributes.normal as THREE.BufferAttribute;
  for (let j = 0; j <= rows; j++) {
    const q = j * w, r = q + seg;
    p.set(n.getX(q) + n.getX(r), n.getY(q) + n.getY(r), n.getZ(q) + n.getZ(r)).normalize();
    n.setXYZ(q, p.x, p.y, p.z);
    n.setXYZ(r, p.x, p.y, p.z);
  }
  return g;
}

/** 모서리가 닳은 돌덩이. 밑면 중심이 원점. */
export function block(w: number, h: number, d: number, seed: number, wear = 0.12) {
  const r = Math.min(w, h, d) * 0.5;
  const e = Math.min(wear, r * 0.5);
  const at = (y: number, inset: number): Ring => ({ c: [0, y, 0], a: w / 2 - inset, b: d / 2 - inset, n: 14 });
  const g = loft([at(0, e), at(e, 0), at(h / 2, 0), at(h - e, 0), at(h, e)], {
    seg: 28,
    steps: 1,
    shape: (p) => {
      const k = noise3(p.x * 0.9 + seed, p.y * 0.9, p.z * 0.9 - seed) * e * 1.1;
      p.x += Math.sign(p.x) * Math.min(0, k);
      p.z += Math.sign(p.z) * Math.min(0, k);
    },
  });
  // 돌마다 무늬의 다른 자리를 쓴다
  const uv = g.attributes.uv as THREE.BufferAttribute;
  const du = hash(seed, 1, 0), dv = hash(seed, 2, 0);
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) + du, uv.getY(i) + dv);
  return g;
}

/** 깨진 돌 조각. 중심이 원점, 반지름 약 1. */
export function rubble(seed: number) {
  const g = new THREE.IcosahedronGeometry(1, 1);
  const p = g.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < p.count; i++) {
    const k = 0.78 + 0.3 * noise3(p.getX(i) * 1.4 + seed, p.getY(i) * 1.4, p.getZ(i) * 1.4);
    p.setXYZ(i, p.getX(i) * k * 1.2, p.getY(i) * k * 0.8, p.getZ(i) * k);
  }
  g.computeVertexNormals();
  const uv = g.attributes.uv as THREE.BufferAttribute;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 0.6, uv.getY(i) * 0.3);
  // 다른 조각과 합칠 수 있게 색인을 붙인다
  g.setIndex(Array.from({ length: p.count }, (_, i) => i));
  return g;
}

/** 세로 홈이 팬 기둥. 온전하면 받침·머리돌이 있고, 부러졌으면 위가 비스듬히 깨져 있다. */
export function column(r: number, h: number, seed: number, broken: boolean) {
  const drums = Math.max(2, Math.round(h / 2.6));
  const parts = [block(r * 2.5, 1.5, r * 2.5, seed, 0.15)];
  const top = broken ? h : h - 1.7;
  const rings: Ring[] = [];
  for (let i = 0; i <= drums; i++) {
    const t = i / drums;
    rings.push({ c: [0, 1.4 + (top - 1.4) * t, 0], a: r * (1 - 0.16 * t), b: r * (1 - 0.16 * t) });
  }
  parts.push(loft(rings, {
    seg: 72,
    steps: 4,
    shape: (p, u, v) => {
      const joint = Math.abs(((v * drums + 0.5) % 1) - 0.5); // 원통돌 이음매
      const flute = 0.09 * Math.abs(Math.sin(u * Math.PI * 18));
      const chip = Math.max(0, noise3(p.x * 1.1 + seed, p.y * 0.7, p.z * 1.1) - 0.25) * 0.15;
      const k = 1 - 0.09 + flute - chip - (joint < 0.03 && v > 0.01 && v < 0.99 ? 0.05 : 0);
      const drum = Math.floor(v * drums * 0.999);
      p.x = p.x * k + (hash(drum, seed, 1) - 0.5) * 0.09;
      p.z = p.z * k + (hash(drum, seed, 2) - 0.5) * 0.09;
      if (broken && v > 0.8) p.y -= ((v - 0.8) / 0.2) * (0.9 + p.x * 0.45 + noise3(p.x * 1.6 + seed, 3, p.z * 1.6) * 0.8);
    },
  }));
  if (!broken) {
    parts.push(loft([
      { c: [0, top - 0.1, 0], a: r * 0.86, b: r * 0.86 },
      { c: [0, top + 0.12, 0], a: r * 0.95, b: r * 0.95 },
      { c: [0, top + 0.25, 0], a: r * 0.88, b: r * 0.88 },
      { c: [0, top + 0.9, 0], a: r * 1.28, b: r * 1.28, n: 3 },
    ], { seg: 32, steps: 3 }));
    parts.push(block(r * 2.65, 0.85, r * 2.65, seed + 5, 0.12).translate(0, h - 0.85, 0));
  }
  return mergeGeometries(parts);
}

/** 크기 1로 만든 조각을 키우면서 무늬도 미터 단위로 맞춘다(둘레 방향은 정수 배라 이음새가 없다). */
function resize(g: THREE.BufferGeometry, x: number, y: number, z: number) {
  const uv = g.attributes.uv as THREE.BufferAttribute;
  const around = Math.max(1, Math.round((2.5 * x) / TILE));
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * around, uv.getY(i) * y);
  return g.scale(x, y, z);
}

export interface StatueOpts {
  /** 몸통만(쓰러진 석상) */
  torsoOnly?: boolean;
  /** 떨어져 나간 부분 */
  missing?: ('armL' | 'armR' | 'crest')[];
  seed?: number;
}

/** 머리(목 아래가 원점, 높이 size). 얼굴은 정점을 밀어 새기고, 줄무늬 두건을 씌운다. */
export function statueHead(size: number, seed = 0): THREE.BufferGeometry {
  const face = loft([
    { c: [0, 0, 0], a: 0.2, b: 0.2 },
    { c: [0, 0.14, 0.02], a: 0.2, b: 0.21 },
    { c: [0, 0.2, 0.06], a: 0.17, b: 0.24, n: 2.2 },
    { c: [0, 0.32, 0.06], a: 0.26, b: 0.28, n: 2.3 },
    { c: [0, 0.5, 0.05], a: 0.31, b: 0.3, n: 2.3 },
    { c: [0, 0.68, 0.04], a: 0.32, b: 0.31, n: 2.3 },
    { c: [0, 0.86, 0.02], a: 0.29, b: 0.28 },
    { c: [0, 0.96, 0], a: 0.17, b: 0.17 },
  ], {
    seg: 64,
    steps: 7,
    shape: (p) => {
      if (p.z <= 0.05) return;
      const x = p.x, y = p.y, ax = Math.abs(x);
      const nose = bump(x, 0, 0.032 + 0.035 * clamp01((0.6 - y) / 0.18), 1) * clamp01((y - 0.415) / 0.02) * clamp01((0.66 - y) / 0.2) * 0.13;
      const brow = bump(ax - 0.13, y - 0.655, 0.12, 0.03) * 0.045;
      const socket = bump(ax - 0.125, y - 0.585, 0.075, 0.042) * 0.075;
      const lid = bump(ax - 0.125, y - 0.578, 0.05, 0.02) * 0.05;
      const cheek = bump(ax - 0.17, y - 0.46, 0.08, 0.08) * 0.025;
      const lips = (bump(x, y - 0.352, 0.085, 0.014) + bump(x, y - 0.316, 0.07, 0.015)) * 0.034;
      const mouth = bump(x, y - 0.334, 0.09, 0.007) * 0.03;
      const chin = bump(x, y - 0.235, 0.08, 0.04) * 0.035;
      p.z += nose + brow - socket + lid + cheek + lips - mouth + chin - Math.max(0, noise3(x * 6 + seed, y * 6, 2) - 0.35) * 0.05;
    },
  });
  // 두건: 이마에서 뒤로 넘어가 어깨까지 넓어진다. 가로 주름.
  const cloth = loft([
    { c: [0, -0.2, -0.16], a: 0.62, b: 0.2, n: 3 },
    { c: [0, 0.12, -0.15], a: 0.58, b: 0.22, n: 3 },
    { c: [0, 0.4, -0.12], a: 0.5, b: 0.24, n: 2.8 },
    { c: [0, 0.68, -0.06], a: 0.41, b: 0.33, n: 2.4 },
    { c: [0, 0.79, -0.01], a: 0.37, b: 0.37, n: 2.2 },
    { c: [0, 0.93, -0.02], a: 0.3, b: 0.31 },
    { c: [0, 1.0, -0.03], a: 0.14, b: 0.15 },
  ], {
    seg: 48,
    steps: 9,
    shape: (p) => {
      const k = 1 + 0.022 * Math.sin(p.y * 62);
      p.x *= k;
      p.z = (p.z + 0.1) * k - 0.1;
    },
  });
  const band = loft([
    { c: [0, 0.755, 0], a: 0.375, b: 0.385 },
    { c: [0, 0.765, 0], a: 0.4, b: 0.41 },
    { c: [0, 0.815, 0], a: 0.395, b: 0.4 },
    { c: [0, 0.825, 0], a: 0.36, b: 0.37 },
  ], { seg: 40, steps: 1 });
  return resize(mergeGeometries([face, cloth, band]), size * 0.92, size, size * 0.92);
}

/** 두 태양 관: 큰 태양은 뚫린 고리, 작은 태양은 그 안에 걸린 원반. 바깥 반지름 size. */
function twinSuns(size: number) {
  const ring = new THREE.TorusGeometry(0.85, 0.15, 12, 48).scale(1, 1, 1.5);
  const disc = loft([
    { c: [0, 0, -0.2], a: 0.36, b: 0.36 },
    { c: [0, 0, -0.12], a: 0.42, b: 0.42 },
    { c: [0, 0, 0.12], a: 0.42, b: 0.42 },
    { c: [0, 0, 0.2], a: 0.36, b: 0.36 },
  ], { axis: 'z', seg: 32, steps: 1 }).translate(0.26, -0.34, 0);
  return resize(mergeGeometries([ring, disc]), size, size, size);
}

/** 옥좌에 앉아 두 손을 무릎에 얹은 거인. 높이 H, 바닥 반경 약 1.2r. */
export function statue(H: number, r: number, o: StatueOpts = {}): THREE.BufferGeometry {
  const seed = o.seed ?? 0;
  const gone = new Set(o.missing ?? []);
  const parts: THREE.BufferGeometry[] = [];
  const at = (x: number, y: number, z: number): V3 => [x * r, y * H, z * r];
  const R = (x: number, y: number, z: number, a: number, b: number, n = 2.4): Ring => ({ c: at(x, y, z), a: a * r, b: b * r, n });

  // 옥좌: 두 단의 받침, 좌판, 등판
  if (!o.torsoOnly) {
    parts.push(block(r * 2.1, H * 0.05, r * 2.3, seed, 0.3));
    parts.push(block(r * 1.8, H * 0.17, r * 1.35, seed + 1, 0.3).translate(0, H * 0.04, -r * 0.25));
    parts.push(block(r * 1.75, H * 0.5, r * 0.42, seed + 2, 0.35).translate(0, H * 0.05, -r * 0.82));
  }

  // 몸통: 허리가 잘록하고 가슴과 어깨가 넓다
  parts.push(loft([
    R(0, 0.17, -0.22, 0.62, 0.48, 3), R(0, 0.25, -0.24, 0.55, 0.42), R(0, 0.32, -0.24, 0.52, 0.38), R(0, 0.41, -0.22, 0.66, 0.44, 2.6),
    R(0, 0.485, -0.24, 0.78, 0.44, 2.6), R(0, 0.53, -0.26, 0.72, 0.36), R(0, 0.565, -0.26, 0.36, 0.28), R(0, 0.6, -0.24, 0.27, 0.27),
  ], {
    seg: 48,
    steps: 6,
    shape: (p) => {
      const x = p.x / r, y = p.y / H, z = p.z / r;
      if (z < 0) return;
      p.z += r * (bump(Math.abs(x) - 0.3, y - 0.45, 0.26, 0.035) * 0.07 - bump(x, y - 0.42, 0.05, 0.07) * 0.05);
    },
  }));
  // 가슴 장식(넓은 목걸이 세 줄)과 허리띠
  for (const [y, a, b] of [[0.535, 0.7, 0.4], [0.518, 0.77, 0.44], [0.5, 0.82, 0.475]]) {
    parts.push(loft([R(0, y - 0.006, -0.24, a - 0.03, b - 0.01), R(0, y - 0.003, -0.24, a, b + 0.03), R(0, y + 0.003, -0.24, a, b + 0.03), R(0, y + 0.006, -0.24, a - 0.03, b - 0.01)], { seg: 40, steps: 1 }));
  }
  parts.push(loft([R(0, 0.25, -0.24, 0.56, 0.42), R(0, 0.255, -0.24, 0.6, 0.47), R(0, 0.28, -0.24, 0.58, 0.45), R(0, 0.285, -0.24, 0.52, 0.4)], { seg: 40, steps: 1 }));

  /** 손가락·발가락: 끝쪽 윗면에 골을 판다 */
  const digits = (p: THREE.Vector3, cx: number, from: number) => {
    const z = p.z / r, x = p.x / r - cx;
    if (z > from) p.y -= r * 0.035 * Math.abs(Math.cos(((x + 0.2) / 0.1) * Math.PI)) ** 6 * clamp01((z - from) / 0.05);
  };

  for (const s of [-1, 1]) {
    // 허벅지 → 무릎, 정강이 → 발
    if (!o.torsoOnly) {
      parts.push(loft([R(s * 0.36, 0.205, -0.3, 0.32, 0.042 * H / r), R(s * 0.38, 0.21, 0.25, 0.31, 0.042 * H / r), R(s * 0.38, 0.212, 0.75, 0.28, 0.038 * H / r), R(s * 0.38, 0.205, 0.98, 0.2, 0.026 * H / r)], { axis: 'z', seg: 24, steps: 5 }));
      parts.push(loft([R(s * 0.38, 0.03, 0.72, 0.2, 0.2), R(s * 0.38, 0.08, 0.72, 0.21, 0.22), R(s * 0.38, 0.14, 0.72, 0.25, 0.26), R(s * 0.38, 0.2, 0.74, 0.26, 0.24), R(s * 0.38, 0.235, 0.72, 0.18, 0.16)], { seg: 24, steps: 4 }));
      parts.push(loft([R(s * 0.38, 0.055, 0.6, 0.2, 0.1), R(s * 0.39, 0.06, 0.85, 0.22, 0.12), R(s * 0.4, 0.05, 1.1, 0.23, 0.08), R(s * 0.4, 0.045, 1.17, 0.18, 0.04)], { axis: 'z', seg: 32, steps: 4, shape: (p) => digits(p, s * 0.4, 0.95) }));
    }
    // 팔: 어깨 → 팔꿈치 → 무릎 위의 손
    const lost = gone.has(s < 0 ? 'armL' : 'armR');
    const arm: Ring[] = [R(s * 0.86, 0.31, -0.2, 0.17, 0.2), R(s * 0.86, 0.38, -0.23, 0.2, 0.24), R(s * 0.84, 0.46, -0.25, 0.23, 0.28), R(s * 0.79, 0.515, -0.25, 0.21, 0.25), R(s * 0.68, 0.54, -0.25, 0.12, 0.16)];
    if (lost) {
      parts.push(loft(arm.slice(2), { seg: 24, steps: 5, shape: (p, _u, v) => { if (v < 0.2) p.y += (noise3(p.x * 1.3 + seed, 1, p.z * 1.3) + p.x * s * 0.12) * (1 - v / 0.2); } }));
      continue;
    }
    parts.push(loft(arm, { seg: 24, steps: 5 }));
    parts.push(loft([R(s * 0.86, 0.315, -0.38, 0.13, 0.13), R(s * 0.85, 0.312, -0.2, 0.185, 0.2), R(s * 0.7, 0.29, 0.2, 0.165, 0.17), R(s * 0.52, 0.268, 0.5, 0.13, 0.13), R(s * 0.44, 0.262, 0.62, 0.19, 0.09), R(s * 0.42, 0.254, 0.9, 0.18, 0.06), R(s * 0.42, 0.247, 1.02, 0.13, 0.035)], { axis: 'z', seg: 32, steps: 5, shape: (p) => digits(p, s * 0.42, 0.74) }));
    // 팔찌
    parts.push(loft([R(s * 0.86, 0.42, -0.24, 0.2, 0.24), R(s * 0.86, 0.423, -0.24, 0.25, 0.3), R(s * 0.86, 0.437, -0.24, 0.25, 0.3), R(s * 0.86, 0.44, -0.24, 0.2, 0.24)], { seg: 24, steps: 1 }));
  }

  if (o.torsoOnly) return mergeGeometries(parts);

  // 머리와 두 태양 관
  const headH = H * 0.27;
  parts.push(statueHead(headH, seed).translate(0, H * 0.572, -r * 0.2));
  if (!gone.has('crest')) parts.push(twinSuns(H * 0.112).translate(0, H * 0.905, -r * 0.22));
  return mergeGeometries(parts);
}

const SHADE = new THREE.Color(0xa08a74);
const SAND = new THREE.Color(0xffe6b4);
const PALE = new THREE.Color(0xfff8ec);

/**
 * 세월의 흔적을 정점 색으로 입힌다: 아래를 보는 면은 어둡고, 위를 보는 면에는 모래가 앉고,
 * 바닥에 묻힌 쪽은 모래색으로 물든다. ground는 그 자리의 지면 높이.
 */
export function weather(g: THREE.BufferGeometry, ground: (x: number, z: number) => number) {
  const p = g.attributes.position as THREE.BufferAttribute;
  const n = g.attributes.normal as THREE.BufferAttribute;
  const col = new Float32Array(p.count * 3);
  const c = new THREE.Color();
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i), ny = n.getY(i);
    const stain = noise3(x * 0.35, y * 0.08, z * 0.35) * 0.5 + 0.5; // 세로로 흐른 얼룩
    c.copy(PALE).lerp(SHADE, clamp01(0.15 + stain * 0.4 + Math.max(0, -ny) * 0.55));
    c.lerp(SAND, clamp01(ny * 1.4 - 0.5) * 0.8);
    c.lerp(SAND, clamp01(1 - (y - ground(x, z)) / 2.2) * 0.75);
    col.set([c.r, c.g, c.b], i * 3);
  }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  return g;
}
