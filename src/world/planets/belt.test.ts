import { afterEach, beforeEach, expect, test } from 'vitest';
import { RUN, stepWalker, WALK, type Walker } from '../../entities/walker';
import { inBeam, StealthRun } from '../../game/stealth';
import { hideoutRoofGeometry } from '../extras/belt';
import { islandAt, type Island } from '../islands';
import { world } from '../world';
import {
  BASE, BELT_CEILING, CELL, CHASE_ORIGIN, COVERS, HIDEOUT, HIDEOUT_ROOF, HIDEOUT_ZONE, ISLANDS, LAMPS, PATH, REAR, REAR_ZONE, RHEA_HIDEOUT, ROCKS, SAFE,
} from './beltLayout';
import { getPlanet } from './index';

const belt = getPlanet('belt')!;
const gap = (a: Island, b: Island) => Math.hypot(a.x - b.x, a.z - b.z) - a.r - b.r;
const deck = ISLANDS.filter((i) => i.gated);

beforeEach(() => world.set(belt, []));
afterEach(() => world.set(getPlanet('vela3')!, []));

test('is registered', () => {
  expect(belt).toMatchObject({ name: '파편대 K-9', subtitle: '해적 기지 · 저중력', gravity: 4.5, ground: 'none', landingZones: [HIDEOUT_ZONE, REAR_ZONE] });
  expect(belt.landingDenied).toBe('해적 감시망 때문에 착륙할 수 없습니다');
  expect(belt.sky.starOpacity).toBe(1);
  expect(belt.sky.starsBelow).toBe(true);
  expect(HIDEOUT).toMatchObject({ x: 0, z: 0, y: 0 });
  expect(PATH[0]).toBe(REAR);
  expect(PATH.at(-1)).toBe(BASE);
  expect(PATH).toHaveLength(7);
});

test.each([1 / 60, 0.05])('every hop is walkable (dt %f)', (dt) => {
  for (let i = 1; i < PATH.length; i++) {
    const a = PATH[i - 1], b = PATH[i];
    expect(gap(a, b), `${a.id}→${b.id}`).toBeGreaterThanOrEqual(5);
    expect(gap(a, b), `${a.id}→${b.id}`).toBeLessThanOrEqual(9);
    expect(b.y - a.y).toBeLessThanOrEqual(2.5);
    const len = Math.hypot(b.x - a.x, b.z - a.z);
    const ux = (b.x - a.x) / len, uz = (b.z - a.z) / len;
    // 가장자리 6m 앞에서 걸어와 1m 앞에서 뛴다
    const w: Walker = { x: a.x + ux * (a.r - 6), y: a.y, z: a.z + uz * (a.r - 6), vx: 0, vy: 0, vz: 0, grounded: true };
    let jumped = false, landed = false;
    for (let t = 0; t < 8 && !landed; t += dt) {
      const along = (w.x - a.x) * ux + (w.z - a.z) * uz;
      const go = !jumped && along >= a.r - 1;
      stepWalker(w, { x: ux * WALK, z: uz * WALK }, go, dt, { ground: (x, z) => world.terrain.ground(x, z), colliders: belt.hazards!, gravity: belt.gravity!, solidSides: true });
      if (go) jumped = true;
      landed = jumped && w.grounded && islandAt(ISLANDS, w.x, w.z, false) === b;
    }
    expect(landed, `${a.id}→${b.id}`).toBe(true);
  }
});

test('no hop skips an island', () => {
  for (let i = 0; i < PATH.length; i++) {
    for (let j = i + 2; j < PATH.length; j++) expect(gap(PATH[i], PATH[j]), `${PATH[i].id}→${PATH[j].id}`).toBeGreaterThanOrEqual(14);
    if (PATH[i] !== REAR && PATH[i] !== BASE) for (const d of deck) expect(gap(PATH[i], d)).toBeGreaterThanOrEqual(8);
  }
});

test('the bridge joins base and rear only when the gate is open', () => {
  const walk = () => {
    for (let z = deck[0].z; z <= deck.at(-1)!.z; z += 1) if (!islandAt(ISLANDS, deck[0].x, z, world.gateOpen)) return false;
    return true;
  };
  expect(walk()).toBe(false);
  world.gateOpen = true;
  expect(walk()).toBe(true);
  expect(islandAt([BASE], deck[0].x, deck[0].z, true)).toBe(BASE);
  expect(islandAt([REAR], deck.at(-1)!.x, deck.at(-1)!.z, true)).toBe(REAR);
  // 다리와 섬의 높이가 걸어서 이어진다
  expect(Math.abs(deck[0].y - BASE.y)).toBeLessThan(0.6);
  expect(Math.abs(deck.at(-1)!.y - REAR.y)).toBeLessThan(0.6);
});

test('safe spots, the cell and Rhea stand on their island clear of covers', () => {
  for (const i of [...PATH, HIDEOUT]) {
    const s = SAFE[i.id];
    expect(Math.hypot(s.x - i.x, s.z - i.z), i.id).toBeLessThan(i.r - 1);
    for (const c of COVERS) expect(Math.hypot(s.x - c.x, s.z - c.z), i.id).toBeGreaterThan(c.r + 0.8);
  }
  expect(Math.hypot(CELL.x - BASE.x, CELL.z - BASE.z)).toBeLessThan(BASE.r - 4);
  for (const c of COVERS) expect(Math.hypot(CELL.x - c.x, CELL.z - c.z)).toBeGreaterThan(c.r + 2);
  expect(Math.hypot(RHEA_HIDEOUT.x, RHEA_HIDEOUT.z)).toBeGreaterThan(HIDEOUT_ZONE.r + 4.2);
  expect(Math.hypot(RHEA_HIDEOUT.x, RHEA_HIDEOUT.z)).toBeLessThan(HIDEOUT.r - 4);
  // 다시 서는 자리는 착륙해 있을 수 있는 우주선과 겹치지 않는다
  expect(Math.hypot(SAFE.rear.x - REAR_ZONE.x, SAFE.rear.z - REAR_ZONE.z)).toBeGreaterThan(REAR_ZONE.r + 4.2 + 0.4);
  expect(Math.hypot(SAFE.hideout.x, SAFE.hideout.z)).toBeGreaterThan(HIDEOUT_ZONE.r + 4.2 + 0.4);
});

test('lamp counts are 0,1,1,2,1,2 and every light stays on its island', () => {
  expect(PATH.slice(1).map((i) => LAMPS.filter((l) => l.island === i.id).length)).toEqual([0, 1, 1, 2, 1, 2]);
  for (const l of LAMPS) {
    const i = PATH.find((p) => p.id === l.island)!;
    for (const [x, z] of [l.from, l.to]) expect(Math.hypot(x - i.x, z - i.z), l.island).toBeLessThanOrEqual(i.r);
    expect(l.source[1]).toBeGreaterThan(i.y + 6);
  }
});

const lit = (island: string, x: number, z: number, t: number) => {
  const i = PATH.find((p) => p.id === island)!;
  return LAMPS.some((l) => l.island === island && inBeam(l, t, { x, y: i.y, z }, i.y, COVERS));
};
const LONGEST = Math.max(...LAMPS.map((l) => l.period));

test('safe spots are never lit', () => {
  for (const i of PATH.slice(1)) {
    const s = SAFE[i.id];
    for (let t = 0; t < LONGEST * 2; t += 0.1) expect(lit(i.id, s.x, s.z, t), `${i.id} at ${t.toFixed(1)} s`).toBe(false);
  }
});

test('each lit hop has a window', () => {
  for (let n = 1; n < PATH.length; n++) {
    const a = PATH[n - 1], b = PATH[n];
    const len = Math.hypot(b.x - a.x, b.z - a.z);
    const ux = (b.x - a.x) / len, uz = (b.z - a.z) / len;
    const spots: [string, number, number][] = [[a.id, a.x + ux * (a.r - 1), a.z + uz * (a.r - 1)], [b.id, b.x - ux * (b.r - 4), b.z - uz * (b.r - 4)]];
    for (const [id, x, z] of spots) {
      let dark = 0, best = 0;
      for (let t = 0; t < LONGEST * 3; t += 0.1) {
        dark = lit(id, x, z, t) ? 0 : dark + 0.1;
        best = Math.max(best, dark);
      }
      expect(best, `${a.id}→${b.id} on ${id}`).toBeGreaterThanOrEqual(2);
    }
  }
});

test('the cell has a dark window long enough to free Rhea', () => {
  let dark = 0, best = 0;
  for (let t = 0; t < LONGEST * 3; t += 0.1) {
    dark = lit('base', CELL.x, CELL.z, t) ? 0 : dark + 0.1;
    best = Math.max(best, dark);
  }
  expect(best).toBeGreaterThanOrEqual(3);
});

test('every lit island needs care: its middle is swept', () => {
  for (const i of PATH.slice(2)) {
    let hits = 0;
    for (let t = 0; t < LONGEST; t += 0.1) for (let k = -0.8; k <= 0.8; k += 0.2) if (lit(i.id, i.x + (SAFE[i.id].x - i.x) * k, i.z + (SAFE[i.id].z - i.z) * k, t)) hits++;
    expect(hits, i.id).toBeGreaterThan(10);
  }
});

const STARTS = 0.25;
/** 섬 n을 들어온 가장자리에서 나갈 가장자리까지 똑바로 달릴 때, 출발 시각(STARTS초 간격)마다 게이지의 최댓값. */
function dashes(n: number, speed: number) {
  const i = PATH[n], a = SAFE[i.id], b = PATH[n + 1] ?? { ...CELL };
  const len = Math.hypot(b.x - i.x, b.z - i.z);
  const out = PATH[n + 1] ? { x: i.x + ((b.x - i.x) / len) * (i.r - 1), z: i.z + ((b.z - i.z) / len) * (i.r - 1) } : CELL;
  const legs = [{ x: i.x, z: i.z }, out];
  const peaks: number[] = [];
  for (let t0 = 0; t0 < LONGEST * 2; t0 += STARTS) {
    const run = new StealthRun({ islands: ISLANDS, safe: SAFE, lamps: LAMPS, covers: COVERS }, i.id);
    run.idle(t0);
    const p = { x: a.x, y: i.y, z: a.z, grounded: true };
    let hit = false, peak = 0;
    for (const to of legs) {
      while (!hit && Math.hypot(to.x - p.x, to.z - p.z) > 0.2) {
        const d = Math.hypot(to.x - p.x, to.z - p.z), k = Math.min(1, speed / 60 / d);
        p.x += (to.x - p.x) * k;
        p.z += (to.z - p.z) * k;
        hit = run.update(1 / 60, p, true) === 'caught';
        peak = Math.max(peak, run.gauge);
      }
    }
    peaks.push(hit ? 1 : peak);
  }
  return peaks;
}

test('running blindly through every lit island is a gamble, not a free pass and not hopeless', () => {
  for (let n = 2; n < PATH.length; n++) {
    const peaks = dashes(n, RUN);
    const risk = peaks.filter((g) => g === 1).length / peaks.length;
    expect(risk, PATH[n].id).toBeGreaterThanOrEqual(0.15);
    expect(risk, PATH[n].id).toBeLessThanOrEqual(0.7);
  }
});

test('waiting for the right moment makes every dash safe', () => {
  for (let n = 2; n < PATH.length; n++) {
    let row = 0, best = 0;
    for (const g of dashes(n, RUN)) {
      row = g <= 0.5 ? row + STARTS : 0;
      best = Math.max(best, row);
    }
    // 빛이 지나간 뒤 1.5초 안에만 출발하면 게이지가 반도 차지 않는다
    expect(best, PATH[n].id).toBeGreaterThanOrEqual(1.5);
  }
});

test('the hideout roof looks no thicker than what stops the ship', () => {
  const g = hideoutRoofGeometry();
  g.computeBoundingBox();
  // 지붕 위에서 우주선 중심은 이 높이까지 내려온다
  const lowest = world.roofClamp(0, 0, 0, 60, 3);
  expect(lowest).toBe(HIDEOUT_ROOF.height + 3);
  expect(g.boundingBox!.max.y).toBeLessThanOrEqual(lowest);
  expect(g.boundingBox!.min.y).toBeGreaterThanOrEqual(HIDEOUT_ROOF.height - 0.5);
  g.dispose();
});

test('flight rocks are taller than the ceiling and off both landing sites', () => {
  expect(ROCKS.length).toBeGreaterThanOrEqual(60);
  ROCKS.forEach((k, n) => {
    expect(k.height).toBeGreaterThan(BELT_CEILING + 10);
    expect(k.r).toBeGreaterThanOrEqual(5);
    expect(k.r).toBeLessThanOrEqual(14);
    expect(Math.hypot(k.x, k.z)).toBeGreaterThanOrEqual(k.r + 75);
    for (const i of PATH) expect(Math.hypot(k.x - i.x, k.z - i.z) - i.r).toBeGreaterThanOrEqual(k.r + 40);
    expect(Math.hypot(k.x - belt.arrival![0], k.z - belt.arrival![1])).toBeGreaterThan(k.r + 30);
    for (const o of ROCKS.slice(n + 1)) expect(Math.hypot(k.x - o.x, k.z - o.z) - k.r - o.r).toBeGreaterThanOrEqual(14);
  });
});

test('a flight path exists from the chase origin to the hideout', () => {
  const step = 10;
  const key = (i: number, j: number) => `${i},${j}`;
  const free = (x: number, z: number) => Math.hypot(x, z) < belt.bounds! && belt.hazards!.every((h) => h.height! < 10 || Math.hypot(x - h.x, z - h.z) > h.r + 4);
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

test('both landing zones are open and the other islands refuse', () => {
  for (const l of [HIDEOUT_ZONE, REAR_ZONE]) {
    for (let a = 0; a < 6.2; a += 0.5) {
      const x = l.x + Math.cos(a) * (l.r - 0.5), z = l.z + Math.sin(a) * (l.r - 0.5);
      expect(world.landingProblem(x, z, 0, 0, 8)).toBeNull();
    }
  }
  for (const i of PATH.slice(1)) expect(world.landingProblem(i.x, i.z, 0, 0, i.y + 6)).toBe(belt.landingDenied);
});
