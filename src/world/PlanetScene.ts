import * as THREE from 'three';
import { Reflector } from 'three/addons/objects/Reflector.js';
import { cloneMaterial, getMaterial, isSharedMaterial, mesh } from '../assets/materials';
import { buildFacility, type Blinker } from './facilities';
import type { ExtrasHandle, PlanetDef, StageState } from './planets/types';
import { PAD_RADIUS, PAD_TOP, type Collider, type Terrain } from './terrain';
import { world } from './world';

/**
 * PlanetDef 하나로 행성 장면 전체(하늘·별·조명·천체·지형·바위·착륙장·시설·extras)를 만든다.
 * dispose()는 자기가 만든 GPU 자원을 모두 정리한다(manifest 공유 머티리얼 제외).
 */
export class PlanetScene {
  readonly group = new THREE.Group();
  readonly colliders: Collider[] = [];
  readonly sunDir: THREE.Vector3;

  private sun: THREE.DirectionalLight;
  private sky: THREE.Mesh;
  private stars: THREE.Points;
  private blinkers: Blinker[] = [];
  private extras: ExtrasHandle | null = null;
  private envTarget: THREE.WebGLRenderTarget | null = null;

  constructor(readonly def: PlanetDef, private scene: THREE.Scene, gl: THREE.WebGLRenderer) {
    this.sunDir = new THREE.Vector3(...def.sky.sunDir).normalize();
    // 지형·충돌체 창구를 먼저 이 행성으로 돌려 둔다(colliders 배열은 아래에서 채워짐)
    world.set(def, this.colliders);
    const terrain = world.terrain;

    scene.add(this.group);
    scene.fog = new THREE.Fog(def.fog.color, def.fog.near, def.fog.far);

    this.sky = this.buildSky();
    this.stars = this.buildStars();
    this.sun = this.buildLights();
    for (const body of def.skyBodies) this.buildSkyBody(body);
    if (def.ground !== 'none') this.buildTerrain(terrain);
    if (def.rockCount > 0) this.buildRocks(terrain);
    this.buildPad();
    for (const f of def.facilities) {
      const b = buildFacility(f, terrain);
      this.group.add(b.object);
      this.colliders.push(...b.colliders);
      this.blinkers.push(...b.blinkers);
    }
    for (const h of def.hazards ?? []) this.colliders.push({ x: h.x, z: h.z, r: h.r });
    if (def.extras) this.extras = def.extras({ group: this.group, terrain, def });
    this.bakeEnvironment(gl);
  }

  /** focus: 그림자를 받아야 할 중심(플레이어/우주선). */
  update(t: number, camera: THREE.Camera, focus: THREE.Vector3) {
    this.sky.position.copy(camera.position);
    this.stars.position.copy(camera.position);
    this.sun.position.copy(focus).addScaledVector(this.sunDir, 80);
    this.sun.target.position.copy(focus);
    for (const b of this.blinkers) {
      const s = Math.sin(t * b.speed + b.phase);
      b.mat.emissiveIntensity = b.hard ? (s > 0.6 ? b.base : 0.05) : b.base * (0.35 + 0.65 * (0.5 + 0.5 * s));
    }
    this.extras?.update?.(t, camera);
  }

  /** 이야기에 따라 바뀌는 무대 상태를 extras에 넘긴다. */
  stage(s: StageState) {
    this.extras?.stage?.(s);
  }

  dispose() {
    this.extras?.dispose?.();
    this.scene.remove(this.group);
    const textures = new Set<THREE.Texture>();
    const disposeMat = (m: THREE.Material) => {
      if (isSharedMaterial(m)) return;
      for (const v of Object.values(m)) if (v instanceof THREE.Texture) textures.add(v);
      m.dispose();
    };
    this.group.traverse((o) => {
      if (o instanceof Reflector) {
        // Reflector.dispose()는 렌더 타깃·머티리얼만 정리하고 지오메트리는 남긴다
        o.dispose();
        o.geometry.dispose();
        return;
      }
      if (o instanceof THREE.Light) o.dispose();
      const r = o as THREE.Mesh;
      if (r.geometry) r.geometry.dispose();
      if (r.material) (Array.isArray(r.material) ? r.material : [r.material]).forEach(disposeMat);
      if (o instanceof THREE.InstancedMesh) o.dispose();
    });
    textures.forEach((t) => t.dispose());
    this.envTarget?.dispose();
    if (this.scene.environment === this.envTarget?.texture) this.scene.environment = null;
    this.scene.fog = null;
  }

  // ───────────────────────────────────────── environment
  /** 하늘을 PMREM 환경맵으로 구워 금속·유리·바이저가 하늘을 반사하게 한다. */
  private bakeEnvironment(gl: THREE.WebGLRenderer) {
    const pmrem = new THREE.PMREMGenerator(gl);
    const envScene = new THREE.Scene();
    const skyGeo = new THREE.SphereGeometry(100, 32, 16);
    const floorGeo = new THREE.CircleGeometry(90, 32).rotateX(-Math.PI / 2);
    const floorMat = new THREE.MeshBasicMaterial({ color: this.def.light.envFloor });
    envScene.add(new THREE.Mesh(skyGeo, this.sky.material));
    const floor = new THREE.Mesh(floorGeo, floorMat);
    floor.position.y = -6; // 지평선 아래를 지면 색으로 채운다
    envScene.add(floor);
    this.envTarget = pmrem.fromScene(envScene, 0.02);
    this.scene.environment = this.envTarget.texture;
    this.scene.environmentIntensity = this.def.light.envIntensity;
    pmrem.dispose();
    skyGeo.dispose();
    floorGeo.dispose();
    floorMat.dispose();
  }

  // ───────────────────────────────────────── sky
  private buildSky(): THREE.Mesh {
    const s = this.def.sky;
    const mat = new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      fog: false,
      uniforms: {
        top: { value: new THREE.Color(s.top) },
        horizon: { value: new THREE.Color(s.horizon) },
        sunColor: { value: new THREE.Color(s.sunColor) },
        sunDir: { value: this.sunDir },
      },
      vertexShader: /* glsl */ `
        varying vec3 vDir;
        void main() {
          vDir = normalize(position);
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }`,
      fragmentShader: /* glsl */ `
        uniform vec3 top; uniform vec3 horizon; uniform vec3 sunColor; uniform vec3 sunDir;
        varying vec3 vDir;
        void main() {
          vec3 d = normalize(vDir);
          float h = clamp(d.y, 0.0, 1.0);
          vec3 col = mix(horizon, top, pow(h, 0.38));
          col = mix(col, horizon * 0.55, 1.0 - smoothstep(-0.15, 0.0, d.y));
          float s = max(dot(d, sunDir), 0.0);
          col += sunColor * (pow(s, 1400.0) * 14.0 + pow(s, 16.0) * 0.25);
          gl_FragColor = vec4(col, 1.0);
        }`,
    });
    const sky = new THREE.Mesh(new THREE.SphereGeometry(1500, 32, 16), mat);
    sky.renderOrder = -10;
    sky.frustumCulled = false;
    this.group.add(sky);
    return sky;
  }

  private buildStars(): THREE.Points {
    const n = 2500;
    const pos = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) {
      const v = new THREE.Vector3().randomDirection();
      if (!this.def.sky.starsBelow) v.y = Math.abs(v.y) * 0.9 + 0.1; // 위쪽 하늘에만
      v.normalize().multiplyScalar(1400);
      pos.set([v.x, v.y, v.z], i * 3);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    const stars = new THREE.Points(
      geo,
      new THREE.PointsMaterial({ color: 0xffffff, size: 1.6, sizeAttenuation: false, fog: false, transparent: true, opacity: this.def.sky.starOpacity }),
    );
    stars.renderOrder = -9;
    stars.frustumCulled = false;
    this.group.add(stars);
    return stars;
  }

  private buildLights(): THREE.DirectionalLight {
    const l = this.def.light;
    this.group.add(new THREE.HemisphereLight(l.hemiSky, l.hemiGround, l.hemiIntensity));
    const sun = new THREE.DirectionalLight(l.sunColor, l.sunIntensity);
    sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048);
    const c = sun.shadow.camera;
    c.left = c.bottom = -45;
    c.right = c.top = 45;
    c.near = 1;
    c.far = 200;
    sun.shadow.bias = -0.0004;
    sun.shadow.normalBias = 0.03;
    this.group.add(sun, sun.target);
    return sun;
  }

  private buildSkyBody(b: PlanetDef['skyBodies'][number]) {
    const g = new THREE.Group();
    g.position.copy(new THREE.Vector3(...b.dir).normalize().multiplyScalar(1100));
    g.add(new THREE.Mesh(
      new THREE.SphereGeometry(b.radius, 48, 24),
      new THREE.MeshStandardMaterial({ color: b.color, roughness: 1, fog: false, emissive: b.emissive ?? 0x000000, emissiveIntensity: 0.6 }),
    ));
    if (b.ring) {
      const ring = new THREE.Mesh(
        new THREE.RingGeometry(b.ring.inner, b.ring.outer, 96),
        new THREE.MeshBasicMaterial({ color: b.ring.color, transparent: true, opacity: b.ring.opacity, side: THREE.DoubleSide, fog: false }),
      );
      ring.rotation.set(...b.ring.tilt);
      g.add(ring);
    }
    g.rotation.z = b.roll ?? 0;
    this.group.add(g);
  }

  // ───────────────────────────────────────── ground
  private buildTerrain(terrain: Terrain) {
    const g = this.def.groundPlate ?? { x: 0, z: 0, size: 900, segments: 220 };
    const geo = new THREE.PlaneGeometry(g.size, g.size, g.segments, g.segments);
    geo.rotateX(-Math.PI / 2).translate(g.x, 0, g.z);
    const p = geo.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < p.count; i++) p.setY(i, terrain.height(p.getX(i), p.getZ(i)));
    geo.computeVertexNormals();
    const ground = mesh(geo, this.def.groundMaterial, { shadow: false });
    ground.receiveShadow = true;
    this.group.add(ground);
  }

  private buildRocks(terrain: Terrain) {
    const count = this.def.rockCount;
    const rocks = new THREE.InstancedMesh(new THREE.DodecahedronGeometry(1, 0), getMaterial(this.def.rockMaterial), count);
    const m = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    const e = new THREE.Euler();
    const s = new THREE.Vector3();
    const v = new THREE.Vector3();
    let rnd = 12345 + this.def.terrain.seed * 7919;
    const rand = () => ((rnd = (rnd * 16807) % 2147483647) / 2147483647);
    for (let i = 0; i < count; i++) {
      const a = rand() * Math.PI * 2;
      const r = 34 + Math.pow(rand(), 0.7) * 330;
      const sc = 0.4 + Math.pow(rand(), 3) * 5;
      v.set(Math.cos(a) * r, 0, Math.sin(a) * r);
      v.y = terrain.height(v.x, v.z) + sc * 0.3;
      q.setFromEuler(e.set(rand() * 3, rand() * 3, rand() * 3));
      s.set(sc * (0.8 + rand() * 0.6), sc * (0.5 + rand() * 0.5), sc * (0.8 + rand() * 0.6));
      rocks.setMatrixAt(i, m.compose(v, q, s));
      if (sc > 1.6 && r < 90) this.colliders.push({ x: v.x, z: v.z, r: sc * 0.9 });
    }
    rocks.castShadow = rocks.receiveShadow = true;
    this.group.add(rocks);
  }

  // ───────────────────────────────────────── landing pad (모든 행성 공통)
  private buildPad() {
    const pad = new THREE.Group();
    pad.add(mesh(new THREE.CylinderGeometry(PAD_RADIUS, PAD_RADIUS + 0.6, PAD_TOP, 64), 'padBase', { pos: [0, PAD_TOP / 2, 0] }));

    // 반사 바닥: Reflector(거울) 위에 반투명 금속판을 덮어 "광택 바닥"처럼 보이게 한다.
    const res = Math.min(1024, Math.round(window.innerWidth * Math.min(window.devicePixelRatio, 2)));
    const mirror = new Reflector(new THREE.CircleGeometry(PAD_RADIUS - 0.2, 64), {
      clipBias: 0.003,
      textureWidth: res,
      textureHeight: res,
      color: 0x8a96a3,
    });
    mirror.rotation.x = -Math.PI / 2;
    mirror.position.y = PAD_TOP + 0.005;
    pad.add(mirror);

    const surface = mesh(new THREE.CircleGeometry(PAD_RADIUS - 0.2, 64), 'padSurface', { rot: [-Math.PI / 2, 0, 0], pos: [0, PAD_TOP + 0.015, 0], shadow: false });
    surface.receiveShadow = true;
    pad.add(surface);

    const y = PAD_TOP + 0.025;
    const flat = (g: THREE.BufferGeometry, id: 'padStripe' | 'padWarn', x = 0, z = 0, ry = 0) => {
      const m = mesh(g, id, { pos: [x, y, z], shadow: false });
      m.rotation.set(-Math.PI / 2, 0, ry);
      pad.add(m);
    };
    flat(new THREE.RingGeometry(PAD_RADIUS - 1.0, PAD_RADIUS - 0.7, 96), 'padStripe');
    flat(new THREE.RingGeometry(6.2, 6.45, 72), 'padStripe');
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2 + Math.PI / 4;
      flat(new THREE.PlaneGeometry(0.35, 3.2), 'padWarn', Math.cos(a) * 9.5, Math.sin(a) * 9.5, -a + Math.PI / 2);
    }
    flat(new THREE.PlaneGeometry(0.4, 4.2), 'padStripe', -1.3, 0);
    flat(new THREE.PlaneGeometry(0.4, 4.2), 'padStripe', 1.3, 0);
    flat(new THREE.PlaneGeometry(3.0, 0.4), 'padStripe', 0, 1.9);

    // 가장자리 유도등: 순차 점멸
    const n = 32;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2;
      const warn = i % 4 === 0;
      const mat = cloneMaterial(warn ? 'padWarn' : 'padStripe');
      pad.add(mesh(new THREE.BoxGeometry(0.35, 0.12, 0.35), mat, { pos: [Math.cos(a) * (PAD_RADIUS - 0.35), PAD_TOP + 0.06, Math.sin(a) * (PAD_RADIUS - 0.35)], shadow: false }));
      this.blinkers.push({ mat, base: warn ? 2.4 : 1.6, phase: -a * 3, speed: 3, hard: false });
    }
    this.group.add(pad);
  }
}
