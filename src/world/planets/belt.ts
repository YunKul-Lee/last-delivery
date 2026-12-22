import { beltExtras } from '../extras/belt';
import { ARRIVAL, COVER_HEIGHT, COVERS, HIDEOUT_PILLARS, HIDEOUT_ROOF, HIDEOUT_ZONE, ISLANDS, LAMPS, REAR_ZONE, ROCKS, SAFE } from './beltLayout';
import type { PlanetDef } from './types';

/**
 * 8. 파편대 K-9 — 별 사이에 떠 있는 바위 섬들. "해적 기지 잠입" 무대.
 * 바닥은 islands(섬 밖은 허공)이고 보이는 것은 모두 extras가 그린다. 가림 바위·비행 바위·기둥은 높이 있는 막힌 원.
 */
export const belt: PlanetDef = {
  id: 'belt',
  name: '파편대 K-9',
  subtitle: '해적 기지 · 저중력',
  sky: { top: 0x020308, horizon: 0x0a0d18, sunColor: 0xffe2c0, sunDir: [0.6, 0.5, 0.35], starOpacity: 1, starsBelow: true },
  fog: { color: 0x070912, near: 400, far: 2400 },
  light: {
    sunColor: 0xffe8cc, sunIntensity: 2,
    hemiSky: 0x55658c, hemiGround: 0x2a2420, hemiIntensity: 0.6,
    envIntensity: 0.6, envFloor: 0x12131a,
  },
  terrain: { hillAmp: 0, hillFreq: 1, ridgeHeight: 0, flatRadius: 30, seed: 8 },
  ground: 'none',
  groundMaterial: 'asteroidRock',
  rockMaterial: 'asteroidRock',
  rockCount: 0,
  gravity: 4.5,
  islands: ISLANDS,
  stealth: { safe: SAFE, lamps: LAMPS, covers: COVERS },
  landingZones: [HIDEOUT_ZONE, REAR_ZONE],
  landingDenied: '해적 감시망 때문에 착륙할 수 없습니다',
  skyBodies: [
    { dir: [-0.6, 0.35, 0.7], radius: 130, color: 0x8a6a58, emissive: 0x140c0a },
    { dir: [0.8, 0.2, -0.5], radius: 26, color: 0x9aa4b0 },
  ],
  facilities: [
    { kind: 'containers', x: 32, z: 10, rot: 0.3, size: 2, variant: 2 },
    { kind: 'containers', x: 34, z: -4, rot: -0.2, size: 1, variant: 0 },
    { kind: 'tanks', x: -32, z: 12 },
    { kind: 'floodlights', x: 0, z: 0 },
  ],
  spawn: { player: [10, -12, Math.PI], ship: [0, 0, Math.PI] },
  hazards: [
    ...ROCKS,
    ...HIDEOUT_PILLARS,
    ...COVERS.map((c) => ({ x: c.x, z: c.z, r: c.r, height: COVER_HEIGHT })),
    ...LAMPS.map((l) => ({ x: l.source[0], z: l.source[2], r: 0.4, height: 9 })),
  ],
  roofs: [HIDEOUT_ROOF],
  arrival: ARRIVAL,
  bounds: 1300,
  extras: beltExtras,
};
