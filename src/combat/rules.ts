import { Vector3 } from 'three';
import { HULL, LOCK_H, LOCK_HOLD, LOCK_RANGE, LOCK_V, MAX_SHOOTERS, REGEN_DELAY, REGEN_RATE, SHIELD } from './constants';

/** 우주선 앞쪽 원뿔(수평 ±30°, 수직 ±35°, 220m) 안인지. 앞 방향은 (sin yaw, 0, cos yaw). */
export function inCone(shipPos: Vector3, shipYaw: number, pos: Vector3): boolean {
  const dx = pos.x - shipPos.x, dy = pos.y - shipPos.y, dz = pos.z - shipPos.z;
  const flat = Math.hypot(dx, dz);
  if (Math.hypot(flat, dy) > LOCK_RANGE) return false;
  const fwd = dx * Math.sin(shipYaw) + dz * Math.cos(shipYaw);
  if (fwd <= 0) return false;
  const side = dx * Math.cos(shipYaw) - dz * Math.sin(shipYaw);
  return Math.abs(Math.atan2(side, fwd)) <= LOCK_H && Math.abs(Math.atan2(dy, flat)) <= LOCK_V;
}

/** 원뿔 안 가장 가까운 대상. current는 원뿔을 벗어나도 sinceInCone < 0.5초면 유지. */
export function pickTarget(
  shipPos: Vector3,
  shipYaw: number,
  candidates: { id: number; pos: Vector3 }[],
  current: number | null,
  sinceInCone: number,
): number | null {
  if (current !== null && sinceInCone < LOCK_HOLD && candidates.some((c) => c.id === current)) return current;
  let best: number | null = null;
  let bestD = Infinity;
  for (const c of candidates) {
    if (!inCone(shipPos, shipYaw, c.pos)) continue;
    const d = c.pos.distanceTo(shipPos);
    if (d < bestD) {
      bestD = d;
      best = c.id;
    }
  }
  return best;
}

/** 실드 → 선체 순으로 깎이고, 마지막 피격 3초 뒤 실드가 초당 25씩 찬다. 선체는 회복 없음. */
export class Health {
  shield = SHIELD;
  hull = HULL;
  private quiet = 0;

  damage(n: number) {
    this.quiet = 0;
    const s = Math.min(this.shield, n);
    this.shield -= s;
    this.hull = Math.max(0, this.hull - (n - s));
  }

  update(dt: number) {
    this.quiet += dt;
    // 지연이 끝난 뒤의 시간만큼만 회복(프레임이 지연 경계를 걸쳐도 정확히)
    const t = Math.min(dt, this.quiet - REGEN_DELAY);
    if (t > 0 && !this.dead) this.shield = Math.min(SHIELD, this.shield + REGEN_RATE * t);
  }

  get dead() {
    return this.hull <= 0;
  }

  reset() {
    this.shield = SHIELD;
    this.hull = HULL;
    this.quiet = 0;
  }
}

const tmp = new Vector3();
const seg = new Vector3();

/** 한 프레임 이동 구간 a→b가 구(c, r)를 지나는지. 빠른 탄이 대상을 건너뛰는 걸 막는다. */
export function segmentHitsSphere(a: Vector3, b: Vector3, c: Vector3, r: number): boolean {
  seg.subVectors(b, a);
  const len2 = seg.lengthSq();
  const t = len2 > 0 ? Math.max(0, Math.min(1, tmp.subVectors(c, a).dot(seg) / len2)) : 0;
  tmp.copy(a).addScaledVector(seg, t);
  return tmp.distanceToSquared(c) <= r * r;
}

/** 일정 속도 탄으로 움직이는 대상을 맞히는 예상 위치(한 번 근사). */
export function leadPoint(from: Vector3, target: Vector3, targetVel: Vector3, speed: number): Vector3 {
  const t = target.distanceTo(from) / speed;
  return target.clone().addScaledVector(targetVel, t);
}

/** 쏠 차례인 드론: 살아 있는 드론 중 가장 가까운 2대. */
export function shooters(drones: { id: number; pos: Vector3; alive: boolean }[], shipPos: Vector3): Set<number> {
  return new Set(
    drones
      .filter((d) => d.alive)
      .sort((a, b) => a.pos.distanceToSquared(shipPos) - b.pos.distanceToSquared(shipPos))
      .slice(0, MAX_SHOOTERS)
      .map((d) => d.id),
  );
}

/** 지킬 대상이 있는 교전에서 플레이어를 맡는 한 대. 마지막 한 대는 대상을 노리므로 null. */
export function playerHunter(drones: { id: number; alive: boolean }[]): number | null {
  const alive = drones.filter((d) => d.alive).map((d) => d.id);
  return alive.length >= 2 ? Math.min(...alive) : null;
}
