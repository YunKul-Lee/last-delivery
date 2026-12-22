import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { getMaterial } from '../../assets/materials';
import { ALTAR, AVENUE, FALLEN, GATE, ROTUNDA, ROTUNDA_CENTER, STATUES, TENTS } from '../planets/desertLayout';
import { block, column, rubble, statue, statueHead, weather } from './ruinKit';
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
  const stone = getMaterial('stoneCarved');
  const h = (x: number, z: number) => terrain.height(x, z);
  let seed = 7717;
  const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647;

  // ── 작은 태양(카메라를 따라간다)
  const sun2 = new THREE.Mesh(new THREE.SphereGeometry(30, 24, 16), new THREE.MeshBasicMaterial({ color: new THREE.Color(1.5, 0.72, 0.3), fog: false }));
  sun2.frustumCulled = false;
  group.add(sun2);

  /** 조각들을 세계 좌표로 옮겨 모은다. 구역마다 한 메시로 합쳐, 안 보이는 구역은 그리지 않는다. */
  const area = () => {
    const parts: THREE.BufferGeometry[] = [];
    return {
      add(g: THREE.BufferGeometry, pos: V3, rot: V3 = [0, 0, 0], s = 1) {
        parts.push(g.applyMatrix4(new THREE.Matrix4().compose(new THREE.Vector3(...pos), new THREE.Quaternion().setFromEuler(new THREE.Euler(...rot)), new THREE.Vector3(s, s, s))));
      },
      build() {
        const m = new THREE.Mesh(weather(mergeGeometries(parts), h), stone);
        for (const g of parts) g.dispose();
        m.castShadow = m.receiveShadow = true;
        group.add(m);
      },
    };
  };
  type Area = ReturnType<typeof area>;
  /** 흩어진 잔해(장식, 낮아서 충돌 없음) */
  const debris = (to: Area, c: { x: number; z: number }) => {
    for (let i = 0; i < 12; i++) {
      const a = rand() * Math.PI * 2;
      const d = 9 + rand() * 12;
      const x = c.x + Math.cos(a) * d, z = c.z + Math.sin(a) * d;
      const s = 0.25 + rand() * 0.5;
      to.add(rubble(i * 3.7), [x, h(x, z) + s * 0.15, z], [rand() * 0.5, rand() * 6, rand() * 0.5], s);
    }
  };

  // ── 석상 넷: 제단 양옆은 온전하고, 이정표 둘은 기울고 부서졌다
  STATUES.forEach((s, i) => {
    const a = area();
    const g = statue(s.height, s.r, { seed: i * 13 + 1, missing: ([[], [], ['armR'], ['armL', 'crest']] as const)[i].slice() });
    a.add(g, [s.x, h(s.x, s.z) - (i < 2 ? 1 : 1.8), s.z], [i < 2 ? 0 : 0.08, [0.25, -0.25, 1.2, -1.4][i], i < 2 ? 0 : 0.14]);
    a.build();
  });

  const pillar = (to: Area, p: { x: number; z: number; r: number; height: number }, i: number) => {
    const broken = p.height < 11;
    to.add(column(p.r, p.height, i * 7 + 3, broken), [p.x, h(p.x, p.z) - 1, p.z], broken ? [0.04, rand() * 3, 0.05] : [0, rand() * 0.2, 0]);
  };
  const temple = area();
  AVENUE.forEach((p, i) => pillar(temple, p, i));
  debris(temple, ALTAR);

  // ── 폐허 1: 쓰러진 석상. 몸통은 옆으로 눕고 얼굴은 모래에 반쯤 묻혀 있다
  const [body, skull] = FALLEN;
  const fallen = area();
  fallen.add(statue(34, 6, { torsoOnly: true, seed: 21, missing: ['armR'] }), [body.x, h(body.x, body.z) + 1.4, body.z - 13], [Math.PI / 2 - 0.06, Math.PI + 0.7, 0]);
  fallen.add(statueHead(9, 5), [skull.x + 2.6, h(skull.x, skull.z) + 1.6, skull.z + 1], [-0.55, -0.9, 0.95]);
  debris(fallen, body);
  fallen.build();

  // ── 폐허 2: 둥근 기둥 터와 바닥돌
  const rotunda = area();
  ROTUNDA.forEach((p, i) => pillar(rotunda, p, i + 20));
  for (let i = 0; i < 20; i++) {
    const a = (i / 20) * Math.PI * 2;
    const x = ROTUNDA_CENTER.x + Math.cos(a) * ROTUNDA_CENTER.r, z = ROTUNDA_CENTER.z + Math.sin(a) * ROTUNDA_CENTER.r;
    if (i % 5 !== 3) rotunda.add(block(3.6, 0.9, 4, i, 0.14), [x, h(x, z) - 0.55, z], [0, -a, (rand() - 0.5) * 0.06]);
  }
  debris(rotunda, ROTUNDA_CENTER);
  rotunda.build();

  // ── 폐허 3: 무너진 문(돌을 쌓은 기둥 둘, 비스듬히 걸린 상인방)
  const gate = area();
  GATE.forEach((g, k) => {
    const courses = Math.round(g.height / 2.4);
    const ch = g.height / courses;
    for (let i = 0; i < courses; i++) {
      const w = 4.7 - i * 0.07;
      gate.add(block(w, ch, w, k * 40 + i, 0.16), [g.x + (rand() - 0.5) * 0.14, h(g.x, g.z) - 1 + i * ch, g.z + (rand() - 0.5) * 0.14], [0, (rand() - 0.5) * 0.05, 0]);
    }
  });
  const gm = { x: (GATE[0].x + GATE[1].x) / 2, z: (GATE[0].z + GATE[1].z) / 2 };
  gate.add(block(4, 3, 25, 77, 0.14).translate(0, -1.5, 0), [gm.x, h(gm.x, gm.z) + 11.5, gm.z - 1], [0.42, 0, 0]);
  debris(gate, gm);
  gate.build();

  // ── 제단: 받침돌과 바닥에 겹친 두 그림자
  const ay = h(ALTAR.x, ALTAR.z);
  temple.add(block(1.5, 0.75, 1.5, 90, 0.06), [ALTAR.x, ay - 0.3, ALTAR.z]);
  temple.add(block(1.25, 0.16, 1.25, 91, 0.04), [ALTAR.x, ay + 0.44, ALTAR.z]);
  temple.add(block(1.5, 0.12, 1.5, 92, 0.04), [ALTAR.x, ay + 0.58, ALTAR.z]);
  temple.build();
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
