import { Vector3 } from 'three';
import { WARD_BOLT_DAMAGE } from '../combat/constants';
import { Encounter, type CombatEvent, type EncounterOpts, type ShipView } from '../combat/Encounter';
import type { EscortDef } from '../story/types';

/** 구간 호위 수치(spec 값). 손맛 조정은 여기서. 거리는 모두 수평(m). */
export const CONVOY_SPEED = 18;
export const DEPART_RANGE = 150;
export const WAIT_RANGE = 250;
export const CONVOY_HP = 100;
export const RAID_REPAIR = 30;
export const LOW_HP = 30;
/** 재시도할 때 우주선을 두는 곳: 길을 따라 이만큼 뒤, 지면 위 이 높이. */
const RETRY_BACK = 60;
const RETRY_HEIGHT = 30;
/** 우주선이 내려앉을 수 없는 운반차 둘레: 날개 반폭 6.6 + 운반차 반길이 3.8 */
const CONVOY_CLEARANCE = 11;
/** 적이 겨누는 곳(바닥 위) */
const WARD_HEIGHT = 2;

type Route = EscortDef['route'];

export function routeLength(route: Route, upTo = route.length - 1): number {
  let s = 0;
  for (let i = 1; i <= upTo; i++) s += Math.hypot(route[i][0] - route[i - 1][0], route[i][1] - route[i - 1][1]);
  return s;
}

/** 길을 따라 s(m) 간 자리와 방향(우주선과 같은 기준: +Z가 0). 범위를 벗어나면 양 끝. */
export function routePoint(route: Route, s: number): { x: number; z: number; yaw: number } {
  let left = Math.max(0, s);
  for (let i = 1; i < route.length; i++) {
    const [ax, az] = route[i - 1];
    const dx = route[i][0] - ax, dz = route[i][1] - az;
    const len = Math.hypot(dx, dz);
    if (left <= len || i === route.length - 1) {
      const k = Math.min(1, left / len);
      return { x: ax + dx * k, z: az + dz * k, yaw: Math.atan2(dx, dz) };
    }
    left -= len;
  }
  return { x: route[0][0], z: route[0][1], yaw: 0 };
}

/** 지금 자리나 미끄러져 닿을 자리(속도/3)가 운반차와 너무 가까운지. */
export function landingOnConvoy(convoy: { x: number; z: number }, x: number, z: number, vx: number, vz: number): boolean {
  const near = (px: number, pz: number) => Math.hypot(px - convoy.x, pz - convoy.z) < CONVOY_CLEARANCE;
  return near(x, z) || near(x + vx / 3, z + vz / 3);
}

export type EscortEvent =
  | CombatEvent
  | { type: 'depart' }
  | { type: 'raidStart'; raid: number }
  | { type: 'raidClear'; raid: number }
  | { type: 'low' }
  | { type: 'lost'; cause: 'convoy' | 'ship' }
  | { type: 'arrived' };

/**
 * 구간 호위 하나의 진행. 운반차가 길을 달리다 폐허마다 멈춰 습격을 치른다. 화면·이야기를 모른다.
 * 습격마다 새 Encounter를 만들고(플레이어 실드·선체도 가득), 지면 재시도는 그 습격부터.
 */
export class EscortRun {
  state: 'waiting' | 'driving' | 'paused' | 'raid' | 'lost' | 'arrived' = 'waiting';
  /** 바닥 위 자리(y = 지면) */
  readonly pos = new Vector3();
  yaw = 0;
  hp = CONVOY_HP;
  /** 지금 또는 다음 습격(0부터). 다 막으면 raids.length */
  raid = 0;
  /** 습격 중(과 진 직후)에만 있다 */
  enc: Encounter | null = null;
  private s = 0;
  private lowTold = false;

  constructor(
    readonly def: EscortDef,
    private ground: (x: number, z: number) => number,
    private rng: () => number = Math.random,
    private push?: EncounterOpts['push'],
    private blocked?: EncounterOpts['blocked'],
  ) {
    this.moveTo(0);
  }

  /** 출발한 뒤 끝나기 전인지(착륙·워프를 막는 동안). */
  get underway() {
    return this.state !== 'waiting' && this.state !== 'arrived';
  }

  update(dt: number, ship: ShipView, airborne: boolean, firing: boolean): EscortEvent[] {
    const dist = Math.hypot(ship.pos.x - this.pos.x, ship.pos.z - this.pos.z);
    switch (this.state) {
      case 'waiting':
        if (!airborne || dist > DEPART_RANGE) return [];
        this.state = 'driving';
        return [{ type: 'depart' }];
      case 'driving':
      case 'paused':
        this.state = dist > WAIT_RANGE ? 'paused' : 'driving';
        return this.state === 'driving' ? this.drive(dt) : [];
      case 'raid':
        return this.fight(dt, ship, firing);
      default:
        return [];
    }
  }

  /** 진 습격을 처음부터: 운반차 체력 가득, 적 새로. 우주선을 둘 자리(운반차를 바라봄)를 돌려준다. */
  retry(): { x: number; y: number; z: number; yaw: number } {
    this.hp = CONVOY_HP;
    this.enc?.reset();
    this.state = 'raid';
    const p = routePoint(this.def.route, this.s - RETRY_BACK);
    return { x: p.x, y: this.ground(p.x, p.z) + RETRY_HEIGHT, z: p.z, yaw: Math.atan2(this.pos.x - p.x, this.pos.z - p.z) };
  }

  private drive(dt: number): EscortEvent[] {
    const { route, raids } = this.def;
    const next = raids[this.raid];
    const stop = routeLength(route, next?.at);
    this.moveTo(Math.min(stop, this.s + CONVOY_SPEED * dt));
    if (this.s < stop) return [];
    if (!next) {
      this.state = 'arrived';
      return [{ type: 'arrived' }];
    }
    this.state = 'raid';
    const up = (h: number) => this.pos.clone().setY(this.pos.y + h);
    this.enc = new Encounter(next.raiders, { pos: up(25), yaw: this.yaw }, this.ground, this.rng, { push: this.push, blocked: this.blocked, ward: { pos: up(WARD_HEIGHT) } });
    return [{ type: 'raidStart', raid: this.raid }];
  }

  /** 한 프레임: 운반차 피해 → 운반차 파괴 → 플레이어 격추 → 다 막음 순서로 본다(지는 쪽이 먼저). */
  private fight(dt: number, ship: ShipView, firing: boolean): EscortEvent[] {
    const enc = this.enc!;
    const out: EscortEvent[] = enc.update(dt, ship, firing);
    const before = this.hp;
    this.hp = Math.max(0, before - WARD_BOLT_DAMAGE * out.filter((e) => e.type === 'wardHit').length);
    if (this.hp < before && this.hp < LOW_HP && !this.lowTold) {
      this.lowTold = true;
      out.push({ type: 'low' });
    }
    if (this.hp <= 0 || enc.defeated || out.some((e) => e.type === 'defeat')) {
      this.state = 'lost';
      out.push({ type: 'lost', cause: this.hp <= 0 ? 'convoy' : 'ship' });
    } else if (enc.done) {
      this.hp = Math.min(CONVOY_HP, this.hp + RAID_REPAIR);
      this.enc = null;
      this.state = 'driving';
      out.push({ type: 'raidClear', raid: this.raid++ });
    }
    return out;
  }

  private moveTo(s: number) {
    this.s = s;
    const p = routePoint(this.def.route, s);
    this.pos.set(p.x, this.ground(p.x, p.z), p.z);
    this.yaw = p.yaw;
  }
}
