import * as THREE from 'three';
import { cloneMaterial, getMaterial } from '../../assets/materials';
import type { ExtrasContext, ExtrasHandle } from '../planets/types';

/** 큰 꽃 자리. planets/jungle.ts가 다시 내보낸다(흔적 3이 그 옆). */
export const VERDANT_FLOWER = { x: 64, z: 140 };

const BUSHES = 240;
const FERNS = 320;
const SPORES = 200;
/** 포자가 카메라 둘레로 되풀이되는 정육면체 한 변(m) */
const SPORE_BOX = 60;

/** 시드 고정 난수(행성을 다시 열어도 같은 숲). */
function rng(seed: number) {
  let s = seed;
  return () => (s = (s * 16807) % 2147483647) / 2147483647;
}

/** 아래가 넓게 퍼지고 살짝 휜 줄기(높이 1, 반지름 1 기준). */
function trunkGeometry() {
  const g = new THREE.CylinderGeometry(0.55, 1, 1, 12, 8, true);
  g.translate(0, 0.5, 0);
  const p = g.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < p.count; i++) {
    const y = p.getY(i);
    // 뿌리 쪽으로 살짝 퍼짐: 아래 5%(2m 안팎)에서만, 땅에서 최대 1.15배 — 충돌 원(r + 걷는 사람 0.4m)과 어긋나지 않게
    const flare = 1 + Math.max(0, 0.05 - y) * 3;
    const bend = Math.sin(y * Math.PI) * 0.35;
    p.setXYZ(i, p.getX(i) * flare + bend, y, p.getZ(i) * flare);
  }
  g.computeVertexNormals();
  return g;
}

/** 납작하고 울퉁불퉁한 잎 지붕(반지름 1). */
function canopyGeometry() {
  const g = new THREE.SphereGeometry(1, 14, 7);
  const p = g.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    const a = Math.atan2(z, x);
    const lobe = 1 + 0.18 * Math.sin(a * 5) + 0.08 * Math.sin(a * 11);
    // 가장자리가 아래로 처진다
    const droop = -0.25 * (x * x + z * z);
    p.setXYZ(i, x * lobe, y * 0.22 + droop, z * lobe);
  }
  g.computeVertexNormals();
  return g;
}

/** 고사리: 바깥으로 휜 잎 다섯 장(양면이 보이게 면을 두 번). */
function fernGeometry() {
  const pos: number[] = [];
  for (let k = 0; k < 5; k++) {
    const a = (k / 5) * Math.PI * 2;
    const c = Math.cos(a), s = Math.sin(a);
    const w = 0.12;
    const base1 = [-s * w, 0, c * w], base2 = [s * w, 0, -c * w];
    const mid = [c * 0.6, 0.7, s * 0.6];
    const tip = [c * 1.2, 0.45, s * 1.2];
    for (const [a1, b1, c1] of [[base1, base2, mid], [base2, tip, mid], [base1, mid, tip]]) {
      pos.push(...a1, ...b1, ...c1, ...a1, ...c1, ...b1);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.computeVertexNormals();
  return g;
}

/** 안개 너머로 번지는 꽃빛(가산, 안개 영향 없음). */
function glowTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const x = c.getContext('2d')!;
  const gr = x.createRadialGradient(32, 32, 0, 32, 32, 32);
  gr.addColorStop(0, 'rgba(255,190,235,1)');
  gr.addColorStop(0.35, 'rgba(255,120,210,0.45)');
  gr.addColorStop(1, 'rgba(255,120,210,0)');
  x.fillStyle = gr;
  x.fillRect(0, 0, 64, 64);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

/** 거대 식물(줄기·잎 지붕, def.hazards 중 height 있는 원마다), 덤불·고사리, 빛나는 큰 꽃, 떠다니는 포자. */
export function jungle(ctx: ExtrasContext): ExtrasHandle {
  const { group, terrain } = ctx;
  const trunks = (ctx.def.hazards ?? []).filter((h) => h.height != null);
  const rand = rng(7331);
  const m = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const e = new THREE.Euler();
  const v = new THREE.Vector3();
  const s = new THREE.Vector3();

  // ── 줄기 + 잎 지붕(지붕은 줄기마다 둘: 꼭대기의 큰 것, 조금 아래 옆으로 비낀 작은 것)
  const trunkMesh = new THREE.InstancedMesh(trunkGeometry(), getMaterial('trunk'), trunks.length);
  const canopyMesh = new THREE.InstancedMesh(canopyGeometry(), getMaterial('leaf'), trunks.length * 2);
  trunks.forEach((h, i) => {
    const y = terrain.height(h.x, h.z) - 0.6;
    const yaw = rand() * Math.PI * 2;
    q.setFromEuler(e.set(0, yaw, 0));
    trunkMesh.setMatrixAt(i, m.compose(v.set(h.x, y, h.z), q, s.set(h.r, h.height!, h.r)));
    // 줄기 휨(+x 쪽 0.35·r)만큼 꼭대기가 비껴 있다 — 꼭대기 근처 휨은 작아 중심 위에 둔다
    const top = y + h.height!;
    const big = h.r * (4.2 + rand() * 1.2);
    q.setFromEuler(e.set(0, rand() * Math.PI, 0));
    canopyMesh.setMatrixAt(i * 2, m.compose(v.set(h.x, top, h.z), q, s.set(big, big * 0.9, big)));
    const a = rand() * Math.PI * 2;
    const small = h.r * (2.4 + rand());
    canopyMesh.setMatrixAt(
      i * 2 + 1,
      m.compose(v.set(h.x + Math.cos(a) * big * 0.6, top - 8 - rand() * 6, h.z + Math.sin(a) * big * 0.6), q, s.set(small, small, small)),
    );
  });
  trunkMesh.castShadow = trunkMesh.receiveShadow = true;
  canopyMesh.castShadow = canopyMesh.receiveShadow = true;
  group.add(trunkMesh, canopyMesh);

  // ── 덤불·고사리(충돌 없음). 착륙장과 줄기 위는 비운다.
  const clear = (x: number, z: number, pad: number) =>
    Math.hypot(x, z) > 22 && trunks.every((h) => Math.hypot(x - h.x, z - h.z) > h.r + pad);
  const scatter = (mesh: THREE.InstancedMesh, count: number, scale: (r: number) => number, sink: number, tilt: number) => {
    let n = 0;
    for (let tries = 0; n < count && tries < count * 6; tries++) {
      const a = rand() * Math.PI * 2;
      const r = 22 + Math.pow(rand(), 0.8) * 190;
      const x = Math.cos(a) * r, z = Math.sin(a) * r;
      if (!clear(x, z, 1.5)) continue;
      const sc = scale(rand());
      q.setFromEuler(e.set((rand() - 0.5) * tilt, rand() * Math.PI * 2, (rand() - 0.5) * tilt));
      mesh.setMatrixAt(n++, m.compose(v.set(x, terrain.height(x, z) - sink * sc, z), q, s.set(sc, sc * (0.6 + rand() * 0.5), sc)));
    }
    mesh.count = n;
    mesh.receiveShadow = true;
    group.add(mesh);
  };
  scatter(new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 1), getMaterial('leaf'), BUSHES), BUSHES, (k) => 0.7 + k * k * 2.2, 0.35, 0.4);
  scatter(new THREE.InstancedMesh(fernGeometry(), getMaterial('leaf'), FERNS), FERNS, (k) => 0.8 + k * 1.6, 0.05, 0.25);

  // ── 큰 꽃: 줄기 + 꽃잎 여섯 + 심, 안개 너머로 번지는 빛
  const F = VERDANT_FLOWER;
  const fy = terrain.height(F.x, F.z);
  const flower = new THREE.Group();
  flower.position.set(F.x, fy, F.z);
  const glowMat = cloneMaterial('flowerGlow');
  const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.7, 11, 8).translate(0, 5.5, 0), getMaterial('leaf'));
  stem.castShadow = true;
  flower.add(stem);
  const petalGeo = new THREE.SphereGeometry(1, 12, 6).scale(1.2, 0.18, 3.4).translate(0, 0, 3);
  for (let k = 0; k < 6; k++) {
    const petal = new THREE.Mesh(petalGeo, glowMat);
    petal.position.y = 11;
    petal.rotation.set(0, (k / 6) * Math.PI * 2, 0, 'YXZ');
    petal.rotateX(-0.45);
    flower.add(petal);
  }
  const core = new THREE.Mesh(new THREE.SphereGeometry(1.3, 14, 10), glowMat);
  core.position.y = 11.3;
  flower.add(core);
  const glowTex = glowTexture();
  const glow = new THREE.Sprite(
    new THREE.SpriteMaterial({ map: glowTex, color: 0xffffff, transparent: true, opacity: 0.55, depthWrite: false, blending: THREE.AdditiveBlending, fog: false }),
  );
  glow.position.y = 11.5;
  glow.scale.setScalar(26);
  // 가까이 오면 꽃빛이 화면을 덮지 않게 거리로 옅게(15m 안은 0, 55m부터 다 보임)
  const glowWorld = new THREE.Vector3();
  let glowPulse = 0.5;
  glow.onBeforeRender = (_r, _s, camera) => {
    glow.getWorldPosition(glowWorld);
    const k = THREE.MathUtils.clamp((camera.position.distanceTo(glowWorld) - 15) / 40, 0, 1);
    (glow.material as THREE.SpriteMaterial).opacity = glowPulse * k;
  };
  flower.add(glow);
  group.add(flower);

  // ── 포자: 카메라 둘레 정육면체 안에서 되풀이(정점 셰이더 mod). 배열은 한 번만 만든다.
  const pos = new Float32Array(SPORES * 3);
  for (let i = 0; i < SPORES * 3; i++) pos[i] = rand() * SPORE_BOX;
  const sporeGeo = new THREE.BufferGeometry();
  sporeGeo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  const uniforms = { uCam: { value: new THREE.Vector3() }, uTime: { value: 0 } };
  const sporeMat = new THREE.PointsMaterial({ color: 0xd8f59a, size: 0.22, transparent: true, opacity: 0.85, depthWrite: false, blending: THREE.AdditiveBlending });
  sporeMat.onBeforeCompile = (shader) => {
    shader.uniforms.uCam = uniforms.uCam;
    shader.uniforms.uTime = uniforms.uTime;
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nuniform vec3 uCam;\nuniform float uTime;')
      .replace(
        '#include <begin_vertex>',
        /* glsl */ `vec3 transformed = position + vec3(sin(uTime * 0.11 + position.y) * 2.0, uTime * 0.35, cos(uTime * 0.13 + position.x) * 2.0);
        transformed = mod(transformed - uCam + ${(SPORE_BOX / 2).toFixed(1)}, ${SPORE_BOX.toFixed(1)}) - ${(SPORE_BOX / 2).toFixed(1)} + uCam;`,
      )
      // 카메라 바로 앞 포자가 큰 사각형이 되지 않게 크기 상한
      .replace('#include <fog_vertex>', 'gl_PointSize = min(gl_PointSize, 5.0);\n#include <fog_vertex>');
    // 둥글고 가장자리가 부드러운 점
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <clipping_planes_fragment>',
      '#include <clipping_planes_fragment>\nfloat sporeR = length(gl_PointCoord - 0.5);\nif (sporeR > 0.5) discard;',
    ).replace('#include <premultiplied_alpha_fragment>', 'gl_FragColor.a *= 1.0 - smoothstep(0.2, 0.5, sporeR);\n#include <premultiplied_alpha_fragment>');
  };
  const spores = new THREE.Points(sporeGeo, sporeMat);
  spores.frustumCulled = false;
  spores.onBeforeRender = (_r, _s, camera) => uniforms.uCam.value.copy(camera.position);
  group.add(spores);

  return {
    update(t) {
      uniforms.uTime.value = t;
      glowMat.emissiveIntensity = 1.3 + 0.4 * Math.sin(t * 0.8);
      glowPulse = 0.45 + 0.12 * Math.sin(t * 0.8);
    },
    dispose() {
      // 지오메트리·머티리얼은 PlanetScene이 그룹을 돌며 정리한다(공유 머티리얼 제외). 캔버스 텍스처도 거기서 모인다.
      glowTex.dispose();
    },
  };
}
