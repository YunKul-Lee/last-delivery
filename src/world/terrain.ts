import * as THREE from 'three';

export const PAD_RADIUS = 16;
export const PAD_TOP = 0.4;

const { smoothstep } = THREE.MathUtils;

/** 행성마다 다른 지형을 만드는 수치. */
export interface TerrainParams {
  /** 언덕 높이 배율 */
  hillAmp: number;
  /** 언덕 주기 배율(클수록 촘촘) */
  hillFreq: number;
  /** 먼 산맥 최대 높이(m) */
  ridgeHeight: number;
  /** 착륙장 주변 평지 반경(m). 그 밖 40m에 걸쳐 언덕이 올라온다. */
  flatRadius: number;
  /** 행성마다 모양을 다르게 하는 오프셋 */
  seed: number;
}

export interface Terrain {
  /** 지형 높이 */
  height(x: number, z: number): number;
  /** 딛는 높이(착륙장 단 포함) */
  ground(x: number, z: number): number;
}

export const VELA3_TERRAIN: TerrainParams = { hillAmp: 1, hillFreq: 1, ridgeHeight: 55, flatRadius: 30, seed: 0 };

export function makeTerrain(p: TerrainParams): Terrain {
  const ox = p.seed * 137.1;
  const oz = p.seed * 91.7;
  const f = p.hillFreq;
  const height = (x: number, z: number) => {
    const r = Math.hypot(x, z);
    const nx = x + ox, nz = z + oz;
    const hills =
      Math.sin(nx * 0.045 * f) * Math.cos(nz * 0.038 * f) * 5 +
      Math.sin(nx * 0.11 * f + nz * 0.07 * f) * 1.8 +
      Math.sin(nz * 0.19 * f - nx * 0.05 * f) * 0.7;
    const ridge = (1 - Math.abs(Math.sin(nx * 0.012 + Math.cos(nz * 0.01) * 1.5))) * p.ridgeHeight;
    return hills * p.hillAmp * smoothstep(r, p.flatRadius, p.flatRadius + 40) + ridge * smoothstep(r, 150, 340);
  };
  return {
    height,
    ground: (x, z) => (Math.hypot(x, z) < PAD_RADIUS ? PAD_TOP : height(x, z)),
  };
}

export interface Collider {
  x: number;
  z: number;
  r: number;
}
