import { station as stationExtras } from '../extras/station';
import type { PlanetDef } from './types';

/** 추격 중 천장(선체 위 m). 탑은 모두 이보다 높다. */
export const CHASE_CEILING = 40;
/** 도킹 베이(격납고) 지붕: 중심·폭(x)·깊이(z)·선체 위 높이. 착륙장이 그 한가운데. */
export const BAY = { x: 0, z: 0, w: 80, d: 70, height: 28 };
/** 입구는 +z 벽, x ∈ [-halfWidth, halfWidth]가 비어 있다. */
export const BAY_ENTRANCE = { z: BAY.d / 2, halfWidth: 22 };
/** 선체 가장자리 반경(보이는 낭떠러지). 실제 바닥은 그 너머에서도 선체 높이. */
export const HULL_RADIUS = 1100;
const ARRIVAL: [number, number, number, number] = [0, 900, Math.PI, 35];

type Hazard = { x: number; z: number; r: number; height: number };

/** 격납고 벽: 입구를 뺀 직사각형 둘레를 따라 5m 간격, r 3. */
function bayWalls(): Hazard[] {
  const out: Hazard[] = [];
  const hw = BAY.w / 2, hd = BAY.d / 2;
  const add = (x: number, z: number) => out.push({ x, z, r: 3, height: BAY.height });
  for (let x = -hw; x <= hw; x += 5) add(x, -hd);
  for (let z = -hd + 5; z < hd; z += 5) {
    add(-hw, z);
    add(hw, z);
  }
  // 앞 벽: 입구(±22) 바깥, 우주선 폭(4.2)과 벽 r(3)만큼 더 비워 x ≥ 30부터
  for (let x = 30; x <= hw; x += 5) {
    add(x, hd);
    add(-x, hd);
  }
  return out;
}

/** 탑·안테나 숲. 시드 고정이라 늘 같은 배치. 도착 지점→베이 입구 복도에 몰고, 나머지는 선체 곳곳에. */
function towers(): Hazard[] {
  let s = 4242;
  const rand = () => (s = (s * 16807) % 2147483647) / 2147483647;
  const out: Hazard[] = [];
  const ok = (x: number, z: number, r: number) =>
    Math.hypot(x, z) < HULL_RADIUS - 60 &&
    Math.hypot(x - ARRIVAL[0], z - ARRIVAL[1]) - r > 45 &&
    Math.hypot(x, z - BAY_ENTRANCE.z) - r > 45 &&
    (Math.abs(x) > BAY.w / 2 + r + 6 || Math.abs(z) > BAY.d / 2 + r + 6) &&
    out.every((t) => Math.hypot(x - t.x, z - t.z) > t.r + r + 14);
  const place = (n: number, pick: () => [number, number]) => {
    for (let placed = 0, tries = 0; placed < n && tries < 4000; tries++) {
      const [x, z] = pick();
      const r = 3 + Math.pow(rand(), 1.5) * 5;
      if (!ok(x, z, r)) continue;
      out.push({ x: Math.round(x), z: Math.round(z), r: Math.round(r * 10) / 10, height: Math.round(55 + rand() * 35) });
      placed++;
    }
  };
  place(54, () => [(rand() - 0.5) * 360, 80 + rand() * 780]);
  place(16, () => {
    const a = rand() * Math.PI * 2;
    const d = 150 + rand() * 800;
    return [Math.cos(a) * d, Math.sin(a) * d];
  });
  return out;
}

/**
 * 5. 할로 정거장 — 고리 행성 궤도를 도는 거대한 정거장의 금속 선체 위. "밀수와 현상금" 무대.
 * 땅 대신 반경 1100m 선체 원판(extras)을 그린다. 지형은 평평해 실제 바닥은 가장자리 너머에서도 선체 높이.
 * 탑·안테나는 높이 있는 막힌 원(추격 천장보다 높음), 격납고는 벽(높이 있는 막힌 원) + 지붕(roofs).
 */
export const station: PlanetDef = {
  id: 'station',
  name: '할로 정거장',
  subtitle: '도킹 베이 7 · 고리 궤도',
  sky: { top: 0x010208, horizon: 0x0b1024, sunColor: 0xfff0d8, sunDir: [-0.5, 0.45, 0.6], starOpacity: 1 },
  fog: { color: 0x070a16, near: 500, far: 2600 },
  light: {
    sunColor: 0xfff0dc, sunIntensity: 1.5,
    hemiSky: 0x6070a0, hemiGround: 0x1a1c26, hemiIntensity: 0.5,
    envIntensity: 0.8, envFloor: 0x14161e,
  },
  terrain: { hillAmp: 0, hillFreq: 1, ridgeHeight: 0, flatRadius: 30, seed: 5 },
  ground: 'none',
  groundMaterial: 'hullPlate',
  rockMaterial: 'hullTrim',
  rockCount: 0,
  skyBodies: [
    {
      dir: [0.3, 0.75, -0.6], radius: 360, color: 0xc9a27a, emissive: 0x2a1a10, roll: 0.25,
      ring: { inner: 450, outer: 720, color: 0xd8c6a8, opacity: 0.5, tilt: [-1.25, 0.3, 0] },
    },
    { dir: [-0.7, 0.4, -0.2], radius: 30, color: 0xb8c0c8 },
  ],
  facilities: [
    { kind: 'containers', x: 28, z: -20, rot: 0.2, size: 2, variant: 1 },
    { kind: 'containers', x: 30, z: 14, rot: -0.1, size: 1, variant: 2 },
    { kind: 'tanks', x: -30, z: 18 },
    { kind: 'floodlights', x: 0, z: 0 },
  ],
  spawn: { player: [8, -8, Math.PI * 0.8], ship: [0, 0, 0] },
  hazards: [...bayWalls(), ...towers()],
  arrival: ARRIVAL,
  bounds: 1200,
  edge: HULL_RADIUS,
  roofs: [BAY],
  extras: stationExtras,
};
