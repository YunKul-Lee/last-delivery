import { expect, test } from 'vitest';
import { makeTerrain, PAD_TOP, VELA3_TERRAIN } from './terrain';

// 리팩터링 전 terrainHeight에서 채록한 값
const GOLDEN: [number, number, number][] = [
  [0, 0, 0], [40, 10, 0.5354807845314731], [-75, 60, 1.0368401293080238],
  [120, -200, 3.81766415797322], [300, 300, 7.879652538181061], [-350, 20, 34.604681131817244],
];

test('VELA3 params reproduce original terrain', () => {
  const t = makeTerrain(VELA3_TERRAIN);
  for (const [x, z, h] of GOLDEN) expect(t.height(x, z)).toBeCloseTo(h, 6);
});

test('flat inside flatRadius', () => {
  expect(makeTerrain({ ...VELA3_TERRAIN, seed: 7 }).height(10, 10)).toBe(0);
});

test('ground is PAD_TOP on pad', () => {
  expect(makeTerrain(VELA3_TERRAIN).ground(5, 5)).toBe(PAD_TOP);
});

test('seed changes shape', () => {
  const a = makeTerrain(VELA3_TERRAIN);
  const b = makeTerrain({ ...VELA3_TERRAIN, seed: 3 });
  expect(a.height(120, -80)).not.toBeCloseTo(b.height(120, -80), 3);
});
