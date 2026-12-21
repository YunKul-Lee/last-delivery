/** 폭풍 속 정지 비행 인양 규칙(탈라사). three와 무관한 순수 함수. */

export const SALVAGE_MAX_ALT = 15;
export const SALVAGE_MAX_SPEED = 8;
/** 가득 차는 데 걸리는 시간(초) */
export const SALVAGE_HOLD = 5;
/** 조건을 벗어났을 때 줄어드는 양(게이지/초) */
export const SALVAGE_DECAY = 0.12;
/** 원 반경의 몇 배까지 인양 모드(게이지·돌풍) */
export const SALVAGE_ACTIVE_MUL = 4;
export const GUST_SPEED = 7;
export const GUST_PERIOD = 3.5;

export interface SalvageInput {
  /** 원 중심까지 수평 거리 */
  dist: number;
  /** 지면 위 고도 */
  altitude: number;
  /** 수평 속도 */
  speed: number;
  radius: number;
}

export interface SalvageTick {
  gauge: number;
  active: boolean;
  ok: boolean;
  done: boolean;
}

export function salvageTick(gauge: number, dt: number, s: SalvageInput): SalvageTick {
  const active = s.dist <= s.radius * SALVAGE_ACTIVE_MUL;
  const ok = s.dist <= s.radius && s.altitude <= SALVAGE_MAX_ALT && s.speed <= SALVAGE_MAX_SPEED;
  let next = ok ? gauge + dt / SALVAGE_HOLD : Math.max(0, gauge - dt * SALVAGE_DECAY);
  if (next >= 1 - 1e-9) next = 1; // 프레임 합산 오차로 0.9999…에 멈추지 않게
  return { gauge: next, active, ok, done: next === 1 };
}

/** 주기 번호 → 0..1 (정수 해시) */
function hash01(k: number) {
  let h = (k * 374761393) ^ 0x5bd1e995;
  h = Math.imul(h ^ (h >>> 15), 2246822519);
  h = Math.imul(h ^ (h >>> 13), 3266489917);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

/** 돌풍 속도(m/s). 주기마다 방향이 바뀌고, 바뀌는 순간엔 0이라 튀지 않는다. */
export function gust(t: number): { x: number; z: number } {
  const k = Math.floor(t / GUST_PERIOD);
  const frac = t / GUST_PERIOD - k;
  const a = hash01(k) * Math.PI * 2;
  const s = GUST_SPEED * Math.sin(Math.PI * frac);
  return { x: Math.cos(a) * s, z: Math.sin(a) * s };
}
