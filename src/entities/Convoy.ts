import * as THREE from 'three';
import { mesh } from '../assets/materials';
import { world } from '../world/world';

const WHEEL_R = 0.75;
const WHEELS: [number, number][] = [[-1.75, 2.5], [1.75, 2.5], [-1.75, 0], [1.75, 0], [-1.75, -2.5], [1.75, -2.5]];
const DUST = 24;
const DUST_LIFE = 1.4;
/** 이보다 멀리 옮겨지면 미끄러지지 않고 바로 놓는다 */
const SNAP = 10;

/** 발굴단의 장갑 운반차(약 7.5m). 모델 정면은 +Z. 게임 내내 하나를 두고 보였다 숨긴다. */
export class Convoy {
  readonly group = new THREE.Group();
  private body = new THREE.Group();
  private wheels: THREE.Object3D[] = [];
  private yaw = 0;
  private dust: THREE.InstancedMesh;
  private puffs = Array.from({ length: DUST }, () => ({ pos: new THREE.Vector3(), vel: new THREE.Vector3(), life: 0 }));
  private nextPuff = 0;
  private puffTimer = 0;
  private lastT = 0;
  private m4 = new THREE.Matrix4();
  private up = new THREE.Vector3();
  private side = new THREE.Vector3();
  private fwd = new THREE.Vector3();

  constructor() {
    this.group.name = 'convoy';
    const b = this.body;
    b.add(
      mesh(new THREE.BoxGeometry(2.7, 0.6, 7.2), 'droneHull', { pos: [0, 1.05, 0] }),
      mesh(new THREE.BoxGeometry(2.9, 1.5, 4.3), 'convoyBody', { pos: [0, 2.05, -1.35] }),
      mesh(new THREE.BoxGeometry(2.5, 1.35, 1.9), 'convoyBody', { pos: [0, 1.95, 2.1] }),
      mesh(new THREE.BoxGeometry(2.3, 0.75, 0.9), 'convoyBody', { pos: [0, 1.6, 3.3], rot: [0.25, 0, 0] }),
      mesh(new THREE.BoxGeometry(2.1, 0.5, 0.1), 'visor', { pos: [0, 2.25, 3.05], rot: [-0.2, 0, 0], shadow: false }),
      mesh(new THREE.BoxGeometry(3.0, 0.16, 4.4), 'convoyTrim', { pos: [0, 2.3, -1.35] }),
      // 지붕의 열쇠 상자
      mesh(new THREE.BoxGeometry(1.4, 0.6, 1.4), 'crateBody', { pos: [0, 3.1, -1.4] }),
      mesh(new THREE.BoxGeometry(1.46, 0.1, 1.46), 'neonCyan', { pos: [0, 3.1, -1.4], shadow: false }),
      mesh(new THREE.CylinderGeometry(0.03, 0.05, 2, 6), 'suitJoint', { pos: [-1.1, 3.6, 1.4] }),
    );
    for (const x of [-0.85, 0.85]) b.add(mesh(new THREE.BoxGeometry(0.35, 0.2, 0.08), 'windowGlow', { pos: [x, 1.55, 3.8], shadow: false }));
    const tire = new THREE.CylinderGeometry(WHEEL_R, WHEEL_R, 0.6, 18).rotateZ(Math.PI / 2);
    const hub = new THREE.BoxGeometry(0.64, 0.75, 0.2);
    for (const [x, z] of WHEELS) {
      const w = new THREE.Group();
      w.position.set(x, WHEEL_R, z);
      w.add(mesh(tire, 'rubber'), mesh(hub, 'convoyTrim', { shadow: false }));
      this.wheels.push(w);
      b.add(w);
    }
    this.dust = new THREE.InstancedMesh(
      new THREE.IcosahedronGeometry(1, 1),
      new THREE.MeshBasicMaterial({ color: 0xdcc090, transparent: true, opacity: 0.22, depthWrite: false }),
      DUST,
    );
    this.dust.count = 0;
    this.dust.frustumCulled = false;
    this.group.add(b, this.dust);
    this.group.visible = false;
  }

  /** 지형 위에 놓는다. 높이·기울기는 지형을 따르고, 방향은 부드럽게 돈다. */
  place(x: number, z: number, yaw: number, dt: number) {
    const p = this.body.position;
    const moved = Math.hypot(x - p.x, z - p.z);
    const snap = !this.group.visible || moved > SNAP;
    const turn = Math.atan2(Math.sin(yaw - this.yaw), Math.cos(yaw - this.yaw));
    this.yaw = snap ? yaw : this.yaw + turn * (1 - Math.exp(-3 * dt));
    this.group.visible = true;

    const h = (f: number, s: number) =>
      world.terrain.ground(x + Math.sin(this.yaw) * f + Math.cos(this.yaw) * s, z + Math.cos(this.yaw) * f - Math.sin(this.yaw) * s);
    const front = h(2.5, 0), back = h(-2.5, 0), right = h(0, 1.7), left = h(0, -1.7);
    p.set(x, (front + back + right + left) / 4, z);
    this.fwd.set(Math.sin(this.yaw) * 5, front - back, Math.cos(this.yaw) * 5).normalize();
    this.side.set(Math.cos(this.yaw) * 3.4, right - left, -Math.sin(this.yaw) * 3.4).normalize();
    this.up.crossVectors(this.fwd, this.side).normalize();
    this.side.crossVectors(this.up, this.fwd);
    this.body.quaternion.setFromRotationMatrix(this.m4.makeBasis(this.side, this.up, this.fwd));
    if (!snap) for (const w of this.wheels) w.rotation.x += moved / WHEEL_R;
  }

  /** 달리는 동안 뒷바퀴에서 모래 먼지가 인다. */
  update(driving: boolean, t: number) {
    const dt = Math.min(0.05, Math.max(0, t - this.lastT));
    this.lastT = t;
    this.puffTimer -= dt;
    if (driving && this.puffTimer <= 0) {
      this.puffTimer = DUST_LIFE / DUST;
      const p = this.puffs[this.nextPuff];
      this.nextPuff = (this.nextPuff + 1) % DUST;
      p.pos.set(this.nextPuff % 2 ? 1.7 : -1.7, 0.4, -3.2).applyQuaternion(this.body.quaternion).add(this.body.position);
      p.vel.set((Math.random() - 0.5) * 2, 1 + Math.random(), (Math.random() - 0.5) * 2);
      p.life = DUST_LIFE;
    }
    let n = 0;
    for (const p of this.puffs) {
      if (p.life <= 0) continue;
      p.life -= dt;
      p.pos.addScaledVector(p.vel, dt);
      // 커졌다가 사라질 때 다시 줄어든다(인스턴스마다 투명도를 바꾸지 않으려고)
      const k = 1 - Math.max(0, p.life) / DUST_LIFE;
      const s = 0.3 + Math.sin(k * Math.PI) * 1.1;
      this.dust.setMatrixAt(n++, this.m4.makeScale(s, s * 0.8, s).setPosition(p.pos));
    }
    this.dust.count = n;
    this.dust.instanceMatrix.needsUpdate = true;
  }

  hide() {
    this.group.visible = false;
    for (const p of this.puffs) p.life = 0;
  }
}
