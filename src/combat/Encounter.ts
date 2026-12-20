import { Vector3 } from 'three';
import * as C from './constants';
import { Health, inCone, leadPoint, pickTarget, segmentHitsSphere, shooters } from './rules';

export interface ShipView {
  pos: Vector3;
  vel: Vector3;
  yaw: number;
}

export interface Drone {
  id: number;
  pos: Vector3;
  vel: Vector3;
  hp: number;
  alive: boolean;
  cooldown: number;
  orbit: number;
  phase: number;
  lift: number;
}

export interface Bolt {
  pos: Vector3;
  vel: Vector3;
  life: number;
  enemy: boolean;
  active: boolean;
}

export type CombatEvent =
  | { type: 'kill'; at: Vector3 }
  | { type: 'hit'; at: Vector3 }
  | { type: 'playerHit' }
  | { type: 'defeat' }
  | { type: 'shot'; enemy: boolean };

const prev = new Vector3();
const want = new Vector3();
const relVel = new Vector3();

/**
 * 교전 하나의 시뮬레이션. three의 Vector3만 쓰고 화면을 모른다.
 * 탄은 고정 크기 풀(아군 48·적 16)을 재사용한다.
 */
export class Encounter {
  readonly drones: Drone[] = [];
  readonly bolts: Bolt[] = [];
  readonly health = new Health();
  lockId: number | null = null;
  private lockOut = 0;
  private fireCd = 0;
  private enemyShots: number[] = [];
  private time = 0;
  private lost = false;

  constructor(
    private count: number,
    private origin: { pos: Vector3; yaw: number },
    private ground: (x: number, z: number) => number,
    private rng: () => number = Math.random,
  ) {
    for (let i = 0; i < C.PLAYER_BOLTS + C.ENEMY_BOLTS; i++) {
      this.bolts.push({ pos: new Vector3(), vel: new Vector3(), life: 0, enemy: i >= C.PLAYER_BOLTS, active: false });
    }
    this.spawn();
  }

  get kills() {
    return this.drones.filter((d) => !d.alive).length;
  }
  get done() {
    return this.drones.every((d) => !d.alive);
  }
  get defeated() {
    return this.lost;
  }

  /** 재시도: 실드·선체 가득, 드론 새로, 탄 비움. */
  reset() {
    this.health.reset();
    for (const b of this.bolts) b.active = false;
    this.lockId = null;
    this.lockOut = 0;
    this.fireCd = 0;
    this.enemyShots = [];
    this.lost = false;
    this.spawn();
  }

  update(dt: number, ship: ShipView, firing: boolean): CombatEvent[] {
    if (this.lost) return [];
    const ev: CombatEvent[] = [];
    this.time += dt;
    this.health.update(dt);

    // 드론: 우주선 주위를 맴돌며 따라온다
    const turn = new Set(shooters(this.drones, ship.pos));
    for (const d of this.drones) {
      if (!d.alive) continue;
      d.phase += dt * (0.35 + (d.id % 2) * 0.15) * (d.id % 2 ? 1 : -1);
      want.set(Math.cos(d.phase) * d.orbit, d.lift, Math.sin(d.phase) * d.orbit).add(ship.pos).sub(d.pos);
      const len = want.length();
      if (len > C.DRONE_SPEED) want.multiplyScalar(C.DRONE_SPEED / len);
      d.vel.lerp(want, 1 - Math.exp(-2 * dt));
      d.pos.addScaledVector(d.vel, dt);
      this.clampHeight(d.pos);

      d.cooldown -= dt;
      if (d.cooldown <= 0 && turn.has(d.id) && this.canEnemyFire()) {
        this.fire(d.pos, want.subVectors(ship.pos, d.pos).normalize().multiplyScalar(C.ENEMY_BOLT_SPEED), true);
        this.enemyShots.push(this.time);
        d.cooldown = C.ENEMY_FIRE_MIN + this.rng() * (C.ENEMY_FIRE_MAX - C.ENEMY_FIRE_MIN);
        ev.push({ type: 'shot', enemy: true });
      }
    }

    // 조준 고정
    const alive = this.drones.filter((d) => d.alive);
    const cur = alive.find((d) => d.id === this.lockId);
    this.lockOut = cur && inCone(ship.pos, ship.yaw, cur.pos) ? 0 : this.lockOut + dt;
    this.lockId = pickTarget(ship.pos, ship.yaw, alive, this.lockId, this.lockOut);
    if (this.lockId !== cur?.id) this.lockOut = 0;

    // 아군 사격
    this.fireCd -= dt;
    if (firing && this.fireCd <= 0) {
      const fwd = new Vector3(Math.sin(ship.yaw), 0, Math.cos(ship.yaw));
      const muzzle = ship.pos.clone().addScaledVector(fwd, 4);
      const target = alive.find((d) => d.id === this.lockId);
      // 탄에 우주선 속도가 더해지므로 상대 속도로 앞질러 겨눈다
      const dir = target ? leadPoint(muzzle, target.pos, relVel.subVectors(target.vel, ship.vel), C.PLAYER_BOLT_SPEED).sub(muzzle).normalize() : fwd;
      this.fire(muzzle, dir.multiplyScalar(C.PLAYER_BOLT_SPEED).add(ship.vel), false);
      this.fireCd = 1 / C.FIRE_RATE;
      ev.push({ type: 'shot', enemy: false });
    }

    // 탄 이동·명중
    for (const b of this.bolts) {
      if (!b.active) continue;
      prev.copy(b.pos);
      b.pos.addScaledVector(b.vel, dt);
      b.life -= dt;
      if (b.life <= 0) {
        b.active = false;
        continue;
      }
      if (b.enemy) {
        if (segmentHitsSphere(prev, b.pos, ship.pos, C.SHIP_HIT_R)) {
          b.active = false;
          this.health.damage(C.BOLT_DAMAGE);
          ev.push({ type: 'playerHit' });
          if (this.health.dead) {
            this.lost = true;
            ev.push({ type: 'defeat' });
            return ev;
          }
        }
        continue;
      }
      for (const d of this.drones) {
        if (!d.alive || !segmentHitsSphere(prev, b.pos, d.pos, C.DRONE_HIT_R)) continue;
        b.active = false;
        d.hp--;
        ev.push({ type: 'hit', at: d.pos.clone() });
        if (d.hp <= 0) {
          d.alive = false;
          if (this.lockId === d.id) this.lockId = null;
          ev.push({ type: 'kill', at: d.pos.clone() });
        }
        break;
      }
    }
    return ev;
  }

  private canEnemyFire() {
    this.enemyShots = this.enemyShots.filter((t) => this.time - t < C.ENEMY_FIRE_MIN);
    return this.enemyShots.length < C.MAX_SHOOTERS;
  }

  private fire(from: Vector3, vel: Vector3, enemy: boolean) {
    const b = this.bolts.find((x) => x.enemy === enemy && !x.active);
    if (!b) return;
    b.active = true;
    b.pos.copy(from);
    b.vel.copy(vel);
    b.life = enemy ? C.ENEMY_BOLT_LIFE : C.PLAYER_BOLT_LIFE;
  }

  private clampHeight(p: Vector3) {
    p.y = Math.min(C.DRONE_CEILING, Math.max(this.ground(p.x, p.z) + C.DRONE_MIN_CLEAR, p.y));
  }

  private spawn() {
    this.drones.length = 0;
    const { pos, yaw } = this.origin;
    for (let i = 0; i < this.count; i++) {
      const dist = C.SPAWN_MIN + this.rng() * (C.SPAWN_MAX - C.SPAWN_MIN);
      const a = yaw + (i % 2 ? Math.PI : 0) + (this.rng() - 0.5) * 1.2;
      const p = new Vector3(pos.x + Math.sin(a) * dist, pos.y + (this.rng() - 0.5) * 20, pos.z + Math.cos(a) * dist);
      this.clampHeight(p);
      this.drones.push({
        id: i + 1,
        pos: p,
        vel: new Vector3(),
        hp: C.DRONE_HP,
        alive: true,
        cooldown: 1 + this.rng() * 1.5,
        orbit: C.ORBIT_MIN + this.rng() * (C.ORBIT_MAX - C.ORBIT_MIN),
        phase: Math.atan2(p.z - pos.z, p.x - pos.x),
        lift: (this.rng() - 0.3) * 16,
      });
    }
  }
}
