import * as THREE from 'three';
import { getMaterial } from '../assets/materials';
import { ENEMY_BOLTS, PLAYER_BOLTS } from './constants';
import type { Encounter } from './Encounter';

type Craft = 'drone' | 'hunter' | 'raider';

const MAX_DRONES = 8;
const BURSTS = 6;
const PIECES = 14;
const BURST_LIFE = 1.1;

interface Piece {
  pos: THREE.Vector3;
  vel: THREE.Vector3;
  spin: THREE.Vector3;
  rot: THREE.Euler;
  life: number;
  size: number;
}

const m4 = new THREE.Matrix4();
const q = new THREE.Quaternion();
const s3 = new THREE.Vector3();
const fwd = new THREE.Vector3(0, 0, 1);
const dir = new THREE.Vector3();

/**
 * 교전의 3D 표현. 드론 메시는 최대 8개를 한 번 만들어 보였다 숨기고,
 * 탄은 InstancedMesh(아군 48·적 16), 폭발 파편은 InstancedMesh 하나로 그린다.
 */
export class CombatView {
  readonly group = new THREE.Group();
  private drones: THREE.Group[] = [];
  private hunters: THREE.Group[] = [];
  private raiders: THREE.Group[] = [];
  private geos: THREE.BufferGeometry[] = [];
  private playerBolts: THREE.InstancedMesh;
  private enemyBolts: THREE.InstancedMesh;
  private debris: THREE.InstancedMesh;
  private pieces: Piece[] = [];
  private flashes: THREE.Mesh[] = [];
  private nextPiece = 0;

  constructor() {
    this.group.name = 'combat';
    const body = this.geo(new THREE.OctahedronGeometry(1.3, 0));
    body.scale(1.2, 0.6, 1.2);
    const ring = this.geo(new THREE.TorusGeometry(1.6, 0.16, 6, 20));
    ring.rotateX(Math.PI / 2);
    const eye = this.geo(new THREE.SphereGeometry(0.42, 12, 8));
    const fin = this.geo(new THREE.BoxGeometry(0.2, 0.5, 1.4));
    for (let i = 0; i < MAX_DRONES; i++) {
      const g = new THREE.Group();
      g.add(new THREE.Mesh(body, getMaterial('droneHull')));
      g.add(new THREE.Mesh(ring, getMaterial('droneHull')));
      const e = new THREE.Mesh(eye, getMaterial('droneEye'));
      e.position.set(0, 0, 1.25);
      g.add(e);
      for (const sx of [-1, 1]) {
        const f = new THREE.Mesh(fin, getMaterial('droneEye'));
        f.position.set(sx * 1.75, 0, -0.2);
        f.scale.set(1, 0.4, 1);
        g.add(f);
      }
      g.visible = false;
      this.drones.push(g);
      this.group.add(g);
    }

    // 사냥꾼: 길쭉하고 각진 기체, 뒤쪽 주황 엔진
    const hull = this.geo(new THREE.BoxGeometry(1.5, 0.7, 4.4));
    const nose = this.geo(new THREE.ConeGeometry(0.75, 2.2, 4));
    nose.rotateX(Math.PI / 2);
    nose.rotateZ(Math.PI / 4);
    nose.scale(1, 0.5, 1);
    nose.translate(0, 0, 3.3);
    const wing = this.geo(new THREE.BoxGeometry(2.6, 0.12, 1.6));
    const engine = this.geo(new THREE.CylinderGeometry(0.32, 0.4, 0.5, 10));
    engine.rotateX(Math.PI / 2);
    for (let i = 0; i < MAX_DRONES; i++) {
      const g = new THREE.Group();
      g.add(new THREE.Mesh(hull, getMaterial('hunterHull')));
      g.add(new THREE.Mesh(nose, getMaterial('hunterHull')));
      for (const sx of [-1, 1]) {
        const w = new THREE.Mesh(wing, getMaterial('hunterHull'));
        w.position.set(sx * 1.9, 0, -0.9);
        w.rotation.z = sx * -0.25;
        g.add(w);
        const e = new THREE.Mesh(engine, getMaterial('hunterGlow'));
        e.position.set(sx * 0.45, 0, -2.4);
        g.add(e);
      }
      g.visible = false;
      this.hunters.push(g);
      this.group.add(g);
    }

    // 도굴꾼: 고철을 이어 붙인 비대칭 기체. 왼쪽은 긴 날개, 오른쪽은 짧은 날개와 큰 엔진
    const pod = this.geo(new THREE.BoxGeometry(1.3, 1.1, 3.4));
    const snout = this.geo(new THREE.CylinderGeometry(0.35, 0.7, 1.6, 6));
    snout.rotateX(Math.PI / 2);
    const longWing = this.geo(new THREE.BoxGeometry(3.4, 0.14, 1.3));
    const stub = this.geo(new THREE.BoxGeometry(1.2, 0.2, 1.8));
    const drum = this.geo(new THREE.CylinderGeometry(0.55, 0.62, 2.4, 10));
    drum.rotateX(Math.PI / 2);
    const burner = this.geo(new THREE.CylinderGeometry(0.45, 0.45, 0.2, 10));
    burner.rotateX(Math.PI / 2);
    const tail = this.geo(new THREE.BoxGeometry(0.14, 1.5, 0.9));
    const lamp = this.geo(new THREE.SphereGeometry(0.22, 8, 6));
    for (let i = 0; i < MAX_DRONES; i++) {
      const g = new THREE.Group();
      const add = (geo: THREE.BufferGeometry, mat: 'raiderHull' | 'raiderGlow' | 'droneHull', x: number, y: number, z: number, rz = 0) => {
        const m = new THREE.Mesh(geo, getMaterial(mat));
        m.position.set(x, y, z);
        m.rotation.z = rz;
        g.add(m);
      };
      add(pod, 'raiderHull', 0, 0, 0);
      add(snout, 'droneHull', 0.15, -0.1, 2.4);
      add(longWing, 'raiderHull', -2.2, 0.1, -0.3, 0.12);
      add(stub, 'droneHull', 1.1, 0, -0.2, -0.2);
      add(drum, 'raiderHull', 1.8, -0.1, -0.7);
      add(burner, 'raiderGlow', 1.8, -0.1, -2);
      add(burner, 'raiderGlow', -0.3, 0, -1.8);
      add(tail, 'droneHull', -0.5, 0.9, -1.3, 0.2);
      add(lamp, 'raiderGlow', -0.35, 0.35, 1.75);
      g.visible = false;
      this.raiders.push(g);
      this.group.add(g);
    }

    this.playerBolts = new THREE.InstancedMesh(this.geo(new THREE.BoxGeometry(0.22, 0.22, 3.2)), getMaterial('boltPlayer'), PLAYER_BOLTS);
    this.enemyBolts = new THREE.InstancedMesh(this.geo(new THREE.SphereGeometry(0.55, 10, 8)), getMaterial('boltEnemy'), ENEMY_BOLTS);
    this.debris = new THREE.InstancedMesh(this.geo(new THREE.TetrahedronGeometry(0.5, 0)), getMaterial('burstHot'), BURSTS * PIECES);
    for (const im of [this.playerBolts, this.enemyBolts, this.debris]) {
      im.count = 0;
      im.frustumCulled = false;
      this.group.add(im);
    }
    for (let i = 0; i < BURSTS * PIECES; i++) {
      this.pieces.push({ pos: new THREE.Vector3(), vel: new THREE.Vector3(), spin: new THREE.Vector3(), rot: new THREE.Euler(), life: 0, size: 1 });
    }
    const flashGeo = this.geo(new THREE.SphereGeometry(1, 16, 12));
    for (let i = 0; i < BURSTS; i++) {
      const f = new THREE.Mesh(flashGeo, new THREE.MeshBasicMaterial({ color: 0xffc070, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
      f.visible = false;
      f.userData.life = 0;
      this.flashes.push(f);
      this.group.add(f);
    }
  }

  /** 시뮬레이션 상태를 메시에 옮긴다(매 프레임). */
  sync(enc: Encounter, t: number, craft: Craft = 'drone') {
    const pools = { drone: this.drones, hunter: this.hunters, raider: this.raiders };
    for (const pool of Object.values(pools)) if (pool !== pools[craft]) for (const g of pool) g.visible = false;
    pools[craft].forEach((g, i) => {
      const d = enc.drones[i];
      g.visible = !!d?.alive;
      if (!d?.alive) return;
      g.position.copy(d.pos);
      g.position.y += Math.sin(t * 2.3 + i) * (craft === 'drone' ? 0.35 : 0.15);
      if (d.vel.lengthSq() > 1) g.rotation.y = Math.atan2(d.vel.x, d.vel.z);
      if (craft !== 'drone') g.rotation.z = Math.max(-0.6, Math.min(0.6, -d.vel.x * 0.004 * Math.cos(g.rotation.y) + d.vel.z * 0.004 * Math.sin(g.rotation.y)));
      else g.children[1].rotation.y = t * 2.5 * (i % 2 ? 1 : -1);
    });
    let pc = 0;
    let ec = 0;
    for (const b of enc.bolts) {
      if (!b.active) continue;
      dir.copy(b.vel).normalize();
      q.setFromUnitVectors(fwd, dir);
      m4.compose(b.pos, q, s3.set(1, 1, 1));
      if (b.enemy) this.enemyBolts.setMatrixAt(ec++, m4);
      else this.playerBolts.setMatrixAt(pc++, m4);
    }
    this.playerBolts.count = pc;
    this.enemyBolts.count = ec;
    this.playerBolts.instanceMatrix.needsUpdate = true;
    this.enemyBolts.instanceMatrix.needsUpdate = true;
  }

  /** 폭발(격추는 big, 명중은 작게). */
  burst(at: THREE.Vector3, big = false) {
    const n = big ? PIECES : 4;
    for (let i = 0; i < n; i++) {
      const p = this.pieces[this.nextPiece];
      this.nextPiece = (this.nextPiece + 1) % this.pieces.length;
      p.pos.copy(at);
      p.vel.set(Math.random() - 0.5, Math.random() - 0.3, Math.random() - 0.5).normalize().multiplyScalar((big ? 14 : 7) * (0.5 + Math.random()));
      p.spin.set(Math.random() * 8, Math.random() * 8, Math.random() * 8);
      p.life = BURST_LIFE * (big ? 1 : 0.5);
      p.size = big ? 0.6 + Math.random() * 0.9 : 0.35;
    }
    if (big) {
      const f = this.flashes.find((x) => !x.visible) ?? this.flashes[0];
      f.visible = true;
      f.position.copy(at);
      f.userData.life = 0.45;
    }
  }

  update(dt: number) {
    let n = 0;
    for (const p of this.pieces) {
      if (p.life <= 0) continue;
      p.life -= dt;
      p.vel.y -= 9 * dt;
      p.pos.addScaledVector(p.vel, dt);
      p.rot.x += p.spin.x * dt;
      p.rot.y += p.spin.y * dt;
      const k = Math.max(0, p.life / BURST_LIFE);
      m4.compose(p.pos, q.setFromEuler(p.rot), s3.setScalar(p.size * (0.3 + k)));
      this.debris.setMatrixAt(n++, m4);
    }
    this.debris.count = n;
    this.debris.instanceMatrix.needsUpdate = true;
    for (const f of this.flashes) {
      if (!f.visible) continue;
      f.userData.life -= dt;
      const k = Math.max(0, f.userData.life / 0.45);
      f.scale.setScalar(2 + (1 - k) * 6);
      (f.material as THREE.MeshBasicMaterial).opacity = k * 0.9;
      if (f.userData.life <= 0) f.visible = false;
    }
  }

  /** 적과 탄만 숨긴다. 마지막 폭발은 끝까지 보인다. */
  hideCraft() {
    for (const g of [...this.drones, ...this.hunters, ...this.raiders]) g.visible = false;
    this.playerBolts.count = this.enemyBolts.count = 0;
  }

  /** 모두 숨긴다(지오메트리는 그대로 두고 다시 쓴다). */
  clear() {
    this.hideCraft();
    this.debris.count = 0;
    for (const p of this.pieces) p.life = 0;
    for (const f of this.flashes) f.visible = false;
  }

  dispose() {
    for (const g of this.geos) g.dispose();
    for (const im of [this.playerBolts, this.enemyBolts, this.debris]) im.dispose();
    for (const f of this.flashes) (f.material as THREE.Material).dispose();
    this.group.removeFromParent();
  }

  private geo<T extends THREE.BufferGeometry>(g: T): T {
    this.geos.push(g);
    return g;
  }
}
