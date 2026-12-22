import type { Cover, Lamp } from '../../game/stealth';
import { bridge, type Island } from '../islands';

/** 파편대 K-9의 좌표. 은신처(원점)에서 1km 떨어진 해적 기지까지. */

/** 추격 중 천장(비행 기준 높이 위 m). 비행 바위는 모두 이보다 높다. */
export const BELT_CEILING = 40;

export const HIDEOUT: Island = { id: 'hideout', x: 0, z: 0, r: 60, y: 0 };
export const REAR: Island = { id: 'rear', x: 0, z: -1000, r: 26, y: 0 };
export const BASE: Island = { id: 'base', x: -3, z: -1129, r: 20, y: 4 };
/** 뒤편 바위에서 기지까지 건너는 순서 */
export const PATH: Island[] = [
  REAR,
  { id: 's1', x: 0, z: -1043, r: 9, y: 1 },
  { id: 's2', x: 20, z: -1061, r: 11, y: 3 },
  { id: 's3', x: 46, z: -1074, r: 10, y: 2 },
  { id: 's4', x: 56, z: -1102, r: 12, y: 4 },
  { id: 's5', x: 31, z: -1115, r: 9, y: 2 },
  BASE,
];
/** 레아를 풀어 주면 열리는 지름길 */
const BRIDGE = bridge('bridge', [-20, 4, -1122], [-20, 0, -1014], 3);
export const ISLANDS: Island[] = [HIDEOUT, ...PATH, ...BRIDGE];

export const HIDEOUT_ZONE = { x: 0, z: 0, r: 25 };
export const REAR_ZONE = { x: REAR.x, z: REAR.z, r: 18 };
/** 레아가 갇힌 곳과, 은신처에서 레아가 서 있는 곳 */
export const CELL = { x: -8, z: -1136 };
export const RHEA_HIDEOUT = { x: -26, z: -22 };
/** 추격 시작·재시도 위치 [x, z, yaw, 높이] */
export const CHASE_ORIGIN: [number, number, number, number] = [0, -1000, 0, 25];
export const ARRIVAL: [number, number, number, number] = [120, -600, Math.PI, 50];
/** 은신처 바위 지붕과 네 기둥 */
export const HIDEOUT_ROOF = { x: 0, z: 0, w: 90, d: 90, height: 26 };
export const HIDEOUT_PILLARS = [[42, 42], [42, -42], [-42, 42], [-42, -42]].map(([x, z]) => ({ x, z, r: 4, height: 26 }));

/** 섬의 진행 방향(앞 섬 → 뒤 섬) 축에서 앞으로 along, 옆으로 side만큼 떨어진 점 */
function local(n: number, along: number, side: number): [number, number] {
  const a = PATH[n - 1], i = PATH[n], b = PATH[n + 1] ?? i;
  const len = Math.hypot(b.x - a.x, b.z - a.z);
  const ux = (b.x - a.x) / len, uz = (b.z - a.z) / len;
  return [i.x + ux * along - uz * side, i.z + uz * along + ux * side];
}

/** 진행 방향을 가로질러 오가는 탐조등. 광원은 옆(side +) 가장자리의 기둥. */
function sweep(n: number, along: number, half: number, r: number, period: number, phase: number): Lamp {
  const i = PATH[n];
  const [sx, sz] = local(n, along, i.r - 1);
  return { island: i.id, from: local(n, along, half), to: local(n, along, -half), r, period, phase, source: [sx, i.y + 9, sz] };
}

/** 빛은 무작정 달려도 때때로 들킬 만큼 넓다(belt.test.ts가 섬마다 위험도를 잰다). */
export const LAMPS: Lamp[] = [
  sweep(2, 1.5, 7, 4.4, 9, 0),
  sweep(3, 0.5, 6.5, 4.2, 9, 0.3),
  sweep(4, -3, 7.5, 3.6, 8, 0),
  sweep(4, 4, 7.5, 3.6, 8, 0.65),
  sweep(5, 1.5, 6, 4.2, 9, 0.2),
  sweep(6, -8, 12, 4.2, 9, 0),
  sweep(6, 1, 13, 4.2, 9, 0.5),
];

/** 섬 윗면에서 가림 바위 꼭대기까지 */
export const COVER_HEIGHT = 3;
const cover = (n: number, along: number, side: number, r = 1.2): Cover => {
  const [x, z] = local(n, along, side);
  return { x, z, r, top: PATH[n].y + COVER_HEIGHT };
};
/** 갇힌 곳 뒤의 감시 막사. 벽이 빛을 가린다. */
export const SHACK: Cover = { x: -12, z: -1142, r: 2.8, top: BASE.y + COVER_HEIGHT };
/** 길(side 0) 바로 옆, 광원 쪽에 서서 길 위에 그늘을 만든다. */
export const COVERS: Cover[] = [
  SHACK, cover(2, -3, 2.4), cover(4, 0.5, 2.6, 1.4), cover(5, -3, 2.4), cover(6, -4, 3, 1.6), cover(6, 5, -4, 1.6)];

/** 들키거나 떨어졌을 때 다시 서는 자리: 섬마다 들어오는 쪽 가장자리. yaw는 다음 섬 쪽. */
export const SAFE: Record<string, { x: number; z: number; yaw: number }> = {
  hideout: { x: 34, z: -34, yaw: Math.PI },
  rear: { x: 17, z: -1017, yaw: Math.PI },
};
for (let n = 1; n < PATH.length; n++) {
  const a = PATH[n - 1], i = PATH[n], b = PATH[n + 1] ?? CELL;
  const len = Math.hypot(a.x - i.x, a.z - i.z);
  const x = i.x + ((a.x - i.x) / len) * (i.r - 2.5), z = i.z + ((a.z - i.z) / len) * (i.r - 2.5);
  SAFE[i.id] = { x, z, yaw: Math.atan2(b.x - x, b.z - z) };
}

/** 은신처와 기지 사이를 채운 비행 바위. 시드 고정이라 늘 같은 배치. */
export const ROCKS = (() => {
  let s = 9119;
  const rand = () => (s = (s * 16807) % 2147483647) / 2147483647;
  const out: { x: number; z: number; r: number; height: number }[] = [];
  for (let tries = 0; out.length < 70 && tries < 6000; tries++) {
    const x = Math.round((rand() - 0.5) * 360), z = Math.round(-930 + rand() * 850);
    const r = Math.round((5 + rand() ** 1.5 * 9) * 10) / 10;
    if (Math.hypot(x, z) < r + 75 || Math.hypot(x - ARRIVAL[0], z - ARRIVAL[1]) < r + 31) continue;
    if (PATH.some((i) => Math.hypot(x - i.x, z - i.z) - i.r < r + 40)) continue;
    if (out.some((o) => Math.hypot(x - o.x, z - o.z) - o.r - r < 14)) continue;
    out.push({ x, z, r, height: Math.round(55 + rand() * 25) });
  }
  return out;
})();
