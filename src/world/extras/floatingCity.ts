import * as THREE from 'three';
import { getMaterial } from '../../assets/materials';
import { CITY_DECKS, CRANE, SEA_LEVEL, SHACKS, WRECK, WRECK_BOW } from '../planets/oceanLayout';
import type { ExtrasContext, ExtrasHandle } from '../planets/types';
import { waveHeight } from './ocean';

const DECK_THICK = 0.6;
const PILE_GAP = 9;
const PILE_DEPTH = 14;
const POST_GAP = 3;
const RAIL_H = 1.1;
const LAMP_H = 6;

type Rect = { x: number; z: number; w: number; d: number };

/** 다른 갑판 안쪽(이음매)이면 난간을 세우지 않는다. */
function insideOther(x: number, z: number, self: Rect) {
  return CITY_DECKS.some((r) => r !== self && Math.abs(x - r.x) < r.w / 2 - 0.3 && Math.abs(z - r.z) < r.d / 2 - 0.3);
}

/**
 * 수상 도시 마레: 갑판·기둥·난간, 크레인, 판잣집(불 켜진 창), 계류된 작은 배, 침몰선 표지(뱃머리·돛대·부표·기름띠).
 * 걷기·착륙 범위와 충돌은 def(decks·hazards)가 맡고 여기서는 보이는 것만 짓는다.
 */
export function floatingCity({ group }: ExtrasContext): ExtrasHandle {
  const m = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const v = new THREE.Vector3();
  const sc = new THREE.Vector3();
  const up = new THREE.Vector3(0, 1, 0);

  // ── 갑판 판: 넓은 갑판은 나무, 다리는 금속
  for (const r of CITY_DECKS) {
    const bridge = Math.min(r.w, r.d) <= 8;
    const deck = new THREE.Mesh(new THREE.BoxGeometry(r.w, DECK_THICK, r.d), getMaterial(bridge ? 'deckMetal' : 'deckWood'));
    deck.position.set(r.x, -DECK_THICK / 2, r.z);
    deck.receiveShadow = deck.castShadow = true;
    group.add(deck);
  }

  // ── 기둥: 갑판마다 격자
  const piles: [number, number][] = [];
  for (const r of CITY_DECKS) {
    const nx = Math.max(1, Math.round((r.w - 3) / PILE_GAP));
    const nz = Math.max(1, Math.round((r.d - 3) / PILE_GAP));
    for (let i = 0; i <= nx; i++) {
      for (let j = 0; j <= nz; j++) piles.push([r.x - (r.w - 3) / 2 + ((r.w - 3) * i) / nx, r.z - (r.d - 3) / 2 + ((r.d - 3) * j) / nz]);
    }
  }
  const pileGeo = new THREE.CylinderGeometry(0.45, 0.6, PILE_DEPTH, 8);
  pileGeo.translate(0, -PILE_DEPTH / 2 - DECK_THICK, 0);
  const pileMesh = new THREE.InstancedMesh(pileGeo, getMaterial('piling'), piles.length);
  piles.forEach(([x, z], i) => pileMesh.setMatrixAt(i, m.makeTranslation(x, 0, z)));
  group.add(pileMesh);

  // ── 난간: 갑판 둘레 기둥 + 위 가로대(이음매는 비움)
  const posts: [number, number][] = [];
  const rails: { x: number; z: number; len: number; alongX: boolean }[] = [];
  for (const r of CITY_DECKS) {
    const hw = r.w / 2 - 0.3, hd = r.d / 2 - 0.3;
    const edges: { a: [number, number]; b: [number, number] }[] = [
      { a: [r.x - hw, r.z - hd], b: [r.x + hw, r.z - hd] },
      { a: [r.x - hw, r.z + hd], b: [r.x + hw, r.z + hd] },
      { a: [r.x - hw, r.z - hd], b: [r.x - hw, r.z + hd] },
      { a: [r.x + hw, r.z - hd], b: [r.x + hw, r.z + hd] },
    ];
    for (const { a, b } of edges) {
      const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
      const n = Math.max(1, Math.round(len / POST_GAP));
      const keep: boolean[] = [];
      const pts: [number, number][] = [];
      for (let i = 0; i <= n; i++) {
        const p: [number, number] = [a[0] + ((b[0] - a[0]) * i) / n, a[1] + ((b[1] - a[1]) * i) / n];
        pts.push(p);
        keep.push(!insideOther(p[0], p[1], r));
      }
      pts.forEach((p, i) => keep[i] && posts.push(p));
      for (let i = 0; i < n; i++) {
        if (!keep[i] || !keep[i + 1]) continue;
        const alongX = a[1] === b[1];
        rails.push({ x: (pts[i][0] + pts[i + 1][0]) / 2, z: (pts[i][1] + pts[i + 1][1]) / 2, len: len / n, alongX });
      }
    }
  }
  const postGeo = new THREE.BoxGeometry(0.12, RAIL_H, 0.12);
  postGeo.translate(0, RAIL_H / 2, 0);
  const postMesh = new THREE.InstancedMesh(postGeo, getMaterial('deckMetal'), posts.length);
  posts.forEach(([x, z], i) => postMesh.setMatrixAt(i, m.makeTranslation(x, 0, z)));
  const railMesh = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 0.08, 0.08), getMaterial('deckMetal'), rails.length);
  rails.forEach((r, i) => {
    q.setFromAxisAngle(up, r.alongX ? 0 : Math.PI / 2);
    railMesh.setMatrixAt(i, m.compose(v.set(r.x, RAIL_H, r.z), q, sc.set(r.len, 1, 1)));
  });
  group.add(postMesh, railMesh);

  // ── 크레인(북쪽 부두)
  const crane = new THREE.Group();
  crane.position.set(CRANE.x, 0, CRANE.z);
  const mast = new THREE.Mesh(new THREE.BoxGeometry(2, 24, 2), getMaterial('crateTrim'));
  mast.position.y = 12;
  const arm = new THREE.Mesh(new THREE.BoxGeometry(1.2, 1.2, 28), getMaterial('crateTrim'));
  arm.position.set(0, 23.4, 9);
  const cable = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 14, 4), getMaterial('piling'));
  cable.position.set(0, 16, 21);
  const hook = new THREE.Mesh(new THREE.BoxGeometry(1.4, 1.2, 1.4), getMaterial('piling'));
  hook.position.set(0, 8.4, 21);
  for (const o of [mast, arm, cable, hook]) {
    o.castShadow = true;
    crane.add(o);
  }
  crane.rotation.y = 0.7;
  group.add(crane);

  // ── 판잣집: 벽 + 평지붕 + 불 켜진 창
  for (const s of SHACKS) {
    const shack = new THREE.Group();
    shack.position.set(s.x, 0, s.z);
    const body = new THREE.Mesh(new THREE.BoxGeometry(s.w, s.h, s.d), getMaterial('shackWall'));
    body.position.y = s.h / 2;
    body.castShadow = body.receiveShadow = true;
    const roof = new THREE.Mesh(new THREE.BoxGeometry(s.w + 0.8, 0.25, s.d + 0.8), getMaterial('deckMetal'));
    roof.position.y = s.h + 0.12;
    roof.rotation.z = 0.06;
    shack.add(body, roof);
    for (const side of [1, -1]) {
      const win = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.9, 1.3), getMaterial('windowGlow'));
      win.position.set((side * s.w) / 2 + side * 0.03, s.h * 0.55, 0);
      shack.add(win);
    }
    group.add(shack);
  }
  // 따뜻한 갑판 등 몇 개(기둥 + 전구, 그림자 없음). 가까이 서도 블룸이 터지지 않게 세기를 낮게.
  for (const [x, z] of [[-64, -10], [96, 16], [-18, -70]] as const) {
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.1, LAMP_H, 6), getMaterial('piling'));
    pole.position.set(x, LAMP_H / 2, z);
    const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.25, 8, 6), getMaterial('windowGlow'));
    bulb.position.set(x, LAMP_H, z);
    const lamp = new THREE.PointLight(0xffb070, 140, 30, 2);
    lamp.position.set(x, LAMP_H - 0.4, z);
    group.add(pole, bulb, lamp);
  }

  // ── 계류된 작은 배(물결 따라 흔들림)
  const boats: { mesh: THREE.Object3D; x: number; z: number; phase: number }[] = [];
  const moorings: [number, number, number][] = [
    [104, -6, 0], [104, 10, 0.1], [-102, 0, Math.PI], [-24, -108, Math.PI / 2], [26, -106, Math.PI / 2 + 0.2],
  ];
  for (const [x, z, rot] of moorings) {
    const boat = new THREE.Group();
    const hull = new THREE.Mesh(new THREE.BoxGeometry(2.4, 1, 6.5), getMaterial('shackWall'));
    const cabin = new THREE.Mesh(new THREE.BoxGeometry(1.8, 1.2, 2), getMaterial('deckWood'));
    cabin.position.set(0, 1, -0.8);
    boat.add(hull, cabin);
    boat.position.set(x, SEA_LEVEL + 0.3, z);
    boat.rotation.y = rot + Math.PI / 2;
    group.add(boat);
    boats.push({ mesh: boat, x, z, phase: x * 0.3 + z * 0.1 });
  }

  // ── 침몰선 표지: 물 위로 솟은 뱃머리, 기운 돛대, 부표 넷, 기름띠
  const wreck = new THREE.Group();
  const bow = new THREE.Mesh(new THREE.BoxGeometry(9, 8, 20), getMaterial('wreckHull'));
  bow.position.set(WRECK_BOW.x, SEA_LEVEL + 1.5, WRECK_BOW.z);
  bow.rotation.set(-0.55, 0.4, 0.15);
  const wmast = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.4, 18, 8), getMaterial('wreckHull'));
  wmast.position.set(WRECK.x - 20, SEA_LEVEL + 5, WRECK.z + 12);
  wmast.rotation.set(0.35, 0, 0.3);
  const slick = new THREE.Mesh(
    new THREE.CircleGeometry(22, 40).rotateX(-Math.PI / 2),
    new THREE.MeshBasicMaterial({ color: 0x08090b, transparent: true, opacity: 0.45, depthWrite: false }),
  );
  slick.position.set(WRECK.x + 4, SEA_LEVEL + 0.5, WRECK.z - 3);
  wreck.add(bow, wmast, slick);
  const buoys: { mesh: THREE.Mesh; phase: number }[] = [];
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2 + 0.4;
    const b = new THREE.Mesh(new THREE.SphereGeometry(0.6, 10, 8), getMaterial('buoy'));
    b.position.set(WRECK.x + Math.cos(a) * 17, SEA_LEVEL + 0.4, WRECK.z + Math.sin(a) * 17);
    wreck.add(b);
    buoys.push({ mesh: b, phase: i * 1.7 });
  }
  group.add(wreck);

  return {
    update(t) {
      for (const b of boats) {
        b.mesh.position.y = SEA_LEVEL + 0.3 + waveHeight(b.x, b.z, t);
        b.mesh.rotation.z = Math.sin(t * 1.3 + b.phase) * 0.06;
      }
      for (const b of buoys) b.mesh.position.y = SEA_LEVEL + 0.4 + waveHeight(b.mesh.position.x, b.mesh.position.z, t) + Math.sin(t * 2 + b.phase) * 0.1;
    },
  };
}
