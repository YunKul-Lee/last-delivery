import { Vector3 } from 'three';
import { expect, test } from 'vitest';
import type { ShipView } from '../combat/Encounter';
import type { EscortDef } from '../story/types';
import { CONVOY_HP, EscortRun, routeLength, routePoint, type EscortEvent, landingOnConvoy } from './escort';

const line = { speaker: '도굴꾼', text: 'x' };
const def: EscortDef = {
  id: 'e', planet: 'desert', route: [[0, 0], [0, 100], [0, 200], [0, 300]], lowLine: line,
  raids: [{ at: 1, raiders: 2, startLine: line }, { at: 2, raiders: 3, startLine: line }],
};
const rngOf = (seed = 1) => () => {
  seed = (seed * 16807) % 2147483647;
  return seed / 2147483647;
};
const make = () => new EscortRun(def, () => 0, rngOf());
const view = (x: number, y: number, z: number): ShipView => ({ pos: new Vector3(x, y, z), vel: new Vector3(), yaw: 0 });
const near = (r: EscortRun) => view(r.pos.x, 30, r.pos.z);
const far = () => view(3000, 30, 0);
const killAll = (r: EscortRun) => r.enc!.drones.forEach((d) => (d.alive = false));
const types = (ev: EscortEvent[]) => ev.map((e) => e.type);
/** 운반차 옆에 붙어 seconds 동안 진행. stop 이벤트가 나오면 멈춘다. */
const go = (r: EscortRun, seconds: number, stop?: EscortEvent['type'], ship: (r: EscortRun) => ShipView = near) => {
  const all: EscortEvent[] = [];
  for (let t = 0; t < seconds; t += 1 / 60) {
    const ev = r.update(1 / 60, ship(r), true, false);
    all.push(...ev);
    if (stop && ev.some((e) => e.type === stop)) break;
  }
  return all;
};
const toRaid = () => {
  const r = make();
  go(r, 20, 'raidStart');
  return r;
};

test('routePoint walks the polyline and clamps at both ends', () => {
  const route: [number, number][] = [[0, 0], [0, 100], [100, 100]];
  expect(routeLength(route)).toBe(200);
  expect(routePoint(route, 50)).toEqual({ x: 0, z: 50, yaw: 0 });
  const p = routePoint(route, 150);
  expect([p.x, p.z]).toEqual([50, 100]);
  expect(p.yaw).toBeCloseTo(Math.PI / 2, 6);
  expect(routePoint(route, -5)).toMatchObject({ x: 0, z: 0 });
  expect(routePoint(route, 999)).toMatchObject({ x: 100, z: 100 });
});

test('waits until the ship is airborne and near', () => {
  const r = make();
  for (let i = 0; i < 300; i++) expect(r.update(1 / 60, near(r), false, false)).toEqual([]);
  expect(r.state).toBe('waiting');
  expect(r.pos.z).toBe(0);
  expect(r.update(1 / 60, far(), true, false)).toEqual([]);
  expect(r.state).toBe('waiting');
  expect(r.underway).toBe(false);
  expect(types(r.update(1 / 60, near(r), true, false))).toEqual(['depart']);
  expect(r.state).toBe('driving');
  expect(r.underway).toBe(true);
});

test('pauses when the ship is beyond 250 m and resumes', () => {
  const r = make();
  go(r, 1);
  const z = r.pos.z;
  expect(z).toBeGreaterThan(10);
  r.update(1 / 60, view(251, 30, z), true, false);
  expect(r.state).toBe('paused');
  expect(r.pos.z).toBe(z);
  r.update(1 / 60, view(249, 30, z), true, false);
  expect(r.state).toBe('driving');
  expect(r.pos.z).toBeGreaterThan(z);
});

test('stops exactly at the ruin and starts a raid with the right number of raiders', () => {
  const r = make();
  const ev = go(r, 20, 'raidStart');
  expect(ev.at(-1)).toEqual({ type: 'raidStart', raid: 0 });
  expect(r.state).toBe('raid');
  expect(r.pos.z).toBe(100);
  expect(r.enc!.drones).toHaveLength(2);
  go(r, 3);
  expect(r.pos.z).toBe(100);
});

test('a long frame never skips a raid stop', () => {
  const r = make();
  r.update(1 / 60, near(r), true, false);
  r.update(30, near(r), true, false);
  expect(r.pos.z).toBe(100);
  expect(r.state).toBe('raid');
});

test('raid goes on while the player is far away', () => {
  const ev = go(toRaid(), 60, 'lost', far);
  expect(ev.at(-1)).toEqual({ type: 'lost', cause: 'convoy' });
});

test('clearing a raid repairs 30 up to the maximum and drives on', () => {
  for (const [hp, after] of [[50, 80], [90, CONVOY_HP]]) {
    const r = toRaid();
    r.hp = hp;
    killAll(r);
    expect(types(r.update(1 / 60, near(r), true, false))).toEqual(['raidClear']);
    expect(r.hp).toBe(after);
    expect(r.state).toBe('driving');
    expect(r.enc).toBeNull();
    expect(r.raid).toBe(1);
  }
});

test('losing wins over clearing in the same frame, and is reported once', () => {
  const r = toRaid();
  r.hp = 4;
  killAll(r);
  r.enc!.update = () => [{ type: 'wardHit', at: new Vector3() }];
  const ev = types(r.update(1 / 60, near(r), true, false));
  expect(ev.filter((t) => t === 'lost')).toHaveLength(1);
  expect(ev).not.toContain('raidClear');
  expect(r.state).toBe('lost');
  expect(r.update(1 / 60, near(r), true, false)).toEqual([]);
});

test('ship defeat is lost with cause ship even if the last raider dies in that frame', () => {
  const r = toRaid();
  killAll(r);
  r.enc!.update = () => [{ type: 'kill', at: new Vector3() }, { type: 'defeat' }];
  const ev = r.update(1 / 60, near(r), true, false);
  expect(ev.filter((e) => e.type === 'lost')).toEqual([{ type: 'lost', cause: 'ship' }]);
  expect(types(ev)).not.toContain('raidClear');
});

test('retry restarts the same raid with full health, 60 m behind and facing the convoy', () => {
  const r = toRaid();
  killAll(r);
  r.update(1 / 60, near(r), true, false);
  go(r, 20, 'raidStart');
  expect(r.raid).toBe(1);
  go(r, 60, 'lost', far);
  expect(r.state).toBe('lost');
  const p = r.retry();
  expect(p).toEqual({ x: 0, y: 30, z: 140, yaw: 0 });
  expect(r.state).toBe('raid');
  expect(r.raid).toBe(1);
  expect(r.pos.z).toBe(200);
  expect(r.hp).toBe(CONVOY_HP);
  expect(r.enc!.drones).toHaveLength(3);
  expect(r.enc!.drones.every((d) => d.alive)).toBe(true);
});

test('low is reported once for the whole escort', () => {
  const r = toRaid();
  const first = go(r, 60, 'lost', far);
  expect(types(first).filter((t) => t === 'low')).toHaveLength(1);
  r.retry();
  expect(types(go(r, 60, 'lost', far))).not.toContain('low');
});

test('arrives once after the last raid', () => {
  const r = toRaid();
  killAll(r);
  r.update(1 / 60, near(r), true, false);
  go(r, 20, 'raidStart');
  killAll(r);
  const ev = go(r, 20);
  expect(types(ev).filter((t) => t === 'arrived')).toHaveLength(1);
  expect(r.state).toBe('arrived');
  expect(r.underway).toBe(false);
  expect(r.pos.z).toBe(300);
});

test('landingOnConvoy refuses the spot and the slide into it', () => {
  const c = { x: 0, z: 0 };
  expect(landingOnConvoy(c, 5, 0, 0, 0)).toBe(true);
  expect(landingOnConvoy(c, 12, 0, -18, 0)).toBe(true); // 미끄러져 6m
  expect(landingOnConvoy(c, 12, 0, 0, 0)).toBe(false);
});

test('landingOnConvoy keeps a wing (6.6 m) clear of the truck nose (3.8 m)', () => {
  expect(landingOnConvoy({ x: 0, z: 0 }, 0, 10.4, 0, 0)).toBe(true);
});
