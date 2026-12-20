import { jungle as jungleExtras, VERDANT_FLOWER } from '../extras/jungle';
import type { PlanetDef } from './types';

/** 큰 꽃(흔적 3 "큰 꽃 골짜기"의 지형지물). 지형이 둘레보다 6m쯤 낮은 골짜기 바닥(seed 17). */
export { VERDANT_FLOWER };

/**
 * 4. 정글 행성 — 녹색 안개, 거대 식물, 포자. 베르단트 "실종된 탐사대 수색" 무대.
 * 줄기는 높이 있는 막힌 원: 걸어서 못 지나가고, 위에 착륙 못 하고, 줄기 높이 아래로 나는 우주선을 밀어낸다.
 * 착륙장 위와 추락 지점(-140,-120) 반경 50m 하늘은 비워 둔다. 흔적 길(착륙장→야영지→텐트→기록기)을 피해 배치.
 */
export const jungle: PlanetDef = {
  id: 'jungle',
  name: '베르단트',
  subtitle: '착륙장 D · 습도 97%',
  sky: { top: 0x0a1a10, horizon: 0x3c5232, sunColor: 0xdfe8b0, sunDir: [0.25, 0.7, 0.4], starOpacity: 0 },
  fog: { color: 0x3c5232, near: 20, far: 150 },
  light: {
    sunColor: 0xd8e6b0, sunIntensity: 1.1,
    hemiSky: 0x9ab886, hemiGround: 0x24461a, hemiIntensity: 0.75,
    envIntensity: 0.6, envFloor: 0x1e3216,
  },
  terrain: { hillAmp: 2, hillFreq: 0.8, ridgeHeight: 50, flatRadius: 30, seed: 17 },
  groundMaterial: 'groundMoss',
  rockMaterial: 'rockMossy',
  rockCount: 140,
  skyBodies: [{ dir: [-0.4, 0.55, -0.7], radius: 90, color: 0x9fb890, emissive: 0x18280f, roll: 0.2 }],
  facilities: [
    { kind: 'tower', x: -22, z: 8 },
    { kind: 'antenna', x: -18, z: 16 },
    { kind: 'containers', x: 24, z: -18, rot: -0.3, size: 1, variant: 1 },
    { kind: 'tanks', x: -20, z: -18 },
    { kind: 'floodlights', x: 0, z: 0 },
  ],
  spawn: { player: [8, -8, Math.PI * 0.8], ship: [0, 0, -Math.PI * 0.3] },
  hazards: [
    { x: 26, z: 166, r: 3.3, height: 48 },
    { x: 13, z: 132, r: 3, height: 54 },
    { x: -14, z: 192, r: 3.5, height: 40 },
    { x: 39, z: 183, r: 3.5, height: 36 },
    { x: 96, z: 174, r: 2.5, height: 41 },
    { x: -11, z: 161, r: 3.4, height: 40 },
    { x: 39, z: 95, r: 3, height: 43 },
    { x: 111, z: 14, r: 3.5, height: 35 },
    { x: 119, z: 1, r: 2.9, height: 42 },
    { x: -8, z: 95, r: 2.9, height: 54 },
    { x: 109, z: 155, r: 3.6, height: 38 },
    { x: -21, z: 126, r: 3.5, height: 49 },
    { x: 93, z: 143, r: 2.6, height: 44 },
    { x: 114, z: 47, r: 3.6, height: 48 },
    { x: 130, z: 26, r: 3.5, height: 52 },
    { x: 50, z: 191, r: 2.8, height: 51 },
    { x: 97, z: 45, r: 3, height: 46 },
    { x: 123, z: 160, r: 3.3, height: 47 },
    { x: 88, z: 30, r: 3.1, height: 40 },
    { x: -152, z: 53, r: 3.7, height: 42 },
    { x: 108, z: 123, r: 2.8, height: 49 },
    { x: 86, z: -109, r: 3.3, height: 37 },
    { x: -93, z: 194, r: 3.9, height: 50 },
    { x: -85, z: -71, r: 2.9, height: 53 },
    { x: -104, z: -42, r: 2.7, height: 43 },
    { x: -56, z: -53, r: 2.9, height: 41 },
    { x: 82, z: -74, r: 3.1, height: 42 },
    { x: 165, z: -61, r: 2.7, height: 41 },
    { x: -19, z: -45, r: 3.5, height: 40 },
    { x: 106, z: -54, r: 2.7, height: 38 },
    { x: -52, z: -22, r: 3.2, height: 44 },
    { x: 74, z: -152, r: 2.9, height: 43 },
  ],
  extras: jungleExtras,
};
