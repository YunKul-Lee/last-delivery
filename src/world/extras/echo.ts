import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { cloneMaterial, getMaterial } from '../../assets/materials';
import type { MaterialId } from '../../assets/manifest';
import { DECOY_ZONE, FLEET_ZONE, HOUSES, MAST, PILLARS, ROCKS, ROOF, STORE } from '../planets/echoLayout';
import type { ExtrasContext, ExtrasHandle } from '../planets/types';
import { boulder, rockPillar, rockRoof } from './rockKit';

type V3 = [number, number, number];

/** 함선 자리 [x, y, z, 방향]. 마을에서 보면 북쪽은 지붕에 가려 남쪽과 옆에 둔다. 하나는 함대 착륙지 위. */
const FLEET: [number, number, number, number][] = [
  [-130, 88, 430, 1.1],
  [170, 108, 520, 1.9],
  [470, 115, -390, 0.7],
];

/** 에코: 바위 지붕과 기둥, 비행 바위, 집과 창 불빛, 마을 길 등불, 방송 안테나, 착륙지 표시, 하늘의 함대. */
export function echoExtras({ group, terrain }: ExtrasContext): ExtrasHandle {
  const merged = (parts: THREE.BufferGeometry[]) => {
    const g = mergeGeometries(parts)!;
    parts.forEach((p) => p.dispose());
    return g;
  };
  const box = (w: number, h: number, d: number, at: V3, ry = 0) => new THREE.BoxGeometry(w, h, d).translate(...at).rotateY(ry);
  const add = (geo: THREE.BufferGeometry, mat: MaterialId, shadow = true) => {
    const o = new THREE.Mesh(geo, getMaterial(mat));
    o.castShadow = o.receiveShadow = shadow;
    group.add(o);
  };
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), v = new THREE.Vector3(), s = new THREE.Vector3();
  const up = new THREE.Vector3(0, 1, 0);

  // ── 바위 지붕·기둥, 천장 조명, 비행 바위(충돌 원기둥 r·height)
  add(merged([rockRoof(ROOF), ...PILLARS.map(rockPillar)]), 'asteroidRock');
  add(merged([-20, 0, 20].map((x) => box(0.8, 0.25, 36, [x, ROOF.height - 0.1, 0]))), 'windowGlow', false);
  const rocks = new THREE.InstancedMesh(boulder(5), getMaterial('asteroidRock'), ROCKS.length);
  ROCKS.forEach((k, i) => {
    q.setFromAxisAngle(up, i * 2.4);
    rocks.setMatrixAt(i, m.compose(v.set(k.x, terrain.height(k.x, k.z) + 15, k.z), q, s.set(k.r * 1.12, k.height - 15, k.r * 1.12)));
  });
  rocks.castShadow = rocks.receiveShadow = true;
  rocks.computeBoundingSphere();
  group.add(rocks);

  // ── 집: 벽, 낮은 지붕, 문과 창 불빛(+z가 마당 쪽). 모서리가 충돌 원(3.6) 안에 든다
  const house: [THREE.BufferGeometry, MaterialId, boolean][] = [
    [box(4.8, 3, 4.6, [0, 1.3, 0]), 'houseWall', true],
    [new THREE.CylinderGeometry(2.3, 3.6, 1.3, 4).rotateY(Math.PI / 4).translate(0, 3.4, 0), 'houseRoof', true],
    [merged([box(0.9, 1.9, 0.08, [0, 0.95, 2.32]), box(0.9, 0.7, 0.08, [-1.55, 1.6, 2.32]), box(0.9, 0.7, 0.08, [1.55, 1.6, 2.32]), box(0.08, 0.7, 1.2, [2.42, 1.6, 0]), box(0.08, 0.7, 1.2, [-2.42, 1.6, 0])]), 'windowGlow', false],
  ];
  for (const [geo, mat, shadow] of house) {
    const im = new THREE.InstancedMesh(geo, getMaterial(mat), HOUSES.length);
    HOUSES.forEach((h, i) => im.setMatrixAt(i, m.compose(v.set(h.x, terrain.height(h.x, h.z), h.z), q.setFromAxisAngle(up, h.rot), s.setScalar(1))));
    im.castShadow = im.receiveShadow = shadow;
    im.computeBoundingSphere();
    group.add(im);
  }

  // ── 착륙장에서 창고까지 길 등불, 마을 불빛
  const lamps: V3[] = [];
  for (let i = 0; i < 5; i++) for (const side of [-3, 3]) lamps.push([side + (STORE.x * i) / 5, 0, 21 + i * 8]);
  for (const p of lamps) p[1] = terrain.height(p[0], p[2]);
  add(merged(lamps.map(([x, y, z]) => new THREE.CylinderGeometry(0.05, 0.07, 0.9, 6).translate(x, y + 0.45, z))), 'structMetal');
  add(merged(lamps.map(([x, y, z]) => new THREE.SphereGeometry(0.13, 10, 8).translate(x, y + 0.98, z))), 'windowGlow', false);
  for (const [x, y, z, power, range] of [[0, 9, 62, 420, 60], [0, ROOF.height - 5, 0, 900, 70]] as const) {
    const light = new THREE.PointLight(0xffc488, power, range, 2);
    light.position.set(x, y, z);
    group.add(light);
  }

  // ── 방송 안테나, 신호기 능선과 함대 착륙지의 둘레 표시
  const my = terrain.height(MAST.x, MAST.z);
  add(merged([
    new THREE.CylinderGeometry(0.25, 1.1, MAST.height, 6).translate(MAST.x, my + MAST.height / 2, MAST.z),
    ...[12, 20, 28].map((y) => new THREE.TorusGeometry(1.5 - y * 0.03, 0.1, 6, 20).rotateX(Math.PI / 2).translate(MAST.x, my + y, MAST.z)),
  ]), 'structMetal');
  const tip = cloneMaterial('beaconRed');
  group.add(new THREE.Mesh(new THREE.SphereGeometry(0.45, 12, 8).translate(MAST.x, my + MAST.height + 0.3, MAST.z), tip));
  const markers = [DECOY_ZONE, FLEET_ZONE].flatMap((l) =>
    Array.from({ length: 12 }, (_, i) => {
      const a = (i / 12) * Math.PI * 2;
      const x = l.x + Math.cos(a) * l.r, z = l.z + Math.sin(a) * l.r;
      return new THREE.BoxGeometry(0.5, 0.35, 0.5).translate(x, terrain.height(x, z) + 0.15, z);
    }),
  );
  add(merged(markers), 'padWarn', false);

  // ── 함대: 멀리서도 보이게 안개를 받지 않는다. 부딪히지 않는 배경
  const fleet = new THREE.Group();
  const hullMat = cloneMaterial('fleetHull'), glowMat = cloneMaterial('fleetGlow');
  hullMat.fog = glowMat.fog = false;
  const hull = merged([
    box(26, 14, 120, [0, 0, 0]), box(18, 9, 44, [0, 0, 80]), box(52, 5, 46, [0, -2, -30]), box(14, 12, 26, [0, 12, -34]), box(30, 18, 14, [0, 0, -64]),
  ]);
  const strips = merged([
    box(0.6, 1, 96, [13.2, 1, 4]), box(0.6, 1, 96, [-13.2, 1, 4]), box(10, 0.6, 70, [0, -7.2, 0]), box(11, 1.4, 0.6, [0, 15, -20.8]),
    ...[-9, 0, 9].map((x) => box(6, 8, 0.8, [x, 0, -71.2])),
  ]);
  for (const [geo, mat] of [[hull, hullMat], [strips, glowMat]] as const) {
    const im = new THREE.InstancedMesh(geo, mat, FLEET.length);
    FLEET.forEach(([x, y, z, yaw], i) => im.setMatrixAt(i, m.compose(v.set(x, y, z), q.setFromAxisAngle(up, yaw), s.setScalar(1))));
    im.computeBoundingSphere();
    fleet.add(im);
  }
  fleet.visible = false;
  group.add(fleet);

  return {
    stage(st) {
      fleet.visible = !!st.fleet;
    },
    update(t) {
      tip.emissiveIntensity = Math.sin(t * 2.4) > 0.3 ? 5 : 0.3;
      fleet.position.y = Math.sin(t * 0.25) * 2;
    },
  };
}
