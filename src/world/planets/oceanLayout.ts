/** 탈라사 배치 상수. extras와 planets/ocean 둘 다 읽어서 따로 둔다(순환 import 방지). */

/** 보이는 수면 높이. 실제 바닥(우주선 최저 고도·착륙·고도 계산)은 갑판 높이 0. */
export const SEA_LEVEL = -1.6;

/**
 * 수상 도시 갑판(축 정렬 직사각형). 착륙장 갑판은 원점, 나머지는 폭 6m 다리로 잇는다.
 * 다리는 양쪽 갑판과 2m 이상 겹친다(걷는 사람이 이음매에서 끼지 않게).
 */
export const CITY_DECKS: { x: number; z: number; w: number; d: number }[] = [
  { x: 0, z: 0, w: 72, d: 72 }, // 착륙장
  { x: 48, z: 0, w: 30, d: 6 }, // 동쪽 다리
  { x: 80, z: 0, w: 40, d: 36 }, // 동쪽: 인양꾼 부두
  { x: 0, z: -48, w: 6, d: 30 }, // 북쪽 다리
  { x: 0, z: -82, w: 44, d: 44 }, // 북쪽: 크레인 부두
  { x: -48, z: 10, w: 30, d: 6 }, // 서쪽 다리
  { x: -79, z: 10, w: 38, d: 44 }, // 서쪽: 판잣집(다리와 3m 겹침)
];

/** 침몰선(인양 원 중심). 도시에서 약 990m. */
export const WRECK = { x: 700, z: -700 };
/** 인양꾼 자리(동쪽 부두). */
export const SALVAGER_SPOT = { x: 78, z: -6 };
/** 인양한 컨테이너를 내려놓는 자리(착륙장 갑판, 착륙장 밖). */
export const CONTAINER_SPOT = { x: -22, z: 22 };

/** 판잣집(서쪽 부두): 중심·폭(x)·깊이(z)·높이. 충돌은 원(hazards)으로 막는다. */
export const SHACKS: { x: number; z: number; w: number; d: number; h: number }[] = [
  { x: -90, z: -4, w: 7, d: 6, h: 4.5 },
  { x: -70, z: -4, w: 6, d: 5, h: 4 },
  { x: -70, z: 26, w: 6, d: 5, h: 4.2 },
  { x: -92, z: 12, w: 6, d: 7, h: 5 },
];
/** 크레인 기둥(북쪽 부두). */
export const CRANE = { x: 12, z: -92 };
/** 침몰선 뱃머리(물 위로 솟음). 인양 원(반경 12)과 떨어져 있다. */
export const WRECK_BOW = { x: WRECK.x + 30, z: WRECK.z - 6, r: 8, height: 9 };
