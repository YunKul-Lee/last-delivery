import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mesh } from '../assets/materials';
import type { Input } from '../input/Input';
import type { Collider } from '../world/terrain';
import { world } from '../world/world';

const WALK = 4.5;
const RUN = 8.5;
const GRAVITY = 18;
const JUMP = 6.5;
const RADIUS = 0.4;
const STEP = 0.6;

/** 프리미티브로 조립한 우주복 캐릭터. 모델 정면은 +Z. */
export class Player {
  readonly group = new THREE.Group();
  readonly velocity = new THREE.Vector3();
  yaw = 0;
  grounded = true;

  private model = new THREE.Group();
  private torso = new THREE.Group();
  private head = new THREE.Group();
  private hips: THREE.Group[] = [];
  private knees: THREE.Group[] = [];
  private shoulders: THREE.Group[] = [];
  private elbows: THREE.Group[] = [];
  private phase = 0;
  private time = 0;
  private crate = new THREE.Group();
  private carrying = false;

  constructor() {
    this.build();
    this.group.add(this.model);
    // 가슴 앞에 드는 보급 상자(운반 중에만 보임)
    this.crate.add(mesh(new THREE.BoxGeometry(0.46, 0.34, 0.34), 'crateBody'));
    this.crate.add(mesh(new THREE.BoxGeometry(0.48, 0.05, 0.36), 'crateTrim', { pos: [0, 0.08, 0] }));
    this.crate.position.set(0, 0.2, 0.36);
    this.crate.visible = false;
    this.torso.add(this.crate);
  }

  private build() {
    const m = this.model;
    const rbox = (w: number, h: number, d: number, r = 0.02) => new RoundedBoxGeometry(w, h, d, 3, r);

    // ── 골반 + 벨트
    m.add(mesh(rbox(0.32, 0.16, 0.22, 0.05), 'suitDark', { pos: [0, 0.98, 0] }));
    m.add(mesh(new THREE.TorusGeometry(0.165, 0.025, 6, 20).rotateX(Math.PI / 2).scale(1.05, 1, 0.75), 'suitJoint', { pos: [0, 1.04, 0] }));
    for (const x of [-0.13, 0.13]) m.add(mesh(rbox(0.07, 0.09, 0.05), 'suitDark', { pos: [x, 0.98, 0.12] }));

    // ── 상체(허리 위로 몸통 전체가 torso 그룹에 붙어 호흡·기울기를 받는다)
    this.torso.position.y = 1.04;
    m.add(this.torso);
    const t = this.torso;
    t.add(mesh(lathe([[0.001, 0], [0.15, 0.0], [0.17, 0.12], [0.2, 0.3], [0.2, 0.42], [0.15, 0.5], [0.08, 0.53], [0.001, 0.53]], 24).scale(1, 1, 0.72), 'suitFabric'));
    // 가슴 장갑 + 상태 표시창
    t.add(mesh(rbox(0.32, 0.22, 0.07, 0.03), 'armorWhite', { pos: [0, 0.34, 0.12] }));
    t.add(mesh(rbox(0.12, 0.06, 0.02, 0.008), 'rubber', { pos: [0.05, 0.36, 0.16] }));
    t.add(mesh(new THREE.PlaneGeometry(0.09, 0.035), 'suitLight', { pos: [0.05, 0.36, 0.171], shadow: false }));
    t.add(mesh(rbox(0.04, 0.04, 0.02, 0.008), 'suitAccent', { pos: [-0.08, 0.37, 0.165] }));
    // 복부 보호대
    t.add(mesh(rbox(0.24, 0.1, 0.05, 0.02), 'armorWhite', { pos: [0, 0.14, 0.12] }));
    // 목 링
    t.add(mesh(new THREE.TorusGeometry(0.1, 0.03, 8, 24).rotateX(Math.PI / 2), 'suitJoint', { pos: [0, 0.53, 0] }));

    // ── 생명유지 배낭
    const pack = new THREE.Group();
    pack.position.set(0, 0.3, -0.2);
    pack.add(mesh(rbox(0.34, 0.42, 0.16, 0.04), 'armorWhite'));
    pack.add(mesh(rbox(0.26, 0.3, 0.05, 0.02), 'suitDark', { pos: [0, -0.02, -0.095] }));
    for (const x of [-0.11, 0.11]) {
      pack.add(mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.36, 14), 'suitJoint', { pos: [x, 0, -0.12] }));
      pack.add(mesh(new THREE.CylinderGeometry(0.052, 0.052, 0.05, 14), 'suitAccent', { pos: [x, 0.17, -0.12] }));
      pack.add(mesh(new THREE.BoxGeometry(0.012, 0.22, 0.012), 'suitLight', { pos: [x * 0.5, -0.02, -0.122], shadow: false }));
    }
    pack.add(mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.2, 6), 'suitJoint', { pos: [0.13, 0.3, -0.04] }));
    pack.add(mesh(new THREE.SphereGeometry(0.014, 8, 6), 'navRed', { pos: [0.13, 0.4, -0.04], shadow: false }));
    t.add(pack);
    // 배낭 → 헬멧 호스
    const hose = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-0.15, 0.42, -0.16), new THREE.Vector3(-0.2, 0.52, -0.05), new THREE.Vector3(-0.14, 0.62, 0.02),
    ]);
    t.add(mesh(new THREE.TubeGeometry(hose, 12, 0.018, 6), 'rubber'));

    // ── 헬멧
    this.head.position.y = 0.6;
    t.add(this.head);
    const h = this.head;
    h.add(mesh(new THREE.SphereGeometry(0.165, 32, 20), 'armorWhite', { pos: [0, 0.08, 0] }));
    // 바이저: 앞쪽만 덮는 구면 조각
    const visor = mesh(new THREE.SphereGeometry(0.155, 32, 16, Math.PI * 0.14, Math.PI * 0.72, Math.PI * 0.3, Math.PI * 0.36), 'visor', { pos: [0, 0.08, 0.025] });
    h.add(visor);
    h.add(mesh(new THREE.TorusGeometry(0.157, 0.012, 6, 32, Math.PI * 0.8).rotateZ(Math.PI * 0.1).rotateY(0), 'suitJoint', { pos: [0, 0.08, 0.02], rot: [0.12, 0, 0] }));
    // 헬멧 양옆 장비: 헤드램프(오른쪽) · 안테나(왼쪽)
    h.add(mesh(rbox(0.05, 0.06, 0.1, 0.015), 'suitDark', { pos: [-0.165, 0.1, 0.02] }));
    h.add(mesh(new THREE.CircleGeometry(0.018, 12), 'lampWhite', { pos: [-0.165, 0.1, 0.071], shadow: false }));
    h.add(mesh(rbox(0.04, 0.07, 0.07, 0.012), 'suitDark', { pos: [0.165, 0.08, -0.02] }));
    h.add(mesh(new THREE.CylinderGeometry(0.004, 0.004, 0.18, 4), 'suitJoint', { pos: [0.17, 0.2, -0.04] }));
    // 이마 줄무늬
    h.add(mesh(new THREE.TorusGeometry(0.166, 0.006, 4, 32, Math.PI * 0.5).rotateX(Math.PI / 2).rotateY(Math.PI * 0.25), 'suitAccent', { pos: [0, 0.2, 0] }));

    // ── 팔: 어깨 → 위팔 → 팔꿈치 → 아래팔 → 장갑
    for (const side of [1, -1]) {
      const shoulder = new THREE.Group();
      shoulder.position.set(side * 0.24, 0.46, 0);
      t.add(shoulder);
      shoulder.add(mesh(new THREE.SphereGeometry(0.085, 16, 10, 0, Math.PI * 2, 0, Math.PI * 0.55), 'armorWhite', { pos: [side * 0.02, 0.01, 0], rot: [0, 0, -side * 0.35] }));
      shoulder.add(mesh(new THREE.CapsuleGeometry(0.058, 0.18, 4, 12), 'suitFabric', { pos: [0, -0.15, 0] }));
      shoulder.add(mesh(new THREE.CylinderGeometry(0.064, 0.064, 0.025, 14), 'suitAccent', { pos: [0, -0.08, 0] }));
      const elbow = new THREE.Group();
      elbow.position.y = -0.29;
      shoulder.add(elbow);
      elbow.add(mesh(new THREE.SphereGeometry(0.058, 12, 8), 'suitJoint'));
      elbow.add(mesh(new THREE.CapsuleGeometry(0.052, 0.16, 4, 12), 'suitFabric', { pos: [0, -0.13, 0] }));
      elbow.add(mesh(new THREE.CylinderGeometry(0.062, 0.056, 0.12, 14), 'armorWhite', { pos: [0, -0.15, 0] }));
      elbow.add(mesh(rbox(0.03, 0.05, 0.012, 0.004), 'rubber', { pos: [0, -0.15, 0.06] }));
      elbow.add(mesh(new THREE.PlaneGeometry(0.02, 0.035), 'suitLight', { pos: [0, -0.15, 0.0665], shadow: false }));
      elbow.add(mesh(rbox(0.075, 0.1, 0.06, 0.02), 'suitDark', { pos: [0, -0.3, 0.01] }));
      this.shoulders.push(shoulder);
      this.elbows.push(elbow);
    }

    // ── 다리: 엉덩이 → 허벅지 → 무릎 → 정강이 → 부츠
    for (const side of [1, -1]) {
      const hip = new THREE.Group();
      hip.position.set(side * 0.1, 0.93, 0);
      m.add(hip);
      hip.add(mesh(new THREE.CapsuleGeometry(0.08, 0.26, 4, 12), 'suitFabric', { pos: [0, -0.2, 0] }));
      hip.add(mesh(rbox(0.1, 0.16, 0.05, 0.02), 'armorWhite', { pos: [side * 0.01, -0.18, 0.07] }));
      const knee = new THREE.Group();
      knee.position.y = -0.42;
      hip.add(knee);
      knee.add(mesh(new THREE.SphereGeometry(0.07, 12, 8).scale(1, 1, 0.8), 'armorWhite', { pos: [0, 0, 0.04] }));
      knee.add(mesh(new THREE.CapsuleGeometry(0.07, 0.24, 4, 12), 'suitFabric', { pos: [0, -0.19, 0] }));
      knee.add(mesh(rbox(0.1, 0.2, 0.05, 0.02), 'armorWhite', { pos: [0, -0.2, 0.06] }));
      knee.add(mesh(new THREE.CylinderGeometry(0.076, 0.076, 0.02, 14), 'suitAccent', { pos: [0, -0.31, 0] }));
      // 부츠 + 밑창
      knee.add(mesh(rbox(0.13, 0.12, 0.25, 0.035), 'suitDark', { pos: [0, -0.4, 0.035] }));
      knee.add(mesh(rbox(0.14, 0.035, 0.27, 0.012), 'rubber', { pos: [0, -0.465, 0.035] }));
      this.hips.push(hip);
      this.knees.push(knee);
    }
  }

  /** 상자를 든 모습: 상자를 보이고 두 팔을 앞으로 모은다. */
  setCarrying(on: boolean) {
    this.carrying = on;
    this.crate.visible = on;
  }

  /** 제자리 대기 동작만 돌린다(NPC용). */
  idle(dt: number) {
    this.velocity.set(0, 0, 0);
    this.grounded = true;
    this.animate(dt);
  }

  /** (x, z) 쪽으로 천천히 돌아선다(NPC용). */
  faceTowards(x: number, z: number, dt: number) {
    const p = this.group.position;
    const target = Math.atan2(x - p.x, z - p.z);
    const d = Math.atan2(Math.sin(target - this.yaw), Math.cos(target - this.yaw));
    this.yaw += d * (1 - Math.exp(-3 * dt));
    this.group.rotation.y = this.yaw;
  }

  setVisible(v: boolean) {
    this.group.visible = v;
  }

  placeAt(x: number, z: number, yaw: number) {
    this.group.position.set(x, world.terrain.ground(x, z), z);
    this.velocity.set(0, 0, 0);
    this.yaw = yaw;
    this.group.rotation.y = yaw;
  }

  get speed() {
    return Math.hypot(this.velocity.x, this.velocity.z);
  }

  update(dt: number, input: Input, camYaw: number, colliders: Collider[]) {
    const p = this.group.position;

    // 카메라 기준 이동 방향
    const fx = Math.sin(camYaw), fz = Math.cos(camYaw);
    const rx = -Math.cos(camYaw), rz = Math.sin(camYaw);
    const dx = fx * input.move.y + rx * input.move.x;
    const dz = fz * input.move.y + rz * input.move.x;
    const amount = Math.min(1, Math.hypot(dx, dz));
    const speed = input.boost ? RUN : WALK;
    const tx = amount > 0.05 ? (dx / Math.hypot(dx, dz)) * amount * speed : 0;
    const tz = amount > 0.05 ? (dz / Math.hypot(dx, dz)) * amount * speed : 0;
    const accel = 1 - Math.exp(-(this.grounded ? 12 : 3) * dt);
    this.velocity.x += (tx - this.velocity.x) * accel;
    this.velocity.z += (tz - this.velocity.z) * accel;

    if (amount > 0.05) {
      const target = Math.atan2(dx, dz);
      let d = target - this.yaw;
      d = Math.atan2(Math.sin(d), Math.cos(d));
      this.yaw += d * (1 - Math.exp(-14 * dt));
    }

    // 수평 이동 + 충돌
    let nx = p.x + this.velocity.x * dt;
    let nz = p.z + this.velocity.z * dt;
    for (const c of colliders) {
      const ox = nx - c.x, oz = nz - c.z;
      const d = Math.hypot(ox, oz);
      const min = c.r + RADIUS;
      if (d < min && d > 1e-4) {
        nx = c.x + (ox / d) * min;
        nz = c.z + (oz / d) * min;
      }
    }
    if (world.terrain.ground(nx, nz) - p.y <= STEP || !this.grounded) {
      p.x = nx;
      p.z = nz;
    }

    // 수직(중력·점프)
    if (this.grounded && input.jump) {
      this.velocity.y = JUMP;
      this.grounded = false;
    }
    this.velocity.y -= GRAVITY * dt;
    p.y += this.velocity.y * dt;
    const g = world.terrain.ground(p.x, p.z);
    if (p.y <= g || (this.grounded && p.y - g < STEP)) {
      p.y = g;
      this.velocity.y = 0;
      this.grounded = true;
    } else {
      this.grounded = false;
    }

    this.group.rotation.y = this.yaw;
    this.animate(dt);
  }

  private animate(dt: number) {
    this.time += dt;
    const s = this.speed;
    const amp = Math.min(1, s / WALK);
    const run = THREE.MathUtils.smoothstep(s, WALK, RUN);
    this.phase += dt * (5 + s * 1.15) * (amp > 0.05 ? 1 : 0);
    const ph = this.phase;
    const breathe = Math.sin(this.time * 1.8) * 0.012;

    if (this.grounded) {
      for (let i = 0; i < 2; i++) {
        const sgn = i === 0 ? 1 : -1;
        const sw = Math.sin(ph) * sgn;
        // 허벅지: 앞(−)·뒤(+) 스윙, 무릎: 다리가 앞으로 나올 때 굽힘
        this.hips[i].rotation.x = -sw * (0.55 + 0.35 * run) * amp;
        this.knees[i].rotation.x = Math.max(0, Math.cos(ph) * sgn) * (0.9 + 0.6 * run) * amp + 0.05;
        this.shoulders[i].rotation.x = sw * (0.5 + 0.4 * run) * amp;
        this.shoulders[i].rotation.z = sgn * (0.08 + 0.04 * amp);
        this.elbows[i].rotation.x = -(0.25 + 0.9 * run) - Math.max(0, sw) * 0.3 * amp;
      }
      this.model.position.y = (Math.abs(Math.cos(ph)) - 0.5) * 0.05 * amp;
      this.torso.rotation.x = 0.06 * amp + 0.18 * run + breathe;
      this.torso.rotation.y = Math.sin(ph) * 0.12 * amp;
      this.head.rotation.y = -Math.sin(ph) * 0.1 * amp;
      this.head.rotation.x = -0.1 * run;
    } else {
      this.hips[0].rotation.x = -0.7;
      this.knees[0].rotation.x = 1.1;
      this.hips[1].rotation.x = 0.15;
      this.knees[1].rotation.x = 0.5;
      for (const sh of this.shoulders) sh.rotation.x = -0.6;
      for (const el of this.elbows) el.rotation.x = -0.9;
      this.torso.rotation.x = 0.1;
      this.model.position.y = 0;
    }
    if (this.carrying) {
      for (let i = 0; i < 2; i++) {
        this.shoulders[i].rotation.x = -1.05;
        this.shoulders[i].rotation.z = (i === 0 ? 1 : -1) * -0.12;
        this.elbows[i].rotation.x = -0.55;
      }
    }
    this.torso.scale.set(1 + breathe, 1, 1 + breathe);
  }
}

function lathe(points: [number, number][], segments = 24) {
  return new THREE.LatheGeometry(points.map(([r, y]) => new THREE.Vector2(r, y)), segments);
}
