import { describe, expect, test } from 'vitest';
import { getPlanet, PLANETS, resolvePlanetId } from './index';
import { FACILITY_RADIUS } from './types';

test('getPlanet unknown → undefined', () => {
  expect(getPlanet('nope')).toBeUndefined();
});

test('planet ids unique', () => {
  const ids = PLANETS.map((p) => p.id);
  expect(new Set(ids).size).toBe(ids.length);
});

describe.each(PLANETS)('$id', (p) => {
  test('spawn은 충돌체 밖', () => {
    for (const [x, z] of [p.spawn.player, p.spawn.ship]) {
      for (const f of p.facilities) {
        const r = FACILITY_RADIUS[f.kind];
        if (r === 0) continue;
        expect(Math.hypot(x - f.x, z - f.z), `${f.kind}@${f.x},${f.z}`).toBeGreaterThan(r + 0.4);
      }
    }
  });
});

describe('resolvePlanetId', () => {
  test('empty → vela3', () => expect(resolvePlanetId('')).toBe('vela3'));
  test('known id', () => expect(resolvePlanetId('?planet=vela3')).toBe('vela3'));
  test('unknown → vela3', () => expect(resolvePlanetId('?planet=xx')).toBe('vela3'));
});

test('volcano is registered with hazards', () => {
  const v = getPlanet('volcano')!;
  expect(v.name).toBe('이그니스 채굴장');
  expect(v.subtitle).toBe('착륙장 C · 지표 온도 412°C');
  expect(v.hazards!.length).toBeGreaterThan(5);
});

test('volcano hazards stay off the pad and spawn points and facility colliders', () => {
  const v = getPlanet('volcano')!;
  for (const h of v.hazards!) {
    expect(Math.hypot(h.x, h.z) - h.r, `hazard ${h.x},${h.z}`).toBeGreaterThan(30);
    for (const [x, z] of [v.spawn.player, v.spawn.ship]) expect(Math.hypot(x - h.x, z - h.z)).toBeGreaterThan(h.r + 3);
    for (const f of v.facilities) {
      const r = FACILITY_RADIUS[f.kind];
      if (r === 0) continue;
      expect(Math.hypot(f.x - h.x, f.z - h.z), `${f.kind} vs hazard ${h.x},${h.z}`).toBeGreaterThan(h.r + r + 1);
    }
  }
});

test('jungle trunks stay off the pad, spawns and facilities, and all have height', () => {
  const j = getPlanet('jungle')!;
  expect(j.name).toBe('베르단트');
  expect(j.hazards!.length).toBeGreaterThanOrEqual(25);
  for (const h of j.hazards!) {
    expect(h.height, `trunk ${h.x},${h.z}`).toBeGreaterThanOrEqual(35);
    expect(h.r).toBeGreaterThanOrEqual(2.5);
    expect(h.r).toBeLessThanOrEqual(4);
    expect(Math.hypot(h.x, h.z) - h.r, `trunk ${h.x},${h.z}`).toBeGreaterThan(30);
    for (const [x, z] of [j.spawn.player, j.spawn.ship]) expect(Math.hypot(x - h.x, z - h.z)).toBeGreaterThan(h.r + 3);
    for (const f of j.facilities) {
      const r = FACILITY_RADIUS[f.kind];
      if (r === 0) continue;
      expect(Math.hypot(f.x - h.x, f.z - h.z), `${f.kind} vs trunk ${h.x},${h.z}`).toBeGreaterThan(h.r + r + 1);
    }
  }
});

test('jungle flower stands clear of trunks', async () => {
  const { VERDANT_FLOWER } = await import('./jungle');
  for (const h of getPlanet('jungle')!.hazards!) expect(Math.hypot(VERDANT_FLOWER.x - h.x, VERDANT_FLOWER.z - h.z)).toBeGreaterThan(h.r + 6);
});

test('station is registered with bounds, arrival, the bay roof and tall towers', async () => {
  const { BAY, CHASE_CEILING, HULL_RADIUS } = await import('./station');
  const s = getPlanet('station')!;
  expect(s.name).toBe('할로 정거장');
  expect(s.ground).toBe('none');
  expect(s.edge).toBe(HULL_RADIUS);
  expect(s.bounds!).toBeGreaterThan(HULL_RADIUS);
  expect(s.arrival).toBeDefined();
  expect(Math.hypot(s.arrival![0], s.arrival![1])).toBeLessThan(HULL_RADIUS - 100);
  expect(s.arrival![3]).toBeLessThanOrEqual(CHASE_CEILING);
  expect(s.roofs).toEqual([BAY]);
  expect(s.skyBodies.some((b) => b.ring)).toBe(true);
  const towers = s.hazards!.filter((h) => h.height !== BAY.height);
  expect(towers.length).toBeGreaterThanOrEqual(60);
  expect(towers.length).toBeLessThanOrEqual(80);
});

test('towers taller than the chase ceiling and off the arrival point and bay mouth', async () => {
  const { BAY, CHASE_CEILING, BAY_ENTRANCE } = await import('./station');
  const s = getPlanet('station')!;
  const [ax, az] = s.arrival!;
  for (const h of s.hazards!.filter((t) => t.height !== BAY.height)) {
    expect(h.height!, `tower ${h.x},${h.z}`).toBeGreaterThan(CHASE_CEILING + 10);
    expect(h.r).toBeGreaterThanOrEqual(3);
    expect(h.r).toBeLessThanOrEqual(8);
    expect(Math.hypot(h.x - ax, h.z - az) - h.r).toBeGreaterThan(40);
    expect(Math.hypot(h.x, h.z - BAY_ENTRANCE.z) - h.r).toBeGreaterThan(40);
    // 격납고 직사각형과 겹치지 않음
    expect(Math.abs(h.x) > BAY.w / 2 + h.r + 4 || Math.abs(h.z) > BAY.d / 2 + h.r + 4).toBe(true);
  }
});

test('bay walls leave the entrance open and enclose the pad', async () => {
  const { BAY, BAY_ENTRANCE } = await import('./station');
  const s = getPlanet('station')!;
  const walls = s.hazards!.filter((h) => h.height === BAY.height);
  expect(walls.length).toBeGreaterThan(20);
  // 입구 선 위는 비어 있다(우주선 폭 4.2 포함)
  for (let x = -BAY_ENTRANCE.halfWidth; x <= BAY_ENTRANCE.halfWidth; x += 1) {
    for (const w of walls) expect(Math.hypot(x - w.x, BAY_ENTRANCE.z - w.z), `wall ${w.x},${w.z} at x ${x}`).toBeGreaterThan(w.r + 4.2);
  }
  // 나머지 둘레는 틈이 없다: 둘레 위 어느 점이든 가장 가까운 벽 원 안
  const hw = BAY.w / 2, hd = BAY.d / 2;
  const perimeter: [number, number][] = [];
  for (let x = -hw; x <= hw; x += 1) perimeter.push([x, -hd]);
  for (let z = -hd; z <= hd; z += 1) perimeter.push([-hw, z], [hw, z]);
  for (let x = -hw; x <= hw; x += 1) if (Math.abs(x) > BAY_ENTRANCE.halfWidth + 8) perimeter.push([x, hd]);
  for (const [x, z] of perimeter) {
    expect(walls.some((w) => Math.hypot(x - w.x, z - w.z) <= w.r), `gap at ${x},${z}`).toBe(true);
  }
  // 착륙장과 시작 위치는 벽에서 떨어져 있다
  for (const w of walls) {
    expect(Math.hypot(w.x, w.z) - w.r).toBeGreaterThan(16 + 4);
    expect(Math.hypot(s.spawn.player[0] - w.x, s.spawn.player[1] - w.z)).toBeGreaterThan(w.r + 1);
  }
});

test('a flight path exists from arrival to the bay mouth under the ceiling', async () => {
  const { BAY, BAY_ENTRANCE } = await import('./station');
  const s = getPlanet('station')!;
  const towers = s.hazards!.filter((h) => h.height !== BAY.height);
  const step = 10;
  const key = (i: number, j: number) => `${i},${j}`;
  const free = (x: number, z: number) =>
    Math.hypot(x, z) < s.bounds! && towers.every((h) => Math.hypot(x - h.x, z - h.z) > h.r + 4);
  const start: [number, number] = [Math.round(s.arrival![0] / step), Math.round(s.arrival![1] / step)];
  const goal = key(0, Math.round((BAY_ENTRANCE.z + 25) / step));
  const seen = new Set([key(...start)]);
  const queue = [start];
  let found = false;
  while (queue.length) {
    const [i, j] = queue.shift()!;
    if (key(i, j) === goal) { found = true; break; }
    for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const ni = i + di, nj = j + dj;
      if (seen.has(key(ni, nj)) || !free(ni * step, nj * step)) continue;
      seen.add(key(ni, nj));
      queue.push([ni, nj]);
    }
  }
  expect(found).toBe(true);
});
