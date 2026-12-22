import { afterEach, expect, test } from 'vitest';
import { bridge, flightHeight, islandAt, islandTerrain, VOID_Y, type Island } from './islands';
import { PLANETS } from './planets';
import type { PlanetDef } from './planets/types';
import { vela3 } from './planets/vela3';
import { PAD_TOP } from './terrain';
import { world } from './world';

const HOME: Island = { id: 'home', x: 0, z: 0, r: 40, y: 0 };
const HIGH: Island = { id: 'high', x: 100, z: 0, r: 10, y: 8 };
const DENIED = '여기는 안 됩니다';
const planet: PlanetDef = {
  ...vela3, id: 'test', hazards: [], islands: [HOME, HIGH],
  landingZones: [{ x: 0, z: 0, r: 30 }], landingDenied: DENIED,
};

afterEach(() => world.set(vela3, []));

test('flightGround is continuous across island edges', () => {
  const one: Island[] = [{ id: 'a', x: 0, z: 0, r: 10, y: 8 }];
  let prev = flightHeight(one, 0, 0);
  expect(prev).toBe(8);
  for (let x = 0.5; x <= 60; x += 0.5) {
    const h = flightHeight(one, x, 0);
    expect(Math.abs(h - prev), `x ${x}`).toBeLessThan(0.5);
    prev = h;
  }
  expect(prev).toBe(0);
});

test('ground is the island top, the void outside, PAD_TOP on the pad', () => {
  const t = islandTerrain([HOME, HIGH], () => false);
  expect(t.ground(100, 5)).toBe(8);
  expect(t.ground(30, 0)).toBe(0);
  expect(t.ground(0, 0)).toBe(PAD_TOP);
  expect(t.height(0, 0)).toBe(0);
  expect(t.ground(70, 0)).toBe(VOID_Y);
});

test('gated discs count only when the gate is open', () => {
  const gated: Island = { id: 'b', x: 0, z: 0, r: 3, y: 2, gated: true };
  expect(islandAt([gated], 0, 0, false)).toBeNull();
  expect(islandAt([gated], 0, 0, true)).toBe(gated);
  let open = false;
  const t = islandTerrain([{ ...gated, x: 80 }], () => open);
  expect(t.ground(80, 0)).toBe(VOID_Y);
  open = true;
  expect(t.ground(80, 0)).toBe(2);
});

test('the highest of overlapping islands wins', () => {
  const low: Island = { id: 'low', x: 0, z: 0, r: 10, y: 1 };
  const top: Island = { id: 'top', x: 5, z: 0, r: 10, y: 4 };
  expect(islandAt([top, low], 3, 0, false)?.id).toBe('top');
  expect(islandAt([low, top], 3, 0, false)?.id).toBe('top');
});

test('bridge discs overlap and step less than 0.6', () => {
  const b = bridge('br', [-20, 4, -100], [-20, 0, 8], 3);
  expect(b[0]).toMatchObject({ x: -20, y: 4, z: -100, r: 3, gated: true });
  expect(b.at(-1)).toMatchObject({ x: -20, y: 0, z: 8 });
  for (let i = 1; i < b.length; i++) {
    expect(Math.hypot(b[i].x - b[i - 1].x, b[i].z - b[i - 1].z)).toBeLessThanOrEqual(3);
    expect(Math.abs(b[i].y - b[i - 1].y)).toBeLessThan(0.6);
  }
});

test('landing zones refuse other islands', () => {
  world.set(planet, []);
  expect(world.landingProblem(100, 0, 0, 0, 10)).toBe(DENIED);
  expect(world.landingProblem(29, 0, 15, 0, 5)).toBe('속도를 줄이세요');
  expect(world.landingProblem(10, 0, 0, 0, 5)).toBeNull();
});

test('world.set closes the gate and pillars stand on the flight ground', () => {
  world.set({ ...planet, hazards: [{ x: 60, z: 60, r: 5, height: 50 }] }, []);
  world.gateOpen = true;
  // 허공(-80) 위의 바위라도 비행 기준 높이(0)에서 50m까지 막는다
  expect(world.pillarAt(60, 60, 30)).toBe(true);
  expect(world.pushOut(60, 61, 30, 4)).not.toEqual({ x: 60, z: 61 });
  world.set(planet, []);
  expect(world.gateOpen).toBe(false);
});

test('planets without islands keep terrain.ground as flightGround', () => {
  for (const p of PLANETS.filter((d) => !d.islands)) {
    world.set(p, []);
    for (let i = 0; i < 20; i++) {
      const x = Math.cos(i * 2.4) * i * 30, z = Math.sin(i * 2.4) * i * 30;
      expect(world.flightGround(x, z)).toBe(world.terrain.ground(x, z));
    }
  }
});
