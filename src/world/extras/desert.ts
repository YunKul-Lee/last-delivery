import * as THREE from 'three';
import { getMaterial } from '../../assets/materials';
import { ALTAR, AVENUE, FALLEN, GATE, ROTUNDA, ROTUNDA_CENTER, STATUES, TENTS } from '../planets/desertLayout';
import type { ExtrasContext, ExtrasHandle } from '../planets/types';

/** 작은 태양: 큰 태양(하늘 셰이더) 곁에 나란히. */
const SUN2_DIR = new THREE.Vector3(0.72, 0.36, -0.36).normalize();
const DUST = 260;

type V3 = [number, number, number];

/** 같은 지오메트리의 돌덩이를 모아 InstancedMesh 하나로 만든다. */
class Blocks {
  private list: THREE.Matrix4[] = [];
  constructor(private geo: THREE.BufferGeometry) {}
  add(pos: V3, scale: V3, rot: V3 = [0, 0, 0], base?: THREE.Matrix4) {
    const m = new THREE.Matrix4().compose(new THREE.Vector3(...pos), new THREE.Quaternion().setFromEuler(new THREE.Euler(...rot)), new THREE.Vector3(...scale));
    this.list.push(base ? m.premultiply(base) : m);
  }
  build(material: THREE.Material) {
    const im = new THREE.InstancedMesh(this.geo, material, this.list.length);
    this.list.forEach((m, i) => im.setMatrixAt(i, m));
    im.castShadow = im.receiveShadow = true;
    im.computeBoundingSphere();
    return im;
  }
}

function dustMaterial() {
  return new THREE.ShaderMaterial({
    uniforms: { uTime: { value: 0 }, uCam: { value: new THREE.Vector3() } },
    vertexShader: /* glsl */ `
      uniform float uTime; uniform vec3 uCam;
      varying float vA;
      const vec3 BOX = vec3(90.0, 24.0, 90.0);
      void main() {
        vec3 base = uCam - BOX * 0.5;
        vec3 p = position * BOX + vec3(uTime * 5.0, sin(uTime * 0.6 + position.x * 40.0) * 0.8, uTime * 2.0);
        vec3 w = base + mod(p - base, BOX);
        float d = distance(w, uCam);
        vA = smoothstep(2.0, 8.0, d) * (1.0 - smoothstep(25.0, 45.0, d));
        vec4 mv = viewMatrix * vec4(w, 1.0);
        gl_PointSize = clamp(60.0 / max(1.0, -mv.z), 1.0, 5.0);
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: /* glsl */ `
      varying float vA;
      void main() {
        float r = length(gl_PointCoord - 0.5);
        gl_FragColor = vec4(0.93, 0.8, 0.56, (1.0 - smoothstep(0.2, 0.5, r)) * 0.4 * vA);
      }`,
    transparent: true,
    depthWrite: false,
  });
}

/** 두인: 작은 태양, 반쯤 묻힌 석상과 기둥, 폐허 셋, 겹친 그림자의 제단, 발굴 캠프, 모래 먼지. */
export function desertExtras(ctx: ExtrasContext): ExtrasHandle {
  const { group, terrain } = ctx;
  const stone = getMaterial('stoneRuin');
  const h = (x: number, z: number) => terrain.height(x, z);
  let seed = 7717;
  const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647;

  // ── 작은 태양(카메라를 따라간다)
  const sun2 = new THREE.Mesh(new THREE.SphereGeometry(30, 24, 16), new THREE.MeshBasicMaterial({ color: new THREE.Color(1.5, 0.72, 0.3), fog: false }));
  sun2.frustumCulled = false;
  group.add(sun2);

  const box = new Blocks(new THREE.BoxGeometry(1, 1, 1));
  const column = new Blocks(new THREE.CylinderGeometry(0.88, 1, 1, 14));
  const head = new Blocks(new THREE.IcosahedronGeometry(1, 2));

  /** 앉은 거인 상반신. 밑동이 모래에 묻혀 있다. base의 +z가 정면. 크기는 높이 1·반경 r 기준. */
  const statue = (base: THREE.Matrix4, H: number, r: number) => {
    box.add([0, H * 0.2, 0], [r * 1.5, H * 0.56, r * 1.1], [0, 0, 0], base);
    box.add([0, H * 0.52, 0], [r * 1.75, H * 0.16, r * 1.05], [0, 0, 0], base);
    for (const s of [-1, 1]) {
      box.add([s * r * 0.8, H * 0.34, r * 0.12], [r * 0.36, H * 0.42, r * 0.5], [0, 0, s * 0.06], base);
      box.add([s * r * 0.45, H * 0.1, r * 0.75], [r * 0.4, H * 0.12, r * 0.9], [0, 0, 0], base);
    }
    column.add([0, H * 0.63, 0], [r * 0.3, H * 0.1, r * 0.3], [0, 0, 0], base);
    head.add([0, H * 0.78, r * 0.06], [r * 0.52, H * 0.14, r * 0.55], [0, 0, 0], base);
    box.add([0, H * 0.77, -r * 0.22], [r * 1.15, H * 0.25, r * 0.5], [0, 0, 0], base);
    box.add([0, H * 0.93, 0], [r * 0.8, H * 0.08, r * 0.8], [0, 0, 0], base);
  };
  const place = (x: number, y: number, z: number, rot: V3) =>
    new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(...rot)), new THREE.Vector3(1, 1, 1));
  STATUES.forEach((s, i) => statue(place(s.x, h(s.x, s.z) - 1, s.z, [i < 2 ? 0 : 0.08, [0.25, -0.25, 1.2, -1.4][i], i < 2 ? 0 : 0.14]), s.height, s.r));

  const pillar = (p: { x: number; z: number; r: number; height: number }) => {
    const y = h(p.x, p.z);
    const broken = p.height < 11;
    column.add([p.x, y + p.height / 2 - 1, p.z], [p.r, p.height, p.r], broken ? [0.04, rand() * 3, 0.05] : [0, rand() * 3, 0]);
    if (!broken) box.add([p.x, y + p.height - 0.6, p.z], [p.r * 2.6, 0.9, p.r * 2.6], [0, rand() * 0.2, 0]);
  };
  for (const p of [...AVENUE, ...ROTUNDA]) pillar(p);

  // ── 폐허 1: 쓰러진 석상
  const [body, skull] = FALLEN;
  box.add([body.x, h(body.x, body.z) + 1.6, body.z], [9, 8, 15], [0.1, -0.2, 0.25]);
  box.add([body.x + 3, h(body.x, body.z) + 1, body.z + 9], [11, 4, 4], [0.1, -0.2, 0.1]);
  head.add([skull.x, h(skull.x, skull.z) + 2.4, skull.z], [4.2, 5, 4.4], [0.9, 0.3, 0.5]);
  box.add([skull.x + 1, h(skull.x, skull.z) + 1.8, skull.z + 2.4], [7, 3, 3], [0.5, 0.2, 0.4]);

  // ── 폐허 2: 둥근 바닥돌
  for (let i = 0; i < 20; i++) {
    const a = (i / 20) * Math.PI * 2;
    const x = ROTUNDA_CENTER.x + Math.cos(a) * ROTUNDA_CENTER.r, z = ROTUNDA_CENTER.z + Math.sin(a) * ROTUNDA_CENTER.r;
    if (i % 5 !== 3) box.add([x, h(x, z) - 0.1, z], [3.6, 0.9, 4], [0, -a, 0]);
  }

  // ── 폐허 3: 무너진 문(기둥 둘, 비스듬히 걸린 상인방)
  for (const g of GATE) box.add([g.x, h(g.x, g.z) + g.height / 2 - 1, g.z], [4.4, g.height, 4.4], [0, 0.05, 0]);
  const gm = { x: (GATE[0].x + GATE[1].x) / 2, z: (GATE[0].z + GATE[1].z) / 2 };
  box.add([gm.x, h(gm.x, gm.z) + 11.5, gm.z - 1], [4, 3, 25], [0.42, 0, 0]);

  // ── 흩어진 잔해(장식, 낮아서 충돌 없음)
  for (const c of [ALTAR, FALLEN[0], ROTUNDA_CENTER, gm]) {
    for (let i = 0; i < 9; i++) {
      const a = rand() * Math.PI * 2;
      const d = 9 + rand() * 12;
      const x = c.x + Math.cos(a) * d, z = c.z + Math.sin(a) * d;
      const s = 0.3 + rand() * 0.6;
      box.add([x, h(x, z) + s * 0.2, z], [s * 1.5, s, s * 1.2], [rand(), rand() * 3, rand()]);
    }
  }

  // ── 제단: 받침돌과 바닥에 겹친 두 그림자
  box.add([ALTAR.x, h(ALTAR.x, ALTAR.z) + 0.2, ALTAR.z], [1.5, 1, 1.5]);
  const shadowMat = new THREE.MeshBasicMaterial({ color: 0x2a1c0c, transparent: true, opacity: 0.38, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 });
  for (const from of STATUES.slice(0, 2)) {
    const dx = ALTAR.x - from.x, dz = ALTAR.z - from.z;
    const len = Math.hypot(dx, dz) + 7;
    const geo = new THREE.PlaneGeometry(6, len, 4, 40).rotateX(-Math.PI / 2).translate(0, 0, len / 2);
    const p = geo.attributes.position as THREE.BufferAttribute;
    // 석상 윤곽: 몸통 → 어깨 → 목 → 둥근 머리
    for (let i = 0; i < p.count; i++) {
      const k = p.getZ(i) / len;
      const w = k < 0.72 ? 0.8 + k * 0.28 : k < 0.77 ? 0.28 : 0.52 * Math.sqrt(Math.max(0, 1 - ((k - 0.88) / 0.12) ** 2));
      p.setX(i, p.getX(i) * w);
    }
    geo.rotateY(Math.atan2(dx, dz));
    for (let i = 0; i < p.count; i++) p.setY(i, h(p.getX(i) + from.x, p.getZ(i) + from.z) + 0.07);
    const m = new THREE.Mesh(geo, shadowMat);
    m.position.set(from.x, 0, from.z);
    group.add(m);
  }

  group.add(box.build(stone), column.build(stone), head.build(stone));

  // ── 발굴 캠프: 천막과 상자
  const tents = new Blocks(new THREE.ConeGeometry(1, 1, 4).rotateY(Math.PI / 4));
  const boxes = new Blocks(new THREE.BoxGeometry(1, 1, 1));
  for (const t of TENTS) {
    tents.add([t.x, h(t.x, t.z) + t.height / 2, t.z], [5.4, t.height, 4.4], [0, rand() * 1.5, 0]);
    boxes.add([t.x + 5, h(t.x + 5, t.z + 2) + 0.4, t.z + 2], [1.2, 0.8, 0.9], [0, rand(), 0]);
  }
  group.add(tents.build(getMaterial('tentCanvas')), boxes.build(getMaterial('crateBody')));

  // ── 모래 먼지: 카메라를 둘러싼 상자 안에서 흐른다
  const pos = new Float32Array(DUST * 3).map(() => Math.random());
  const dustGeo = new THREE.BufferGeometry();
  dustGeo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  const dustMat = dustMaterial();
  const dust = new THREE.Points(dustGeo, dustMat);
  dust.frustumCulled = false;
  dust.renderOrder = 2;
  group.add(dust);

  return {
    update(t, camera) {
      dustMat.uniforms.uTime.value = t;
      if (!camera) return;
      dustMat.uniforms.uCam.value.copy(camera.position);
      sun2.position.copy(camera.position).addScaledVector(SUN2_DIR, 1200);
    },
  };
}
