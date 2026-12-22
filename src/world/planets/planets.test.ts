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

test('ocean is registered with decks, arrival and bounds', () => {
  const o = getPlanet('ocean')!;
  expect(o).toBeDefined();
  expect(o.name).toBe('탈라사');
  expect(o.subtitle).toBe('수상 도시 마레 · 폭풍 경보');
  expect(o.ground).toBe('none');
  expect(o.decks!.length).toBeGreaterThanOrEqual(4);
  expect(o.bounds).toBe(1600);
  expect(o.arrival).toBeDefined();
});

test('the pad deck covers the landing pad', async () => {
  const { world } = await import('../world');
  world.set(getPlanet('ocean')!, []);
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * Math.PI * 2;
    expect(world.onDeck(Math.cos(a) * 25, Math.sin(a) * 25, 4.2)).toBe(true);
  }
  world.set(getPlanet('vela3')!, []);
});

test('decks are connected for walkers', async () => {
  const { world } = await import('../world');
  const { SALVAGER_SPOT, CONTAINER_SPOT } = await import('./ocean');
  const o = getPlanet('ocean')!;
  world.set(o, []);
  const key = (x: number, z: number) => `${x},${z}`;
  const seen = new Set<string>([key(0, 0)]);
  const queue: [number, number][] = [[0, 0]];
  while (queue.length) {
    const [x, z] = queue.pop()!;
    for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = x + dx, nz = z + dz;
      if (Math.abs(nx) > 400 || Math.abs(nz) > 400 || seen.has(key(nx, nz)) || !world.onDeck(nx, nz, 0.6)) continue;
      seen.add(key(nx, nz));
      queue.push([nx, nz]);
    }
  }
  const reach = (x: number, z: number) => seen.has(key(Math.round(x), Math.round(z)));
  for (const d of o.decks!) expect(reach(d.x, d.z)).toBe(true);
  expect(reach(SALVAGER_SPOT.x, SALVAGER_SPOT.z)).toBe(true);
  expect(reach(CONTAINER_SPOT.x, CONTAINER_SPOT.z)).toBe(true);
  world.set(getPlanet('vela3')!, []);
});

test('wreck is over open water, inside the bounds, 800–1100 m from the pad', async () => {
  const { world } = await import('../world');
  const { WRECK } = await import('./ocean');
  const o = getPlanet('ocean')!;
  world.set(o, []);
  expect(world.onDeck(WRECK.x, WRECK.z, -30)).toBe(false);
  const d = Math.hypot(WRECK.x, WRECK.z);
  expect(d).toBeGreaterThanOrEqual(800);
  expect(d).toBeLessThanOrEqual(1100);
  expect(d).toBeLessThan(o.bounds! - 100);
  world.set(getPlanet('vela3')!, []);
});

test('ocean spawn and arrival are valid', async () => {
  const { world } = await import('../world');
  const o = getPlanet('ocean')!;
  world.set(o, []);
  expect(world.onDeck(o.spawn.player[0], o.spawn.player[1], 0.6)).toBe(true);
  expect(Math.hypot(o.spawn.player[0], o.spawn.player[1])).toBeGreaterThan(8);
  expect(Math.hypot(o.arrival![0], o.arrival![1])).toBeLessThan(o.bounds!);
  world.set(getPlanet('vela3')!, []);
});

test('walkers can stroll from the pad deck to every dock across the bridges', async () => {
  const { world } = await import('../world');
  const o = getPlanet('ocean')!;
  world.set(o, []);
  const docks = o.decks!.filter((d) => Math.min(d.w, d.d) > 8 && (d.x !== 0 || d.z !== 0));
  for (const d of docks) {
    // 다리 축을 따라 0.1m씩(한 프레임 걸음보다 작게) 걸으며 매번 갑판 안으로 붙든다
    let p = Math.abs(d.x) > Math.abs(d.z) ? { x: 0, z: d.z } : { x: d.x, z: 0 };
    for (let i = 0; i < 2000; i++) {
      const dx = d.x - p.x, dz = d.z - p.z;
      const len = Math.hypot(dx, dz);
      if (len < 0.1) break;
      p = world.clampToDecks(p.x + (dx / len) * 0.1, p.z + (dz / len) * 0.1, 0.6);
    }
    expect(Math.hypot(p.x - d.x, p.z - d.z), `dock @${d.x},${d.z} stuck at ${p.x.toFixed(1)},${p.z.toFixed(1)}`).toBeLessThan(0.5);
  }
  world.set(getPlanet('vela3')!, []);
});

test('desert is registered as a starless noon world', () => {
  const d = getPlanet('desert')!;
  expect(d).toBeDefined();
  expect(d.name).toBe('두인 유적지');
  expect(d.subtitle).toBe('발굴 캠프 · 쌍둥이 태양');
  expect(d.sky.starOpacity).toBe(0);
  expect(d.rockCount).toBe(0);
  expect(d.arrival).toBeDefined();
});

test('the ground plate covers the route and the ruins', async () => {
  const { ALTAR, CONVOY_ROUTE, RUIN_LANDING } = await import('./desertLayout');
  const g = getPlanet('desert')!.groundPlate!;
  const spots: [number, number][] = [...CONVOY_ROUTE, [RUIN_LANDING.x, RUIN_LANDING.z], [ALTAR.x, ALTAR.z], [0, 0]];
  for (const [x, z] of spots) {
    expect(g.size / 2 - Math.abs(x - g.x), `x ${x}`).toBeGreaterThan(300);
    expect(g.size / 2 - Math.abs(z - g.z), `z ${z}`).toBeGreaterThan(300);
  }
});

test('the convoy route is clear, gentle and long enough', async () => {
  const { CONVOY_ROUTE } = await import('./desertLayout');
  const { routeLength, routePoint } = await import('../../game/escort');
  const { makeTerrain } = await import('../terrain');
  const d = getPlanet('desert')!;
  const t = makeTerrain(d.terrain);
  const len = routeLength(CONVOY_ROUTE);
  expect(len).toBeGreaterThan(600);
  expect(len).toBeLessThan(800);
  for (let s = 0; s <= len; s += 2) {
    const p = routePoint(CONVOY_ROUTE, s);
    for (const h of d.hazards!) expect(Math.hypot(p.x - h.x, p.z - h.z), `${h.x},${h.z} at ${s} m`).toBeGreaterThan(h.r + 4);
    const q = routePoint(CONVOY_ROUTE, Math.min(len, s + 6));
    expect(Math.abs(t.ground(q.x, q.z) - t.ground(p.x, p.z)) / 6, `slope at ${s} m`).toBeLessThan(0.25);
  }
});

test('raid stops have ruins beside them and a clear retry spot behind', async () => {
  const { CONVOY_ROUTE, RAID_STOPS } = await import('./desertLayout');
  const { routeLength, routePoint } = await import('../../game/escort');
  const hazards = getPlanet('desert')!.hazards!;
  expect(RAID_STOPS).toHaveLength(3);
  for (const at of RAID_STOPS) {
    const [x, z] = CONVOY_ROUTE[at];
    expect(hazards.some((h) => Math.hypot(x - h.x, z - h.z) < 40), `ruin at stop ${at}`).toBe(true);
    const back = routePoint(CONVOY_ROUTE, routeLength(CONVOY_ROUTE, at) - 60);
    for (const h of hazards) expect(Math.hypot(back.x - h.x, back.z - h.z)).toBeGreaterThan(h.r + 5);
  }
});

test('the convoy parks off the pad', async () => {
  const { CONVOY_ROUTE } = await import('./desertLayout');
  const { PAD_LAND_RADIUS } = await import('../../story/runner');
  const { colliderCircles } = await import('../../story/testColliders');
  const [x, z] = CONVOY_ROUTE.at(-1)!;
  expect(Math.hypot(x, z)).toBeGreaterThan(PAD_LAND_RADIUS + 4.2 + 3);
  for (const c of colliderCircles(getPlanet('desert')!)) expect(Math.hypot(x - c.x, z - c.z), `${c.kind}@${c.x},${c.z}`).toBeGreaterThan(c.r + 4);
});

test('ruin landing zone is open and the altar is a short walk from Isar', async () => {
  const { world } = await import('../world');
  const { ALTAR, ISAR_RUIN, RUIN_LANDING } = await import('./desertLayout');
  world.set(getPlanet('desert')!, []);
  for (let dx = -20; dx <= 20; dx += 4) {
    for (let dz = -20; dz <= 20; dz += 4) {
      if (Math.hypot(dx, dz) > 20) continue;
      expect(world.landingBlocked(RUIN_LANDING.x + dx, RUIN_LANDING.z + dz, 0, 0)).toBe(false);
    }
  }
  const walk = Math.hypot(ALTAR.x - ISAR_RUIN.x, ALTAR.z - ISAR_RUIN.z);
  expect(walk).toBeGreaterThan(40);
  expect(walk).toBeLessThan(120);
  world.set(getPlanet('vela3')!, []);
});

test('pillarAt is true only inside a standing pillar', async () => {
  const { world } = await import('../world');
  const { AVENUE } = await import('./desertLayout');
  world.set(getPlanet('desert')!, []);
  const p = AVENUE[0];
  const g = world.terrain.ground(p.x, p.z);
  expect(world.pillarAt(p.x, p.z, g + 5)).toBe(true);
  expect(world.pillarAt(p.x, p.z, g + p.height + 1)).toBe(false);
  expect(world.pillarAt(p.x + p.r + 1, p.z, g + 5)).toBe(false);
  world.set(getPlanet('vela3')!, []);
});

test('an undefended convoy lasts 30–50 s at every real raid stop', async () => {
  const { world } = await import('../world');
  const { DUIN } = await import('../../story/duin');
  const { EscortRun } = await import('../../game/escort');
  const { Vector3 } = await import('three');
  world.set(getPlanet('desert')!, []);
  let seed = 11;
  const rng = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const run = new EscortRun(DUIN.escorts![0], (x, z) => world.terrain.ground(x, z), rng, (x, z, y) => world.pushOut(x, z, y, 4), (x, z, y) => world.pillarAt(x, z, y));
  const near = () => ({ pos: run.pos.clone().setY(run.pos.y + 30), vel: new Vector3(), yaw: 0 });
  const far = { pos: new Vector3(5000, 100, 0), vel: new Vector3(), yaw: 0 };
  for (let raid = 0; raid < 3; raid++) {
    for (let i = 0; i < 3000 && run.state !== 'raid'; i++) run.update(1 / 60, near(), true, false);
    expect(run.raid).toBe(raid);
    run.hp = 100;
    let t = 0;
    while (run.state === 'raid' && t < 60) {
      run.update(1 / 60, far, true, false);
      t += 1 / 60;
    }
    expect(t, `raid ${raid}`).toBeGreaterThan(30);
    expect(t, `raid ${raid}`).toBeLessThan(50);
    run.retry();
    for (const d of run.enc!.drones) d.alive = false;
    run.update(1 / 60, near(), true, false);
  }
  world.set(getPlanet('vela3')!, []);
});
