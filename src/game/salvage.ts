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

/** 컨테이너 상자 높이의 절반(m). */
export const CRATE_HALF = 0.65;
/** 수면(SEA_LEVEL) 위로 가장 높은 물마루(m). waveHeight 진폭 합 0.46에 여유. */
export const WAVE_CREST = 0.5;
const CRATE_HANG = -4;

/**
 * 매단 컨테이너 중심의 높이(우주선 기준). winch: 수면에서 매단 자리로 lift만큼 올라오는 중.
 * carry: 4m 아래에 매달리되 갑판에는 얹히고, 물마루 아래로는 내려가지 않는다.
 */
export function crateY(mode: 'winch' | 'carry', lift: number, shipY: number, groundY: number, waterY: number): number {
  const water = waterY - shipY;
  if (mode === 'winch') return water + (CRATE_HANG - water) * lift;
  const floor = Math.max(groundY, waterY + WAVE_CREST) - shipY + CRATE_HALF;
  return Math.max(CRATE_HANG, floor);
}
