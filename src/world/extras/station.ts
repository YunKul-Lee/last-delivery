import * as THREE from 'three';
import { cloneMaterial, getMaterial } from '../../assets/materials';
import { CHASE_CEILING } from '../planets/station';
import type { ExtrasContext, ExtrasHandle } from '../planets/types';

const NEON_STRIPS = 90;

function rng(seed: number) {
  let s = seed;
  return () => (s = (s * 16807) % 2147483647) / 2147483647;
}

/**
 * 할로 정거장: 선체 원판·가장자리 테두리, 탑·안테나 숲(꼭대기 등과 천장 높이 네온 띠), 격납고(벽·지붕·간판), 선체 네온 띠.
 * 바닥·충돌은 def(hazards·roofs·edge)가 맡고 여기서는 보이는 것만 짓는다.
 */
export function station({ group, def }: ExtrasContext): ExtrasHandle {
  const edge = def.edge ?? 1100;
  const bay = def.roofs![0];
  const ceiling = CHASE_CEILING; // 함수 안에서만 읽어 planets/station과의 순환 import가 안전

  // ── 선체 원판 + 가장자리(아래로 떨어지는 테두리, 끝 등)
  const hull = new THREE.Mesh(new THREE.CircleGeometry(edge, 160), getMaterial('hullPlate'));
  hull.rotation.x = -Math.PI / 2;
  hull.position.y = -0.02;
  hull.receiveShadow = true;
  group.add(hull);
  const rimGeo = new THREE.CylinderGeometry(edge, edge * 0.985, 40, 160, 1, true);
  rimGeo.translate(0, -20, 0);
  group.add(new THREE.Mesh(rimGeo, getMaterial('hullTrim')));
  const lip = new THREE.Mesh(new THREE.TorusGeometry(edge, 0.6, 6, 240), getMaterial('neonCyan'));
  lip.rotation.x = Math.PI / 2;
  lip.position.y = 0.3;
  group.add(lip);

  // ── 탑·안테나: 굵은 것은 각진 탑, 가는 것은 원통 안테나
  const towers = (def.hazards ?? []).filter((h) => h.height != null && h.height !== bay.height);
  const thick = towers.filter((h) => h.r >= 5);
  const thin = towers.filter((h) => h.r < 5);
  const boxGeo = new THREE.BoxGeometry(1, 1, 1);
  boxGeo.translate(0, 0.5, 0);
  const cylGeo = new THREE.CylinderGeometry(0.45, 1, 1, 10);
  cylGeo.translate(0, 0.5, 0);
  const m = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const v = new THREE.Vector3();
  const sc = new THREE.Vector3();
  const rand = rng(77);
  const towerMesh = new THREE.InstancedMesh(boxGeo, getMaterial('hullTrim'), thick.length);
  thick.forEach((h, i) => {
    // 상자 반너비 0.7r → 모서리가 충돌 원(r) 안
    q.setFromAxisAngle(v.set(0, 1, 0), rand() * Math.PI);
    towerMesh.setMatrixAt(i, m.compose(v.set(h.x, 0, h.z), q, sc.set(h.r * 1.4, h.height!, h.r * 1.4)));
  });
  const antennaMesh = new THREE.InstancedMesh(cylGeo, getMaterial('hullTrim'), thin.length);
  thin.forEach((h, i) => {
    antennaMesh.setMatrixAt(i, m.compose(v.set(h.x, 0, h.z), q.identity(), sc.set(h.r * 0.9, h.height!, h.r * 0.9)));
  });
  for (const im of [towerMesh, antennaMesh]) {
    im.castShadow = im.receiveShadow = true;
    group.add(im);
  }
  // 꼭대기 경고등(분홍)과 천장 높이 띠(청록) — 띠가 "여기까지만 올라갈 수 있다"를 보여 준다
  const tipMesh = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 10, 8), getMaterial('neonPink'), towers.length);
  const bandMesh = new THREE.InstancedMesh(new THREE.CylinderGeometry(1, 1, 1, 16, 1, true), getMaterial('neonCyan'), towers.length);
  towers.forEach((h, i) => {
    tipMesh.setMatrixAt(i, m.compose(v.set(h.x, h.height! + 0.8, h.z), q.identity(), sc.setScalar(Math.max(1, h.r * 0.25))));
    const br = (h.r >= 5 ? h.r * 1.02 : h.r * 0.9 * (1 - 0.55 * (ceiling / h.height!))) + 0.25;
    bandMesh.setMatrixAt(i, m.compose(v.set(h.x, ceiling, h.z), q.identity(), sc.set(br, 0.8, br)));
  });
  group.add(tipMesh, bandMesh);

  // ── 선체 네온 띠(방사형으로 흩어진 가는 줄)
  const stripMesh = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 0.15, 1), getMaterial('neonCyan'), NEON_STRIPS);
  for (let i = 0; i < NEON_STRIPS; i++) {
    const a = rand() * Math.PI * 2;
    const d = 80 + rand() * (edge - 120);
    const len = 20 + rand() * 60;
    q.setFromAxisAngle(v.set(0, 1, 0), -a + Math.PI / 2);
    stripMesh.setMatrixAt(i, m.compose(v.set(Math.cos(a) * d, 0.08, Math.sin(a) * d), q, sc.set(0.5, 1, len)));
  }
  group.add(stripMesh);

  // ── 격납고: 뒤·옆 벽, 입구 양쪽 앞 벽, 지붕, 천장 조명 줄, 간판
  const hw = bay.w / 2, hd = bay.d / 2, H = bay.height;
  const hangar = new THREE.Group();
  hangar.position.set(bay.x, 0, bay.z);
  const wall = (w: number, d: number, x: number, z: number) => {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, H, d), getMaterial('hullTrim'));
    mesh.position.set(x, H / 2, z);
    mesh.castShadow = mesh.receiveShadow = true;
    hangar.add(mesh);
  };
  wall(bay.w + 2, 2, 0, -hd);
  wall(2, bay.d, -hw, 0);
  wall(2, bay.d, hw, 0);
  const side = hw - 27; // 입구 반너비 27(충돌 원 r 3이 x 30에서 시작)
  wall(side + 1, 2, -(27 + side / 2), hd);
  wall(side + 1, 2, 27 + side / 2, hd);
  const roof = new THREE.Mesh(new THREE.BoxGeometry(bay.w + 4, 1.2, bay.d + 4), getMaterial('hullTrim'));
  roof.position.y = H + 0.6;
  roof.castShadow = roof.receiveShadow = true;
  hangar.add(roof);
  // 입구 테두리(청록)와 천장 조명 줄
  const frameMat = getMaterial('neonCyan');
  for (const sx of [-1, 1]) {
    const post = new THREE.Mesh(new THREE.BoxGeometry(0.5, H, 0.5), frameMat);
    post.position.set(sx * 27, H / 2, hd + 1.1);
    hangar.add(post);
  }
  const lintel = new THREE.Mesh(new THREE.BoxGeometry(54.5, 0.5, 0.5), frameMat);
  lintel.position.set(0, H - 0.3, hd + 1.1);
  hangar.add(lintel);
  for (const x of [-24, -8, 8, 24]) {
    const strip = new THREE.Mesh(new THREE.BoxGeometry(1.2, 0.2, bay.d - 8), frameMat);
    strip.position.set(x, H - 0.2, 0);
    hangar.add(strip);
  }
  const ceilingLight = new THREE.PointLight(0x9fe8ff, 2500, 80, 2);
  ceilingLight.position.set(0, H - 4, 0);
  hangar.add(ceilingLight);
  // 뒤 벽 간판(분홍, 깜빡임)과 입구 위 바깥 간판
  const signMat = cloneMaterial('neonPink');
  const sign = new THREE.Mesh(new THREE.BoxGeometry(22, 4, 0.4), signMat);
  sign.position.set(0, 16, -hd + 1.3);
  hangar.add(sign);
  const bayNo = new THREE.Mesh(new THREE.BoxGeometry(10, 3.2, 0.4), signMat);
  bayNo.position.set(0, H + 3.5, hd + 1);
  hangar.add(bayNo);
  group.add(hangar);

  return {
    update(t) {
      // 가끔 끊기는 네온
      const s = Math.sin(t * 7.3) + Math.sin(t * 2.1);
      signMat.emissiveIntensity = s > 1.7 ? 0.4 : 3;
    },
  };
}
