import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { cloneMaterial, getMaterial, mesh } from '../assets/materials';
import type { MaterialId } from '../assets/manifest';
import type { Input } from '../input/Input';
import { world } from '../world/world';

export type ShipState = 'landed' | 'takeoff' | 'flying' | 'landing';

const BODY_Y = 2.3; // 착지 상태에서 동체 중심 높이
const HOVER = 6; // 이륙 직후 목표 고도
const MIN_CLEAR = 2.6;
const CRUISE = 55;
const BOOST = 130;
const CLIMB = 22;
const ENGINE_X = 2.55;
const ENGINE_Y = -0.2;
const NOZZLE_Z = -4.35;

/**
 * 프리미티브로 조립한 경량 쿠리어선 "VX-07".
 * 기수는 +Z, group 원점 = 착륙 다리 바닥. 날개폭 ~13m, 전장 ~11.5m.
 */
export class Ship {
  readonly group = new THREE.Group();
  readonly velocity = new THREE.Vector3();
  /** 추격 중 천장(지면 위 m). null이면 제한 없음. Game이 켜고 끈다. */
  ceiling: number | null = null;
  /** 바람에 밀리는 속도(m/s, 수평). 인양 중 돌풍. Game이 켜고 끈다. */
  readonly drift = new THREE.Vector3();
  state: ShipState = 'landed';
  yaw = 0;
  /** 0 = 정지, 1 = 최대 추력 */
  thrust = 0;

  private body = new THREE.Group();
  /** 인양: 윈치 줄 + 컨테이너(group 기준, 기수 방향과 무관하게 아래로). */
  private cargo = new THREE.Group();
  private cable: THREE.Mesh;
  private crate: THREE.Group;
  private cargoMode: 'none' | 'winch' | 'carry' = 'none';
  private cargoLift = 0;
  private cargoWater = 0;
  private legs: THREE.Group[] = [];
  private glows: THREE.Sprite[] = [];
  private plumes: THREE.Mesh[] = [];
  private plumeMat: THREE.ShaderMaterial;
  private strobe: THREE.MeshStandardMaterial;
  private beacons: THREE.MeshStandardMaterial[] = [];
  private landingLight: THREE.SpotLight;
  private engineLight: THREE.PointLight;
  private deploy = 1;
  private roll = 0;
  private pitch = 0;

  constructor() {
    this.plumeMat = makePlumeMaterial();
    this.strobe = cloneMaterial('lampWhite');
    this.landingLight = new THREE.SpotLight(0xfff1dc, 0, 45, 0.55, 0.6, 1.2);
    this.engineLight = new THREE.PointLight(0x6fd0ff, 0, 18, 1.5);
    this.build();
    this.body.position.y = BODY_Y;
    this.body.rotation.order = 'YXZ';
    this.group.add(this.body);
    this.cable = mesh(new THREE.CylinderGeometry(0.05, 0.05, 1, 6).translate(0, -0.5, 0), 'structMetal');
    this.crate = new THREE.Group();
    this.crate.add(mesh(new THREE.BoxGeometry(1.8, 1.3, 2.6), 'crateBody'), mesh(new THREE.BoxGeometry(1.84, 0.12, 2.64), 'crateTrim', { pos: [0, 0.5, 0] }));
    this.cargo.add(this.cable, this.crate);
    this.cargo.visible = false;
    this.group.add(this.cargo);
  }

  // ───────────────────────────────────────── model
  private add(geo: THREE.BufferGeometry, mat: MaterialId | THREE.Material, pos?: [number, number, number], rot?: [number, number, number]) {
    const m = mesh(geo, mat, { pos, rot });
    this.body.add(m);
    return m;
  }

  private build() {
    this.buildFuselage();
    this.buildCockpit();
    this.buildWings();
    this.buildEngines();
    this.buildDetails();
    this.buildGear();
    this.buildLights();
  }

  private buildFuselage() {
    // 단면을 회전(Lathe)시켜 만든 동체를 납작하게 눌러 양력 동체(lifting body) 형태로.
    const hull = lathe([
      [0.0, 6.9], [0.22, 6.8], [0.55, 6.4], [0.9, 5.7], [1.2, 4.7], [1.42, 3.4], [1.56, 1.8],
      [1.62, 0.0], [1.6, -1.8], [1.5, -3.2], [1.32, -4.1], [1.1, -4.5], [0.0, -4.5],
    ], 48).rotateX(Math.PI / 2).scale(1.15, 0.72, 1);
    this.add(hull, 'hullPanel');

    // 배면 장갑판(어두운 색) + 용골
    this.add(new RoundedBoxGeometry(2.1, 0.35, 7.2, 3, 0.15), 'hullDark', [0, -0.98, -0.2]);
    this.add(new RoundedBoxGeometry(0.5, 0.25, 5.5, 2, 0.1), 'hullDark', [0, -1.18, 0.2]);

    // 등줄기(spine): 공기흡입구 + 센서 돔 + 안테나
    this.add(new RoundedBoxGeometry(0.8, 0.42, 4.6, 3, 0.16), 'hullPanel', [0, 1.1, -1.7]);
    this.add(new RoundedBoxGeometry(0.62, 0.22, 0.2, 2, 0.06), 'intake', [0, 1.14, 0.62]);
    this.add(new THREE.SphereGeometry(0.22, 16, 10, 0, Math.PI * 2, 0, Math.PI / 2), 'hullDark', [0, 1.3, -0.4]);
    this.add(new THREE.CylinderGeometry(0.025, 0.035, 1.1, 6), 'chrome', [0.15, 1.85, -3.2], [-0.35, 0, 0]);
    this.add(new THREE.CylinderGeometry(0.02, 0.02, 0.6, 6), 'chrome', [-0.15, 1.6, -3.4], [-0.5, 0, 0]);

    // 기수 측면 자세제어 추력기(RCS) 블록
    for (const side of [1, -1]) {
      this.add(new RoundedBoxGeometry(0.28, 0.22, 0.5, 2, 0.06), 'hullDark', [side * 0.98, 0.05, 4.4], [0, -side * 0.2, 0]);
      for (const dz of [-0.12, 0.12]) this.add(new THREE.CircleGeometry(0.045, 10).rotateY(side * Math.PI / 2), 'intake', [side * 1.125, 0.05, 4.4 + dz]);
    }

    // 상단 오렌지 줄무늬 두 줄
    for (const x of [-0.5, 0.5]) this.add(new THREE.BoxGeometry(0.12, 0.03, 3.2), 'hullAccent', [x, 1.08, 3.2], [0.11, 0, 0]);
  }

  private buildCockpit() {
    const g = new THREE.Group();
    g.position.set(0, 0.72, 2.55);
    g.rotation.x = -0.06;
    this.body.add(g);
    const sx = 0.78, sy = 0.68, sz = 1.85;
    const glass = mesh(new THREE.SphereGeometry(1, 40, 20, 0, Math.PI * 2, 0, Math.PI / 2), 'canopy');
    glass.scale.set(sx, sy, sz);
    g.add(glass);
    // 프레임: 가로 늑골 3개 + 세로 중심선
    for (const z of [-0.55, 0.15, 0.85]) {
      const k = Math.sqrt(1 - (z / sz) ** 2);
      const rib = mesh(new THREE.TorusGeometry(1, 0.035, 6, 32, Math.PI), 'hullDark', { pos: [0, 0, z] });
      rib.scale.set(sx * k * 1.01, sy * k * 1.01, 1);
      g.add(rib);
    }
    const spine = mesh(new THREE.TorusGeometry(1, 0.03, 6, 40, Math.PI), 'hullDark');
    spine.rotation.y = Math.PI / 2;
    spine.scale.set(sz * 1.01, sy * 1.01, 1);
    g.add(spine);
    // 캐노피 받침 테
    const sill = mesh(new THREE.TorusGeometry(1, 0.06, 6, 48), 'hullDark');
    sill.rotation.x = Math.PI / 2;
    sill.scale.set(sx * 1.02, sz * 1.02, 1);
    g.add(sill);
  }

  private buildWings() {
    for (const side of [1, -1] as const) {
      // 평면형을 Extrude로 두께를 준 뒤 눕힌다. shape 좌표는 (x, −z).
      const pts: [number, number][] = [[1.2, 1.6], [3.0, 0.6], [6.3, -2.1], [6.5, -3.3], [1.2, -3.9]];
      const s = new THREE.Shape();
      s.moveTo(side * pts[0][0], -pts[0][1]);
      for (const [x, z] of pts.slice(1)) s.lineTo(side * x, -z);
      s.closePath();
      const geo = new THREE.ExtrudeGeometry(s, { depth: 0.16, bevelEnabled: true, bevelSize: 0.08, bevelThickness: 0.07, bevelSegments: 2 });
      geo.rotateX(-Math.PI / 2);
      const wing = this.add(geo, 'hullWing', [0, -0.5, 0]);
      wing.rotation.z = side * 0.05;

      // 앞전(leading edge) 줄무늬
      const a = new THREE.Vector2(side * 3.0, 0.6), b = new THREE.Vector2(side * 6.3, -2.1);
      const mid = a.clone().add(b).multiplyScalar(0.5);
      const len = a.distanceTo(b);
      this.add(new THREE.BoxGeometry(len, 0.05, 0.16), 'hullAccent', [mid.x, -0.22 + Math.abs(mid.x) * 0.05, mid.y], [0, -Math.atan2(b.y - a.y, b.x - a.x), 0]);

      // 아래로 꺾인 날개 끝(winglet)
      const ws = new THREE.Shape();
      ws.moveTo(0, 0);
      ws.lineTo(1.4, 0);
      ws.lineTo(1.1, -0.9);
      ws.lineTo(0.5, -0.9);
      ws.closePath();
      const wg = new THREE.ExtrudeGeometry(ws, { depth: 0.1, bevelEnabled: true, bevelSize: 0.03, bevelThickness: 0.03, bevelSegments: 1 });
      wg.rotateY(Math.PI / 2);
      const winglet = this.add(wg, 'hullDark', [side * 6.45, -0.25 + 0.32, -1.9]);
      winglet.rotation.z = side * 0.35;

      // 플랩 경계선(어두운 띠) — 날개 뒤쪽 가동익 표현
      this.add(new THREE.BoxGeometry(3.6, 0.04, 0.05), 'intake', [side * 3.6, -0.25 + 0.18, -3.15]);
    }
  }

  private buildEngines() {
    const glowTex = makeGlowTexture();
    const nacelle = lathe([
      [0.5, 2.7], [0.66, 2.6], [0.74, 2.2], [0.76, 0.6], [0.74, -1.2], [0.66, -2.2], [0.6, -2.45], [0.7, -2.65], [0.62, -2.75],
    ], 32).rotateX(Math.PI / 2);
    // 노즐 안쪽 벽이 뒤에서 보이도록 양면 재질
    const nacelleMat = getMaterial('hullPanel').clone();
    nacelleMat.side = THREE.DoubleSide;
    for (const side of [1, -1]) {
      const x = side * ENGINE_X;
      const zc = -1.6;
      this.add(nacelle, nacelleMat, [x, ENGINE_Y, zc]);
      this.add(new THREE.CylinderGeometry(0.58, 0.6, 0.6, 24, 1, true).rotateX(Math.PI / 2), getMaterial('intake').clone(), [x, ENGINE_Y, NOZZLE_Z + 0.3]).material = Object.assign(getMaterial('intake').clone(), { side: THREE.BackSide });
      // 흡입구: 어두운 내부 + 팬 허브 + 테두리
      this.add(new THREE.CircleGeometry(0.52, 24), 'intake', [x, ENGINE_Y, zc + 2.62]);
      this.add(new THREE.ConeGeometry(0.18, 0.35, 16).rotateX(Math.PI / 2), 'chrome', [x, ENGINE_Y, zc + 2.7]);
      this.add(new THREE.TorusGeometry(0.6, 0.06, 8, 32), 'hullDark', [x, ENGINE_Y, zc + 2.62]);
      // 동체 연결 파일론
      this.add(new RoundedBoxGeometry(1.1, 0.3, 2.6, 2, 0.1), 'hullDark', [side * 1.85, ENGINE_Y + 0.05, zc + 0.2]);
      // 정비 띠
      this.add(new THREE.CylinderGeometry(0.77, 0.77, 0.12, 32).rotateX(Math.PI / 2), 'hullAccent', [x, ENGINE_Y, zc + 1.6]);
      this.add(new THREE.CylinderGeometry(0.765, 0.765, 0.05, 32).rotateX(Math.PI / 2), 'hullDark', [x, ENGINE_Y, zc - 0.6]);
      // 노즐 안쪽: 발광 코어(오목한 원뿔)
      const core = this.add(new THREE.ConeGeometry(0.55, 0.5, 24, 1, false).rotateX(Math.PI / 2), 'engineCore', [x, ENGINE_Y, NOZZLE_Z + 0.45]);
      core.castShadow = false;
      // 수직 꼬리날개(엔진 위, 바깥으로 기울임)
      const fs = new THREE.Shape();
      fs.moveTo(0, 0);
      fs.lineTo(1.9, 0);
      fs.lineTo(2.6, 1.9);
      fs.lineTo(1.9, 1.95);
      fs.closePath();
      const fg = new THREE.ExtrudeGeometry(fs, { depth: 0.12, bevelEnabled: true, bevelSize: 0.04, bevelThickness: 0.04, bevelSegments: 1 });
      fg.rotateY(Math.PI / 2);
      const fin = this.add(fg, 'hullWing', [x, ENGINE_Y + 0.6, zc - 0.6]);
      fin.rotation.z = -side * 0.28;
      this.add(new THREE.BoxGeometry(0.06, 0.4, 0.5), 'hullAccent', [x + side * 0.55, ENGINE_Y + 2.1, zc - 3.05], [0, 0, -side * 0.28]);

      // 분사염(원뿔 2겹) + 글로우 스프라이트
      for (const [len, rad, inner] of [[4.2, 0.5, 0], [2.2, 0.28, 1]] as const) {
        const geo = new THREE.ConeGeometry(rad, len, 20, 1, true).translate(0, len / 2, 0).rotateX(-Math.PI / 2);
        const mat = this.plumeMat.clone();
        mat.uniforms.uInner.value = inner;
        const plume = new THREE.Mesh(geo, mat);
        plume.position.set(x, ENGINE_Y, NOZZLE_Z);
        plume.renderOrder = 5;
        this.body.add(plume);
        this.plumes.push(plume);
      }
      const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: 0x6fd0ff, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true }));
      glow.position.set(x, ENGINE_Y, NOZZLE_Z - 0.3);
      this.body.add(glow);
      this.glows.push(glow);
    }
    this.engineLight.position.set(0, ENGINE_Y, NOZZLE_Z - 1.5);
    this.body.add(this.engineLight);
  }

  private buildDetails() {
    // 등줄기 옆 소형 장비(greeble): 시드 고정 난수라 매번 같은 모양
    let seed = 7;
    const rand = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    for (let i = 0; i < 14; i++) {
      const side = i % 2 ? 1 : -1;
      const z = -3.6 + rand() * 3.4;
      const w = 0.12 + rand() * 0.25, h = 0.06 + rand() * 0.12, d = 0.2 + rand() * 0.5;
      this.add(new RoundedBoxGeometry(w, h, d, 1, 0.02), rand() < 0.7 ? 'hullDark' : 'chrome', [side * (0.48 + w / 2), 0.98 + h / 2, z]);
    }
    // 후미 배기구 격자
    for (let i = 0; i < 4; i++) this.add(new THREE.BoxGeometry(0.9, 0.04, 0.1), 'intake', [0, 0.55 - i * 0.12, -4.5]);
    // 등록번호 데칼(양쪽)
    const decal = makeDecalMaterial('VX-07');
    for (const side of [1, -1]) {
      const p = new THREE.Mesh(new THREE.PlaneGeometry(1.6, 0.4), decal);
      p.position.set(side * 1.855, 0.05, 0.4);
      p.rotation.y = side * Math.PI / 2;
      this.body.add(p);
    }
  }

  private buildGear() {
    const spots: [number, number, number][] = [[0, -0.95, 3.4], [-1.9, -0.85, -1.8], [1.9, -0.85, -1.8]];
    for (const [x, y, z] of spots) {
      const pivot = new THREE.Group();
      pivot.position.set(x, y, z);
      pivot.add(mesh(new THREE.CylinderGeometry(0.13, 0.13, 0.75, 12), 'hullDark', { pos: [0, -0.38, 0] }));
      pivot.add(mesh(new THREE.CylinderGeometry(0.075, 0.075, 0.7, 10), 'chrome', { pos: [0, -0.98, 0] }));
      pivot.add(mesh(new THREE.BoxGeometry(0.06, 0.45, 0.06), 'hullDark', { pos: [0, -0.65, 0.16], rot: [0.25, 0, 0] }));
      pivot.add(mesh(lathe([[0.0, 0.0], [0.5, 0.0], [0.5, 0.06], [0.3, 0.14], [0.1, 0.16], [0.0, 0.16]], 20), 'hullDark', { pos: [0, -1.42, 0] }));
      this.body.add(pivot);
      this.legs.push(pivot);
    }
  }

  private buildLights() {
    // 항법등: 좌현(+X) 빨강 · 우현(−X) 초록 · 꼬리 흰색 점멸
    this.add(new THREE.SphereGeometry(0.1, 10, 8), 'navRed', [6.55, -0.32, -2.2]).castShadow = false;
    this.add(new THREE.SphereGeometry(0.1, 10, 8), 'navGreen', [-6.55, -0.32, -2.2]).castShadow = false;
    this.add(new THREE.SphereGeometry(0.09, 10, 8), this.strobe, [0, 0.95, -4.55]).castShadow = false;
    // 상·하부 충돌방지등(빨강 점멸)
    for (const y of [1.34, -1.32]) {
      const mat = cloneMaterial('navRed');
      this.beacons.push(mat);
      this.add(new THREE.SphereGeometry(0.09, 10, 8), mat, [0, y, -2.4]).castShadow = false;
    }
    // 착륙등: 기수 아래 발광판 + 실제 스포트라이트
    for (const x of [-0.35, 0.35]) this.add(new THREE.CircleGeometry(0.09, 12).rotateX(Math.PI / 2), 'lampWhite', [x, -1.0, 4.2]).castShadow = false;
    this.landingLight.position.set(0, -1.0, 4.2);
    this.landingLight.target.position.set(0, -10, 7);
    this.body.add(this.landingLight, this.landingLight.target);
  }

  // ───────────────────────────────────────── control
  placeAt(x: number, z: number, yaw: number) {
    this.group.position.set(x, world.terrain.ground(x, z), z);
    this.yaw = yaw;
    this.state = 'landed';
    this.velocity.set(0, 0, 0);
    // 비행 중에 옮겨져도 깨끗한 착륙 상태로
    this.deploy = 1;
    this.thrust = 0;
    this.roll = this.pitch = 0;
    this.landingLight.intensity = 0;
  }

  /** 워프 도착: 상공에 비행 상태로 둔다. */
  placeAirborne(x: number, z: number, yaw: number, y: number) {
    this.group.position.set(x, y, z);
    this.yaw = yaw;
    this.state = 'flying';
    this.velocity.set(0, 0, 0);
    this.deploy = 0;
    this.thrust = 0.6;
    this.roll = this.pitch = 0;
  }

  /** 지면으로부터의 높이(다리 바닥 기준) */
  get altitude() {
    const p = this.group.position;
    return p.y - world.terrain.ground(p.x, p.z);
  }

  get speed() {
    return this.velocity.length();
  }

  /** 추격 천장에 닿아 있는지. */
  get atCeiling() {
    const p = this.group.position;
    return this.ceiling != null && p.y >= world.terrain.ground(p.x, p.z) + this.ceiling - 0.5;
  }

  /** 위치를 보정 위치로 옮기고, 보정 방향으로 파고드는 수평 속도를 없앤다. */
  private correct(out: { x: number; z: number }) {
    const p = this.group.position;
    const ox = out.x - p.x;
    const oz = out.z - p.z;
    const od = Math.hypot(ox, oz);
    if (od <= 1e-6) return;
    p.x = out.x;
    p.z = out.z;
    const into = (this.velocity.x * ox + this.velocity.z * oz) / od;
    if (into < 0) {
      this.velocity.x -= (into * ox) / od;
      this.velocity.z -= (into * oz) / od;
    }
  }

  /** 인양 연출. winch: lift(0~1)만큼 수면(waterY, 월드 높이)에서 끌어올리는 중, carry: 아래에 매달림. */
  setCargo(mode: 'none' | 'winch' | 'carry', lift = 0, waterY = 0) {
    this.cargoMode = mode;
    this.cargoLift = lift;
    this.cargoWater = waterY;
    this.cargo.visible = mode !== 'none';
  }

  private updateCargo() {
    if (this.cargoMode === 'none') return;
    const p = this.group.position;
    const top = BODY_Y - 0.6;
    const hang = -4;
    const floor = world.terrain.ground(p.x, p.z) - p.y + 0.65; // 갑판 위에선 컨테이너가 바닥에 얹힘
    const water = this.cargoWater - p.y;
    const y = this.cargoMode === 'winch' ? water + (hang - water) * this.cargoLift : Math.max(hang, floor);
    this.crate.position.y = y;
    this.cable.position.y = top;
    this.cable.scale.y = Math.max(0.01, top - y - 0.65);
  }

  takeOff() {
    if (this.state === 'landed') this.state = 'takeoff';
  }

  /** 착륙 시도. 너무 높거나 빠르면 이유를 돌려준다. */
  tryLand(): string | null {
    if (this.state !== 'flying') return null;
    if (this.altitude > 14) return '고도가 너무 높습니다 — 14m 이하로 내려가세요';
    if (Math.hypot(this.velocity.x, this.velocity.z) > 18) return '속도를 줄이세요';
    const p = this.group.position;
    if (world.overWater(p.x, p.z, this.velocity.x, this.velocity.z)) return '물 위에는 착륙할 수 없습니다';
    if (world.landingBlocked(p.x, p.z, this.velocity.x, this.velocity.z, p.y)) return '착륙할 수 없는 지형입니다';
    this.state = 'landing';
    return null;
  }

  /** 하선 위치(우현 날개 뒤쪽 옆) */
  exitPoint(): THREE.Vector3 {
    const p = this.group.position;
    const right = new THREE.Vector3(-Math.cos(this.yaw), 0, Math.sin(this.yaw));
    const fwd = new THREE.Vector3(Math.sin(this.yaw), 0, Math.cos(this.yaw));
    return p.clone().addScaledVector(right, 3.2).addScaledVector(fwd, 3.2);
  }

  update(dt: number, input: Input | null) {
    const p = this.group.position;
    const g = world.terrain.ground(p.x, p.z);
    const ease = (r: number) => 1 - Math.exp(-r * dt);
    let ctrlX = 0, ctrlY = 0, ctrlV = 0;

    switch (this.state) {
      case 'landed':
        this.velocity.set(0, 0, 0);
        p.y = g;
        this.deploy += (1 - this.deploy) * ease(4);
        this.thrust += (0 - this.thrust) * ease(2);
        break;

      case 'takeoff':
        p.y += (g + HOVER - p.y) * ease(1.6);
        this.deploy += (0 - this.deploy) * ease(2.5);
        this.thrust += (0.6 - this.thrust) * ease(4);
        if (p.y > g + HOVER - 0.3) this.state = 'flying';
        break;

      case 'flying': {
        if (input) {
          ctrlX = input.move.x;
          ctrlY = input.move.y;
          ctrlV = input.vertical;
        }
        this.yaw -= ctrlX * 1.5 * dt;
        const max = input?.boost ? BOOST : CRUISE;
        const fwd = new THREE.Vector3(Math.sin(this.yaw), 0, Math.cos(this.yaw));
        const want = fwd.multiplyScalar(ctrlY * max);
        want.y = ctrlV * CLIMB;
        this.velocity.lerp(want, ease(ctrlY !== 0 || ctrlV !== 0 ? 1.4 : 0.9));
        const prevY = p.y;
        p.addScaledVector(this.velocity, dt);
        p.x += this.drift.x * dt;
        p.z += this.drift.z * dt;
        // 높이 있는 막힌 원(줄기·탑) 아래로 낮게 날면 밀려나고, 비행 경계 밖이면 당겨진다.
        // 밀린 쪽으로 파고드는 속도는 없애 떨림을 막는다.
        this.correct(world.pushOut(p.x, p.z, p.y, 4));
        this.correct(world.boundsPull(p.x, p.z, dt));
        // 지붕은 위·아래로 뚫고 지나갈 수 없다
        const ry = world.roofClamp(p.x, p.z, p.y, prevY, 3);
        if (ry !== p.y) {
          p.y = ry;
          this.velocity.y = 0;
        }
        // 추격 중 천장: 위에 있으면 부드럽게 끌어내리고 더 오르지 못하게
        if (this.ceiling != null) {
          const top = world.terrain.ground(p.x, p.z) + this.ceiling;
          if (p.y > top) {
            p.y += (top - p.y) * ease(4);
            this.velocity.y = Math.min(0, this.velocity.y);
          }
        }
        const floor = world.terrain.ground(p.x, p.z) + MIN_CLEAR;
        if (p.y < floor) {
          p.y = floor;
          this.velocity.y = Math.max(0, this.velocity.y);
        }
        p.y = Math.min(p.y, 600);
        this.thrust += (0.35 + Math.abs(ctrlY) * (input?.boost ? 1 : 0.65) - this.thrust) * ease(5);
        break;
      }

      case 'landing': {
        this.velocity.x *= Math.exp(-3 * dt);
        this.velocity.z *= Math.exp(-3 * dt);
        p.x += this.velocity.x * dt;
        p.z += this.velocity.z * dt;
        const gg = world.terrain.ground(p.x, p.z);
        p.y = Math.max(gg, p.y - Math.max(1.2, (p.y - gg) * 1.4) * dt);
        this.deploy += (1 - this.deploy) * ease(3);
        this.thrust += (0.3 - this.thrust) * ease(3);
        if (p.y - gg < 0.02) {
          p.y = gg;
          this.state = 'landed';
        }
        break;
      }
    }

    this.updateCargo();

    // 자세 연출: 선회 시 롤, 상승/하강 시 피치, 공중에선 미세한 흔들림
    const airborne = this.state !== 'landed';
    const t = performance.now() / 1000;
    this.roll += (ctrlX * 0.55 - this.roll) * ease(4);
    this.pitch += (-ctrlV * 0.22 - ctrlY * 0.05 - this.pitch) * ease(4);
    this.body.rotation.set(this.pitch, 0, this.roll);
    this.body.position.y = BODY_Y + (airborne ? Math.sin(t * 2.1) * 0.08 : 0);
    this.group.rotation.y = this.yaw;

    // 다리: deploy 1 = 펼침, 0 = 뒤로 접어 동체에 수납
    for (const leg of this.legs) leg.rotation.x = (1 - this.deploy) * 1.5;

    // 엔진: 코어 발광 · 분사염 길이 · 글로우 · 지면 조명
    const flicker = 0.92 + Math.random() * 0.16;
    getMaterial('engineCore').emissiveIntensity = 1.2 + this.thrust * 8;
    for (const plume of this.plumes) {
      const mat = plume.material as THREE.ShaderMaterial;
      mat.uniforms.uThrust.value = this.thrust;
      mat.uniforms.uTime.value = t;
      plume.scale.set(1, 1, 0.15 + this.thrust * 1.1 * flicker);
      plume.visible = this.thrust > 0.03;
    }
    for (const glow of this.glows) {
      const s = (0.5 + this.thrust * 1.8) * flicker;
      glow.scale.set(s, s, 1);
      glow.material.opacity = Math.min(1, 0.1 + this.thrust);
    }
    this.engineLight.intensity = this.thrust * 25 * flicker;

    // 점멸등
    this.strobe.emissiveIntensity = t % 1.4 < 0.07 ? 12 : 0.05;
    const bk = Math.sin(t * 5) > 0.75 ? 6 : 0.1;
    for (const m of this.beacons) m.emissiveIntensity = bk;
    const wantLanding = airborne && this.altitude < 60 ? 70 : 0;
    this.landingLight.intensity += (wantLanding - this.landingLight.intensity) * ease(3);
  }
}

// ───────────────────────────────────────── helpers
function lathe(points: [number, number][], segments = 32) {
  return new THREE.LatheGeometry(points.map(([r, y]) => new THREE.Vector2(r, y)), segments);
}

/** 노즐에서 뒤로 갈수록 옅어지는 가산 혼합 분사염. */
function makePlumeMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
    uniforms: {
      uThrust: { value: 0 },
      uTime: { value: 0 },
      uInner: { value: 0 },
      uColor: { value: new THREE.Color(0x4fb8ff) },
      uCore: { value: new THREE.Color(0xe8f8ff) },
    },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      varying float vFres;
      void main() {
        vUv = uv;
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        vec3 n = normalize(normalMatrix * normal);
        vFres = abs(dot(n, normalize(-mv.xyz)));
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: /* glsl */ `
      uniform float uThrust; uniform float uTime; uniform float uInner;
      uniform vec3 uColor; uniform vec3 uCore;
      varying vec2 vUv; varying float vFres;
      void main() {
        // ConeGeometry의 v: 밑면(노즐) 0 → 꼭짓점(꼬리) 1
        // pow()의 밑이 보간 오차로 음수가 되면 NaN → 블룸이 화면 전체를 검게 번지게 하므로 반드시 clamp
        float along = clamp(1.0 - vUv.y, 0.0, 1.0);
        float fres = clamp(vFres, 0.0, 1.0);
        float fade = pow(along, 1.6);
        float bands = 0.75 + 0.25 * sin(vUv.y * 40.0 - uTime * 60.0);
        float a = clamp(fade * bands * pow(fres, 1.5) * clamp(uThrust * 1.4, 0.0, 1.0), 0.0, 1.0);
        vec3 col = mix(uColor, uCore, uInner);
        gl_FragColor = vec4(col * a * (2.0 + 2.0 * uInner), a);
      }`,
  });
}

function makeGlowTexture(): THREE.Texture {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const ctx = c.getContext('2d')!;
  const grd = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
  grd.addColorStop(0, 'rgba(255,255,255,1)');
  grd.addColorStop(0.25, 'rgba(160,220,255,0.6)');
  grd.addColorStop(1, 'rgba(0,80,160,0)');
  ctx.fillStyle = grd;
  ctx.fillRect(0, 0, 64, 64);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/** 동체 옆면 등록번호 + 경고 줄무늬 데칼. */
function makeDecalMaterial(text: string): THREE.MeshStandardMaterial {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 128;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#d4602c';
  for (let i = 0; i < 4; i++) {
    ctx.beginPath();
    ctx.moveTo(8 + i * 26, 100);
    ctx.lineTo(24 + i * 26, 28);
    ctx.lineTo(38 + i * 26, 28);
    ctx.lineTo(22 + i * 26, 100);
    ctx.fill();
  }
  ctx.fillStyle = '#23292f';
  ctx.font = 'bold 76px "Rajdhani", "Arial Narrow", sans-serif';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, 130, 66);
  ctx.font = 'bold 20px sans-serif';
  ctx.fillText('VELA OUTPOST · COURIER', 132, 112);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return new THREE.MeshStandardMaterial({
    map: tex,
    transparent: true,
    roughness: 0.5,
    metalness: 0.2,
    polygonOffset: true,
    polygonOffsetFactor: -2,
  });
}
