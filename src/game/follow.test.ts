import { expect, test } from 'vitest';
import { FOLLOW_GAP, FOLLOW_MAX, Trail } from './follow';

const P = (x: number, y = 0, z = 0) => ({ x, y, z });
const dist = (a: ReturnType<typeof P>, b: ReturnType<typeof P>) => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);

test('stays FOLLOW_GAP behind along the path the player took', () => {
  const t = new Trail();
  t.reset(P(0));
  let f = P(0);
  // 동쪽으로 10m, 북쪽으로 10m: 모퉁이를 가로지르지 않는다
  for (let i = 1; i <= 100; i++) f = t.update(1 / 60, P(i * 0.1));
  expect(f.x).toBeCloseTo(10 - FOLLOW_GAP, 0);
  for (let i = 1; i <= 10; i++) {
    f = t.update(1 / 60, P(10, 0, i * 0.1));
    expect(Math.min(Math.abs(f.z), Math.abs(f.x - 10))).toBeLessThan(0.05);
  }
});

test('waits when the player stops', () => {
  const t = new Trail();
  t.reset(P(0));
  let f = P(0);
  for (let i = 1; i <= 100; i++) f = t.update(1 / 60, P(i * 0.1));
  const rest = f;
  for (let i = 0; i < 60; i++) f = t.update(1 / 60, P(10));
  expect(dist(rest, f)).toBeLessThan(0.3);
});

test('follows a jump arc instead of cutting through the void', () => {
  const t = new Trail();
  t.reset(P(0));
  let top = 0;
  for (let i = 1; i <= 200; i++) {
    const x = i * 0.1;
    const y = x > 5 && x < 15 ? 4 * Math.sin(((x - 5) / 10) * Math.PI) : 0;
    top = Math.max(top, t.update(1 / 60, P(x, y)).y);
  }
  expect(top).toBeGreaterThan(3.8);
});

test('catches up when farther than FOLLOW_MAX', () => {
  const t = new Trail();
  t.reset(P(0));
  const f = t.update(1 / 60, P(60));
  expect(dist(f, P(60))).toBeLessThanOrEqual(FOLLOW_MAX);
});

test('walks from its own start toward the player at a running pace, never teleporting nearby', () => {
  const t = new Trail();
  t.reset(P(-8));
  let prev = P(-8);
  for (let i = 0; i < 120; i++) {
    const f = t.update(1 / 60, P(0));
    expect(dist(f, prev)).toBeLessThan(0.3);
    prev = f;
  }
  expect(prev.x).toBeGreaterThan(-3.5);
});
