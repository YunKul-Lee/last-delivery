import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { cloneMaterial, getMaterial, mesh } from '../../assets/materials';
import { lampCenter } from '../../game/stealth';
import type { Island } from '../islands';
import { BASE, CELL, COVER_HEIGHT, COVERS, HIDEOUT, HIDEOUT_PILLARS, HIDEOUT_ROOF, ISLANDS, LAMPS, PATH, REAR, ROCKS, SHACK } from '../planets/beltLayout';
import type { ExtrasContext, ExtrasHandle } from '../planets/types';
import { noise3 } from './ruinKit';

const TILE = 7;
const DRIFTERS = 220;

type V3 = [number, number, number];

function rng(seed: number) {
  let s = seed;
  return () => (s = (s * 16807) % 2147483647) / 2147483647;
}

/** 각진 바위 면: 면마다 법선, 미터 단위 UV, 노이즈로 얼룩진 정점 색. */
function rockFinish(src: THREE.BufferGeometry): THREE.BufferGeometry {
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

/** 섬: 윗면은 충돌 원판(r, y)에 맞춰 평평하고, 아래는 울퉁불퉁하게 좁아진다. */
function islandGeometry(i: Island): THREE.BufferGeometry {
  const seg = Math.max(18, Math.round(i.r * 1.1));
  const depth = 7 + i.r * 0.85;
  // [반경 비율, 깊이 비율]
  const rows: [number, number][] = [[0.5, 0], [1, 0], [0.97, 0.12], [0.84, 0.36], [0.6, 0.62], [0.3, 0.86]];
  const pos: number[] = [0, 0, 0];
  const idx: number[] = [];
  rows.forEach(([k, d], j) => {
    for (let s = 0; s < seg; s++) {
      const a = (s / seg) * Math.PI * 2;
      const c = Math.cos(a), q = Math.sin(a);
      const wob = noise3(i.x + c * 2.3, j * 1.7, i.z + q * 2.3);
      // 윗면 테두리는 충돌 원판과 0.25m 안으로만 어긋난다
      // 옆면은 안쪽으로만 들어간다(밖으로 튀어나오면 밟을 수 있는 땅처럼 보인다)
      const r = j < 2 ? i.r * k + (j === 1 ? wob * 0.25 : 0) : i.r * k * (1 - Math.abs(wob) * 0.25);
      pos.push(c * r, -depth * d + (j < 2 ? 0 : wob * depth * 0.1), q * r);
    }
  });
  pos.push(0, -depth, 0);
  const last = pos.length / 3 - 1;
  const at = (j: number, s: number) => 1 + j * seg + (s % seg);
  for (let s = 0; s < seg; s++) {
    idx.push(0, at(0, s + 1), at(0, s));
    for (let j = 0; j < rows.length - 1; j++) idx.push(at(j, s), at(j, s + 1), at(j + 1, s), at(j, s + 1), at(j + 1, s + 1), at(j + 1, s));
    idx.push(at(rows.length - 1, s), at(rows.length - 1, s + 1), last);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  return rockFinish(g.translate(i.x, i.y, i.z));
}

/** 반경 1 안팎의 울퉁불퉁한 바위. 여러 크기로 늘여 쓴다. */
function boulder(seed: number, detail = 2, rough = 0.24): THREE.BufferGeometry {
  const g = new THREE.IcosahedronGeometry(1, detail);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    const k = 0.94 + noise3(x * 1.7 + seed, y * 1.7, z * 1.7) * rough;
    p.setXYZ(i, x * k, y * k, z * k);
  }
  return rockFinish(g);
}

/** 탐조등 전부를 한 번에 그리는 인스턴스 지오메트리. aCenter만 매 프레임 바뀐다. */
function lampGeometry(base: THREE.BufferGeometry, center: THREE.InstancedBufferAttribute) {
  const g = new THREE.InstancedBufferGeometry();
  g.index = base.index;
  g.setAttribute('position', base.attributes.position);
  g.instanceCount = LAMPS.length;
  const isles = LAMPS.map((l) => PATH.find((i) => i.id === l.island)!);
  const attr = (rows: number[][]) => new THREE.InstancedBufferAttribute(new Float32Array(rows.flat()), rows[0].length);
  g.setAttribute('aCenter', center);
  g.setAttribute('aR', attr(LAMPS.map((l) => [l.r])));
  g.setAttribute('aSource', attr(LAMPS.map((l) => [...l.source])));
  // 섬 중심 x·z, 반경, 윗면 높이
  g.setAttribute('aIsland', attr(isles.map((i) => [i.x, i.z, i.r, i.y])));
  return g;
}

const LAMP_ATTRS = /* glsl */ `
  attribute vec2 aCenter; attribute float aR; attribute vec3 aSource; attribute vec4 aIsland;`;

/** 바닥 빛 원. 그림자는 stealth.ts의 shaded와 같은 식(바닥 점 기준)으로 비운다. */
function poolMaterial() {
  return new THREE.ShaderMaterial({
    uniforms: { uCovers: { value: COVERS.map((c) => new THREE.Vector4(c.x, c.z, c.r, c.top)) } },
    vertexShader: /* glsl */ `
      ${LAMP_ATTRS}
      varying vec3 vW; varying vec2 vC; varying float vR; varying vec3 vSource; varying vec3 vIsland;
      void main() {
        vC = aCenter; vR = aR; vSource = aSource; vIsland = aIsland.xyz;
        vW = vec3(aCenter.x + position.x * aR, aIsland.w + 0.05, aCenter.y + position.z * aR);
        gl_Position = projectionMatrix * viewMatrix * vec4(vW, 1.0);
      }`,
    fragmentShader: /* glsl */ `
      uniform vec4 uCovers[${COVERS.length}];
      varying vec3 vW; varying vec2 vC; varying float vR; varying vec3 vSource; varying vec3 vIsland;
      float shaded(vec4 c) {
        vec2 d = vW.xz - vSource.xz;
        vec2 o = vSource.xz - c.xy;
        float a = max(dot(d, d), 1e-6);
        float b = dot(o, d);
        float disc = b * b - a * (dot(o, o) - c.z * c.z);
        if (disc <= 0.0) return 0.0;
        float q = sqrt(disc);
        float enter = max(0.0, (-b - q) / a);
        float leave = min(1.0, (-b + q) / a);
        if (enter >= leave) return 0.0;
        return mix(vSource.y, vW.y, leave) < c.w ? 1.0 : 0.0;
      }
      void main() {
        float r = distance(vW.xz, vC) / vR;
        if (r > 1.0 || distance(vW.xz, vIsland.xy) > vIsland.z) discard;
        for (int i = 0; i < ${COVERS.length}; i++) if (shaded(uCovers[i]) > 0.5) discard;
        float rim = smoothstep(0.86, 0.96, r);
        gl_FragColor = vec4(vec3(1.0, 0.9, 0.62) * (0.42 + 0.75 * rim), 1.0);
      }`,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
}

/** 광원에서 빛 원까지의 비스듬한 빛기둥. 꼭짓점은 셰이더가 놓는다. */
function beamMaterial() {
  return new THREE.ShaderMaterial({
    vertexShader: /* glsl */ `
      ${LAMP_ATTRS}
      varying float vK;
      void main() {
        // position.xz: 단위 원, position.y: 0 = 광원, 1 = 바닥
        vK = position.y;
        vec3 foot = vec3(aCenter.x + position.x * aR, aIsland.w, aCenter.y + position.z * aR);
        gl_Position = projectionMatrix * viewMatrix * vec4(mix(aSource, foot, vK), 1.0);
      }`,
    fragmentShader: /* glsl */ `
      varying float vK;
      void main() {
        float a = 0.2 * (1.0 - clamp(vK, 0.0, 1.0)) + 0.045;
        gl_FragColor = vec4(vec3(1.0, 0.9, 0.62) * a, 1.0);
      }`,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
  });
}

/** 은신처의 바위 지붕. 윗면만 울퉁불퉁하다. */
export function hideoutRoofGeometry(): THREE.BufferGeometry {
  // 충돌은 얇은 판(roofs)이라, 윗면이 우주선이 멈추는 높이(지붕 + 3m)를 넘지 않게 얇게 만든다
  const roofGeo = new THREE.BoxGeometry(HIDEOUT_ROOF.w + 6, 2, HIDEOUT_ROOF.d + 6, 14, 1, 14);
  const rp = roofGeo.attributes.position;
  for (let i = 0; i < rp.count; i++) {
    const x = rp.getX(i), y = rp.getY(i), z = rp.getZ(i);
    if (y > 0) rp.setY(i, y + THREE.MathUtils.clamp(noise3(x * 0.06, 0, z * 0.06), -1, 1) * 0.8);
  }
  roofGeo.translate(0, HIDEOUT_ROOF.height + 1.1, 0);
  return rockFinish(roofGeo);
}

/** 파편대 K-9: 섬, 비행 바위, 은신처, 해적 기지, 탐조등 빛, 지름길 다리, 경보등. */
export function beltExtras({ group }: ExtrasContext): ExtrasHandle {
  const rock = getMaterial('asteroidRock');
  const rand = rng(515);
  const solid = (geo: THREE.BufferGeometry, mat: THREE.Material) => {
    const m = new THREE.Mesh(geo, mat);
    m.castShadow = m.receiveShadow = true;
    group.add(m);
    return m;
  };
  const merged = (parts: THREE.BufferGeometry[]) => {
    const g = mergeGeometries(parts)!;
    parts.forEach((p) => p.dispose());
    return g;
  };

  // ── 바위 묶음: 비행 바위(충돌 원기둥 r·height), 가림 바위, 먼 배경
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), v = new THREE.Vector3(), s = new THREE.Vector3();
  const flight = new THREE.InstancedMesh(boulder(3), rock, ROCKS.length);
  ROCKS.forEach((k, i) => {
    const half = k.height - 15;
    q.setFromEuler(e.set(0, rand() * 6.28, 0));
    flight.setMatrixAt(i, m.compose(v.set(k.x, 15, k.z), q, s.set(k.r * 1.12, half, k.r * 1.12)));
  });
  const stones = COVERS.filter((c) => c !== SHACK);
  const shade = new THREE.InstancedMesh(boulder(11, 1, 0.12), rock, stones.length);
  stones.forEach((c, i) => {
    q.setFromEuler(e.set(0, rand() * 6.28, 0));
    shade.setMatrixAt(i, m.compose(v.set(c.x, c.top - COVER_HEIGHT + 0.9, c.z), q, s.set(c.r * 1.12, COVER_HEIGHT - 0.9, c.r * 1.12)));
  });
  const drift = new THREE.InstancedMesh(boulder(7, 1), rock, DRIFTERS);
  for (let i = 0; i < DRIFTERS; i++) {
    // 비행 구역(폭 약 360, 높이 0~70) 밖: 아래쪽이거나 좌우로 멀리
    const low = i % 2 === 0;
    const x = low ? (rand() - 0.5) * 1400 : (rand() < 0.5 ? -1 : 1) * (320 + rand() * 900);
    const y = low ? -70 - rand() * 260 : -120 + rand() * 330;
    const z = -500 + (rand() - 0.5) * 2200;
    const size = 3 + rand() ** 3 * (low ? 26 : 48);
    q.setFromEuler(e.set(rand() * 6.28, rand() * 6.28, rand() * 6.28));
    drift.setMatrixAt(i, m.compose(v.set(x, y, z), q, s.set(size, size * (0.5 + rand() * 0.5), size * (0.7 + rand() * 0.4))));
  }
  for (const im of [flight, shade, drift]) {
    im.castShadow = im.receiveShadow = im !== drift;
    im.computeBoundingSphere();
    group.add(im);
  }

  // ── 섬과 은신처의 바위 지붕·기둥(한 덩어리로 그린다), 천장 조명
  const pillars = HIDEOUT_PILLARS.map((k) => {
    const g = new THREE.CylinderGeometry(k.r * 1.15, k.r, k.height + 1, 9, 4);
    const pp = g.attributes.position;
    for (let i = 0; i < pp.count; i++) {
      const w = 1 + noise3(pp.getX(i) * 0.4 + k.x, pp.getY(i) * 0.2, pp.getZ(i) * 0.4 + k.z) * 0.14;
      pp.setX(i, pp.getX(i) * w);
      pp.setZ(i, pp.getZ(i) * w);
    }
    return rockFinish(g.translate(k.x, k.height / 2, k.z));
  });
  solid(merged([...[HIDEOUT, ...PATH].map(islandGeometry), hideoutRoofGeometry(), ...pillars]), rock);
  const box = (w: number, h: number, d: number, at: V3, ry = 0) => new THREE.BoxGeometry(w, h, d).rotateY(ry).translate(...at);
  const lampsHome = new THREE.Mesh(merged([-20, 0, 20].map((x) => box(1, 0.25, 44, [x, HIDEOUT_ROOF.height - 0.1, 0]))), getMaterial('lampGlow'));
  group.add(lampsHome);
  const glow = new THREE.PointLight(0xffdca0, 1800, 75, 2);
  glow.position.set(0, HIDEOUT_ROOF.height - 4, 0);
  group.add(glow);

  // ── 기지: 막사, 갇힌 곳의 철창, 울타리, 탐조등 기둥
  const by = BASE.y;
  const metal: THREE.BufferGeometry[] = [
    box(4, COVER_HEIGHT, 3.8, [SHACK.x, by + COVER_HEIGHT / 2, SHACK.z], 0.6),
    box(4.6, 0.25, 4.4, [SHACK.x, by + COVER_HEIGHT + 0.1, SHACK.z], 0.6),
  ];
  // 철창: 기지 중심을 보는 쪽은 열려 있다
  const open = Math.atan2(BASE.x - CELL.x, BASE.z - CELL.z);
  for (let i = 0; i < 12; i++) {
    const a = open + 0.75 + (i / 11) * (Math.PI * 2 - 1.5);
    metal.push(new THREE.CylinderGeometry(0.06, 0.06, 2.9, 6).translate(CELL.x + Math.sin(a) * 2.3, by + 1.45, CELL.z + Math.cos(a) * 2.3));
  }
  metal.push(new THREE.TorusGeometry(2.3, 0.09, 6, 28).rotateX(Math.PI / 2).translate(CELL.x, by + 2.9, CELL.z));
  for (const l of LAMPS) {
    const [x, y, z] = l.source;
    const base = PATH.find((i) => i.id === l.island)!.y;
    metal.push(new THREE.CylinderGeometry(0.14, 0.26, y - base, 8).translate(x, (y + base) / 2, z), box(0.9, 0.5, 0.9, [x, y + 0.35, z]));
  }
  // 뒤편 바위의 낡은 표지등
  metal.push(new THREE.CylinderGeometry(0.1, 0.16, 3.4, 6).translate(REAR.x - 20, 1.7, REAR.z - 8));
  solid(merged(metal.map((g) => g.toNonIndexed())), getMaterial('beltMetal'));

  const headMat = cloneMaterial('lampGlow');
  group.add(new THREE.Mesh(merged(LAMPS.map((l) => new THREE.SphereGeometry(0.42, 12, 8).translate(...l.source))), headMat));
  const alarmMat = cloneMaterial('alarmRed');
  const alarmAt: V3[] = [
    [SHACK.x, by + COVER_HEIGHT + 0.5, SHACK.z],
    [CELL.x, by + 3.1, CELL.z],
    ...LAMPS.map((l): V3 => [l.source[0], l.source[1] + 0.85, l.source[2]]),
    [REAR.x - 20, 3.5, REAR.z - 8],
  ];
  group.add(new THREE.Mesh(merged(alarmAt.map((p) => new THREE.SphereGeometry(0.18, 10, 8).translate(...p))), alarmMat));

  // ── 지름길 다리(문이 열렸을 때만)
  const deck = ISLANDS.filter((i) => i.gated);
  const step = Math.hypot(deck[1].x - deck[0].x, deck[1].z - deck[0].z);
  const bridge = new THREE.Group();
  bridge.add(
    mesh(merged(deck.map((d) => box(5.4, 0.3, step - 0.12, [d.x, d.y - 0.15, d.z]))), 'beltMetal'),
    mesh(merged(deck.flatMap((d) => [-2.75, 2.75].map((x) => box(0.12, 0.12, step * 0.6, [d.x + x, d.y + 0.05, d.z])))), alarmMat, { shadow: false }),
  );
  bridge.visible = false;
  group.add(bridge);

  // ── 탐조등 빛
  const center = new THREE.InstancedBufferAttribute(new Float32Array(LAMPS.length * 2), 2).setUsage(THREE.DynamicDrawUsage);
  const lights = new THREE.Group();
  for (const [geo, mat] of [
    [new THREE.CircleGeometry(1, 48).rotateX(-Math.PI / 2), poolMaterial()],
    // 단위 원뿔대 껍질: y 0(광원)과 1(바닥)에 같은 단위 원
    [new THREE.CylinderGeometry(1, 1, 1, 28, 1, true).translate(0, 0.5, 0), beamMaterial()],
  ] as const) {
    const light = new THREE.Mesh(lampGeometry(geo, center), mat);
    light.frustumCulled = false; // 셰이더가 꼭짓점을 옮겨 경계 구가 맞지 않는다
    lights.add(light);
  }
  group.add(lights);

  let alarm = false;
  return {
    stage(st) {
      alarm = st.alarm;
      bridge.visible = st.gateOpen;
      headMat.emissiveIntensity = st.lampsOn ? 4 : 0.1;
      lights.visible = st.lampsOn;
      LAMPS.forEach((l, i) => {
        const c = lampCenter(l, st.time);
        center.setXY(i, c.x, c.z);
      });
      center.needsUpdate = true;
    },
    update(t) {
      alarmMat.emissiveIntensity = alarm ? (Math.sin(t * 7) > 0 ? 7 : 0.6) : 0.8;
    },
  };
}
