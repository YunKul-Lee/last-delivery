import * as THREE from 'three';

const STREAKS = 700;
const LENGTH = 400;

/** 워프 터널: 별빛 줄기가 카메라 쪽으로 흘러 지나간다. 한 번 만들고 재사용. */
export class WarpTunnel {
  readonly scene = new THREE.Scene();
  readonly camera = new THREE.PerspectiveCamera(75, window.innerWidth / window.innerHeight, 0.1, 1000);
  private material: THREE.ShaderMaterial;

  constructor() {
    this.scene.background = new THREE.Color(0x01020a);
    const pos: number[] = [];
    const seed: number[] = [];
    let s = 1;
    const rnd = () => ((s = (s * 16807) % 2147483647) / 2147483647);
    for (let i = 0; i < STREAKS; i++) {
      const a = rnd() * Math.PI * 2;
      const r = 6 + rnd() * 40;
      const z = -rnd() * LENGTH;
      const x = Math.cos(a) * r;
      const y = Math.sin(a) * r;
      const k = rnd();
      // 줄기 하나 = 선분 두 점. 두 번째 점은 vTail=1
      pos.push(x, y, z, x, y, z);
      seed.push(k, 0, k, 1);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('aSeed', new THREE.Float32BufferAttribute(seed, 2));
    this.material = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      uniforms: { uTime: { value: 0 }, uFade: { value: 0 }, uSpeed: { value: 0 } },
      vertexShader: /* glsl */ `
        uniform float uTime; uniform float uSpeed;
        attribute vec2 aSeed;
        varying float vTail; varying float vSeed; varying float vDepth;
        void main() {
          vec3 p = position;
          float z = mod(p.z + uTime * (180.0 + aSeed.x * 120.0), ${LENGTH.toFixed(1)}) - ${LENGTH.toFixed(1)};
          p.z = z - aSeed.y * (4.0 + uSpeed * 60.0);
          vTail = aSeed.y; vSeed = aSeed.x;
          vDepth = clamp(-z / ${LENGTH.toFixed(1)}, 0.0, 1.0);
          gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
        }`,
      fragmentShader: /* glsl */ `
        uniform float uFade;
        varying float vTail; varying float vSeed; varying float vDepth;
        void main() {
          float head = 1.0 - clamp(vTail, 0.0, 1.0);
          float near = 1.0 - vDepth;
          vec3 col = mix(vec3(0.55, 0.8, 1.0), vec3(1.0, 0.85, 0.6), step(0.85, vSeed));
          float a = clamp(head * near * uFade, 0.0, 1.0);
          gl_FragColor = vec4(col * a * 2.2, a);
        }`,
    });
    const lines = new THREE.LineSegments(g, this.material);
    lines.frustumCulled = false;
    this.scene.add(lines);
  }

  /** progress 0→1. 처음과 끝 15%는 밝기를 서서히 올리고 내린다. */
  update(t: number, progress: number) {
    const p = THREE.MathUtils.clamp(progress, 0, 1);
    const fade = Math.min(THREE.MathUtils.smoothstep(p, 0, 0.15), 1 - THREE.MathUtils.smoothstep(p, 0.85, 1));
    const u = this.material.uniforms;
    u.uTime.value = t;
    u.uFade.value = fade;
    u.uSpeed.value = fade;
    this.camera.rotation.z = t * 0.15;
  }
}
