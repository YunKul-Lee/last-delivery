import { VELA3_TERRAIN } from '../terrain';
import type { PlanetDef } from './types';

/** 1. 벨라-3 — 붉은 사막, 출발 거점 */
export const vela3: PlanetDef = {
  id: 'vela3',
  name: '벨라-3 전초기지',
  subtitle: '착륙장 B · 지표 온도 -42°C',
  sky: { top: 0x02040c, horizon: 0x8a4a3c, sunColor: 0xffc890, sunDir: [-0.55, 0.32, -0.75], starOpacity: 0.85 },
  fog: { color: 0x6b4038, near: 90, far: 650 },
  light: {
    sunColor: 0xffd2a8, sunIntensity: 2.4,
    hemiSky: 0x5c6b94, hemiGround: 0x4a2a20, hemiIntensity: 0.45,
    envIntensity: 1.05, envFloor: 0x3a2018,
  },
  terrain: VELA3_TERRAIN,
  groundMaterial: 'groundRock',
  rockMaterial: 'rock',
  rockCount: 320,
  skyBodies: [
    {
      dir: [0.55, 0.3, 0.78], radius: 170, color: 0x8fa7c9, emissive: 0x18243a, roll: 0.3,
      ring: { inner: 230, outer: 330, color: 0xc9b89a, opacity: 0.45, tilt: [-1.2, 0.25, 0] },
    },
  ],
  facilities: [
    { kind: 'tower', x: -25, z: -8 },
    { kind: 'hangar', x: 4, z: -36, rot: 0.15 },
    { kind: 'containers', x: 21, z: 13, rot: 0.4, size: 2, variant: 0 },
    { kind: 'containers', x: 24, z: 16.5, rot: 0.4, size: 1, variant: 1 },
    { kind: 'containers', x: 19, z: 18.5, rot: 1.9, size: 1, variant: 2 },
    { kind: 'containers', x: -18, z: 21, rot: -0.6, size: 2, variant: 3 },
    { kind: 'containers', x: -21.5, z: 19, rot: -0.6, size: 1, variant: 4 },
    { kind: 'tanks', x: 23, z: -10 },
    { kind: 'tanks', x: 27, z: -6 },
    { kind: 'tanks', x: 26.5, z: -13.5 },
    { kind: 'antenna', x: -14, z: 24 },
    { kind: 'floodlights', x: 0, z: 0 },
  ],
  spawn: { player: [9, -7, -Math.PI * 0.7], ship: [0, 0, Math.PI * 0.15] },
};
