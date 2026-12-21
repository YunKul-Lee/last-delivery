import * as THREE from 'three';
import { SEA_LEVEL } from '../planets/oceanLayout';
import type { ExtrasContext, ExtrasHandle } from '../planets/types';
import { floatingCity } from './floatingCity';

const SEA_SIZE = 3000;
const SEA_SEGS = 160;
const RAIN_DROPS = 1800;
const BOLT_POINTS = 14;
/** 번개 번쩍임 세기 상한(반구광). 블룸이 하얗게 터지지 않게. */
const FLASH_MAX = 1.6;

/** 파도 높이(m). 셰이더와 같은 식 — 보트 흔들림에도 쓴다. */
export function waveHeight(x: number, z: number, t: number): number {
  return (
    0.22 * Math.sin(x * 0.045 + t * 0.9) +
    0.16 * Math.sin(z * 0.06 - t * 1.1) +
    0.08 * Math.sin((x + z) * 0.12 + t * 1.7)
  );
}

function seaMaterial(fog: { color: number; near: number; far: number }, horizon: number) {
  return new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uFlash: { value: 0 },
      uFogColor: { value: new THREE.Color(fog.color) },
      uFogNear: { value: fog.near },
      uFogFar: { value: fog.far },
      uSky: { value: new THREE.Color(horizon) },
    },
    vertexShader: /* glsl */ `
      uniform float uTime;
      varying vec3 vWorld; varying float vH;
      float wave(vec2 p, float t) {
        return 0.22 * sin(p.x * 0.045 + t * 0.9) + 0.16 * sin(p.y * 0.06 - t * 1.1) + 0.08 * sin((p.x + p.y) * 0.12 + t * 1.7);
      }
      void main() {
        vec4 w = modelMatrix * vec4(position, 1.0);
        float h = wave(w.xz, uTime);
        w.y += h;
        vH = h;
        vWorld = w.xyz;
        gl_Position = projectionMatrix * viewMatrix * w;
      }`,
    fragmentShader: /* glsl */ `
      uniform float uTime; uniform float uFlash;
      uniform vec3 uFogColor; uniform float uFogNear; uniform float uFogFar; uniform vec3 uSky;
      varying vec3 vWorld; varying float vH;
      void main() {
        vec2 p = vWorld.xz; float t = uTime;
        // 큰 물결(정점과 같은 식)의 기울기 + 잔물결
        float dx = 0.22 * 0.045 * cos(p.x * 0.045 + t * 0.9) + 0.08 * 0.12 * cos((p.x + p.y) * 0.12 + t * 1.7)
                 + 0.03 * cos(p.x * 0.9 + p.y * 0.4 + t * 3.1) + 0.02 * cos(p.x * 1.7 - t * 4.3);
        float dz = 0.16 * 0.06 * cos(p.y * 0.06 - t * 1.1) + 0.08 * 0.12 * cos((p.x + p.y) * 0.12 + t * 1.7)
                 + 0.03 * cos(p.y * 1.1 - p.x * 0.3 - t * 2.7) + 0.02 * cos(p.y * 1.9 + t * 3.9);
        vec3 n = normalize(vec3(-dx * 6.0, 1.0, -dz * 6.0));
        vec3 v = normalize(cameraPosition - vWorld);
        float fres = pow(clamp(1.0 - max(dot(n, v), 0.0), 0.0, 1.0), 4.0);
        vec3 deep = vec3(0.03, 0.07, 0.09);
        vec3 col = mix(deep, uSky * 0.9, 0.15 + 0.75 * fres);
        float crest = smoothstep(0.28, 0.42, vH);
        col = mix(col, vec3(0.55, 0.62, 0.66), crest * 0.35);
        col += uFlash * vec3(0.55, 0.62, 0.75) * (0.3 + fres);
        float d = length(cameraPosition - vWorld);
        float f = smoothstep(uFogNear, uFogFar, d);
        gl_FragColor = vec4(mix(col, uFogColor, f), 1.0);
      }`,
  });
}

function rainMaterial() {
  return new THREE.ShaderMaterial({
    uniforms: { uTime: { value: 0 }, uCam: { value: new THREE.Vector3() } },
    vertexShader: /* glsl */ `
      uniform float uTime; uniform vec3 uCam;
      attribute vec3 aSeed; attribute float aEnd;
      varying float vA;
      const vec3 BOX = vec3(70.0, 40.0, 70.0);
      void main() {
        vec3 base = uCam - BOX * 0.5;
        vec3 p = aSeed * BOX;
        vec3 w;
        w.x = base.x + mod(p.x - base.x, BOX.x);
        w.z = base.z + mod(p.z - base.z, BOX.z);
        w.y = base.y + mod(p.y - uTime * 26.0, BOX.y);
        w += normalize(vec3(0.12, -1.0, 0.05)) * aEnd * 1.6;
        vA = 1.0 - aEnd * 0.7;
        gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.0);
      }`,
    fragmentShader: /* glsl */ `
      varying float vA;
      void main() { gl_FragColor = vec4(0.72, 0.8, 0.88, 0.32 * vA); }`,
    transparent: true,
    depthWrite: false,
  });
}

/** 탈라사: 수평선까지 출렁이는 바다(카메라를 따라감), 비, 가끔 먼 번개, 수상 도시(floatingCity). */
export function oceanExtras(ctx: ExtrasContext): ExtrasHandle {
  const { group, def } = ctx;

  // ── 바다
  const seaGeo = new THREE.PlaneGeometry(SEA_SIZE, SEA_SIZE, SEA_SEGS, SEA_SEGS).rotateX(-Math.PI / 2);
  const seaMat = seaMaterial(def.fog, def.sky.horizon);
  const sea = new THREE.Mesh(seaGeo, seaMat);
  sea.position.y = SEA_LEVEL;
  sea.frustumCulled = false;
  group.add(sea);
  const step = SEA_SIZE / SEA_SEGS;

  // ── 비: 카메라를 둘러싼 상자 안에서 떨어지는 줄(정점 셰이더가 감싸 돌림)
  const seeds = new Float32Array(RAIN_DROPS * 2 * 3);
  const ends = new Float32Array(RAIN_DROPS * 2);
  for (let i = 0; i < RAIN_DROPS; i++) {
    const sx = Math.random(), sy = Math.random(), sz = Math.random();
    for (let k = 0; k < 2; k++) {
      seeds.set([sx, sy, sz], (i * 2 + k) * 3);
      ends[i * 2 + k] = k;
    }
  }
  const rainGeo = new THREE.BufferGeometry();
  rainGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(RAIN_DROPS * 2 * 3), 3));
  rainGeo.setAttribute('aSeed', new THREE.BufferAttribute(seeds, 3));
  rainGeo.setAttribute('aEnd', new THREE.BufferAttribute(ends, 1));
  const rainMat = rainMaterial();
  const rain = new THREE.LineSegments(rainGeo, rainMat);
  rain.frustumCulled = false;
  rain.renderOrder = 2;
  group.add(rain);

  // ── 번개: 먼 하늘의 지그재그 줄 + 짧은 반구광 번쩍임
  const boltGeo = new THREE.BufferGeometry();
  boltGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(BOLT_POINTS * 3), 3));
  const boltMat = new THREE.LineBasicMaterial({ color: 0xe8f0ff, transparent: true, opacity: 0, fog: false });
  const bolt = new THREE.Line(boltGeo, boltMat);
  bolt.frustumCulled = false;
  bolt.visible = false;
  group.add(bolt);
  const flashLight = new THREE.HemisphereLight(0xcfe0ff, 0x404850, 0);
  group.add(flashLight);
  let nextStrike = 6 + Math.random() * 10;
  let strikeAt = -Infinity;

  const strike = (cam: THREE.Vector3) => {
    const a = Math.random() * Math.PI * 2;
    const d = 550 + Math.random() * 350;
    let x = cam.x + Math.cos(a) * d;
    let z = cam.z + Math.sin(a) * d;
    const pos = boltGeo.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < BOLT_POINTS; i++) {
      const y = 320 * (1 - i / (BOLT_POINTS - 1));
      pos.setXYZ(i, x, Math.max(SEA_LEVEL, y), z);
      x += (Math.random() - 0.5) * 30;
      z += (Math.random() - 0.5) * 30;
    }
    pos.needsUpdate = true;
  };

  const city = floatingCity(ctx);

  return {
    update(t, camera) {
      seaMat.uniforms.uTime.value = t;
      rainMat.uniforms.uTime.value = t;
      if (camera) {
        const c = camera.position;
        sea.position.x = Math.round(c.x / step) * step;
        sea.position.z = Math.round(c.z / step) * step;
        rainMat.uniforms.uCam.value.copy(c);
        if (t >= nextStrike) {
          strike(c);
          strikeAt = t;
          nextStrike = t + 12 + Math.random() * 22;
        }
      }
      // 번쩍-약하게-번쩍-사그라듦
      const age = t - strikeAt;
      const f = age < 0 ? 0 : age < 0.08 ? 1 : age < 0.14 ? 0.3 : age < 0.22 ? 0.8 : 0.8 * Math.exp(-(age - 0.22) * 10);
      flashLight.intensity = FLASH_MAX * f;
      seaMat.uniforms.uFlash.value = 0.25 * f;
      boltMat.opacity = Math.min(1, f);
      bolt.visible = f > 0.02 && age < 0.6;
      city.update?.(t, camera);
    },
    dispose() {
      city.dispose?.();
    },
  };
}
