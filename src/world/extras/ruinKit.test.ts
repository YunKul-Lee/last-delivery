import * as THREE from 'three';
import { expect, test } from 'vitest';
import { AVENUE, ROTUNDA, STATUES } from '../planets/desertLayout';
import { block, column, rubble, statue, statueHead, weather } from './ruinKit';

const finite = (g: THREE.BufferGeometry) =>
  Object.values(g.attributes).every((a) => Array.from(a.array).every(Number.isFinite));
const bounds = (g: THREE.BufferGeometry) => {
  g.computeBoundingBox();
  return g.boundingBox!;
};

test('유적 조각에는 NaN이 없고 정점 색이 있다', () => {
  for (const g of [block(3, 1, 3, 1), column(1.6, 14, 2, false), column(1.6, 6, 3, true), rubble(4), statueHead(9), statue(32, 6), statue(34, 6, { torsoOnly: true, missing: ['armR'] })]) {
    weather(g, () => 0);
    expect(finite(g)).toBe(true);
    expect(g.attributes.color.count).toBe(g.attributes.position.count);
  }
});

test('석상은 충돌 원기둥과 거의 같은 크기다', () => {
  for (const s of STATUES) {
    const b = bounds(statue(s.height, s.r));
    expect(b.max.y).toBeGreaterThan(s.height * 0.95);
    expect(b.max.y).toBeLessThan(s.height + 1.5);
    expect(Math.max(b.max.x, -b.min.x, b.max.z, -b.min.z)).toBeLessThan(s.r * 1.25);
  }
});

test('기둥은 배치한 높이를 넘지 않고, 부러진 기둥도 서 있다', () => {
  for (const p of [...AVENUE, ...ROTUNDA]) {
    const b = bounds(column(p.r, p.height, 1, p.height < 11));
    expect(b.max.y).toBeLessThan(p.height + 1);
    expect(b.max.y).toBeGreaterThan(p.height * 0.7);
  }
});
