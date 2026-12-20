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
