import { Vector3 } from 'three';
import * as C from './constants';
import { Health, inCone, leadPoint, pickTarget, playerHunter, segmentHitsSphere, shooters } from './rules';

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
  | { type: 'wardHit'; at: Vector3 }
  | { type: 'defeat' }
  | { type: 'shot'; enemy: boolean };

export interface EncounterOpts {
  /** orbit: 우주선 둘레를 맴돈다(기본). chase: 뒤에서 쫓아온다. */
  behavior?: 'orbit' | 'chase';
  /** 지면 위 이 높이 아래로만 움직인다(없으면 DRONE_CEILING). */
  ceiling?: number;
  /** 막힌 기둥 밀어내기(world.pushOut). */
  push?: (x: number, z: number, y: number) => { x: number; z: number };
  /** 적의 탄이 막히는 곳인지(world.pillarAt). */
  blocked?: (x: number, z: number, y: number) => boolean;
  /** 지킬 대상의 중심. 있으면 한 대(playerHunter)만 우주선을, 나머지는 이 대상을 맴돌며 쏜다. 체력은 부르는 쪽이 가진다. */
  ward?: { pos: Vector3 };
}

const prev = new Vector3();
const back = new Vector3();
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
  private wardCd = C.WARD_FIRE_GAP;

  constructor(
    private count: number,
    private origin: { pos: Vector3; yaw: number },
    private ground: (x: number, z: number) => number,
    private rng: () => number = Math.random,
    private opts: EncounterOpts = {},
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
    this.wardCd = C.WARD_FIRE_GAP;
    this.spawn();
  }

  /** holdOff: 적이 쏘지 않고 우주선에서 HUNTER_TRAIL 밖에 머문다(도킹 베이 안). */
  update(dt: number, ship: ShipView, firing: boolean, holdOff = false): CombatEvent[] {
    if (this.lost) return [];
    const ev: CombatEvent[] = [];
    this.time += dt;
    this.health.update(dt);

    const chase = this.opts.behavior === 'chase';
    // 지붕 아래로 피하면 날아오던 탄도 사라진다(감속하는 우주선을 뒤에서 따라잡지 않게)
    if (holdOff) for (const b of this.bolts) if (b.enemy) b.active = false;
    const speed = chase ? C.HUNTER_SPEED : C.DRONE_SPEED;
    // 드론: 우주선 주위를 맴돌며 따라온다 / 사냥꾼: 뒤 HUNTER_TRAIL에서 쫓아온다
    const ward = this.opts.ward;
    const hunter = ward ? playerHunter(this.drones) : null;
    const turn = ward ? new Set(hunter === null ? [] : [hunter]) : shooters(this.drones, ship.pos);
    for (const d of this.drones) {
      if (!d.alive) continue;
      if (holdOff) {
        // 지금 방향에서 HUNTER_TRAIL 밖으로 물러서 맴돈다
        back.subVectors(d.pos, ship.pos).setY(0);
        if (back.lengthSq() < 1e-6) back.set(0, 0, -1);
        back.normalize().multiplyScalar(C.HUNTER_TRAIL + 5);
        want.copy(ship.pos).add(back).setY(ship.pos.y + d.lift).sub(d.pos);
      } else if (chase) {
        const fx = Math.sin(ship.yaw), fz = Math.cos(ship.yaw);
        const side = (d.id - (this.count + 1) / 2) * C.HUNTER_SPREAD;
        want.set(ship.pos.x - fx * C.HUNTER_TRAIL + fz * side, ship.pos.y + d.lift, ship.pos.z - fz * C.HUNTER_TRAIL - fx * side).sub(d.pos);
      } else {
        d.phase += dt * (0.35 + (d.id % 2) * 0.15) * (d.id % 2 ? 1 : -1);
        const onWard = ward && d.id !== hunter;
        const lift = onWard ? C.WARD_LIFT_MIN + ((d.id * 7) % (C.WARD_LIFT_MAX - C.WARD_LIFT_MIN)) : d.lift;
        want.set(Math.cos(d.phase) * d.orbit, lift, Math.sin(d.phase) * d.orbit).add(onWard ? ward.pos : ship.pos).sub(d.pos);
      }
      // 목표점까지 거리에 비례(가까우면 느리게) — 멀면 최고 속도
      want.multiplyScalar(chase || holdOff ? 1.5 : 1);
      const len = want.length();
      if (len > speed) want.multiplyScalar(speed / len);
      d.vel.lerp(want, 1 - Math.exp(-(chase ? 3 : 2) * dt));
      d.pos.addScaledVector(d.vel, dt);
      this.pushOut(d.pos);
      this.clampHeight(d.pos);

      d.cooldown -= dt;
      if (!holdOff && d.cooldown <= 0 && turn.has(d.id) && this.canEnemyFire()) {
        // 사냥꾼 탄은 우주선 속도를 더해 쏜다: 우주선이 얼마나 빠르든 늘 초속 35m로 다가오는 느린 탄
        // (더하지 않으면 크루즈로 도망치는 우주선에 영영 닿지 않는다)
        want.subVectors(ship.pos, d.pos).normalize().multiplyScalar(C.ENEMY_BOLT_SPEED);
        if (chase) want.add(ship.vel);
        this.fire(d.pos, want, true);
        this.enemyShots.push(this.time);
        d.cooldown = (C.ENEMY_FIRE_MIN + this.rng() * (C.ENEMY_FIRE_MAX - C.ENEMY_FIRE_MIN)) * (chase ? C.HUNTER_FIRE_SLOW : 1);
        ev.push({ type: 'shot', enemy: true });
      }
    }

    if (ward && this.fireAtWard(dt, ward.pos, hunter)) ev.push({ type: 'shot', enemy: true });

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
        } else if (ward && segmentHitsSphere(prev, b.pos, ward.pos, C.WARD_HIT_R)) {
          b.active = false;
          ev.push({ type: 'wardHit', at: b.pos.clone() });
        } else if (this.opts.blocked?.(b.pos.x, b.pos.z, b.pos.y)) b.active = false;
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

  /** 대상을 노리는 기체들이 번갈아(쏜 지 가장 오래된 것부터) WARD_FIRE_GAP마다 한 발. */
  private fireAtWard(dt: number, target: Vector3, hunter: number | null): boolean {
    this.wardCd -= dt;
    if (this.wardCd > 0) return false;
    const ready = this.drones
      .filter((d) => d.alive && d.id !== hunter && d.pos.distanceTo(target) < C.WARD_FIRE_RANGE)
      .sort((a, b) => a.cooldown - b.cooldown)[0];
    if (!ready) return false;
    this.wardCd = C.WARD_FIRE_GAP;
    ready.cooldown = C.WARD_FIRE_GAP;
    this.fire(ready.pos, want.subVectors(target, ready.pos).normalize().multiplyScalar(C.ENEMY_BOLT_SPEED), true);
    return true;
  }

  private canEnemyFire() {
    const chase = this.opts.behavior === 'chase';
    const window = C.ENEMY_FIRE_MIN * (chase ? C.HUNTER_FIRE_SLOW : 1);
    this.enemyShots = this.enemyShots.filter((t) => this.time - t < window);
    return this.enemyShots.length < (chase ? C.HUNTER_MAX_SHOOTERS : C.MAX_SHOOTERS);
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
    const g = this.ground(p.x, p.z);
    const top = this.opts.ceiling != null ? g + this.opts.ceiling : C.DRONE_CEILING;
    p.y = Math.min(top, Math.max(g + Math.min(C.DRONE_MIN_CLEAR, top - g), p.y));
  }

  private pushOut(p: Vector3) {
    if (!this.opts.push) return;
    const o = this.opts.push(p.x, p.z, p.y);
    p.x = o.x;
    p.z = o.z;
  }

  private spawn() {
    this.drones.length = 0;
    const { pos, yaw } = this.origin;
    const chase = this.opts.behavior === 'chase';
    for (let i = 0; i < this.count; i++) {
      let p: Vector3;
      if (chase) {
        // 뒤 HUNTER_TRAIL, 좌우로 흩어져
        const fx = Math.sin(yaw), fz = Math.cos(yaw);
        const side = (i + 1 - (this.count + 1) / 2) * C.HUNTER_SPREAD * 1.5;
        const d = C.HUNTER_TRAIL + this.rng() * 20;
        p = new Vector3(pos.x - fx * d + fz * side, pos.y + (this.rng() - 0.5) * 6, pos.z - fz * d - fx * side);
      } else {
        const dist = C.SPAWN_MIN + this.rng() * (C.SPAWN_MAX - C.SPAWN_MIN);
        const a = yaw + (i % 2 ? Math.PI : 0) + (this.rng() - 0.5) * 1.2;
        p = new Vector3(pos.x + Math.sin(a) * dist, pos.y + (this.rng() - 0.5) * 20, pos.z + Math.cos(a) * dist);
      }
      this.pushOut(p);
      this.clampHeight(p);
      this.drones.push({
        id: i + 1,
        pos: p,
        vel: new Vector3(),
        hp: this.opts.ward ? C.WARD_RAIDER_HP : C.DRONE_HP,
        alive: true,
        cooldown: 1 + this.rng() * 1.5,
        orbit: C.ORBIT_MIN + this.rng() * (C.ORBIT_MAX - C.ORBIT_MIN),
        phase: Math.atan2(p.z - pos.z, p.x - pos.x),
        lift: (this.rng() - 0.3) * 16,
      });
    }
  }
}
