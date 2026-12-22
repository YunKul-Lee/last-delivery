/** 두인 유적지 배치 상수. 월드(planets·extras)와 이야기가 함께 읽어서 따로 둔다(순환 import 방지). */

/** 운반차 길: 유적에서 출발해 폐허 셋(RAID_STOPS)을 거쳐 착륙장 옆에 선다. 약 700m. */
export const CONVOY_ROUTE: [number, number][] = [
  [20, -640], [70, -560], [40, -480], [-30, -400], [-60, -310], [-20, -230], [40, -150], [36, -80], [30, -24],
];
/** 습격을 치르는 CONVOY_ROUTE 꼭짓점 번호. */
export const RAID_STOPS = [2, 4, 6];

/** 유적 앞 빈터(착륙 목표). */
export const RUIN_LANDING = { x: -40, z: -640, r: 40 };
export const ISAR_RUIN = { x: -5, z: -660 };
/** 두 그림자가 겹치는 제단. */
export const ALTAR = { x: -10, z: -735 };
export const ISAR_PAD = { x: 24, z: -20 };

export interface Pillar {
  x: number;
  z: number;
  r: number;
  height: number;
}

/** 반쯤 묻힌 거대한 석상: 제단 양옆 둘, 사막의 이정표 둘. */
export const STATUES: Pillar[] = [
  { x: -34, z: -752, r: 6, height: 32 },
  { x: 14, z: -752, r: 6, height: 32 },
  { x: -72, z: -520, r: 7, height: 26 },
  { x: 92, z: -330, r: 6, height: 22 },
];

/** 유적: 제단으로 가는 기둥 길(두 줄). */
export const AVENUE: Pillar[] = [-680, -695, -710, -725].flatMap((z, i) => [
  { x: -24, z, r: 1.6, height: [14, 9, 14, 12][i] },
  { x: 4, z, r: 1.6, height: [6, 14, 11, 14][i] },
]);

/** 폐허 1: 쓰러진 석상(몸통·머리). */
export const FALLEN: Pillar[] = [
  { x: 64, z: -470, r: 7, height: 9 },
  { x: 60, z: -447, r: 4.5, height: 8 },
];

/** 폐허 2: 둥근 기둥 터. */
export const ROTUNDA_CENTER = { x: -90, z: -306, r: 14 };
export const ROTUNDA: Pillar[] = Array.from({ length: 8 }, (_, i) => {
  const a = (i / 8) * Math.PI * 2 + 0.2;
  return {
    x: ROTUNDA_CENTER.x + Math.cos(a) * ROTUNDA_CENTER.r,
    z: ROTUNDA_CENTER.z + Math.sin(a) * ROTUNDA_CENTER.r,
    r: 1.5,
    height: [12, 7, 13, 5, 12, 10, 4, 13][i],
  };
});

/** 폐허 3: 무너진 문(기둥 둘). */
export const GATE: Pillar[] = [
  { x: 66, z: -166, r: 3, height: 19 },
  { x: 66, z: -140, r: 3, height: 12 },
];

/** 발굴 캠프 천막. */
export const TENTS: Pillar[] = [
  { x: -27, z: 12, r: 4, height: 4 },
  { x: -25, z: -16, r: 4, height: 4 },
  { x: -8, z: 32, r: 4, height: 4 },
];
