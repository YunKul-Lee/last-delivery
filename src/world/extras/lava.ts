import * as THREE from 'three';
import type { ExtrasContext, ExtrasHandle } from '../planets/types';

const RINGS = 6;
const SEGS = 36;
const EMBERS = 120;

/** 지형을 따라 휘는 원판(극좌표 격자). uv.x = 중심에서의 거리 비율. */
function discGeometry(cx: number, cz: number, r: number, ground: (x: number, z: number) => number, lift: number) {
  const pos: number[] = [];
  const uv: number[] = [];
  const idx: number[] = [];
  pos.push(cx, ground(cx, cz) + lift, cz);
  uv.push(0, 0);
  for (let i = 1; i <= RINGS; i++) {
    const rr = (r * i) / RINGS;
    for (let j = 0; j < SEGS; j++) {
      const a = (j / SEGS) * Math.PI * 2;
      const x = cx + Math.cos(a) * rr;
      const z = cz + Math.sin(a) * rr;
      pos.push(x, ground(x, z) + lift, z);
      uv.push(i / RINGS, j / SEGS);
    }
  }
  for (let j = 0; j < SEGS; j++) idx.push(0, 1 + ((j + 1) % SEGS), 1 + j);
  for (let i = 1; i < RINGS; i++) {
    const a0 = 1 + (i - 1) * SEGS;
    const b0 = 1 + i * SEGS;
    for (let j = 0; j < SEGS; j++) {
      const j1 = (j + 1) % SEGS;
      idx.push(a0 + j, a0 + j1, b0 + j, a0 + j1, b0 + j1, b0 + j);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  return g;
}

function lavaMaterial() {
  return new THREE.ShaderMaterial({
    uniforms: { uTime: { value: 0 } },
    vertexShader: /* glsl */ `
      varying vec2 vUv; varying vec3 vWorld;
      void main() {
        vUv = uv;
        vec4 w = modelMatrix * vec4(position, 1.0);
        vWorld = w.xyz;
        gl_Position = projectionMatrix * viewMatrix * w;
      }`,
    fragmentShader: /* glsl */ `
      uniform float uTime; varying vec2 vUv; varying vec3 vWorld;
      void main() {
        vec2 p = vWorld.xz * 0.18;
        float n = sin(p.x * 1.7 + uTime * 0.6) * sin(p.y * 1.3 - uTime * 0.45)
                + 0.5 * sin((p.x + p.y) * 3.1 + uTime * 1.1)
                + 0.25 * sin((p.x - p.y) * 6.3 - uTime * 0.8);
        float heat = clamp(0.55 + 0.35 * n, 0.0, 1.0);
        float crust = smoothstep(0.62, 1.0, vUv.x);
        vec3 hot = mix(vec3(0.85, 0.16, 0.02), vec3(1.0, 0.55, 0.12), pow(heat, 3.0));
        vec3 col = mix(hot * (0.55 + 0.75 * heat), vec3(0.06, 0.025, 0.015), crust * 0.9);
        gl_FragColor = vec4(col, 1.0);
      }`,
  });
}

/** 용암 줄기·웅덩이(def.hazards 원마다 원판) + 위로 오르는 불티. */
export function lava(ctx: ExtrasContext): ExtrasHandle {
  const hazards = ctx.def.hazards ?? [];
  const mat = lavaMaterial();
  const geos: THREE.BufferGeometry[] = [];
  hazards.forEach((h, i) => {
    const g = discGeometry(h.x, h.z, h.r, (x, z) => ctx.terrain.height(x, z), 0.12 + (i % 4) * 0.012);
    geos.push(g);
    const m = new THREE.Mesh(g, mat);
    m.renderOrder = 1;
    ctx.group.add(m);
  });

  // 불티: 용암 원 위에서 솟아 사라지고 다시 태어난다(배열 재사용, 프레임 할당 없음)
  const pos = new Float32Array(EMBERS * 3);
  const life = new Float32Array(EMBERS);
  const base = new Float32Array(EMBERS);
  const spawn = (i: number) => {
    const h = hazards[(Math.random() * hazards.length) | 0];
    const a = Math.random() * Math.PI * 2;
    const rr = Math.random() * h.r * 0.8;
    const x = h.x + Math.cos(a) * rr;
    const z = h.z + Math.sin(a) * rr;
    pos[i * 3] = x;
    pos[i * 3 + 1] = base[i] = ctx.terrain.height(x, z) + 0.3;
    pos[i * 3 + 2] = z;
    life[i] = Math.random() * 3;
  };
  const emberGeo = new THREE.BufferGeometry();
  geos.push(emberGeo);
  emberGeo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  const emberMat = new THREE.PointsMaterial({ color: 0xffa040, size: 0.45, transparent: true, opacity: 0.9, depthWrite: false, blending: THREE.AdditiveBlending });
  const embers = new THREE.Points(emberGeo, emberMat);
  embers.frustumCulled = false;
  if (hazards.length) {
    for (let i = 0; i < EMBERS; i++) spawn(i);
    ctx.group.add(embers);
  }
  let last = 0;

  return {
    update(t) {
      mat.uniforms.uTime.value = t;
      const dt = Math.min(0.05, Math.max(0, t - last));
      last = t;
      if (!hazards.length) return;
      for (let i = 0; i < EMBERS; i++) {
        life[i] -= dt;
        if (life[i] <= 0) {
          spawn(i);
          life[i] = 2 + Math.random() * 2;
          continue;
        }
        pos[i * 3 + 1] += dt * (1.5 + (i % 5) * 0.4);
        pos[i * 3] += Math.sin(t * 2 + i) * dt * 0.4;
        if (pos[i * 3 + 1] - base[i] > 14) life[i] = 0;
      }
      emberGeo.attributes.position.needsUpdate = true;
    },
    dispose() {
      for (const g of geos) g.dispose();
      mat.dispose();
      emberMat.dispose();
    },
  };
}
