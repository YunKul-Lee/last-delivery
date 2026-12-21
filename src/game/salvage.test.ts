import { expect, test } from 'vitest';
import { CRATE_HALF, crateY, gust, GUST_PERIOD, GUST_SPEED, salvageTick, WAVE_CREST } from './salvage';

const ok = { dist: 3, altitude: 8, speed: 2, radius: 12 };
const run = (gauge: number, seconds: number, s: typeof ok) => {
  let r = { gauge, active: false, ok: false, done: false };
  for (let i = 0; i < Math.round(seconds * 60); i++) r = salvageTick(r.gauge, 1 / 60, s);
  return r;
};

test('fills in SALVAGE_HOLD seconds while holding low and slow inside the circle', () => {
  expect(run(0, 4.9, ok).done).toBe(false);
  const r = run(0, 5, ok);
  expect(r.done).toBe(true);
  expect(r.gauge).toBe(1);
  expect(r.ok).toBe(true);
});

test('too high, too fast or outside the circle does not fill', () => {
  for (const bad of [{ ...ok, altitude: 16 }, { ...ok, speed: 9 }, { ...ok, dist: 13 }]) {
    const r = run(0.5, 1, bad);
    expect(r.ok).toBe(false);
    expect(r.gauge).toBeCloseTo(0.38, 6);
  }
});

test('decays slowly and never resets at once', () => {
  expect(run(0.8, 1, { ...ok, dist: 30 }).gauge).toBeCloseTo(0.68, 6);
  expect(run(0, 1, { ...ok, dist: 30 }).gauge).toBe(0);
});

test('inactive far from the wreck', () => {
  expect(salvageTick(0, 1 / 60, { ...ok, dist: 49 }).active).toBe(false);
  expect(salvageTick(0, 1 / 60, { ...ok, dist: 48 }).active).toBe(true);
});

test('gust stays within GUST_SPEED, is calm at period edges, and changes direction', () => {
  for (let t = 0; t <= 35; t += 0.05) expect(Math.hypot(gust(t).x, gust(t).z)).toBeLessThanOrEqual(GUST_SPEED + 1e-9);
  for (let k = 0; k < 10; k++) expect(Math.hypot(gust(k * GUST_PERIOD).x, gust(k * GUST_PERIOD).z)).toBeLessThan(1e-6);
  const dirs = Array.from({ length: 10 }, (_, k) => {
    const g = gust((k + 0.5) * GUST_PERIOD);
    return Math.atan2(g.z, g.x);
  });
  const distinct: number[] = [];
  for (const a of dirs) {
    if (distinct.every((b) => Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b))) >= 0.5)) distinct.push(a);
  }
  expect(distinct.length).toBeGreaterThanOrEqual(3);
});

test('a carried crate hangs 4 m below but never dips into the waves or the deck', () => {
  const water = -1.6;
  expect(crateY('carry', 0, 20, -50, water)).toBe(-4);
  // 낮게 날 때: 컨테이너 바닥이 가장 높은 물마루보다 위
  const low = 1.0;
  const y = crateY('carry', 0, low, -50, water);
  expect(low + y - CRATE_HALF).toBeGreaterThanOrEqual(water + WAVE_CREST);
  // 갑판 위: 바닥에 얹힘
  expect(crateY('carry', 0, 2, 0.4, water)).toBeCloseTo(0.4 - 2 + CRATE_HALF, 6);
});

test('the winch lifts the crate from the water to the hang point', () => {
  expect(crateY('winch', 0, 10, -50, -1.6)).toBeCloseTo(-11.6, 6);
  expect(crateY('winch', 1, 10, -50, -1.6)).toBe(-4);
});
