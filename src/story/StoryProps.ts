import * as THREE from 'three';
import type { MaterialId } from '../assets/manifest';
import { mesh, recolor } from '../assets/materials';
import { Player } from '../entities/Player';
import { SEA_LEVEL } from '../world/planets/oceanLayout';
import { world } from '../world/world';
import type { PointDef, PropKind } from './types';

const BEACON_HEIGHT = 60;
/** 아이는 같은 우주복 모델을 줄여 쓴다. */
const CHILD_SCALE = 0.7;

type Look = NonNullable<PointDef['look']>;
/** npc 모습별 색 바꿈(기본 우주복 모델 하나를 다른 색으로). */
export const LOOKS: Record<Look, Partial<Record<MaterialId, MaterialId>>> = {
  yuna: { armorWhite: 'armorYuna', suitAccent: 'suitYunaAccent' },
  miner: { armorWhite: 'armorMiner', suitAccent: 'suitMinerAccent' },
  scientist: { armorWhite: 'armorScientist', suitAccent: 'suitScientistAccent' },
  broker: { armorWhite: 'armorBroker', suitAccent: 'suitBrokerAccent' },
  salvager: { armorWhite: 'armorSalvager', suitAccent: 'suitSalvagerAccent' },
  rhea: { armorWhite: 'armorRhea', suitAccent: 'suitRheaAccent' },
  child: { armorWhite: 'armorChild', suitAccent: 'suitChildAccent' },
  captain: { armorWhite: 'armorCaptain', suitAccent: 'suitCaptainAccent' },
  archaeologist: { armorWhite: 'armorArchaeologist', suitAccent: 'suitArchaeologistAccent' },
};

/** 목표 위치에 세우는 세로 빛기둥(가산 혼합, 위로 갈수록 옅어짐). */
function beaconMaterial() {
  return new THREE.ShaderMaterial({
    uniforms: { uTime: { value: 0 }, uColor: { value: new THREE.Color(0xffb054) } },
    vertexShader: /* glsl */ `
      varying vec2 vUv; varying float vDist; varying float vFacing;
      void main() {
        vUv = uv;
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        vDist = length(mv.xyz);
        vFacing = abs(dot(normalize(normalMatrix * normal), normalize(-mv.xyz)));
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: /* glsl */ `
      uniform float uTime; uniform vec3 uColor; varying vec2 vUv; varying float vDist; varying float vFacing;
      void main() {
        float fade = pow(clamp(1.0 - vUv.y, 0.0, 1.0), 1.6);
        float pulse = 0.55 + 0.25 * sin(uTime * 3.0 - vUv.y * 8.0);
        float edge = pow(clamp(vFacing, 0.0, 1.0), 2.0);
        float near = smoothstep(6.0, 40.0, vDist);
        gl_FragColor = vec4(uColor * 0.9 * fade * pulse * edge * near, 1.0);
      }`,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
  });
}

/**
 * 시나리오 지점의 3D 소품(상자·놓는 곳·단말기·중계기·유나)과 목표 빛기둥.
 * 지오메트리는 종류별로 한 번 만들어 공유하고, npc는 모습별로 처음 필요할 때 한 번 만들어 붙였다 뗀다.
 * group은 게임 장면에 한 번 붙여 두고 sync로 내용만 바꾼다.
 */
export class StoryProps {
  readonly group = new THREE.Group();
  private geos = new Map<string, THREE.BufferGeometry>();
  private live = new Map<string, THREE.Object3D>();
  private key = '';
  private beacon: THREE.Mesh;
  private beaconMat = beaconMaterial();
  private npcs = new Map<Look, Player>();

  constructor() {
    this.beacon = new THREE.Mesh(this.geo('beacon', () => new THREE.CylinderGeometry(0.7, 0.7, BEACON_HEIGHT, 20, 1, true).translate(0, BEACON_HEIGHT / 2, 0)), this.beaconMat);
    this.beacon.frustumCulled = false;
    this.beacon.visible = false;
    this.group.add(this.beacon);
  }

  /** 보일 지점과 빛기둥 위치를 맞춘다. 목록이 같으면 아무것도 하지 않는다. */
  sync(points: PointDef[], target: { x: number; z: number } | null) {
    const key = points.map((p) => p.id).join(',') + '|' + (target ? `${target.x.toFixed(1)},${target.z.toFixed(1)}` : '');
    if (key === this.key) return;
    this.key = key;
    const want = new Set(points.map((p) => p.id));
    for (const [id, obj] of this.live) {
      if (!want.has(id)) {
        this.group.remove(obj);
        this.live.delete(id);
      }
    }
    for (const p of points) {
      if (this.live.has(p.id)) continue;
      const obj = p.prop === 'npc' ? this.npc(p).group : this.build(p.prop, p.radius);
      obj.position.set(p.x, world.terrain.ground(p.x, p.z), p.z);
      if (p.prop === 'npc') this.npc(p).placeAt(p.x, p.z, Math.PI);
      this.group.add(obj);
      this.live.set(p.id, obj);
    }
    this.beacon.visible = !!target;
    if (target) this.beacon.position.set(target.x, world.terrain.ground(target.x, target.z), target.z);
  }

  update(dt: number, t: number, playerPos: THREE.Vector3) {
    this.beaconMat.uniforms.uTime.value = t;
    for (const n of this.npcs.values()) {
      if (!n.group.parent) continue;
      n.faceTowards(playerPos.x, playerPos.z, dt);
      n.idle(dt);
    }
    const blink = Math.sin(t * 4) > 0.2;
    for (const obj of this.live.values()) if (obj.userData.light) (obj.userData.light as THREE.Object3D).visible = blink;
    for (const obj of this.live.values()) if (obj.userData.spin) (obj.userData.spin as THREE.Object3D).rotation.y = t * 0.8;
  }

  dispose() {
    this.sync([], null);
    for (const g of this.geos.values()) g.dispose();
    this.geos.clear();
    this.beaconMat.dispose();
    for (const n of this.npcs.values()) n.group.traverse((o) => (o as THREE.Mesh).geometry?.dispose());
    this.npcs.clear();
  }

  private npc(p: PointDef): Player {
    const look = p.look ?? 'yuna';
    let n = this.npcs.get(look);
    if (!n) {
      n = new Player();
      recolor(n.group, LOOKS[look]);
      if (look === 'child') n.group.scale.setScalar(CHILD_SCALE);
      this.npcs.set(look, n);
    }
    return n;
  }

  private geo(name: string, make: () => THREE.BufferGeometry) {
    let g = this.geos.get(name);
    if (!g) this.geos.set(name, (g = make()));
    return g;
  }

  /** 인양 원 색: 조건을 만족하는 동안 청록. */
  setWreckOk(ok: boolean) {
    for (const obj of this.live.values()) {
      const okRing = obj.userData.okRing as THREE.Object3D | undefined;
      if (okRing) okRing.visible = ok;
    }
  }

  private build(kind: PropKind, radius = 1): THREE.Object3D {
    const g = new THREE.Group();
    switch (kind) {
      case 'crate': {
        const body = this.geo('crate', () => new THREE.BoxGeometry(0.7, 0.52, 0.7).translate(0, 0.26, 0));
        const trim = this.geo('crateTrim', () => new THREE.BoxGeometry(0.72, 0.06, 0.72));
        for (const [x, z, y, r] of [[0, 0, 0, 0.1], [0.78, 0.1, 0, -0.2], [0.35, 0.05, 0.52, 0.35]] as const) {
          const c = new THREE.Group();
          c.position.set(x, y, z);
          c.rotation.y = r;
          c.add(mesh(body, 'crateBody'), mesh(trim, 'crateTrim', { pos: [0, 0.4, 0] }));
          g.add(c);
        }
        break;
      }
      case 'dropzone': {
        const ring = this.geo('dropRing', () => new THREE.RingGeometry(1.5, 1.75, 48).rotateX(-Math.PI / 2));
        g.add(mesh(ring, 'padWarn', { pos: [0, 0.05, 0], shadow: false }));
        g.add(mesh(this.geo('pallet', () => new THREE.BoxGeometry(1.3, 0.14, 1.1).translate(0, 0.07, 0)), 'structMetal'));
        break;
      }
      case 'terminal': {
        g.add(mesh(this.geo('termBody', () => new THREE.BoxGeometry(0.55, 1.1, 0.4).translate(0, 0.55, 0)), 'structPaint'));
        const screen = this.geo('termScreen', () => new THREE.PlaneGeometry(0.42, 0.3).rotateX(-0.6));
        g.add(mesh(screen, 'terminalScreen', { pos: [0, 1.05, 0.12], shadow: false }));
        g.add(mesh(this.geo('termBase', () => new THREE.BoxGeometry(0.75, 0.08, 0.6)), 'structMetal', { pos: [0, 0.04, 0] }));
        break;
      }
      case 'wreck': {
        // 수면 위 빛 고리(반경 = 지점 radius). 바닥(0)보다 낮은 수면에 맞춘다.
        const ring = this.geo(`wreckRing${radius}`, () => new THREE.RingGeometry(radius - 0.6, radius, 64).rotateX(-Math.PI / 2));
        g.add(mesh(ring, 'padWarn', { pos: [0, SEA_LEVEL + 0.6, 0], shadow: false }));
        const okRing = mesh(ring, 'neonCyan', { pos: [0, SEA_LEVEL + 0.65, 0], shadow: false });
        okRing.visible = false;
        g.userData.okRing = okRing;
        g.add(okRing);
        break;
      }
      case 'key': {
        // 제단 위에 떠서 도는 열쇠: 금빛 고리 안의 빛나는 결정
        const key = new THREE.Group();
        key.position.y = 1.45;
        key.add(mesh(this.geo('keyRing', () => new THREE.TorusGeometry(0.34, 0.045, 8, 32)), 'crateTrim'));
        key.add(mesh(this.geo('keyCore', () => new THREE.OctahedronGeometry(0.17, 0).scale(1, 1.5, 1)), 'neonCyan', { shadow: false }));
        g.userData.spin = key;
        g.add(key);
        break;
      }
      case 'relay': {
        g.add(mesh(this.geo('mast', () => new THREE.CylinderGeometry(0.16, 0.28, 10, 10).translate(0, 5, 0)), 'structMetal'));
        g.add(mesh(this.geo('mastBase', () => new THREE.BoxGeometry(2.2, 0.6, 2.2).translate(0, 0.3, 0)), 'concrete'));
        const dish = this.geo('dish', () => new THREE.SphereGeometry(1.5, 24, 10, 0, Math.PI * 2, 0, Math.PI * 0.32).rotateX(-Math.PI / 2 - 0.5));
        g.add(mesh(dish, 'structPaint', { pos: [0, 7.6, 0.25] }));
        const light = mesh(this.geo('relayLight', () => new THREE.SphereGeometry(0.14, 10, 8)), 'beaconRed', { pos: [0, 10.15, 0], shadow: false });
        g.userData.light = light;
        g.add(light);
        break;
      }
    }
    return g;
  }
}

