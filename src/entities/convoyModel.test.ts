import * as THREE from 'three';
import { expect, test } from 'vitest';
import { convoyBody, convoyWheel, WHEEL_R } from './convoyModel';

const size = (parts: { geo: THREE.BufferGeometry }[]) => {
  const b = new THREE.Box3();
  for (const { geo } of parts) {
    geo.computeBoundingBox();
    b.union(geo.boundingBox!);
  }
  return b;
};

test('운반차는 착륙 금지 거리가 전제하는 크기(반길이 3.8m)를 지킨다', () => {
  const b = size(convoyBody());
  expect(b.max.z).toBeLessThanOrEqual(3.8);
  expect(-b.min.z).toBeLessThanOrEqual(3.8);
  expect(b.min.y).toBeGreaterThan(0.3);
});

test('바퀴는 굴러가는 반지름과 맞아 모래에 파묻히거나 뜨지 않는다', () => {
  const b = size(convoyWheel());
  expect(b.max.y).toBeCloseTo(WHEEL_R, 1);
  expect(b.min.y).toBeCloseTo(-WHEEL_R, 1);
});

test('정점 색을 쓰는 차체에만 color가 있다', () => {
  for (const { id, geo } of convoyBody()) expect('color' in geo.attributes).toBe(id === 'convoyBody');
});
