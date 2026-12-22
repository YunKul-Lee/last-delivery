import { islandAt, type Island } from '../world/islands';

/** 빛 속에서 이만큼 지나면 들킨다(초) */
export const DETECT_SECONDS = 1;
/** 가득 찬 게이지가 어둠 속에서 다 빠지는 시간(초) */
export const CALM_SECONDS = 1.5;
/** 들키거나 떨어진 뒤 다시 서기까지(초) */
export const RESPAWN_SECONDS = 1;
/** 발이 이 높이 아래로 내려가면 떨어진 것. 섬 윗면은 모두 0 이상이다. */
export const FALL_Y = -4;
/** 발에서 몸 중심까지 */
export const CHEST = 1;

/** 빛을 가리는 바위. top은 월드 높이. */
export interface Cover {
  x: number;
  z: number;
  r: number;
  top: number;
}

/** 탐조등 하나. 바닥의 빛 원이 from↔to를 오간다(period초에 한 번 왕복). */
export interface Lamp {
  /** 비추는 섬 */
  island: string;
  from: [number, number];
  to: [number, number];
  r: number;
  period: number;
  /** 0~1: 시작 위치를 주기의 이만큼 앞당긴다 */
  phase: number;
  /** 광원 [x, y, z] */
  source: [number, number, number];
}

type Point = { x: number; y: number; z: number };

/** 빛 원의 중심. 일정한 속도로 왕복한다. */
export function lampCenter(l: Lamp, t: number): { x: number; z: number } {
  const u = (((t / l.period + l.phase) % 1) + 1) % 1;
  const k = u < 0.5 ? u * 2 : 2 - u * 2;
  return { x: l.from[0] + (l.to[0] - l.from[0]) * k, z: l.from[1] + (l.to[1] - l.from[1]) * k };
}

/** 광원→p 선분이 바위(원기둥)를 지나는지: 원 안을 지나는 구간에서 가장 낮은 곳(p 쪽 끝)이 바위 꼭대기보다 낮은가. */
function shaded(s: [number, number, number], p: Point, c: Cover): boolean {
  const dx = p.x - s[0], dz = p.z - s[2];
  const ox = s[0] - c.x, oz = s[2] - c.z;
  const a = dx * dx + dz * dz;
  if (a < 1e-9) return false;
  const b = ox * dx + oz * dz;
  const disc = b * b - a * (ox * ox + oz * oz - c.r * c.r);
  if (disc <= 0) return false;
  const q = Math.sqrt(disc);
  const enter = Math.max(0, (-b - q) / a), leave = Math.min(1, (-b + q) / a);
  return enter < leave && s[1] + (p.y - s[1]) * leave < c.top;
}

/**
 * p(몸 중심)가 빛 속인지. 광원에서 p를 지나는 선이 섬 윗면에 닿는 점이 빛 원 안이고 가리는 바위가 없으면 true.
 * 바닥 셰이더(extras/belt.ts)도 같은 식으로 그림자를 비운다.
 */
export function inBeam(l: Lamp, t: number, p: Point, islandY: number, covers: Cover[]): boolean {
  const [sx, sy, sz] = l.source;
  if (p.y >= sy) return false;
  const k = (sy - islandY) / (sy - p.y);
  const c = lampCenter(l, t);
  if (Math.hypot(sx + (p.x - sx) * k - c.x, sz + (p.z - sz) * k - c.z) > l.r) return false;
  return !covers.some((v) => shaded(l.source, p, v));
}

export type StealthEvent = 'caught' | 'fell' | 'respawn';

/** 행성이 주는 잠입 배치. safe는 섬 id별 다시 서는 자리. */
export interface StealthLayout {
  safe: Record<string, { x: number; z: number; yaw: number }>;
  lamps: Lamp[];
  covers: Cover[];
}

/** 섬 위 도보의 규칙: 발각 게이지, 낙하, 마지막으로 밟은 섬에서 다시 시작. 화면을 모른다. */
export class StealthRun {
  gauge = 0;
  private clock = 0;
  private left = 0;
  private last: string;

  constructor(
    private layout: StealthLayout & { islands: Island[] },
    startIsland: string,
  ) {
    this.last = startIsland;
  }

  /** 탐조등 시계. update를 부르지 않는 동안(지도)에는 멈춘다. */
  get time() {
    return this.clock;
  }
  /** 들키거나 떨어진 뒤 다시 서기 전까지 true. 그동안 움직임과 상호작용을 막는다. */
  get frozen() {
    return this.left > 0;
  }
  /** 마지막으로 밟은 섬 id(다리는 빼고). */
  get island() {
    return this.last;
  }
  get spot() {
    return this.layout.safe[this.last];
  }

  /** 우주선에서 내렸을 때 */
  enter(island: string) {
    this.last = island;
    this.gauge = 0;
    this.left = 0;
  }

  /** 도보가 아닐 때: 탐조등만 움직인다. */
  idle(dt: number) {
    this.clock += dt;
  }

  /** w: 발 위치. watching: 탐조등이 플레이어를 잡는 단계인지. */
  update(dt: number, w: Point & { grounded: boolean }, watching: boolean): StealthEvent | null {
    this.clock += dt;
    if (this.frozen) {
      this.left -= dt;
      if (this.left > 0) return null;
      this.enter(this.last);
      return 'respawn';
    }
    if (w.y < FALL_Y) return this.stop('fell');
    if (w.grounded) {
      const on = islandAt(this.layout.islands, w.x, w.z, false);
      if (on) this.last = on.id;
    }
    if (!watching) {
      this.gauge = 0;
      return null;
    }
    const chest = { x: w.x, y: w.y + CHEST, z: w.z };
    const seen = this.layout.lamps.some((l) => {
      const i = this.layout.islands.find((k) => k.id === l.island);
      return !!i && inBeam(l, this.clock, chest, i.y, this.layout.covers);
    });
    this.gauge = Math.max(0, Math.min(1, this.gauge + (seen ? dt / DETECT_SECONDS : -dt / CALM_SECONDS)));
    // 1/60을 60번 더해도 1에 못 미치는 부동소수 오차를 봐준다
    return this.gauge > 1 - 1e-6 ? this.stop('caught') : null;
  }

  private stop(why: 'caught' | 'fell'): StealthEvent {
    this.left = RESPAWN_SECONDS;
    return why;
  }
}
