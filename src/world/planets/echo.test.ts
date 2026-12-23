import { afterAll, beforeAll, expect, test } from 'vitest';
import { colliderCircles } from '../../story/testColliders';
import { PAD_RADIUS } from '../terrain';
import { world } from '../world';
import { CAPTAIN, CHASE_ORIGIN, CHILD, CRATES, DECOY, DECOY_ZONE, ECHO_CEILING, FLEET_ZONE, HOUSES, RHEA, ROCKS, ROOF, STORE } from './echoLayout';
import { getPlanet } from './index';
import { vela3 } from './vela3';

const echo = getPlanet('echo')!;
const CRUISE = 55, BOOST = 130;

beforeAll(() => world.set(echo, []));
afterAll(() => world.set(vela3, []));

test('echo is registered', () => {
  expect(echo).toMatchObject({ id: 'echo', name: '에코', subtitle: '지도에 없는 마을' });
  expect(echo.roofs).toContainEqual(ROOF);
  expect(echo.sky.starOpacity).toBeGreaterThan(0);
  expect(world.underRoof(0, 0, 5)).toBe(true);
  expect(HOUSES.length).toBeGreaterThanOrEqual(6);
});

test('spots are clear and the village is a short walk from the pad', () => {
  for (const [name, p] of Object.entries({ CRATES, STORE, CHILD, RHEA, DECOY, CAPTAIN })) {
    for (const k of colliderCircles(echo)) expect(Math.hypot(p.x - k.x, p.z - k.z), `${name} vs ${k.kind}@${k.x},${k.z}`).toBeGreaterThan(k.r + 1.5);
  }
  for (const p of [CRATES, STORE, CHILD, RHEA]) {
    expect(Math.hypot(p.x, p.z)).toBeGreaterThan(PAD_RADIUS + 2);
    expect(Math.hypot(p.x, p.z)).toBeLessThan(80);
  }
  for (const [p, zone] of [[DECOY, DECOY_ZONE], [CAPTAIN, FLEET_ZONE]] as const) expect(Math.hypot(p.x - zone.x, p.z - zone.z)).toBeLessThan(zone.r);
});

test('both landing zones and the pad are open', () => {
  for (const l of [DECOY_ZONE, FLEET_ZONE, { x: 0, z: 0, r: 16 }]) {
    for (let a = 0; a < 6.2; a += 0.5) {
      for (const k of [0, 0.9]) {
        const x = l.x + Math.cos(a) * l.r * k, z = l.z + Math.sin(a) * l.r * k;
        expect(world.landingProblem(x, z, 0, 0, world.flightGround(x, z) + 6), `${x},${z}`).toBeNull();
      }
    }
  }
  expect(Math.hypot(DECOY_ZONE.x, DECOY_ZONE.z)).toBeGreaterThanOrEqual(700);
  expect(Math.hypot(DECOY_ZONE.x, DECOY_ZONE.z)).toBeLessThanOrEqual(1000);
  expect(Math.hypot(FLEET_ZONE.x, FLEET_ZONE.z)).toBeGreaterThanOrEqual(400);
  expect(Math.hypot(FLEET_ZONE.x, FLEET_ZONE.z)).toBeLessThanOrEqual(700);
});

test('flight rocks are taller than the ceiling and off the arrival and chase origin', () => {
  expect(ROCKS.length).toBeGreaterThanOrEqual(30);
  for (const k of ROCKS) {
    expect(k.height).toBeGreaterThan(ECHO_CEILING + 10);
    expect(Math.hypot(k.x - echo.arrival![0], k.z - echo.arrival![1])).toBeGreaterThan(k.r + 30);
    expect(Math.hypot(k.x - CHASE_ORIGIN[0], k.z - CHASE_ORIGIN[1])).toBeGreaterThan(k.r + 30);
  }
});

test('a flight path exists from the chase origin to the pad', () => {
  const step = 10;
  const key = (i: number, j: number) => `${i},${j}`;
  const free = (x: number, z: number) => Math.hypot(x, z) < echo.bounds! && echo.hazards!.every((h) => h.height == null || Math.hypot(x - h.x, z - h.z) > h.r + 4);
  const start: [number, number] = [Math.round(CHASE_ORIGIN[0] / step), Math.round(CHASE_ORIGIN[1] / step)];
  const seen = new Set([key(...start)]);
  const queue = [start];
  while (queue.length && !seen.has(key(0, 0))) {
    const [i, j] = queue.shift()!;
    for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const k = key(i + di, j + dj);
      if (seen.has(k) || !free((i + di) * step, (j + dj) * step)) continue;
      seen.add(k);
      queue.push([i + di, j + dj]);
    }
  }
  expect(seen.has(key(0, 0))).toBe(true);
});

test('the escape takes 5–40 s', () => {
  const d = Math.hypot(CHASE_ORIGIN[0], CHASE_ORIGIN[1]);
  expect(d / CRUISE).toBeLessThanOrEqual(40);
  expect(d / BOOST).toBeGreaterThanOrEqual(5);
});
