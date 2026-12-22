import * as THREE from 'three';
import { PAD_RADIUS, PAD_TOP, type Terrain } from './terrain';

const { smoothstep } = THREE.MathUtils;

/** 섬 밖 허공의 "바닥" 높이. 걷는 사람이 충분히 떨어질 만큼 깊다. */
export const VOID_Y = -80;
/** 비행 기준 높이가 섬 가장자리에서 0까지 내려오는 거리(m) */
const FLIGHT_SKIRT = 25;
/** 다리 원판 사이 간격과 높이 차 상한(걸어서 오를 수 있는 턱보다 작게) */
const BRIDGE_GAP = 3;
const BRIDGE_RISE = 0.5;

/** 떠 있는 섬 하나: 윗면이 평평한 원판. */
export interface Island {
  id: string;
  x: number;
  z: number;
  r: number;
  /** 윗면 높이 */
  y: number;
  /** 문이 열려야 딛을 수 있음(다리) */
  gated?: boolean;
}

/** (x, z)에서 딛는 섬. 겹치면 가장 높은 것. */
export function islandAt(islands: Island[], x: number, z: number, gateOpen: boolean): Island | null {
  let best: Island | null = null;
  for (const i of islands) {
    if (i.gated && !gateOpen) continue;
    if (Math.hypot(x - i.x, z - i.z) <= i.r && (!best || i.y > best.y)) best = i;
  }
  return best;
}

export function islandTerrain(islands: Island[], gateOpen: () => boolean): Terrain {
  const height = (x: number, z: number) => islandAt(islands, x, z, gateOpen())?.y ?? VOID_Y;
  return { height, ground: (x, z) => (Math.hypot(x, z) < PAD_RADIUS ? PAD_TOP : height(x, z)) };
}

/** 비행의 기준 높이: 섬 위에서는 윗면, 밖으로 갈수록 0으로 부드럽게 내려온다(다리는 뺀다). */
export function flightHeight(islands: Island[], x: number, z: number): number {
  let h = 0;
  for (const i of islands) {
    if (i.gated) continue;
    h = Math.max(h, i.y * (1 - smoothstep(Math.hypot(x - i.x, z - i.z), i.r, i.r + FLIGHT_SKIRT)));
  }
  return h;
}

/** 두 점([x, y, z])을 잇는 다리: 촘촘히 겹친 원판. */
export function bridge(id: string, from: [number, number, number], to: [number, number, number], r: number): Island[] {
  const n = Math.max(1, Math.ceil(Math.hypot(to[0] - from[0], to[2] - from[2]) / BRIDGE_GAP), Math.ceil(Math.abs(to[1] - from[1]) / BRIDGE_RISE));
  return Array.from({ length: n + 1 }, (_, i) => {
    const at = (k: number) => from[k] + ((to[k] - from[k]) * i) / n;
    return { id, x: at(0), y: at(1), z: at(2), r, gated: true };
  });
}
