import * as THREE from 'three';
import type { ExtrasContext, ExtrasHandle } from '../planets/types';

interface Curtain {
  /** 하늘 원호의 중심 각도(rad) */
  center: number;
  span: number;
  radius: number;
  base: number;
  height: number;
  /** 0 = 초록, 1 = 청록 */
  hue: number;
}

const CURTAINS: Curtain[] = [
  { center: 0.9, span: 1.6, radius: 650, base: 230, height: 160, hue: 0 },
  { center: 2.3, span: 1.2, radius: 820, base: 290, height: 120, hue: 1 },
  { center: -0.5, span: 1.0, radius: 720, base: 260, height: 110, hue: 0.5 },
];

/** 하늘에 출렁이는 오로라 커튼. 가산 혼합, 안개 영향 없음. */
export function aurora(ctx: ExtrasContext): ExtrasHandle {
  const meshes: THREE.Mesh[] = [];
  for (const c of CURTAINS) {
    const mesh = new THREE.Mesh(curtainGeometry(c), curtainMaterial(c.hue));
    mesh.frustumCulled = false;
    mesh.renderOrder = -8;
    ctx.group.add(mesh);
    meshes.push(mesh);
  }
  return {
    update(t) {
      for (const m of meshes) (m.material as THREE.ShaderMaterial).uniforms.uTime.value = t;
    },
    dispose() {
      for (const m of meshes) {
        m.geometry.dispose();
        (m.material as THREE.Material).dispose();
      }
    },
  };
}

function curtainGeometry(c: Curtain): THREE.BufferGeometry {
  const segs = 140;
  const pos: number[] = [];
  const uv: number[] = [];
  const idx: number[] = [];
  for (let i = 0; i <= segs; i++) {
    const u = i / segs;
    const a = c.center - c.span / 2 + c.span * u;
    const x = Math.cos(a) * c.radius;
    const z = Math.sin(a) * c.radius;
    pos.push(x, c.base, z, x, c.base + c.height, z);
    uv.push(u, 0, u, 1);
    if (i < segs) {
      const k = i * 2;
      idx.push(k, k + 1, k + 2, k + 1, k + 3, k + 2);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  return g;
}

function curtainMaterial(hue: number): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
    fog: false,
    uniforms: { uTime: { value: 0 }, uHue: { value: hue } },
    vertexShader: /* glsl */ `
      uniform float uTime;
      varying vec2 vUv;
      void main() {
        vUv = uv;
        vec3 p = position;
        vec2 radial = normalize(p.xz);
        float wave = sin(uv.x * 14.0 + uTime * 0.35) * 28.0 + sin(uv.x * 37.0 - uTime * 0.6) * 9.0;
        p.xz += radial * wave * (0.6 + 0.4 * uv.y);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
      }`,
    fragmentShader: /* glsl */ `
      uniform float uTime; uniform float uHue;
      varying vec2 vUv;
      void main() {
        // pow 밑은 clamp(음수면 NaN → 블룸이 화면을 검게 만든다), smoothstep은 edge0 < edge1로만
        float v = clamp(vUv.y, 0.0, 1.0);
        float u = clamp(vUv.x, 0.0, 1.0);
        float rays = 0.55 + 0.45 * sin(u * 220.0 + sin(u * 31.0 + uTime * 0.6) * 3.0);
        float fadeV = smoothstep(0.0, 0.15, v) * pow(1.0 - v, 1.4);
        float fadeU = smoothstep(0.0, 0.12, u) * (1.0 - smoothstep(0.88, 1.0, u));
        float pulse = 0.7 + 0.3 * sin(uTime * 0.5 + u * 6.0);
        vec3 low = mix(vec3(0.2, 1.0, 0.55), vec3(0.2, 0.8, 1.0), uHue);
        vec3 col = mix(low, vec3(0.6, 0.3, 1.0), smoothstep(0.45, 1.0, v));
        float a = clamp(rays * fadeV * fadeU * pulse, 0.0, 1.0);
        gl_FragColor = vec4(col * a * 1.6, a);
      }`,
  });
}
