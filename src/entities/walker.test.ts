import { expect, test } from 'vitest';
import { GRAVITY, stepWalker, WALK, type WalkEnv, type Walker } from './walker';

const flat = (gravity: number): WalkEnv => ({ ground: () => 0, colliders: [], gravity, solidSides: false });
const start = (over: Partial<Walker> = {}): Walker => ({ x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, grounded: true, ...over });

function jump(gravity: number) {
  const w = start();
  let peak = 0;
  let t = 0;
  stepWalker(w, { x: 0, z: 0 }, true, 1 / 60, flat(gravity));
  while (!w.grounded && t < 10) {
    peak = Math.max(peak, w.y);
    t += 1 / 60;
    stepWalker(w, { x: 0, z: 0 }, false, 1 / 60, flat(gravity));
  }
  return { peak, t };
}

test('default jump peaks near 1.17 m and lasts about 0.72 s', () => {
  const { peak, t } = jump(GRAVITY);
  expect(peak).toBeGreaterThan(1.05);
  expect(peak).toBeLessThan(1.2);
  expect(t).toBeCloseTo(0.72, 1);
});

test('gravity 4.5 jump peaks 4–5 m and lasts 2.7–3.1 s', () => {
  const { peak, t } = jump(4.5);
  expect(peak).toBeGreaterThan(4);
  expect(peak).toBeLessThan(5);
  expect(t).toBeGreaterThan(2.7);
  expect(t).toBeLessThan(3.1);
});

/** 앞 섬(x ≤ 0, 높이 0)에서 걷는 속도로 달려와 가장자리 1m 앞에서 뛴다. */
function hop(gap: number, rise: number, dt: number) {
  const env: WalkEnv = { ground: (x) => (x <= 0 ? 0 : x >= gap ? rise : -80), colliders: [], gravity: 4.5, solidSides: true };
  const w = start({ x: -6 });
  let jumped = false;
  for (let t = 0; t < 8; t += dt) {
    const go = !jumped && w.x >= -1;
    stepWalker(w, { x: w.x > gap + 1 ? 0 : WALK, z: 0 }, go, dt, env);
    if (go) jumped = true;
    if (jumped && w.grounded && w.x >= gap) return true;
  }
  return false;
}

test.each([1 / 60, 0.05])('walking speed clears a 9 m gap, and 8 m onto an island 2 m higher (dt %f)', (dt) => {
  expect(hop(9, 0, dt)).toBe(true);
  expect(hop(8, 2, dt)).toBe(true);
  expect(hop(20, 0, dt)).toBe(false);
});

test.each([1 / 60, 0.05])('an airborne walker is stopped by an island side (dt %f)', (dt) => {
  const env: WalkEnv = { ground: (x) => (x >= 0 ? 0 : -80), colliders: [], gravity: 4.5, solidSides: true };
  const w = start({ x: -1, y: -3, vx: WALK, grounded: false });
  for (let t = 0; t < 2; t += dt) {
    stepWalker(w, { x: WALK, z: 0 }, false, dt, env);
    expect(w.x).toBeLessThan(0);
  }
  expect(w.y).toBeLessThan(-8);
});

test('solidSides false keeps the old snap-up', () => {
  const env: WalkEnv = { ground: (x) => (x >= 0 ? 0 : -80), colliders: [], gravity: 18, solidSides: false };
  const w = start({ x: -0.01, y: -3, vx: WALK, grounded: false });
  stepWalker(w, { x: WALK, z: 0 }, false, 1 / 60, env);
  expect(w).toMatchObject({ y: 0, grounded: true });
});

test('a grounded walker cannot climb a step above 0.6 and is pushed out of colliders', () => {
  const env: WalkEnv = { ground: (x) => (x >= 0 ? 0.7 : 0), colliders: [{ x: -5, z: 0, r: 1 }], gravity: 18, solidSides: false };
  const w = start({ x: -0.01, vx: WALK });
  stepWalker(w, { x: WALK, z: 0 }, false, 1 / 60, env);
  expect(w.x).toBe(-0.01);
  const inside = start({ x: -4.5 });
  stepWalker(inside, { x: 0, z: 0 }, false, 1 / 60, env);
  expect(inside.x).toBeCloseTo(-3.6, 6);
});
