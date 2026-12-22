import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { MaterialId } from '../assets/manifest';

export const WHEEL_R = 0.75;
export const WHEELS: [number, number][] = [[-1.75, 2.5], [1.75, 2.5], [-1.75, 0], [1.75, 0], [-1.75, -2.5], [1.75, -2.5]];

type V3 = [number, number, number];

/** 같은 머티리얼끼리 모아 메시 수를 줄인다. */
class Kit {
  private parts = new Map<MaterialId, THREE.BufferGeometry[]>();
  add(id: MaterialId, geo: THREE.BufferGeometry, pos: V3 = [0, 0, 0], rot: V3 = [0, 0, 0]) {
    const g = geo.index ? geo.toNonIndexed() : geo;
    g.applyMatrix4(new THREE.Matrix4().compose(new THREE.Vector3(...pos), new THREE.Quaternion().setFromEuler(new THREE.Euler(...rot)), new THREE.Vector3(1, 1, 1)));
    this.parts.set(id, [...(this.parts.get(id) ?? []), g]);
  }
  build() {
    const out: { id: MaterialId; geo: THREE.BufferGeometry }[] = [];
    for (const [id, list] of this.parts) out.push({ id, geo: mergeGeometries(list) });
    return out;
  }
}

const box = (w: number, h: number, d: number, r = 0.04) => new RoundedBoxGeometry(w, h, d, r > 0.03 ? 2 : 1, Math.min(r, Math.min(w, h, d) * 0.45));
const rod = (r: number, len: number, seg = 10) => new THREE.CylinderGeometry(r, r, len, seg);
const tube = (pts: V3[], r: number) => new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(...p)), false, 'catmullrom', 0.1), pts.length * 6, r, 8);

/** 단면(미터)을 밀어내 모서리를 깎은 덩어리. 텍스처 크기를 상자들과 맞춘다. */
function extrude(points: [number, number][], depth: number, bevel = 0.05) {
  const g = new THREE.ExtrudeGeometry(new THREE.Shape(points.map((p) => new THREE.Vector2(...p))), {
    depth: depth - bevel * 2, bevelEnabled: true, bevelThickness: bevel, bevelSize: bevel, bevelOffset: -bevel, bevelSegments: 2, curveSegments: 12,
  });
  g.translate(0, 0, bevel - depth / 2);
  const uv = g.attributes.uv as THREE.BufferAttribute;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 0.3, uv.getY(i) * 0.4);
  return g;
}
/** 옆모습(z, y)을 좌우로 밀어낸 덩어리 */
const side = (points: [number, number][], width: number, bevel?: number) => extrude(points, width, bevel).rotateY(-Math.PI / 2);

/** 바퀴 위 흙받기: 반원 띠 */
function fender() {
  const pts: [number, number][] = [];
  const N = 14, a0 = 0.16 * Math.PI, a1 = 0.84 * Math.PI;
  for (let i = 0; i <= N; i++) pts.push([Math.cos(a0 + ((a1 - a0) * i) / N) * 0.99, Math.sin(a0 + ((a1 - a0) * i) / N) * 0.99]);
  for (let i = N; i >= 0; i--) pts.push([Math.cos(a0 + ((a1 - a0) * i) / N) * 0.9, Math.sin(a0 + ((a1 - a0) * i) / N) * 0.9]);
  return side(pts, 0.78, 0.02);
}

/** 바퀴 하나: 굴대는 x축, 중심이 원점. */
export function convoyWheel() {
  const k = new Kit();
  const w = 0.3;
  const tire: [number, number][] = [[0.42, -w * 0.8], [0.5, -w], [0.62, -w], [0.69, -w * 0.72], [0.7, 0], [0.69, w * 0.72], [0.62, w], [0.5, w], [0.42, w * 0.8]];
  k.add('rubber', new THREE.LatheGeometry(tire.map((p) => new THREE.Vector2(...p)), 32).rotateZ(Math.PI / 2));
  // 모래용 트레드: 좌우로 엇갈린 돌기
  for (let i = 0; i < 18; i++)
    for (const s of [-1, 1]) {
      const a = ((i + (s > 0 ? 0.5 : 0)) / 18) * Math.PI * 2;
      k.add('rubber', new THREE.BoxGeometry(0.29, 0.1, 0.13).rotateY(s * 0.35), [s * 0.145, Math.cos(a) * 0.7, Math.sin(a) * 0.7], [a, 0, 0]);
    }
  for (const s of [-1, 1]) {
    const dish: [number, number][] = [[0, 0.17], [0.1, 0.17], [0.13, 0.1], [0.3, 0.13], [0.36, 0.25], [0.43, 0.27], [0.43, 0.2]];
    k.add('convoyTrim', new THREE.LatheGeometry(dish.map((p) => new THREE.Vector2(...p)).reverse(), 28).rotateZ(-Math.PI / 2 * s));
    k.add('droneHull', rod(0.09, 0.08, 6).rotateZ(Math.PI / 2), [s * 0.2, 0, 0]);
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      k.add('droneHull', rod(0.028, 0.05, 6).rotateZ(Math.PI / 2), [s * 0.14, Math.cos(a) * 0.22, Math.sin(a) * 0.22]);
    }
  }
  return k.build();
}

/** 차체 전체(바퀴 제외). 정면은 +Z, 바닥은 y=0. */
export function convoyBody() {
  const k = new Kit();

  // ── 뼈대: 세로보, 굴대, 배판
  for (const s of [-1, 1]) k.add('droneHull', box(0.22, 0.34, 7), [s * 0.62, 1.02, 0]);
  k.add('droneHull', box(2.2, 0.16, 6.4), [0, 1.22, 0]);
  for (const z of [2.5, 0, -2.5]) {
    k.add('suitJoint', rod(0.1, 3.1).rotateZ(Math.PI / 2), [0, WHEEL_R, z]);
    k.add('droneHull', new THREE.SphereGeometry(0.26, 14, 10), [0, WHEEL_R, z]);
    for (const s of [-1, 1]) {
      k.add('suitJoint', rod(0.07, 0.75), [s * 1.18, 1.12, z + 0.22], [0.35, 0, 0]); // 완충기
      k.add('convoyBody', fender(), [s * 1.75, WHEEL_R, z]);
    }
  }

  // ── 짐칸: 옆이 꺾인 장갑 상자
  k.add('convoyBody', extrude([[-1.22, 1.3], [1.22, 1.3], [1.52, 1.98], [1.24, 2.8], [-1.24, 2.8], [-1.52, 1.98]], 4.15), [0, 0, -1.45]);
  for (const s of [-1, 1]) {
    k.add('convoyTrim', box(0.07, 0.11, 4.1, 0.03), [s * 1.52, 1.98, -1.45]);
    // 장갑판 이음대와 짐
    for (const z of [-3.3, -2.35, -1.4, -0.45, 0.4]) k.add('droneHull', box(0.05, 0.84, 0.09, 0.02), [s * 1.4, 2.39, z], [0, 0, s * 0.33]);
    k.add('crateBody', box(0.3, 0.42, 0.78), [s * 1.42, 2.42, -1.87]);
    k.add('droneHull', box(0.32, 0.05, 0.8, 0.02), [s * 1.42, 2.5, -1.87]);
    k.add(s > 0 ? 'convoyTrim' : 'crateBody', box(0.2, 0.5, 0.34, 0.05), [s * 1.42, 2.4, -0.72]);
    k.add('convoyTrim', box(0.2, 0.5, 0.34, 0.05), [s * 1.42, 2.4, -1.1]);
    k.add('droneHull', box(0.23, 0.04, 0.78, 0.01), [s * 1.43, 2.42, -0.91]);
  }
  // 뒷문, 경첩, 후미등, 사다리
  for (const s of [-1, 1]) {
    k.add('convoyBody', box(1.02, 1.2, 0.08), [s * 0.54, 2.05, -3.55]);
    k.add('droneHull', rod(0.025, 1.1), [s * 0.12, 2.05, -3.62]);
    for (const y of [1.65, 2.45]) k.add('droneHull', box(0.2, 0.1, 0.06, 0.02), [s * 0.98, y, -3.6]);
    k.add('navRed', box(0.2, 0.09, 0.05, 0.02), [s * 1.02, 1.36, -3.56]);
  }
  k.add('convoyTrim', box(2.4, 0.2, 0.18), [0, 1.12, -3.55]);

  // ── 운전석: 앞유리가 누운 쐐기
  k.add('convoyBody', side([[0.72, 1.28], [3.42, 1.28], [3.62, 1.5], [3.55, 1.92], [2.75, 2.1], [2.1, 2.85], [0.72, 2.85]], 2.36, 0.06));
  const lean = Math.atan2(0.756, 0.655);
  k.add('droneHull', box(2.16, 0.05, 0.9, 0.02), [0, 2.482, 2.435], [lean, 0, 0]);
  for (const s of [-1, 1]) {
    k.add('canopy', box(0.98, 0.05, 0.74, 0.02), [s * 0.52, 2.5, 2.455], [lean, 0, 0]);
    // 문: 테두리, 창, 손잡이, 발판
    k.add('droneHull', side([[1.02, 1.42], [2.2, 1.42], [2.2, 2.16], [1.86, 2.72], [1.02, 2.72]], 0.04, 0.01), [s * 1.18, 0, 0]);
    k.add('convoyBody', side([[1.06, 1.46], [2.16, 1.46], [2.16, 2.12], [1.06, 2.12]], 0.05, 0.01), [s * 1.19, 0, 0]);
    k.add('canopy', side([[1.08, 2.18], [2.1, 2.18], [1.82, 2.66], [1.08, 2.66]], 0.05, 0.01), [s * 1.19, 0, 0]);
    k.add('convoyTrim', box(0.05, 0.05, 0.2, 0.02), [s * 1.23, 2.0, 1.22]);
    k.add('droneHull', box(0.3, 0.06, 0.7, 0.02), [s * 1.32, 1.2, 1.3]);
    // 옆거울
    k.add('suitJoint', tube([[s * 1.15, 2.2, 2.45], [s * 1.42, 2.3, 2.55], [s * 1.46, 2.45, 2.55]], 0.02));
    k.add('droneHull', box(0.07, 0.34, 0.2, 0.03), [s * 1.47, 2.5, 2.55]);
    // 전조등: 통, 테, 렌즈
    k.add('droneHull', rod(0.2, 0.16, 20).rotateX(Math.PI / 2), [s * 0.86, 1.66, 3.58]);
    k.add('convoyTrim', new THREE.TorusGeometry(0.19, 0.025, 8, 24), [s * 0.86, 1.66, 3.66]);
    k.add('windowGlow', rod(0.13, 0.03, 20).rotateX(Math.PI / 2), [s * 0.86, 1.66, 3.67]);
    // 견인 고리
    k.add('convoyTrim', new THREE.TorusGeometry(0.09, 0.03, 8, 16), [s * 0.62, 1.0, 3.62], [0, Math.PI / 2, 0]);
  }
  // 라디에이터, 앞 범퍼와 보호대
  k.add('intake', box(1.16, 0.46, 0.06, 0.02), [0, 1.64, 3.58]);
  for (let i = 0; i < 5; i++) k.add('droneHull', box(1.2, 0.035, 0.08, 0.015), [0, 1.46 + i * 0.09, 3.61], [0.4, 0, 0]);
  k.add('convoyTrim', box(2.5, 0.22, 0.24, 0.06), [0, 1.2, 3.55]);
  k.add('suitJoint', tube([[-0.62, 1.15, 3.68], [-0.6, 1.95, 3.74], [-0.5, 2.05, 3.74], [0.5, 2.05, 3.74], [0.6, 1.95, 3.74], [0.62, 1.15, 3.68]], 0.035));
  // 보닛 통풍구
  for (const s of [-1, 1]) for (let i = 0; i < 3; i++) k.add('intake', box(0.5, 0.03, 0.07, 0.01), [s * 0.5, 2.035 - i * 0.032, 3.05 + i * 0.14], [0.22, 0, 0]);

  // ── 지붕: 조명 막대, 배기관, 흡기관, 안테나와 깃발
  k.add('droneHull', box(1.7, 0.08, 0.14), [0, 2.95, 1.95]);
  for (const x of [-0.6, -0.2, 0.2, 0.6]) {
    k.add('droneHull', rod(0.1, 0.13, 16).rotateX(Math.PI / 2), [x, 3.05, 1.97]);
    k.add('canopy', rod(0.08, 0.02, 16).rotateX(Math.PI / 2), [x, 3.05, 2.04]);
  }
  k.add('hullDark', rod(0.09, 1.5, 14), [-1.0, 2.62, 0.68]);
  k.add('chrome', rod(0.07, 0.24, 14), [-1.0, 3.44, 0.64], [-0.45, 0, 0]);
  k.add('suitJoint', tube([[1.24, 1.9, 2.7], [1.27, 2.2, 2.62], [1.24, 2.95, 2.0], [1.24, 3.1, 1.95]], 0.055));
  k.add('droneHull', rod(0.1, 0.12, 14), [1.24, 3.12, 1.95]);
  k.add('suitJoint', new THREE.CylinderGeometry(0.012, 0.03, 2.1, 6), [-1.05, 3.85, 0.95]);
  k.add('convoyTrim', side([[0.95, 4.86], [0.3, 4.72], [0.95, 4.55]], 0.02, 0.005), [-1.05, 0, 0]);

  // ── 지붕 짐: 난간, 예비 바퀴, 말아 둔 천막
  for (const s of [-1, 1]) {
    k.add('suitJoint', tube([[s * 1.12, 2.78, 0.5], [s * 1.12, 3.02, 0.42], [s * 1.12, 3.02, -3.3], [s * 1.12, 2.78, -3.4]], 0.03));
    for (const z of [-2.5, -1.5, -0.5]) k.add('suitJoint', rod(0.025, 0.26, 8), [s * 1.12, 2.9, z]);
  }
  k.add('rubber', new THREE.TorusGeometry(0.42, 0.17, 12, 28).rotateX(Math.PI / 2), [0.25, 2.97, -2.85]);
  k.add('droneHull', rod(0.3, 0.12, 20), [0.25, 2.95, -2.85]);
  k.add('tentCanvas', rod(0.17, 1.6, 14).rotateX(Math.PI / 2), [-0.78, 2.97, -2.5]);
  for (const z of [-3.0, -2.0]) k.add('droneHull', new THREE.TorusGeometry(0.175, 0.018, 6, 18), [-0.78, 2.97, z]);

  // ── 열쇠 상자: 받침, 모서리 쇠, 빛나는 이음매, 고정 띠
  const kz = -1.05;
  k.add('droneHull', box(1.7, 0.12, 1.5), [0, 2.86, kz]);
  k.add('crateBody', box(1.36, 0.26, 1.2, 0.05), [0, 3.05, kz]);
  k.add('neonCyan', box(1.3, 0.05, 1.14, 0.01), [0, 3.2, kz]);
  k.add('crateBody', extrude([[-0.68, 0], [0.68, 0], [0.68, 0.14], [0.5, 0.3], [-0.5, 0.3], [-0.68, 0.14]], 1.2, 0.04), [0, 3.22, kz]);
  for (const s of [-1, 1]) {
    for (const t of [-1, 1]) k.add('convoyTrim', box(0.14, 0.5, 0.14, 0.03), [s * 0.66, 3.14, kz + t * 0.57]);
    k.add('droneHull', box(0.09, 0.03, 1.26, 0.01), [s * 0.3, 3.53, kz]);
    k.add('droneHull', box(0.09, 0.62, 0.03, 0.01), [s * 0.3, 3.22, kz + 0.62]);
    k.add('droneHull', box(0.09, 0.62, 0.03, 0.01), [s * 0.3, 3.22, kz - 0.62]);
  }

  const parts = k.build();
  const paint = parts.find((p) => p.id === 'convoyBody')!.geo;
  // 아래로 갈수록 모래가 앉은 색
  const p = paint.attributes.position as THREE.BufferAttribute;
  const col = new Float32Array(p.count * 3);
  for (let i = 0; i < p.count; i++) {
    const t = Math.min(1, Math.max(0, (2.2 - p.getY(i)) / 1.1)) * 0.8;
    col.set([1 + t * 1.7, 1 + t * 0.95, 1 + t * 0.35], i * 3);
  }
  paint.setAttribute('color', new THREE.BufferAttribute(col, 3));
  return parts;
}
