import { Vector3 } from 'three';
import { expect, test } from 'vitest';
import { Health, pickTarget, playerHunter, segmentHitsSphere, shooters } from './rules';

const O = new Vector3(0, 0, 0);
const c = (id: number, x: number, y: number, z: number) => ({ id, pos: new Vector3(x, y, z) });

test('pickTarget: nearest in cone, out of range ignored', () => {
  expect(pickTarget(O, 0, [c(1, 0, 0, 50), c(2, 0, 0, 30), c(3, 0, 0, 300)], null, 0)).toBe(2);
  expect(pickTarget(O, 0, [c(3, 0, 0, 300)], null, 0)).toBeNull();
});

test('pickTarget: behind or too steep is not locked, 26.6° is', () => {
  expect(pickTarget(O, 0, [c(1, 0, 0, -40)], null, 0)).toBeNull();
  expect(pickTarget(O, 0, [c(1, 0, 60, 40)], null, 0)).toBeNull();
  expect(pickTarget(O, 0, [c(1, 20, 0, 40)], null, 0)).toBe(1);
  // yaw π/2 faces +x
  expect(pickTarget(O, Math.PI / 2, [c(1, 50, 0, 0)], null, 0)).toBe(1);
});

test('pickTarget: keeps current for 0.5 s after leaving cone', () => {
  const list = [c(1, 0, 0, -40), c(2, 0, 0, 60)];
  expect(pickTarget(O, 0, list, 1, 0.3)).toBe(1);
  expect(pickTarget(O, 0, list, 1, 0.6)).toBe(2);
  expect(pickTarget(O, 0, [c(1, 0, 0, -40)], 1, 0.6)).toBeNull();
});

test('Health: shield first, then hull; regen after 3 s at 25/s', () => {
  const h = new Health();
  for (let i = 0; i < 9; i++) h.damage(12);
  expect(h.shield).toBe(0);
  expect(h.hull).toBe(92);
  h.update(2.9);
  expect(h.shield).toBe(0);
  h.update(0.1);
  h.update(1);
  expect(h.shield).toBeCloseTo(25, 0);
  expect(h.hull).toBe(92);
  h.update(10);
  expect(h.shield).toBe(100);
  for (let i = 0; i < 20; i++) h.damage(12);
  expect(h.dead).toBe(true);
  expect(h.hull).toBe(0);
  h.reset();
  expect([h.shield, h.hull, h.dead]).toEqual([100, 100, false]);
});

test('segmentHitsSphere catches a fast bolt passing through', () => {
  expect(segmentHitsSphere(new Vector3(0, 0, -5), new Vector3(0, 0, 5), new Vector3(0.5, 0, 0), 1)).toBe(true);
  expect(segmentHitsSphere(new Vector3(0, 0, -5), new Vector3(0, 0, 5), new Vector3(3, 0, 0), 1)).toBe(false);
  expect(segmentHitsSphere(new Vector3(0, 0, -5), new Vector3(0, 0, -3), new Vector3(0, 0, 0), 1)).toBe(false);
});

test('shooters: at most the two nearest alive drones', () => {
  const d = [
    { id: 1, pos: new Vector3(0, 0, 10), alive: false },
    { id: 2, pos: new Vector3(0, 0, 20), alive: true },
    { id: 3, pos: new Vector3(0, 0, 30), alive: true },
    { id: 4, pos: new Vector3(0, 0, 40), alive: true },
  ];
  expect([...shooters(d, O)].sort()).toEqual([2, 3]);
});

test('playerHunter is the lowest living id while two or more live', () => {
  const d = (id: number, alive = true) => ({ id, alive });
  expect(playerHunter([d(1), d(2), d(3)])).toBe(1);
  expect(playerHunter([d(1, false), d(2), d(3)])).toBe(2);
  expect(playerHunter([d(1, false), d(2, false), d(3)])).toBeNull();
  expect(playerHunter([])).toBeNull();
});
