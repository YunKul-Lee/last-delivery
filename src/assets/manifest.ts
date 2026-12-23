/**
 * 머티리얼 목록 — 게임의 모든 표면은 여기 있는 id로만 만든다.
 *
 * 지금은 색·거칠기·금속성 값만으로 그린다. AI로 텍스처를 만들면
 * public/assets/tex/<path>_<map>.webp 로 넣고 해당 항목에 `textures`를 붙이면 끝이다.
 *   예) textures: { path: 'world/ground_rock', repeat: [40, 40] }
 *       → world/ground_rock_albedo.webp, _normal.webp, _roughness.webp, _metalness.webp 를 읽는다.
 * 파일이 없으면 콘솔에 경고만 남기고 기본 색으로 계속 그린다.
 */

import type { ProcKind } from './procedural';

export type MapKind = 'albedo' | 'normal' | 'roughness' | 'metalness' | 'emissive';

export interface TextureSet {
  /** public/assets/tex/ 기준 경로, 확장자·접미사 제외 */
  path: string;
  repeat?: [number, number];
  /** 생략하면 albedo·normal·roughness·metalness 네 장 */
  maps?: MapKind[];
}

/** AI 텍스처가 없을 때 쓰는 절차적 텍스처. textures가 로드되면 그쪽이 덮어쓴다. */
export interface ProceduralDef {
  kind: ProcKind;
  repeat?: [number, number];
  normalScale?: number;
}

export interface MaterialDef {
  color: number;
  roughness: number;
  metalness: number;
  emissive?: number;
  emissiveIntensity?: number;
  transparent?: boolean;
  opacity?: number;
  /** 지오메트리의 color 속성을 곱한다. color가 없는 메시에 쓰면 검게 나온다. */
  vertexColors?: boolean;
  textures?: TextureSet;
  procedural?: ProceduralDef;
}

export const MATERIALS = {
  // ── world ────────────────────────────────
  groundRock: { color: 0x7a4c3a, roughness: 0.95, metalness: 0.0 },
  rock: { color: 0x5b3a2e, roughness: 0.9, metalness: 0.05 },
  padBase: { color: 0x3a4048, roughness: 0.6, metalness: 0.7 },
  /** 반사 바닥 위에 반투명으로 덮는 판. opacity를 낮출수록 거울에 가까워진다. */
  padSurface: { color: 0x1c232b, roughness: 0.3, metalness: 0.9, transparent: true, opacity: 0.68 },
  padStripe: { color: 0x000000, roughness: 0.5, metalness: 0, emissive: 0x39d7ff, emissiveIntensity: 1.3 },
  padWarn: { color: 0x000000, roughness: 0.5, metalness: 0, emissive: 0xffa03a, emissiveIntensity: 1.4 },
  groundIce: { color: 0xcfe2ee, roughness: 0.32, metalness: 0.05 },
  rockIce: { color: 0x6f8796, roughness: 0.55, metalness: 0.1 },
  concrete: { color: 0x8a8478, roughness: 0.85, metalness: 0.05 },
  structMetal: { color: 0x4a525a, roughness: 0.45, metalness: 0.8 },
  structPaint: { color: 0xb8b2a4, roughness: 0.55, metalness: 0.3 },
  windowLight: { color: 0x000000, roughness: 0.3, metalness: 0, emissive: 0xffd9a0, emissiveIntensity: 1.6 },
  beaconRed: { color: 0x000000, roughness: 0.3, metalness: 0, emissive: 0xff3030, emissiveIntensity: 5 },

  // ── ship ─────────────────────────────────
  /** 동체(Lathe/Cylinder UV: 둘레 0..1, 길이 0..1) */
  hullPanel: { color: 0xe4e6e9, roughness: 0.55, metalness: 0.4, procedural: { kind: 'panels', repeat: [4, 3], normalScale: 0.7 } },
  /** 날개(Extrude UV는 미터 단위라 반복을 작게) */
  hullWing: { color: 0xe4e6e9, roughness: 0.55, metalness: 0.4, procedural: { kind: 'panels', repeat: [0.2, 0.2], normalScale: 0.7 } },
  hullDark: { color: 0x2b3137, roughness: 0.65, metalness: 0.7, procedural: { kind: 'panelsFine', repeat: [2, 2], normalScale: 0.8 } },
  hullAccent: { color: 0xd4602c, roughness: 0.5, metalness: 0.25 },
  chrome: { color: 0xd0d4d8, roughness: 0.12, metalness: 1.0 },
  intake: { color: 0x0b0d10, roughness: 0.8, metalness: 0.5 },
  canopy: { color: 0x0c1a22, roughness: 0.03, metalness: 1.0, emissive: 0x07303f, emissiveIntensity: 0.3 },
  engineCore: { color: 0x000000, roughness: 0.2, metalness: 0, emissive: 0x7fd8ff, emissiveIntensity: 6 },
  navRed: { color: 0x000000, roughness: 0.3, metalness: 0, emissive: 0xff2a2a, emissiveIntensity: 4 },
  navGreen: { color: 0x000000, roughness: 0.3, metalness: 0, emissive: 0x2aff6a, emissiveIntensity: 4 },
  lampWhite: { color: 0x000000, roughness: 0.3, metalness: 0, emissive: 0xfff4e0, emissiveIntensity: 5 },

  // ── character ────────────────────────────
  suitFabric: { color: 0xd9d4c9, roughness: 0.95, metalness: 0, procedural: { kind: 'fabric', repeat: [1, 1], normalScale: 0.6 } },
  armorWhite: { color: 0xf0ece4, roughness: 0.45, metalness: 0.1, procedural: { kind: 'armor', repeat: [1, 1], normalScale: 0.5 } },
  suitDark: { color: 0x2a2e33, roughness: 0.6, metalness: 0.4, procedural: { kind: 'panelsFine', repeat: [1, 1], normalScale: 0.4 } },
  suitJoint: { color: 0x3a4048, roughness: 0.35, metalness: 0.9 },
  suitAccent: { color: 0xe0642a, roughness: 0.5, metalness: 0.2 },
  rubber: { color: 0x1a1c1f, roughness: 0.9, metalness: 0 },
  /** 금 코팅 바이저 — 환경맵을 반사해야 제맛 */
  visor: { color: 0xd8a450, roughness: 0.06, metalness: 1.0, emissive: 0x2a1400, emissiveIntensity: 0.4 },
  suitLight: { color: 0x000000, roughness: 0.3, metalness: 0, emissive: 0x58e1ff, emissiveIntensity: 1.6 },
  /** 유나의 우주복: 청록빛 흰 장갑 + 청록 포인트 */
  armorYuna: { color: 0xdff1ee, roughness: 0.42, metalness: 0.1, procedural: { kind: 'armor', repeat: [1, 1], normalScale: 0.5 } },
  suitYunaAccent: { color: 0x2fb8a8, roughness: 0.5, metalness: 0.2 },

  // ── story props ──────────────────────────
  crateBody: { color: 0x6d7a5a, roughness: 0.7, metalness: 0.3, procedural: { kind: 'panelsFine', repeat: [1, 1], normalScale: 0.5 } },
  crateTrim: { color: 0xd8a23a, roughness: 0.5, metalness: 0.4 },
  terminalScreen: { color: 0x000000, roughness: 0.3, metalness: 0, emissive: 0x6ff0c8, emissiveIntensity: 1.8 },

  // ── ignis ────────────────────────────────
  groundBasalt: { color: 0x2c2523, roughness: 0.92, metalness: 0.05 },
  rockBasalt: { color: 0x1d1917, roughness: 0.85, metalness: 0.1 },
  armorMiner: { color: 0xc99a3e, roughness: 0.5, metalness: 0.15, procedural: { kind: 'armor', repeat: [1, 1], normalScale: 0.5 } },
  suitMinerAccent: { color: 0x3c434a, roughness: 0.6, metalness: 0.3 },

  // ── verdant ──────────────────────────────
  groundMoss: { color: 0x34472a, roughness: 0.95, metalness: 0 },
  rockMossy: { color: 0x3d4a36, roughness: 0.9, metalness: 0.05 },
  trunk: { color: 0x4a3c2c, roughness: 0.92, metalness: 0 },
  leaf: { color: 0x2f5a2a, roughness: 0.75, metalness: 0 },
  flowerGlow: { color: 0x401838, roughness: 0.5, metalness: 0, emissive: 0xff7ad0, emissiveIntensity: 1.6 },
  armorScientist: { color: 0xe6e8f0, roughness: 0.45, metalness: 0.1, procedural: { kind: 'armor', repeat: [1, 1], normalScale: 0.5 } },
  suitScientistAccent: { color: 0x7a5cc8, roughness: 0.5, metalness: 0.2 },

  // ── station (할로 정거장) ─────────────────
  hullPlate: { color: 0x7a818c, roughness: 0.6, metalness: 0.45, procedural: { kind: 'panels', repeat: [220, 220], normalScale: 0.7 } },
  hullTrim: { color: 0x555b66, roughness: 0.55, metalness: 0.55, procedural: { kind: 'panelsFine', repeat: [2, 6], normalScale: 0.6 } },
  neonPink: { color: 0x200814, roughness: 0.4, metalness: 0, emissive: 0xff3aa8, emissiveIntensity: 3 },
  neonCyan: { color: 0x061a20, roughness: 0.4, metalness: 0, emissive: 0x30e8ff, emissiveIntensity: 2.6 },
  armorBroker: { color: 0x3a3440, roughness: 0.5, metalness: 0.3, procedural: { kind: 'armor', repeat: [1, 1], normalScale: 0.5 } },
  suitBrokerAccent: { color: 0xe0a030, roughness: 0.45, metalness: 0.4 },
  hunterHull: { color: 0x1c1e24, roughness: 0.4, metalness: 0.85, procedural: { kind: 'panelsFine', repeat: [1, 1], normalScale: 0.6 } },
  hunterGlow: { color: 0x000000, roughness: 0.3, metalness: 0, emissive: 0xffa020, emissiveIntensity: 4 },

  // ── ocean (탈라사) ───────────────────────
  deckWood: { color: 0x4a3e32, roughness: 0.85, metalness: 0.05, procedural: { kind: 'panels', repeat: [12, 12], normalScale: 0.6 } },
  deckMetal: { color: 0x4c545c, roughness: 0.5, metalness: 0.6, procedural: { kind: 'panelsFine', repeat: [6, 6], normalScale: 0.6 } },
  piling: { color: 0x2e3236, roughness: 0.8, metalness: 0.3 },
  shackWall: { color: 0x5a6670, roughness: 0.75, metalness: 0.35, procedural: { kind: 'panelsFine', repeat: [2, 1], normalScale: 0.7 } },
  windowGlow: { color: 0x201408, roughness: 0.5, metalness: 0, emissive: 0xffb46a, emissiveIntensity: 2.2 },
  wreckHull: { color: 0x3a2c24, roughness: 0.8, metalness: 0.5, procedural: { kind: 'panels', repeat: [3, 3], normalScale: 0.9 } },
  buoy: { color: 0x401010, roughness: 0.5, metalness: 0.1, emissive: 0xff3020, emissiveIntensity: 2 },
  armorSalvager: { color: 0xd8b030, roughness: 0.55, metalness: 0.1, procedural: { kind: 'armor', repeat: [1, 1], normalScale: 0.5 } },
  suitSalvagerAccent: { color: 0x2a3a48, roughness: 0.6, metalness: 0.2 },

  // ── desert (두인 유적지) ─────────────────
  groundDune: { color: 0xdcb882, roughness: 0.96, metalness: 0 },
  stoneRuin: { color: 0xc8b08a, roughness: 0.9, metalness: 0, procedural: { kind: 'sandstone', repeat: [1, 1], normalScale: 0.8 } },
  /** 유적 조각(ruinKit): UV는 미터 단위, 정점 색으로 풍화를 입힌다 */
  stoneCarved: { color: 0xd8c4a0, roughness: 0.95, metalness: 0, vertexColors: true, procedural: { kind: 'sandstone', repeat: [1, 1], normalScale: 0.9 } },
  tentCanvas: { color: 0xd9cdb2, roughness: 0.95, metalness: 0, procedural: { kind: 'fabric', repeat: [4, 4], normalScale: 0.5 } },
  armorArchaeologist: { color: 0xc8a87a, roughness: 0.6, metalness: 0.05, procedural: { kind: 'armor', repeat: [1, 1], normalScale: 0.5 } },
  suitArchaeologistAccent: { color: 0x2f7f8c, roughness: 0.55, metalness: 0.15 },
  raiderHull: { color: 0x7a4326, roughness: 0.75, metalness: 0.5, procedural: { kind: 'panelsFine', repeat: [1, 1], normalScale: 0.8 } },
  raiderGlow: { color: 0x000000, roughness: 0.3, metalness: 0, emissive: 0xff5a18, emissiveIntensity: 4 },
  convoyBody: { color: 0x66755f, roughness: 0.7, metalness: 0.25, vertexColors: true, procedural: { kind: 'panelsFine', repeat: [2, 1], normalScale: 0.6 } },
  convoyTrim: { color: 0xe0a83c, roughness: 0.5, metalness: 0.3 },

  // ── belt (파편대 K-9) ─────────────────────
  /** 정점 색으로 결을 입힌다. UV는 미터 단위 */
  asteroidRock: { color: 0x9a8f88, roughness: 0.95, metalness: 0.05, vertexColors: true, procedural: { kind: 'sandstone', repeat: [1, 1], normalScale: 1 } },
  beltMetal: { color: 0x4a4038, roughness: 0.6, metalness: 0.6, procedural: { kind: 'panelsFine', repeat: [2, 2], normalScale: 0.8 } },
  armorRhea: { color: 0xb8c4d8, roughness: 0.5, metalness: 0.12, procedural: { kind: 'armor', repeat: [1, 1], normalScale: 0.5 } },
  suitRheaAccent: { color: 0xe8b52a, roughness: 0.5, metalness: 0.2 },
  alarmRed: { color: 0x200404, roughness: 0.4, metalness: 0, emissive: 0xff2a1a, emissiveIntensity: 3 },
  lampGlow: { color: 0x202018, roughness: 0.4, metalness: 0, emissive: 0xfff0c0, emissiveIntensity: 4 },

  // ── echo (에코) ───────────────────────────
  groundAsh: { color: 0x74757c, roughness: 0.95, metalness: 0 },
  houseWall: { color: 0x6a645c, roughness: 0.9, metalness: 0.05, procedural: { kind: 'panelsFine', repeat: [1, 1], normalScale: 0.6 } },
  houseRoof: { color: 0x3a3c42, roughness: 0.8, metalness: 0.2 },
  fleetHull: { color: 0x3c4454, roughness: 0.5, metalness: 0.5, emissive: 0x10141c, emissiveIntensity: 1 },
  fleetGlow: { color: 0x000000, roughness: 0.4, metalness: 0, emissive: 0xffa24a, emissiveIntensity: 2.4 },
  armorChild: { color: 0xe8d8b0, roughness: 0.6, metalness: 0.05, procedural: { kind: 'armor', repeat: [1, 1], normalScale: 0.5 } },
  suitChildAccent: { color: 0xe07a8a, roughness: 0.55, metalness: 0.1 },
  armorCaptain: { color: 0x2c3444, roughness: 0.4, metalness: 0.35, procedural: { kind: 'armor', repeat: [1, 1], normalScale: 0.5 } },
  suitCaptainAccent: { color: 0xe8842a, roughness: 0.45, metalness: 0.3 },

  // ── combat ───────────────────────────────
  droneHull: { color: 0x2a2d33, roughness: 0.45, metalness: 0.8, procedural: { kind: 'panelsFine', repeat: [1, 1], normalScale: 0.6 } },
  droneEye: { color: 0x000000, roughness: 0.3, metalness: 0, emissive: 0xff2a1a, emissiveIntensity: 4 },
  boltPlayer: { color: 0x000000, roughness: 0.3, metalness: 0, emissive: 0x5ff3ff, emissiveIntensity: 5 },
  boltEnemy: { color: 0x000000, roughness: 0.3, metalness: 0, emissive: 0xff4a2a, emissiveIntensity: 5 },
  burstHot: { color: 0x000000, roughness: 0.4, metalness: 0, emissive: 0xffa040, emissiveIntensity: 3.5 },
} satisfies Record<string, MaterialDef>;

export type MaterialId = keyof typeof MATERIALS;
