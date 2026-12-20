import { aurora } from '../extras/aurora';
import type { PlanetDef } from './types';

/** 2. 얼음 위성 — 푸른 빙원, 오로라. 2장 "고립된 연구소" 무대. */
export const ice: PlanetDef = {
  id: 'ice',
  name: '글라시아 연구 위성',
  subtitle: '착륙장 A · 지표 온도 -128°C',
  sky: { top: 0x01030a, horizon: 0x3a5a86, sunColor: 0xdfefff, sunDir: [0.6, 0.22, -0.5], starOpacity: 1 },
  fog: { color: 0x5f7c9e, near: 80, far: 600 },
  light: {
    sunColor: 0xe6f2ff, sunIntensity: 2.0,
    hemiSky: 0x7a9ccf, hemiGround: 0x9ab0c8, hemiIntensity: 0.55,
    envIntensity: 1.0, envFloor: 0x8aa0b8,
  },
  terrain: { hillAmp: 0.6, hillFreq: 0.8, ridgeHeight: 35, flatRadius: 30, seed: 4 },
  groundMaterial: 'groundIce',
  rockMaterial: 'rockIce',
  rockCount: 220,
  skyBodies: [
    { dir: [-0.4, 0.35, 0.85], radius: 260, color: 0x9a8fc9, emissive: 0x1a1430, roll: -0.2 },
    { dir: [0.7, 0.5, 0.3], radius: 40, color: 0xbfc4c8 },
  ],
  facilities: [
    { kind: 'hangar', x: -6, z: -36, rot: -0.2 },
    { kind: 'tower', x: -26, z: 6 },
    { kind: 'antenna', x: -20, z: 16 },
    { kind: 'antenna', x: 22, z: 19 },
    { kind: 'tanks', x: 24, z: -8 },
    { kind: 'tanks', x: 27.5, z: -12 },
    { kind: 'containers', x: -22, z: -14, rot: 1.2, size: 2, variant: 1 },
    { kind: 'floodlights', x: 0, z: 0 },
  ],
  spawn: { player: [10, -6, -Math.PI * 0.7], ship: [0, 0, -Math.PI * 0.3] },
  extras: aurora,
};
