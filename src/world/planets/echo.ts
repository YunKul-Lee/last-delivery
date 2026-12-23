import { echoExtras } from '../extras/echo';
import { ARRIVAL, HOUSES, MAST, PILLARS, ROCKS, ROOF } from './echoLayout';
import type { PlanetDef } from './types';

/**
 * 9. 에코 — 지도에서 지워진 잿빛 골짜기 마을. 마지막 선택과 세 결말의 무대.
 * 착륙장은 바위 지붕 아래 숨어 있다. 집은 막힌 원, 바위·기둥·안테나는 높이 있는 막힌 원.
 */
export const echo: PlanetDef = {
  id: 'echo',
  name: '에코',
  subtitle: '지도에 없는 마을',
  sky: { top: 0x060810, horizon: 0x3a4254, sunColor: 0xc4d2ec, sunDir: [-0.45, 0.5, -0.5], starOpacity: 0.7 },
  fog: { color: 0x262c3a, near: 140, far: 900 },
  light: {
    sunColor: 0xc8d6f0, sunIntensity: 1.5,
    hemiSky: 0x7a88a8, hemiGround: 0x4a4640, hemiIntensity: 1.1,
    envIntensity: 0.8, envFloor: 0x2a2c32,
  },
  terrain: { hillAmp: 0.7, hillFreq: 0.8, ridgeHeight: 24, flatRadius: 90, seed: 11 },
  groundPlate: { x: 0, z: 0, size: 2200, segments: 380 },
  groundMaterial: 'groundAsh',
  rockMaterial: 'rockBasalt',
  rockCount: 0,
  skyBodies: [{ dir: [0.6, 0.4, 0.6], radius: 90, color: 0x707c94, emissive: 0x0c1018 }],
  facilities: [
    { kind: 'containers', x: 33, z: -6, rot: 0.2, size: 2, variant: 3 },
    { kind: 'containers', x: 34, z: -20, rot: -0.3, size: 1, variant: 1 },
    { kind: 'tanks', x: -34, z: -16 },
    { kind: 'floodlights', x: 0, z: 0 },
  ],
  spawn: { player: [9, 9, 0], ship: [0, 0, Math.PI] },
  hazards: [...HOUSES.map((h) => ({ x: h.x, z: h.z, r: h.r })), ...PILLARS, MAST, ...ROCKS],
  roofs: [ROOF],
  arrival: ARRIVAL,
  bounds: 980,
  extras: echoExtras,
};
