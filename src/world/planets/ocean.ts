import { oceanExtras } from '../extras/ocean';
import { CITY_DECKS, CRANE, SHACKS, WRECK_BOW } from './oceanLayout';
import type { PlanetDef } from './types';

export { CITY_DECKS, CONTAINER_SPOT, CRANE, SALVAGER_SPOT, SEA_LEVEL, SHACKS, WRECK, WRECK_BOW } from './oceanLayout';

/**
 * 6. 탈라사 — 폭풍이 그치지 않는 바다 행성, 기둥 위 수상 도시 마레. "침몰선 인양" 무대.
 * 지형은 평평한 갑판 높이(0)이고 바다는 그보다 낮게 extras가 그린다. 걷기·착륙은 갑판(decks) 위에서만.
 */
export const ocean: PlanetDef = {
  id: 'ocean',
  name: '탈라사',
  subtitle: '수상 도시 마레 · 폭풍 경보',
  sky: { top: 0x161d26, horizon: 0x3a4652, sunColor: 0x9aa8b4, sunDir: [0.3, 0.6, -0.4], starOpacity: 0 },
  fog: { color: 0x2c3640, near: 60, far: 700 },
  light: {
    sunColor: 0xb8c4d0, sunIntensity: 0.75,
    hemiSky: 0x8494a4, hemiGround: 0x1c2228, hemiIntensity: 0.75,
    envIntensity: 0.55, envFloor: 0x182026,
  },
  terrain: { hillAmp: 0, hillFreq: 1, ridgeHeight: 0, flatRadius: 30, seed: 6 },
  ground: 'none',
  groundMaterial: 'deckMetal',
  rockMaterial: 'deckMetal',
  rockCount: 0,
  skyBodies: [],
  facilities: [
    { kind: 'containers', x: -26, z: -26, rot: 0.15, size: 2, variant: 1 },
    { kind: 'containers', x: 26, z: -27, rot: -0.1, size: 1, variant: 2 },
    { kind: 'tanks', x: -88, z: 26 },
    { kind: 'floodlights', x: 0, z: 0 },
  ],
  spawn: { player: [10, -9, Math.PI * 0.8], ship: [0, 0, Math.PI] },
  arrival: [0, 320, Math.PI, 60],
  bounds: 1600,
  decks: CITY_DECKS,
  // 판잣집·크레인 기둥·뱃머리: 걸어서·낮게 날아서 못 지나간다(높이 있는 막힌 원)
  hazards: [
    ...SHACKS.map((s) => ({ x: s.x, z: s.z, r: Math.hypot(s.w, s.d) / 2, height: s.h })),
    { x: CRANE.x, z: CRANE.z, r: 2, height: 24 },
    WRECK_BOW,
  ],
  extras: oceanExtras,
};
