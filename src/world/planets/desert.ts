import { desertExtras } from '../extras/desert';
import { AVENUE, FALLEN, GATE, ROTUNDA, STATUES, TENTS } from './desertLayout';
import type { PlanetDef } from './types';

/**
 * 7. 두인 유적지 — 쌍둥이 태양 아래 한낮의 금빛 모래언덕. "발굴단 vs 도굴꾼" 무대.
 * 유적이 착륙장에서 700m 떨어져 있어 지형 판을 넓히고 옮긴다(groundPlate). 작은 태양은 extras가 그린다.
 * 기본 바위(rockCount)는 운반차 길 위에 놓일 수 있어 쓰지 않는다.
 */
export const desert: PlanetDef = {
  id: 'desert',
  name: '두인 유적지',
  subtitle: '발굴 캠프 · 쌍둥이 태양',
  bright: true,
  sky: { top: 0x2a6db0, horizon: 0xe6cfa2, sunColor: 0xfff0d0, sunDir: [0.5, 0.42, -0.55], starOpacity: 0 },
  fog: { color: 0xe0c898, near: 160, far: 640 },
  light: {
    sunColor: 0xfff0d2, sunIntensity: 2.7,
    hemiSky: 0x9cbcd8, hemiGround: 0xb08a54, hemiIntensity: 0.55,
    envIntensity: 0.7, envFloor: 0x9a7a4c,
  },
  terrain: { hillAmp: 0.8, hillFreq: 0.5, ridgeHeight: 6, flatRadius: 45, seed: 7 },
  groundPlate: { x: 0, z: -350, size: 1500, segments: 300 },
  groundMaterial: 'groundDune',
  rockMaterial: 'stoneRuin',
  rockCount: 0,
  skyBodies: [],
  facilities: [
    { kind: 'containers', x: 25, z: 14, rot: 0.3, size: 2, variant: 3 },
    { kind: 'containers', x: 21, z: 19, rot: 0.3, size: 1, variant: 0 },
    { kind: 'antenna', x: 12, z: 26 },
    { kind: 'floodlights', x: 0, z: 0 },
  ],
  spawn: { player: [14, -14, Math.PI * 0.9], ship: [0, 0, Math.PI] },
  hazards: [...STATUES, ...AVENUE, ...FALLEN, ...ROTUNDA, ...GATE, ...TENTS],
  arrival: [0, -200, Math.PI, 80],
  extras: desertExtras,
};
