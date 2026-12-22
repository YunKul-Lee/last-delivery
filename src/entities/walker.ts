import type { Collider } from '../world/terrain';

export const WALK = 4.5;
export const RUN = 8.5;
export const GRAVITY = 18;
export const JUMP = 6.5;
/** 걸어서 오르내릴 수 있는 턱 높이 */
export const STEP = 0.6;
const RADIUS = 0.4;

export interface Walker {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  grounded: boolean;
}

export interface WalkEnv {
  ground(x: number, z: number): number;
  colliders: Collider[];
  gravity: number;
  /** 공중에서 섬 옆면을 벽으로 본다(없으면 지면보다 낮을 때 위로 올려 놓는다). */
  solidSides: boolean;
}

/** 걷기·점프 한 걸음. wish는 월드 좌표 목표 속도(m/s). w를 직접 바꾼다. */
export function stepWalker(w: Walker, wish: { x: number; z: number }, jump: boolean, dt: number, env: WalkEnv): void {
  const accel = 1 - Math.exp(-(w.grounded ? 12 : 3) * dt);
  w.vx += (wish.x - w.vx) * accel;
  w.vz += (wish.z - w.vz) * accel;

  // 수평 이동 + 충돌
  let nx = w.x + w.vx * dt;
  let nz = w.z + w.vz * dt;
  for (const c of env.colliders) {
    const ox = nx - c.x, oz = nz - c.z;
    const d = Math.hypot(ox, oz);
    const min = c.r + RADIUS;
    if (d < min && d > 1e-4) {
      nx = c.x + (ox / d) * min;
      nz = c.z + (oz / d) * min;
    }
  }
  const tooHigh = env.ground(nx, nz) - w.y > STEP;
  if (!tooHigh || (!w.grounded && !env.solidSides)) {
    w.x = nx;
    w.z = nz;
  } else if (!w.grounded) w.vx = w.vz = 0; // 섬 옆면에 부딪힘

  // 수직(중력·점프)
  if (w.grounded && jump) {
    w.vy = JUMP;
    w.grounded = false;
  }
  w.vy -= env.gravity * dt;
  w.y += w.vy * dt;
  const g = env.ground(w.x, w.z);
  if (w.y <= g || (w.grounded && w.y - g < STEP)) {
    w.y = g;
    w.vy = 0;
    w.grounded = true;
  } else w.grounded = false;
}
