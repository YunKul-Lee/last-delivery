import { expect, test } from 'vitest';
import type { Island } from '../world/islands';
import { FALL_Y, inBeam, lampCenter, RESPAWN_SECONDS, StealthRun, type Cover, type Lamp, type StealthEvent } from './stealth';

const A: Island = { id: 'a', x: 0, z: 0, r: 10, y: 0 };
const B: Island = { id: 'b', x: 30, z: 0, r: 10, y: 2 };
const SPOTS = { a: { x: -8, z: 0, yaw: 0 }, b: { x: 22, z: 0, yaw: 1 } };
/** 움직이지 않는 빛: 섬 a의 (0,0), 바로 위 9m에서 비춘다 */
const still: Lamp = { island: 'a', from: [0, 0], to: [0, 0], r: 3, period: 8, phase: 0, source: [0, 9, 0] };
const make = (lamps: Lamp[] = [still], covers: Cover[] = []) => new StealthRun({ islands: [A, B], safe: SPOTS, lamps, covers }, 'a');
const at = (x: number, y = 0, grounded = true) => ({ x, y, z: 0, grounded });

test('lampCenter goes there and back at constant speed', () => {
  const l: Lamp = { ...still, from: [-4, 0], to: [4, 0] };
  expect(lampCenter(l, 0).x).toBeCloseTo(-4);
  expect(lampCenter(l, 2).x).toBeCloseTo(0);
  expect(lampCenter(l, 4).x).toBeCloseTo(4);
  expect(lampCenter(l, 6).x).toBeCloseTo(0);
  expect(lampCenter(l, 8).x).toBeCloseTo(-4);
  expect(lampCenter({ ...l, phase: 0.25 }, 0).x).toBeCloseTo(0);
});

test.each([1 / 60, 0.05])('standing in the light fills the gauge in 0.8 seconds (dt %f)', (dt) => {
  const run = make();
  let caughtAt = 0;
  for (let t = dt; t < 1.5; t += dt) if (run.update(dt, at(0), true) === 'caught') caughtAt = t;
  expect(caughtAt).toBeGreaterThan(0.76);
  expect(caughtAt).toBeLessThan(0.86);
});

test.each([1 / 60, 0.05])('brushing the light for half a second is safe and calms down (dt %f)', (dt) => {
  const run = make();
  for (let t = 0; t < 0.5; t += dt) expect(run.update(dt, at(0), true)).toBeNull();
  expect(run.gauge).toBeGreaterThan(0.4);
  for (let t = 0; t < 1.5; t += dt) expect(run.update(dt, at(8), true)).toBeNull();
  expect(run.gauge).toBe(0);
});

test('a standing walker is seen exactly where the drawn circle covers the feet', () => {
  // 비스듬한 빛: 광원이 옆으로 15m 떨어져 있어도 판정은 바닥에 보이는 원(반경 3)과 같다
  const slanted: Lamp = { ...still, source: [15, 9, 0] };
  for (let x = -6; x <= 6; x += 0.25) {
    if (Math.abs(Math.abs(x) - 3) < 0.01) continue;
    const run = make([slanted]);
    run.update(1 / 60, at(x), true);
    expect(run.gauge > 0, `x ${x}`).toBe(Math.abs(x) < 3);
  }
});

test('the beam reaches a jumping walker', () => {
  expect(inBeam(still, 0, { x: 0, y: 5, z: 0 }, 0, [])).toBe(true);
  // 빛기둥은 위로 갈수록 좁다: 높이 6(광원까지 3)에서는 반경 1
  expect(inBeam(still, 0, { x: 2, y: 6, z: 0 }, 0, [])).toBe(false);
  expect(inBeam(still, 0, { x: 2, y: 0, z: 0 }, 0, [])).toBe(true);
  expect(inBeam(still, 0, { x: 0, y: 10, z: 0 }, 0, [])).toBe(false);
});

test('a cover between the lamp and the walker blocks it, but not above the cover', () => {
  const side: Lamp = { ...still, source: [-9, 9, 0] };
  const rock: Cover = { x: -2.5, z: 0, r: 1, top: 3 };
  expect(inBeam(side, 0, { x: -0.5, y: 1, z: 0 }, 0, [])).toBe(true);
  expect(inBeam(side, 0, { x: -0.5, y: 1, z: 0 }, 0, [rock])).toBe(false);
  // 바위 바로 뒤에서 뛰어오르면 바위 꼭대기 위로 빛이 닿는다
  expect(inBeam(side, 0, { x: -3, y: 4, z: 0 }, 0, [{ ...rock, x: -4.5 }])).toBe(true);
  // 바위가 빛 반대쪽이면 가리지 않는다
  expect(inBeam(side, 0, { x: -0.5, y: 1, z: 0 }, 0, [{ ...rock, x: 2 }])).toBe(true);
});

function drain(run: StealthRun, w: ReturnType<typeof at>, seconds: number, watching = true) {
  const out: StealthEvent[] = [];
  let t = 0;
  let respawnAt = 0;
  for (; t < seconds; t += 1 / 60) {
    const e = run.update(1 / 60, w, watching);
    if (e) out.push(e);
    if (e === 'respawn') { respawnAt = t; break; }
  }
  return { out, respawnAt };
}

test('falling below FALL_Y returns to the last island touched', () => {
  const run = make();
  run.update(1 / 60, at(-9), true);
  run.update(1 / 60, at(25, 2), true);
  expect(run.island).toBe('b');
  expect(run.update(1 / 60, at(45, FALL_Y + 0.5, false), true)).toBeNull();
  expect(run.update(1 / 60, at(45, FALL_Y - 0.1, false), true)).toBe('fell');
  expect(run.frozen).toBe(true);
  expect(run.spot).toEqual(SPOTS.b);
  expect(drain(run, at(45, -20, false), 3).out).toEqual(['respawn']);
  expect(run.frozen).toBe(false);
});

test('caught and falling in the same moment respawn once', () => {
  const run = make();
  while (run.gauge < 0.99) run.update(1 / 600, at(0), true);
  const { out } = drain(run, at(0, FALL_Y - 1, false), 3);
  expect(out).toEqual(['fell', 'respawn']);
  const again = make();
  for (let i = 0; i < 47; i++) again.update(1 / 60, at(0), true);
  const events: StealthEvent[] = [];
  for (let i = 0; i < 10; i++) {
    const e = again.update(1 / 60, at(0), true);
    if (e) events.push(e);
  }
  events.push(...drain(again, at(45, -20, false), 3).out);
  expect(events).toEqual(['caught', 'respawn']);
});

test('respawn comes within 1.5 s and clears the gauge', () => {
  expect(RESPAWN_SECONDS).toBeLessThanOrEqual(1.5);
  const run = make();
  while (!run.frozen) run.update(1 / 60, at(0), true);
  const { respawnAt } = drain(run, at(0), 3);
  expect(respawnAt).toBeLessThan(1.5);
  expect(run.gauge).toBe(0);
});

test('not watching never catches but still handles falls', () => {
  const run = make();
  expect(drain(run, at(0), 3, false).out).toEqual([]);
  expect(run.gauge).toBe(0);
  expect(drain(run, at(45, -10, false), 3, false).out).toEqual(['fell', 'respawn']);
});

test('enter resets the run on the island the ship landed on', () => {
  const run = make();
  while (!run.frozen) run.update(1 / 60, at(0), true);
  run.enter('b');
  expect(run).toMatchObject({ frozen: false, gauge: 0, island: 'b' });
});

test('gated bridge discs do not replace the last island', () => {
  const deck: Island = { id: 'bridge', x: 15, z: 0, r: 3, y: 0, gated: true };
  const run = new StealthRun({ islands: [A, B, deck], safe: SPOTS, lamps: [], covers: [] }, 'a');
  run.update(1 / 60, at(15), false);
  expect(run.island).toBe('a');
});
