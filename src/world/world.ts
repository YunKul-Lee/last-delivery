import { flightHeight, islandTerrain } from './islands';
import { vela3 } from './planets/vela3';
import type { PlanetDef } from './planets/types';
import { makeTerrain, type Collider, type Terrain } from './terrain';

function inRect(r: { x: number; z: number; w: number; d: number }, x: number, z: number) {
  return Math.abs(x - r.x) <= r.w / 2 && Math.abs(z - r.z) <= r.d / 2;
}

/**
 * "지금 있는 행성"의 단일 창구. 캐릭터·우주선·카메라는 지형과 충돌체를 여기서만 읽는다.
 * 행성이 바뀌면 PlanetScene이 set()을 부른다.
 */
export const world: {
  planet: PlanetDef;
  terrain: Terrain;
  colliders: Collider[];
  /** 문이 열려 다리(gated 섬)를 딛을 수 있는지. 행성이 바뀌면 닫힌다. */
  gateOpen: boolean;
  set(def: PlanetDef, colliders: Collider[]): void;
  /** 비행의 기준 높이. 섬 행성에서는 허공 대신 부드럽게 이어지는 높이, 나머지는 딛는 높이. */
  flightGround(x: number, z: number): number;
  /** 착륙 구역(landingZones) 안인지. 구역이 없는 행성은 늘 true. */
  inLandingZone(x: number, z: number): boolean;
  /** 지금 행성의 위험 지대(용암) 안인지. pad만큼 넓혀 본다(우주선 다리 폭 등). */
  inHazard(x: number, z: number, pad?: number): boolean;
  /** 착륙을 막을지: 지금 위치와, 착륙 중 미끄러져 닿을 곳(속도/3, Ship 착륙 감속 exp(-3t))을 우주선 폭만큼 넓혀 본다. */
  landingBlocked(x: number, z: number, vx: number, vz: number, y?: number): boolean;
  /** 지붕 직사각형 안이면 지붕의 원래 쪽(prevY 기준)에 머물게 높이를 자른다. */
  roofClamp(x: number, z: number, y: number, prevY: number, clear: number): number;
  /** 지붕 아래(직사각형 안, 지붕 높이 아래)인지. */
  underRoof(x: number, z: number, y: number): boolean;
  /** 비행 경계 밖이면 경계 쪽으로 당긴 위치. */
  boundsPull(x: number, z: number, dt: number): { x: number; z: number };
  /** 걷는 사람을 선체 가장자리(edge - pad) 안에 둔다. */
  clampToBounds(x: number, z: number, pad: number): { x: number; z: number };
  /** 갑판이 없으면 true. 어느 갑판을 사방 pad만큼 줄인 안이면 true. */
  onDeck(x: number, z: number, pad: number): boolean;
  /** 갑판이 있는 행성에서 지금 위치나 착륙 중 미끄러져 닿을 곳이 우주선 폭만큼 갑판 위가 아니면 true(물 위). */
  overWater(x: number, z: number, vx: number, vz: number): boolean;
  /** 착륙을 막는 이유(안내 문구). 지금 물 위면 물, 미끄러질 곳만 물이면 속도, 그 밖에 막히면 지형. 내릴 수 있으면 null. */
  landingProblem(x: number, z: number, vx: number, vz: number, y?: number): string | null;
  /** 걷는 사람을 갑판(pad만큼 줄인) 위에 둔다: 밖이면 가장 가까운 갑판 위 가장 가까운 점. */
  clampToDecks(x: number, z: number, pad: number): { x: number; z: number };
  /** 높이 있는 막힌 원(줄기) 아래에서 겹치면 pad만큼 넓힌 원 밖 가장 가까운 곳으로. 안 겹치면 그대로. */
  pushOut(x: number, z: number, y: number, pad: number): { x: number; z: number };
  /** 높이 있는 막힌 원(기둥·석상) 속인지. */
  pillarAt(x: number, z: number, y: number): boolean;
} = {
  planet: vela3,
  terrain: makeTerrain(vela3.terrain),
  colliders: [],
  gateOpen: false,
  set(def, colliders) {
    this.planet = def;
    this.gateOpen = false;
    this.terrain = def.islands ? islandTerrain(def.islands, () => this.gateOpen) : makeTerrain(def.terrain);
    this.colliders = colliders;
  },
  flightGround(x, z) {
    return this.planet.islands ? flightHeight(this.planet.islands, x, z) : this.terrain.ground(x, z);
  },
  inLandingZone(x, z) {
    return this.planet.landingZones?.some((l) => Math.hypot(x - l.x, z - l.z) <= l.r) ?? true;
  },
  inHazard(x, z, pad = 0) {
    return (this.planet.hazards ?? []).some((h) => Math.hypot(x - h.x, z - h.z) < h.r + pad);
  },
  landingBlocked(x, z, vx, vz, y) {
    if (this.overWater(x, z, vx, vz)) return true;
    const tx = x + vx / 3, tz = z + vz / 3;
    const edge = this.planet.edge;
    if (edge != null && (Math.hypot(x, z) > edge - 4.2 || Math.hypot(tx, tz) > edge - 4.2)) return true;
    if (y != null) {
      for (const r of this.planet.roofs ?? []) {
        if (inRect(r, x, z) && y > this.terrain.height(r.x, r.z) + r.height) return true;
      }
    }
    return this.inHazard(x, z, 4.2) || this.inHazard(tx, tz, 4.2);
  },
  roofClamp(x, z, y, prevY, clear) {
    for (const r of this.planet.roofs ?? []) {
      if (!inRect(r, x, z)) continue;
      const top = this.terrain.height(r.x, r.z) + r.height;
      y = prevY >= top ? Math.max(y, top + clear) : Math.min(y, top - clear);
    }
    return y;
  },
  underRoof(x, z, y) {
    return (this.planet.roofs ?? []).some((r) => inRect(r, x, z) && y < this.terrain.height(r.x, r.z) + r.height);
  },
  boundsPull(x, z, dt) {
    const b = this.planet.bounds;
    const d = Math.hypot(x, z);
    if (b == null || d <= b) return { x, z };
    const k = (b + (d - b) * Math.exp(-3 * dt)) / d;
    return { x: x * k, z: z * k };
  },
  clampToBounds(x, z, pad) {
    const e = this.planet.edge;
    const d = Math.hypot(x, z);
    if (e == null || d <= e - pad) return { x, z };
    const k = (e - pad) / d;
    return { x: x * k, z: z * k };
  },
  onDeck(x, z, pad) {
    const decks = this.planet.decks;
    if (!decks) return true;
    return decks.some((r) => Math.abs(x - r.x) <= r.w / 2 - pad && Math.abs(z - r.z) <= r.d / 2 - pad);
  },
  landingProblem(x, z, vx, vz, y) {
    if (!this.onDeck(x, z, 4.2)) return '물 위에는 착륙할 수 없습니다';
    if (this.overWater(x, z, vx, vz)) return '속도를 줄이세요';
    if (!this.inLandingZone(x, z)) return this.planet.landingDenied ?? '착륙할 수 없는 지형입니다';
    if (!this.inLandingZone(x + vx / 3, z + vz / 3)) return '속도를 줄이세요';
    return this.landingBlocked(x, z, vx, vz, y) ? '착륙할 수 없는 지형입니다' : null;
  },
  overWater(x, z, vx, vz) {
    if (!this.planet.decks) return false;
    return !this.onDeck(x, z, 4.2) || !this.onDeck(x + vx / 3, z + vz / 3, 4.2);
  },
  clampToDecks(x, z, pad) {
    const decks = this.planet.decks;
    if (!decks || this.onDeck(x, z, pad)) return { x, z };
    let best = { x, z };
    let bestD = Infinity;
    for (const r of decks) {
      const hw = r.w / 2 - pad, hd = r.d / 2 - pad;
      if (hw < 0 || hd < 0) continue;
      const cx = Math.min(r.x + hw, Math.max(r.x - hw, x));
      const cz = Math.min(r.z + hd, Math.max(r.z - hd, z));
      const d = Math.hypot(x - cx, z - cz);
      if (d < bestD) {
        bestD = d;
        best = { x: cx, z: cz };
      }
    }
    return best;
  },
  pillarAt(x, z, y) {
    return (this.planet.hazards ?? []).some(
      (h) => h.height != null && Math.hypot(x - h.x, z - h.z) < h.r && y - this.flightGround(h.x, h.z) < h.height,
    );
  },
  pushOut(x, z, y, pad) {
    // 줄기끼리는 멀리 떨어져 있지만, 밀린 곳이 다른 줄기에 걸릴 수 있어 두 번 본다
    for (let pass = 0; pass < 2; pass++) {
      for (const h of this.planet.hazards ?? []) {
        if (h.height == null || y - this.flightGround(h.x, h.z) >= h.height) continue;
        const dx = x - h.x;
        const dz = z - h.z;
        const d = Math.hypot(dx, dz);
        const min = h.r + pad;
        if (d >= min) continue;
        const nx = d > 1e-6 ? dx / d : 1;
        const nz = d > 1e-6 ? dz / d : 0;
        x = h.x + nx * min;
        z = h.z + nz * min;
      }
    }
    return { x, z };
  },
};
