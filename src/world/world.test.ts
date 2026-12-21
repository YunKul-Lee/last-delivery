import { expect, test } from 'vitest';
import { vela3 } from './planets/vela3';
import { makeTerrain } from './terrain';
import { world } from './world';

test('world.set swaps terrain', () => {
  world.set({ ...vela3, terrain: { ...vela3.terrain, seed: 5 } }, []);
  expect(world.terrain.height(120, -80)).not.toBeCloseTo(makeTerrain(vela3.terrain).height(120, -80), 3);
  world.set(vela3, []);
  expect(world.terrain.height(120, -80)).toBeCloseTo(makeTerrain(vela3.terrain).height(120, -80), 6);
});

test('world.set stores colliders and planet', () => {
  const c = [{ x: 1, z: 2, r: 3 }];
  world.set(vela3, c);
  expect(world.colliders).toBe(c);
  expect(world.planet.id).toBe('vela3');
});

test('inHazard uses the current planet hazards with padding', async () => {
  const { volcano } = await import('./planets/volcano');
  const h = volcano.hazards![volcano.hazards!.length - 1]; // 떨어져 있는 웅덩이
  world.set(volcano, []);
  expect(world.inHazard(h.x, h.z)).toBe(true);
  expect(world.inHazard(h.x + h.r + 1, h.z)).toBe(false);
  expect(world.inHazard(h.x + h.r + 1, h.z, 4.2)).toBe(true);
  expect(world.inHazard(0, 0, 4.2)).toBe(false);
  world.set(vela3, []);
  expect(world.inHazard(h.x, h.z)).toBe(false);
});

test('landingBlocked checks where the landing drift touches down', async () => {
  const { volcano } = await import('./planets/volcano');
  const h = volcano.hazards![volcano.hazards!.length - 1];
  world.set(volcano, []);
  // 패드 바깥 5m에서 용암 쪽으로 15m/s: 지금 위치는 괜찮지만 미끄러져 용암에 내린다
  const x = h.x + h.r + 4.2 + 1;
  expect(world.landingBlocked(x, h.z, 0, 0)).toBe(false);
  expect(world.landingBlocked(x, h.z, -15, 0)).toBe(true);
  expect(world.landingBlocked(x, h.z, 15, 0)).toBe(false);
  world.set(vela3, []);
});

test('pushOut moves out of tall trunks only below their height', async () => {
  const { jungle } = await import('./planets/jungle');
  const { volcano } = await import('./planets/volcano');
  world.set(jungle, []);
  const h = jungle.hazards![0];
  const g = world.terrain.ground(h.x, h.z);
  const x = h.x + h.r;
  const low = world.pushOut(x, h.z, g + 5, 4);
  expect(Math.hypot(low.x - h.x, low.z - h.z)).toBeGreaterThanOrEqual(h.r + 4 - 1e-6);
  expect(world.pushOut(x, h.z, g + h.height! + 5, 4)).toEqual({ x, z: h.z });
  expect(world.pushOut(0, 0, 10, 4)).toEqual({ x: 0, z: 0 });
  world.set(volcano, []);
  const lv = volcano.hazards![volcano.hazards!.length - 1];
  expect(world.pushOut(lv.x, lv.z, 1, 4)).toEqual({ x: lv.x, z: lv.z });
  world.set(vela3, []);
});

test('landingBlocked refuses landing on a trunk', async () => {
  const { jungle } = await import('./planets/jungle');
  world.set(jungle, []);
  const h = jungle.hazards![0];
  expect(world.landingBlocked(h.x, h.z, 0, 0)).toBe(true);
  expect(world.landingBlocked(h.x + h.r + 3, h.z, 0, 0)).toBe(true);
  expect(world.landingBlocked(0, 0, 0, 0)).toBe(false);
  world.set(vela3, []);
});

const boxed = { ...vela3, bounds: 500, edge: 450, roofs: [{ x: 0, z: 0, w: 80, d: 70, height: 28 }] };

test('roofClamp keeps the ship on its side of the roof', () => {
  world.set(boxed, []);
  expect(world.roofClamp(0, 0, 30, 20, 3)).toBeLessThanOrEqual(25);
  expect(world.roofClamp(0, 0, 25, 40, 3)).toBeGreaterThanOrEqual(31);
  expect(world.roofClamp(60, 0, 30, 20, 3)).toBe(30);
  world.set(vela3, []);
  expect(world.roofClamp(0, 0, 30, 20, 3)).toBe(30);
});

test('underRoof is true only inside the rectangle and below the roof', () => {
  world.set(boxed, []);
  expect(world.underRoof(10, 10, 5)).toBe(true);
  expect(world.underRoof(10, 10, 35)).toBe(false);
  expect(world.underRoof(45, 0, 5)).toBe(false);
  expect(world.underRoof(0, 40, 5)).toBe(false);
  world.set(vela3, []);
});

test('landingBlocked refuses landing on top of a roof, allows the deck under it', () => {
  world.set(boxed, []);
  expect(world.landingBlocked(0, 0, 0, 0, 35)).toBe(true);
  expect(world.landingBlocked(0, 0, 0, 0, 10)).toBe(false);
  expect(world.landingBlocked(0, 0, 0, 0)).toBe(false);
  world.set(vela3, []);
});

test('landingBlocked refuses landing beyond the hull edge', () => {
  world.set(boxed, []);
  expect(world.landingBlocked(460, 0, 0, 0)).toBe(true);
  expect(world.landingBlocked(447, 0, 0, 0)).toBe(true);
  expect(world.landingBlocked(400, 0, 0, 0)).toBe(false);
  world.set(vela3, []);
});

test('boundsPull pulls back from outside the bounds only', () => {
  world.set(boxed, []);
  const p = world.boundsPull(600, 0, 1 / 60);
  expect(p.x).toBeLessThan(600);
  expect(p.x).toBeGreaterThan(500);
  expect(p.z).toBeCloseTo(0, 9);
  expect(world.boundsPull(100, 0, 1 / 60)).toEqual({ x: 100, z: 0 });
  world.set(vela3, []);
  expect(world.boundsPull(600, 0, 1 / 60)).toEqual({ x: 600, z: 0 });
});

test('clampToBounds keeps walkers inside edge - pad', () => {
  world.set(boxed, []);
  const c = world.clampToBounds(500, 0, 1);
  expect(Math.hypot(c.x, c.z)).toBeCloseTo(449, 6);
  expect(world.clampToBounds(100, 50, 1)).toEqual({ x: 100, z: 50 });
  world.set(vela3, []);
  expect(world.clampToBounds(5000, 0, 1)).toEqual({ x: 5000, z: 0 });
});

const decked = { ...vela3, decks: [{ x: 0, z: 0, w: 40, d: 40 }, { x: 30, z: 0, w: 24, d: 6 }] };

test('onDeck respects the pad and is always true without decks', () => {
  world.set(decked, []);
  expect(world.onDeck(0, 0, 4.2)).toBe(true);
  expect(world.onDeck(15, 0, 4.2)).toBe(true);
  expect(world.onDeck(19, 0, 4.2)).toBe(false);
  expect(world.onDeck(19, 0, 0.6)).toBe(true);
  expect(world.onDeck(0, 19, 4.2)).toBe(false);
  world.set(vela3, []);
  expect(world.onDeck(500, 500, 4.2)).toBe(true);
});

test('landingBlocked refuses water, allows the deck', () => {
  world.set(decked, []);
  expect(world.landingBlocked(0, 0, 0, 0)).toBe(false);
  expect(world.landingBlocked(0, 60, 0, 0)).toBe(true);
  expect(world.landingBlocked(0, 15, 0, 30, 0)).toBe(true);
  world.set(vela3, []);
});

test('overWater is false on planets without decks', () => {
  world.set(vela3, []);
  expect(world.overWater(900, 900, 0, 0)).toBe(false);
  world.set(decked, []);
  expect(world.overWater(0, 60, 0, 0)).toBe(true);
  expect(world.overWater(0, 0, 0, 0)).toBe(false);
  world.set(vela3, []);
});

test('clampToDecks keeps walkers on decks and lets them cross the bridge', () => {
  world.set(decked, []);
  expect(world.clampToDecks(0, 25, 0.6)).toEqual({ x: 0, z: 19.4 });
  expect(world.clampToDecks(30, 0, 0.6)).toEqual({ x: 30, z: 0 });
  expect(world.clampToDecks(30, 5, 0.6).z).toBeCloseTo(2.4, 6);
  let p = { x: 20, z: 0 };
  for (let x = 20; x <= 41; x += 0.5) {
    p = world.clampToDecks(x, p.z, 0.6);
    expect(p.z).toBe(0);
    expect(p.x).toBe(x);
  }
  world.set(vela3, []);
  expect(world.clampToDecks(900, 900, 0.6)).toEqual({ x: 900, z: 900 });
});

test('landingProblem names water only when the ship is off the deck now', () => {
  world.set({ ...decked, hazards: [{ x: -10, z: 0, r: 2 }] }, []);
  expect(world.landingProblem(0, 60, 0, 0)).toBe('물 위에는 착륙할 수 없습니다');
  expect(world.landingProblem(0, 15, 0, 30, 0)).toBe('속도를 줄이세요');
  expect(world.landingProblem(-10, 0, 0, 0)).toBe('착륙할 수 없는 지형입니다');
  expect(world.landingProblem(5, 5, 0, 0)).toBe(null);
  world.set(vela3, []);
  expect(world.landingProblem(5, 5, 0, 0)).toBe(null);
});
