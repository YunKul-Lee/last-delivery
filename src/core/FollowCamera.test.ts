import * as THREE from 'three';
import { expect, test } from 'vitest';
import { FollowCamera } from './FollowCamera';

test('snap update jumps straight to target distance', () => {
  const cam = new FollowCamera(new THREE.PerspectiveCamera());
  cam.distance = 22;
  cam.targetDistance = 8;
  cam.update(new THREE.Vector3(0, 0, 0), 0, true);
  expect(cam.distance).toBe(8);
});
