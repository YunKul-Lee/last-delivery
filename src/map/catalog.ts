/** 우주 지도에 그리는 행성 목록. 장면이 있는지는 PLANETS로 판단한다(여기선 three를 쓰지 않는다). */
export interface MapEntry {
  id: string;
  name: string;
  /** 한 줄 설명(사건) */
  event: string;
  /** 지도 궤도 반경(지도 단위) */
  orbit: number;
  /** 시작 각도(rad) */
  phase: number;
  size: number;
  color: number;
  ring?: boolean;
  /** 갈 수 있게 될 때까지 이름 없이 '신호 없음'으로 보인다. */
  hidden?: boolean;
}

export const MAP_ENTRIES: MapEntry[] = [
  { id: 'vela3', name: '벨라-3 전초기지', event: '첫 계약, 기지 적응', orbit: 110, phase: 0.4, size: 9, color: 0xc0603e },
  { id: 'ice', name: '글라시아 연구 위성', event: '고립된 연구소 구조', orbit: 145, phase: 2.2, size: 8, color: 0xbfe0f2 },
  { id: 'volcano', name: '이그니스 채굴장', event: '채굴 노동자 파업', orbit: 180, phase: 4.1, size: 10, color: 0xe2552c },
  { id: 'jungle', name: '베르단트', event: '실종된 탐사대 수색', orbit: 215, phase: 1.1, size: 12, color: 0x3e9a5a },
  { id: 'station', name: '할로 정거장', event: '밀수와 현상금', orbit: 255, phase: 3.3, size: 16, color: 0x8fa7c9, ring: true },
  { id: 'ocean', name: '탈라사', event: '침몰선 인양', orbit: 290, phase: 5.4, size: 13, color: 0x2a6fb5 },
  { id: 'desert', name: '두인 유적지', event: '발굴단 vs 도굴꾼', orbit: 325, phase: 0.2, size: 11, color: 0xd6b06a },
  { id: 'belt', name: '파편대 K-9', event: '해적 기지 잠입', orbit: 360, phase: 2.8, size: 7, color: 0x8a8a8a },
  { id: 'echo', name: '에코', event: '기업 함대 도착', orbit: 400, phase: 4.7, size: 9, color: 0x6a7a90, hidden: true },
];

export type EntryStatus = 'current' | 'open' | 'uncharted' | 'nosignal';

export function entryStatus(e: MapEntry, builtIds: ReadonlySet<string>, currentId: string): EntryStatus {
  if (e.hidden && !builtIds.has(e.id)) return 'nosignal';
  if (e.id === currentId) return 'current';
  return builtIds.has(e.id) ? 'open' : 'uncharted';
}

/** 공전 위치. 바깥 궤도일수록 느리다. */
export function orbitPosition(e: MapEntry, t: number): { x: number; z: number } {
  const a = e.phase + (t * 0.6) / e.orbit;
  return { x: Math.cos(a) * e.orbit, z: Math.sin(a) * e.orbit };
}

/** 이야기용 거리(AU). 게임 규칙에는 영향 없음. */
export function distanceAU(a: MapEntry, b: MapEntry, t: number): number {
  const p = orbitPosition(a, t);
  const q = orbitPosition(b, t);
  return Math.round(Math.hypot(p.x - q.x, p.z - q.z) * 0.02 * 10) / 10;
}

/** 지도 카드의 단서 줄. 단서가 없는 행성(에코)이면 빈 줄. */
export function clueLine(clues: readonly { planet: string }[], planet: string, found?: string): string {
  return clues.some((c) => c.planet === planet) ? `단서: ${found ?? '미획득'}` : '';
}
