import { vela3 } from './planets/vela3';
import type { PlanetDef } from './planets/types';
import { makeTerrain, type Collider, type Terrain } from './terrain';

/**
 * "지금 있는 행성"의 단일 창구. 캐릭터·우주선·카메라는 지형과 충돌체를 여기서만 읽는다.
 * 행성이 바뀌면 PlanetScene이 set()을 부른다.
 */
export const world: {
  planet: PlanetDef;
  terrain: Terrain;
  colliders: Collider[];
  set(def: PlanetDef, colliders: Collider[]): void;
  /** 지금 행성의 위험 지대(용암) 안인지. pad만큼 넓혀 본다(우주선 다리 폭 등). */
  inHazard(x: number, z: number, pad?: number): boolean;
  /** 착륙을 막을지: 지금 위치와, 착륙 중 미끄러져 닿을 곳(속도/3, Ship 착륙 감속 exp(-3t))을 우주선 폭만큼 넓혀 본다. */
  landingBlocked(x: number, z: number, vx: number, vz: number): boolean;
  /** 높이 있는 막힌 원(줄기) 아래에서 겹치면 pad만큼 넓힌 원 밖 가장 가까운 곳으로. 안 겹치면 그대로. */
  pushOut(x: number, z: number, y: number, pad: number): { x: number; z: number };
} = {
  planet: vela3,
  terrain: makeTerrain(vela3.terrain),
  colliders: [],
  set(def, colliders) {
    this.planet = def;
    this.terrain = makeTerrain(def.terrain);
    this.colliders = colliders;
  },
  inHazard(x, z, pad = 0) {
    return (this.planet.hazards ?? []).some((h) => Math.hypot(x - h.x, z - h.z) < h.r + pad);
  },
  landingBlocked(x, z, vx, vz) {
    return this.inHazard(x, z, 4.2) || this.inHazard(x + vx / 3, z + vz / 3, 4.2);
  },
  pushOut(x, z, y, pad) {
    // 줄기끼리는 멀리 떨어져 있지만, 밀린 곳이 다른 줄기에 걸릴 수 있어 두 번 본다
    for (let pass = 0; pass < 2; pass++) {
      for (const h of this.planet.hazards ?? []) {
        if (h.height == null || y - this.terrain.ground(h.x, h.z) >= h.height) continue;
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
