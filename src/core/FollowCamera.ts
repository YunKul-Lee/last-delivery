import * as THREE from 'three';
import { world } from '../world/world';

/** 3인칭 추적 카메라. yaw 0이면 대상 뒤(−Z쪽)에서 +Z 방향을 바라본다. */
export class FollowCamera {
  yaw = 0;
  pitch = 0.32;
  distance = 8;
  targetDistance = 8;
  height = 1.6;

  private focus = new THREE.Vector3();
  private lastManual = -Infinity;

  constructor(readonly camera: THREE.PerspectiveCamera) {}

  addLook(dx: number, dy: number, zoom: number, now: number) {
    if (dx || dy) this.lastManual = now;
    this.yaw -= dx * 0.005;
    this.pitch = THREE.MathUtils.clamp(this.pitch + dy * 0.004, -0.25, 1.25);
    this.targetDistance = THREE.MathUtils.clamp(this.targetDistance * (1 + zoom * 0.08), 3, 60);
  }

  /** 사용자가 잠시 시점을 안 건드리면 yaw를 대상 방향으로 부드럽게 돌린다(비행용). */
  autoAlign(targetYaw: number, dt: number, now: number, rate = 2.5) {
    if (now - this.lastManual < 1.5) return;
    let d = targetYaw - this.yaw;
    d = Math.atan2(Math.sin(d), Math.cos(d));
    this.yaw += d * (1 - Math.exp(-rate * dt));
  }

  update(target: THREE.Vector3, dt: number, snap = false) {
    const k = snap ? 1 : 1 - Math.exp(-10 * dt);
    this.focus.lerp(target, k);
    if (snap) this.focus.copy(target);
    if (snap) this.distance = this.targetDistance;
    else this.distance += (this.targetDistance - this.distance) * (1 - Math.exp(-5 * dt));

    const cp = Math.cos(this.pitch);
    const look = this.focus.clone();
    look.y += this.height;
    const pos = new THREE.Vector3(
      look.x - Math.sin(this.yaw) * cp * this.distance,
      look.y + Math.sin(this.pitch) * this.distance,
      look.z - Math.cos(this.yaw) * cp * this.distance,
    );
    // 지형 아래로 파고들지 않게
    const floor = world.terrain.height(pos.x, pos.z) + 0.6;
    if (pos.y < floor) pos.y = floor;
    this.camera.position.copy(pos);
    this.camera.lookAt(look);
  }
}
