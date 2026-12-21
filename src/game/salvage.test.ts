import { expect, test } from 'vitest';
import { gust, GUST_PERIOD, GUST_SPEED, salvageTick } from './salvage';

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
