import { Vector3 } from 'three';
import { expect, test } from 'vitest';
import { Encounter, type CombatEvent, type ShipView } from './Encounter';
import { WARD_BOLT_DAMAGE } from './constants';

const ground = () => 0;
const rngOf = (seed = 1) => () => {
  seed = (seed * 16807) % 2147483647;
  return seed / 2147483647;
};
const ship = (y = 50): ShipView => ({ pos: new Vector3(0, y, 0), vel: new Vector3(), yaw: 0 });
const run = (e: Encounter, s: ShipView, firing: boolean, seconds: number, stop?: (ev: CombatEvent[]) => boolean) => {
  const all: CombatEvent[] = [];
  for (let t = 0; t < seconds; t += 1 / 60) {
    const ev = e.update(1 / 60, s, firing);
    all.push(...ev);
    if (stop?.(ev)) break;
  }
  return all;
};

test('spawns drones 60–120 m from the ship, above ground+8', () => {
  const e = new Encounter(4, { pos: new Vector3(0, 50, 0), yaw: 0 }, ground, rngOf());
  expect(e.drones).toHaveLength(4);
  for (const d of e.drones) {
    const h = Math.hypot(d.pos.x, d.pos.z);
    expect(h).toBeGreaterThanOrEqual(60);
    expect(h).toBeLessThanOrEqual(120);
    expect(d.pos.y).toBeGreaterThanOrEqual(8);
    expect(d.hp).toBe(3);
  }
});

test('holding fire with a lock kills a drone in front and emits kill', () => {
  const e = new Encounter(4, { pos: new Vector3(0, 50, 0), yaw: 0 }, ground, rngOf());
  e.drones.forEach((d, i) => d.pos.set(0, 50, i === 0 ? 40 : -3000));
  const ev = run(e, ship(), true, 3, (x) => x.some((v) => v.type === 'kill'));
  expect(ev.some((v) => v.type === 'kill')).toBe(true);
  expect(ev.filter((v) => v.type === 'hit').length).toBeLessThanOrEqual(3);
  expect(e.kills).toBe(1);
  expect(e.drones[0].alive).toBe(false);
});

test('enemy bolts damage shield then hull; defeat once, then no more events', () => {
  const e = new Encounter(4, { pos: new Vector3(0, 50, 0), yaw: 0 }, ground, rngOf(7));
  const s = ship();
  const ev = run(e, s, false, 240, (x) => x.some((v) => v.type === 'defeat'));
  expect(ev.some((v) => v.type === 'playerHit')).toBe(true);
  expect(ev.filter((v) => v.type === 'defeat')).toHaveLength(1);
  expect(e.defeated).toBe(true);
  expect(e.health.hull).toBe(0);
  expect(run(e, s, true, 2)).toEqual([]);
});

test('no more than 2 enemy shots in any 1.6 s window', () => {
  const e = new Encounter(4, { pos: new Vector3(0, 50, 0), yaw: 0 }, ground, rngOf(3));
  const times: number[] = [];
  let t = 0;
  for (; t < 30; t += 1 / 60) for (const v of e.update(1 / 60, ship(), false)) if (v.type === 'shot' && v.enemy) times.push(t);
  expect(times.length).toBeGreaterThan(4);
  for (let i = 2; i < times.length; i++) expect(times[i] - times[i - 2]).toBeGreaterThanOrEqual(1.6 - 1e-6);
});

test('drones stay between ground+8 and 400 m even when the ship is at 600 m or near ground', () => {
  for (const y of [600, 3]) {
    const e = new Encounter(4, { pos: new Vector3(0, y, 0), yaw: 0 }, ground, rngOf(5));
    for (let t = 0; t < 20; t += 1 / 60) {
      e.update(1 / 60, ship(y), false);
      for (const d of e.drones) {
        expect(d.pos.y).toBeGreaterThanOrEqual(8 - 1e-6);
        expect(d.pos.y).toBeLessThanOrEqual(400 + 1e-6);
      }
    }
  }
});

test('drones follow the ship when it flies away', () => {
  const e = new Encounter(4, { pos: new Vector3(0, 50, 0), yaw: 0 }, ground, rngOf(2));
  const s = ship();
  for (let t = 0; t < 30; t += 1 / 60) {
    s.pos.z += 40 / 60;
    e.update(1 / 60, s, false);
  }
  for (const d of e.drones) expect(d.pos.distanceTo(s.pos)).toBeLessThan(150);
});

test('reset restores health, drones and clears bolts', () => {
  const e = new Encounter(4, { pos: new Vector3(0, 50, 0), yaw: 0 }, ground, rngOf(7));
  run(e, ship(), true, 240, (x) => x.some((v) => v.type === 'defeat'));
  e.reset();
  expect(e.defeated).toBe(false);
  expect([e.health.shield, e.health.hull]).toEqual([100, 100]);
  expect(e.drones.every((d) => d.alive && d.hp === 3)).toBe(true);
  expect(e.bolts.some((b) => b.active)).toBe(false);
  expect(e.kills).toBe(0);
});

test('done when all drones are killed', () => {
  const e = new Encounter(2, { pos: new Vector3(0, 50, 0), yaw: 0 }, ground, rngOf());
  expect(e.done).toBe(false);
  for (const d of e.drones) d.alive = false;
  expect(e.done).toBe(true);
});

test('bolts expire', () => {
  const e = new Encounter(1, { pos: new Vector3(0, 50, 0), yaw: 0 }, ground, rngOf());
  e.drones[0].pos.set(0, 50, -3000);
  run(e, ship(), true, 0.5);
  expect(e.bolts.some((b) => b.active && !b.enemy)).toBe(true);
  run(e, ship(), false, 3);
  expect(e.bolts.some((b) => b.active && !b.enemy)).toBe(false);
});

test('auto-aim hits an off-axis drone while the ship cruises (drone follows the ship)', () => {
  const e = new Encounter(1, { pos: new Vector3(0, 50, 0), yaw: 0 }, ground, rngOf());
  const s: ShipView = { pos: new Vector3(0, 50, 0), vel: new Vector3(0, 0, 55), yaw: 0 };
  const offset = new Vector3(Math.sin(0.4) * 100, 0, Math.cos(0.4) * 100);
  const d = e.drones[0];
  d.hp = 1000;
  let hits = 0;
  for (let t = 0; t < 2; t += 1 / 60) {
    s.pos.addScaledVector(s.vel, 1 / 60);
    d.pos.copy(s.pos).add(offset);
    d.vel.copy(s.vel);
    for (const v of e.update(1 / 60, s, true)) if (v.type === 'hit') hits++;
    d.pos.copy(s.pos).add(offset);
    d.vel.copy(s.vel);
  }
  expect(hits).toBeGreaterThanOrEqual(6);
});

const chaseOpts = (extra = {}) => ({ behavior: 'chase' as const, ...extra });
const dist = (a: Vector3, b: Vector3) => a.distanceTo(b);

test('chase spawns hunters behind the ship', () => {
  const e = new Encounter(3, { pos: new Vector3(0, 30, 0), yaw: 0 }, ground, rngOf(), chaseOpts());
  expect(e.drones).toHaveLength(3);
  for (const d of e.drones) expect(d.pos.z).toBeLessThan(-60);
});

test('hunters follow at about 100 m behind a cruising ship', () => {
  const e = new Encounter(3, { pos: new Vector3(0, 30, 0), yaw: 0 }, ground, rngOf(), chaseOpts());
  const s: ShipView = { pos: new Vector3(0, 30, 0), vel: new Vector3(0, 0, 55), yaw: 0 };
  for (let t = 0; t < 20; t += 1 / 60) {
    s.pos.addScaledVector(s.vel, 1 / 60);
    e.update(1 / 60, s, false);
  }
  for (const d of e.drones.filter((x) => x.alive)) {
    expect(dist(d.pos, s.pos)).toBeGreaterThan(70);
    expect(dist(d.pos, s.pos)).toBeLessThan(140);
    expect(d.pos.z).toBeLessThan(s.pos.z);
  }
});

test('hunters stay under the chase ceiling and are pushed out of towers', () => {
  const push = (x: number, z: number) => {
    const dx = x, dz = z + 100, d = Math.hypot(dx, dz);
    return d >= 10 ? { x, z } : { x: (dx / (d || 1)) * 10, z: -100 + (dz / (d || 1)) * 10 };
  };
  const e = new Encounter(3, { pos: new Vector3(0, 80, 0), yaw: 0 }, ground, rngOf(), chaseOpts({ ceiling: 40, push }));
  const s: ShipView = { pos: new Vector3(0, 80, 0), vel: new Vector3(), yaw: 0 };
  const check = () => {
    for (const d of e.drones) {
      expect(d.pos.y).toBeLessThanOrEqual(40 + 1e-6);
      expect(Math.hypot(d.pos.x, d.pos.z + 100)).toBeGreaterThanOrEqual(10 - 1e-6);
    }
  };
  check();
  for (let t = 0; t < 10; t += 1 / 60) {
    s.pos.x = Math.sin(t) * 30;
    e.update(1 / 60, s, false);
    check();
  }
});

test('holdOff stops enemy fire and keeps hunters back', () => {
  const e = new Encounter(3, { pos: new Vector3(0, 20, 0), yaw: 0 }, ground, rngOf(), chaseOpts());
  const s = ship(20);
  const shots: CombatEvent[] = [];
  for (let t = 0; t < 10; t += 1 / 60) {
    shots.push(...e.update(1 / 60, s, false, true).filter((x) => x.type === 'shot' && x.enemy));
    for (const d of e.drones) expect(dist(d.pos, s.pos)).toBeGreaterThanOrEqual(90);
  }
  expect(shots).toHaveLength(0);
});

test('chase hunters do shoot when not held off', () => {
  const e = new Encounter(3, { pos: new Vector3(0, 20, 0), yaw: 0 }, ground, rngOf(), chaseOpts());
  const s = ship(20);
  const shots = run(e, s, false, 8).filter((x) => x.type === 'shot' && x.enemy);
  expect(shots.length).toBeGreaterThan(0);
});

test('orbit encounters behave as before', () => {
  const a = new Encounter(4, { pos: new Vector3(0, 50, 0), yaw: 0 }, ground, rngOf(7));
  const b = new Encounter(4, { pos: new Vector3(0, 50, 0), yaw: 0 }, ground, rngOf(7), {});
  run(a, ship(), false, 2);
  run(b, ship(), false, 2);
  a.drones.forEach((d, i) => expect(d.pos.distanceTo(b.drones[i].pos)).toBeLessThan(1e-9));
});

test('chase bolts close on a cruising ship at about the slow enemy bolt speed', () => {
  const e = new Encounter(3, { pos: new Vector3(0, 30, 0), yaw: 0 }, ground, rngOf(), chaseOpts());
  const s: ShipView = { pos: new Vector3(0, 30, 0), vel: new Vector3(0, 0, 55), yaw: 0 };
  let checked = 0;
  for (let t = 0; t < 12 && checked === 0; t += 1 / 60) {
    s.pos.addScaledVector(s.vel, 1 / 60);
    const ev = e.update(1 / 60, s, false);
    if (!ev.some((x) => x.type === 'shot' && x.enemy)) continue;
    for (const b of e.bolts.filter((x) => x.enemy && x.active && x.life > 6 - 0.02)) {
      expect(b.vel.clone().sub(s.vel).length()).toBeCloseTo(35, 0);
      checked++;
    }
  }
  expect(checked).toBeGreaterThan(0);
});

test('hunters fire at a slower cadence than drones (HUNTER_FIRE_SLOW)', () => {
  for (const seed of [3, 5, 9]) {
    const e = new Encounter(3, { pos: new Vector3(0, 30, 0), yaw: 0 }, ground, rngOf(seed), chaseOpts());
    const shots = run(e, ship(30), false, 30).filter((x) => x.type === 'shot' && x.enemy).length;
    // 드론 교전은 30초에 18발 안팎. 사냥꾼은 2.4초 창마다 한 발이라 14발 이하
    expect(shots, `seed ${seed}`).toBeGreaterThan(5);
    expect(shots, `seed ${seed}`).toBeLessThanOrEqual(14);
  }
});

test('holdOff clears enemy bolts already in flight', () => {
  const e = new Encounter(3, { pos: new Vector3(0, 20, 0), yaw: 0 }, ground, rngOf(), chaseOpts());
  const s = ship(20);
  run(e, s, false, 6);
  const b = e.bolts.find((x) => x.enemy)!;
  b.active = true;
  b.life = 5;
  b.pos.set(0, 20, -20);
  b.vel.set(0, 0, 40);
  const hits = run(e, s, false, 1, () => false).filter((x) => x.type === 'playerHit');
  expect(hits.length).toBeGreaterThan(0); // 그냥 두면 맞는다
  b.active = true;
  b.life = 5;
  b.pos.set(0, 20, -20);
  e.update(1 / 60, s, false, true);
  expect(e.bolts.some((x) => x.enemy && x.active)).toBe(false);
});

// ── 지킬 대상(ward)
const ward = () => ({ pos: new Vector3(0, 2, 0) });
const at = (x: number, y: number, z: number): ShipView => ({ pos: new Vector3(x, y, z), vel: new Vector3(), yaw: 0 });

test.each([2, 3, 4])('%i raiders left alone deal 100 damage to the ward in 30–50 s', (n) => {
  const e = new Encounter(n, { pos: new Vector3(0, 25, 0), yaw: 0 }, ground, rngOf(), { ward: ward() });
  let hits = 0;
  let t = 0;
  while (hits * WARD_BOLT_DAMAGE < 100 && t < 120) {
    hits += e.update(1 / 60, at(2000, 50, 0), false).filter((v) => v.type === 'wardHit').length;
    t += 1 / 60;
  }
  expect(t).toBeGreaterThan(30);
  expect(t).toBeLessThan(50);
});

test('one raider hunts the ship, the others stay around the ward', () => {
  const e = new Encounter(3, { pos: new Vector3(0, 25, 0), yaw: 0 }, ground, rngOf(), { ward: ward() });
  const s = at(400, 50, 0);
  run(e, s, false, 20);
  const near = (p: Vector3) => e.drones.filter((d) => d.pos.distanceTo(p) < 110).map((d) => d.id);
  expect(near(s.pos)).toEqual([1]);
  expect(near(new Vector3(0, 2, 0))).toEqual([2, 3]);
});

test('the last raider goes for the ward', () => {
  const e = new Encounter(2, { pos: new Vector3(0, 25, 0), yaw: 0 }, ground, rngOf(), { ward: ward() });
  e.drones[0].alive = false;
  const ev = run(e, at(400, 50, 0), false, 20);
  expect(e.drones[1].pos.distanceTo(new Vector3(0, 2, 0))).toBeLessThan(110);
  expect(ev.some((v) => v.type === 'playerHit')).toBe(false);
  expect(ev.some((v) => v.type === 'wardHit')).toBe(true);
});

test('player bolts pass through the ward', () => {
  const e = new Encounter(2, { pos: new Vector3(0, 25, 0), yaw: 0 }, ground, rngOf(), { ward: ward() });
  e.drones.forEach((d) => d.pos.set(3000, 50, 3000));
  const ev = run(e, at(0, 2, -30), true, 2);
  expect(ev.some((v) => v.type === 'shot' && !v.enemy)).toBe(true);
  expect(ev.some((v) => v.type === 'wardHit')).toBe(false);
});

test('encounters without a ward never emit wardHit', () => {
  const e = new Encounter(4, { pos: new Vector3(0, 50, 0), yaw: 0 }, ground, rngOf());
  expect(run(e, ship(), false, 60).some((v) => (v.type as string) === 'wardHit')).toBe(false);
});

test('ward raiders are tougher than drones, also after a reset', () => {
  const e = new Encounter(2, { pos: new Vector3(0, 25, 0), yaw: 0 }, ground, rngOf(), { ward: ward() });
  expect(e.drones.map((d) => d.hp)).toEqual([10, 10]);
  e.drones[0].hp = 1;
  e.reset();
  expect(e.drones.map((d) => d.hp)).toEqual([10, 10]);
});

test('enemy bolts stop at pillars', () => {
  const opts = { ward: ward(), blocked: (x: number, z: number) => Math.hypot(x, z) > 6 && Math.hypot(x, z) < 9 };
  const e = new Encounter(3, { pos: new Vector3(0, 25, 0), yaw: 0 }, ground, rngOf(), opts);
  const ev = run(e, { pos: new Vector3(2000, 50, 0), vel: new Vector3(), yaw: 0 }, false, 20);
  expect(ev.some((v) => v.type === 'shot' && v.enemy)).toBe(true);
  expect(ev.some((v) => v.type === 'wardHit')).toBe(false);
});
