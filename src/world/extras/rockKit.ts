import * as THREE from 'three';
import { noise3 } from './ruinKit';

/** 바위 모양 모음(파편대·에코). 모두 정점 색이 있어 vertexColors 머티리얼(asteroidRock)로 그린다. */
const TILE = 7;

/** 각진 바위 면: 면마다 법선, 미터 단위 UV, 노이즈로 얼룩진 정점 색. */
export function rockFinish(src: THREE.BufferGeometry): THREE.BufferGeometry {
  const geo = src.index ? src.toNonIndexed() : src;
  if (geo !== src) src.dispose();
  geo.computeVertexNormals();
  const p = geo.attributes.position, n = geo.attributes.normal;
  const uv = new Float32Array(p.count * 2), color = new Float32Array(p.count * 3);
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    const up = Math.abs(n.getY(i)) > 0.6;
    uv[i * 2] = (up || Math.abs(n.getZ(i)) > Math.abs(n.getX(i)) ? x : z) / TILE;
    uv[i * 2 + 1] = (up ? z : y) / TILE;
    const k = 0.78 + noise3(x * 0.16, y * 0.16, z * 0.16) * 0.2 + (n.getY(i) > 0.6 ? 0.14 : 0);
    color.set([k, k * 0.97, k * 0.94], i * 3);
  }
  geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  geo.setAttribute('color', new THREE.BufferAttribute(color, 3));
  return geo;
}

/** 반경 1 안팎의 울퉁불퉁한 바위. 여러 크기로 늘여 쓴다. */
export function boulder(seed: number, detail = 2, rough = 0.24): THREE.BufferGeometry {
  const g = new THREE.IcosahedronGeometry(1, detail);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    const k = 0.94 + noise3(x * 1.7 + seed, y * 1.7, z * 1.7) * rough;
    p.setXYZ(i, x * k, y * k, z * k);
  }
  return rockFinish(g);
}

/** 착륙장을 덮는 바위 지붕. 윗면만 울퉁불퉁하다. */
export function rockRoof(roof: { w: number; d: number; height: number }): THREE.BufferGeometry {
  // 충돌은 얇은 판(roofs)이라, 윗면이 우주선이 멈추는 높이(지붕 + 3m)를 넘지 않게 얇게 만든다
  const geo = new THREE.BoxGeometry(roof.w + 6, 2, roof.d + 6, 14, 1, 14);
  const p = geo.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    if (y > 0) p.setY(i, y + THREE.MathUtils.clamp(noise3(x * 0.06, 0, z * 0.06), -1, 1) * 0.8);
  }
  geo.translate(0, roof.height + 1.1, 0);
  return rockFinish(geo);
}

/** 지붕을 받치는 바위 기둥 */
export function rockPillar(k: { x: number; z: number; r: number; height: number }): THREE.BufferGeometry {
  const g = new THREE.CylinderGeometry(k.r * 1.15, k.r, k.height + 1, 9, 4);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const w = 1 + noise3(p.getX(i) * 0.4 + k.x, p.getY(i) * 0.2, p.getZ(i) * 0.4 + k.z) * 0.14;
    p.setX(i, p.getX(i) * w);
    p.setZ(i, p.getZ(i) * w);
  }
  return rockFinish(g.translate(k.x, k.height / 2, k.z));
}
