import type { PLANETS } from '../world/planets';
import { FACILITY_RADIUS } from '../world/planets/types';

/** 테스트용: facilities.ts와 같은 규칙으로 만든 충돌 원(격납고는 축을 따라 원 5개, 투광등은 착륙장 둘레 4기, 용암 원 포함). */
export function colliderCircles(def: (typeof PLANETS)[number]) {
  const out: { x: number; z: number; r: number; kind: string }[] = [];
  for (const f of def.facilities) {
    if (f.kind === 'hangar') {
      const rot = f.rot ?? 0;
      for (let i = -2; i <= 2; i++) out.push({ x: f.x + i * 4 * Math.sin(rot), z: f.z + i * 4 * Math.cos(rot), r: 8.6, kind: 'hangar' });
    } else if (f.kind === 'floodlights') {
      for (let i = 0; i < 4; i++) {
        const a = (i / 4) * Math.PI * 2 + 0.4;
        out.push({ x: Math.cos(a) * 19, z: Math.sin(a) * 19, r: 0.4, kind: 'floodlight' });
      }
    } else out.push({ x: f.x, z: f.z, r: FACILITY_RADIUS[f.kind], kind: f.kind });
  }
  for (const h of def.hazards ?? []) out.push({ x: h.x, z: h.z, r: h.r, kind: h.height ? 'trunk' : 'lava' });
  return out;
}

