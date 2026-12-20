import * as THREE from 'three';
import { cloneMaterial, getMaterial, mesh } from '../assets/materials';
import type { FacilityDef } from './planets/types';
import { PAD_RADIUS, PAD_TOP, type Collider, type Terrain } from './terrain';

export interface Blinker {
  mat: THREE.MeshStandardMaterial;
  base: number;
  phase: number;
  speed: number;
  /** true면 켜짐/꺼짐, false면 부드럽게 맥동 */
  hard: boolean;
}

export interface Built {
  object: THREE.Object3D;
  colliders: Collider[];
  blinkers: Blinker[];
}

const CONTAINER_COLORS = [0x9a3b2a, 0x2f5d7a, 0xb08a3a, 0x4d5a3a];

/** 시설 하나를 만든다. GPU 자원 정리는 PlanetScene이 장면 그래프를 훑어 한다. */
export function buildFacility(def: FacilityDef, terrain: Terrain): Built {
  switch (def.kind) {
    case 'tower': return tower(def, terrain);
    case 'hangar': return hangar(def, terrain);
    case 'containers': return containers(def, terrain);
    case 'tanks': return tank(def, terrain);
    case 'antenna': return antenna(def, terrain);
    case 'floodlights': return floodlights(terrain);
  }
}

function tower(d: FacilityDef, t: Terrain): Built {
  const g = new THREE.Group();
  g.position.set(d.x, t.height(d.x, d.z), d.z);
  g.add(mesh(new THREE.CylinderGeometry(1.6, 2.2, 12, 12), 'concrete', { pos: [0, 6, 0] }));
  g.add(mesh(new THREE.CylinderGeometry(4.2, 3.2, 2.6, 8), 'structMetal', { pos: [0, 13.3, 0] }));
  g.add(mesh(new THREE.CylinderGeometry(4.25, 4.25, 0.9, 8, 1, true), 'windowLight', { pos: [0, 13.4, 0], shadow: false }));
  g.add(mesh(new THREE.CylinderGeometry(4.6, 4.6, 0.3, 8), 'structPaint', { pos: [0, 14.75, 0] }));
  g.add(mesh(new THREE.CylinderGeometry(0.08, 0.08, 5, 6), 'structMetal', { pos: [0, 17.4, 0] }));
  const mat = cloneMaterial('beaconRed');
  g.add(mesh(new THREE.SphereGeometry(0.25, 12, 8), mat, { pos: [0, 20, 0], shadow: false }));
  return { object: g, colliders: [{ x: d.x, z: d.z, r: 2.4 }], blinkers: [{ mat, base: 6, phase: 0, speed: 2.2, hard: true }] };
}

function hangar(d: FacilityDef, t: Terrain): Built {
  const g = new THREE.Group();
  g.position.set(d.x, t.height(d.x, d.z) - 0.3, d.z);
  g.rotation.y = d.rot ?? 0;
  const shell = mesh(new THREE.CylinderGeometry(9, 9, 18, 24, 1, true, -Math.PI / 2, Math.PI), getMaterial('structPaint').clone());
  shell.rotation.x = Math.PI / 2;
  (shell.material as THREE.MeshStandardMaterial).side = THREE.DoubleSide;
  g.add(shell);
  g.add(mesh(new THREE.CircleGeometry(9, 24, 0, Math.PI), 'structMetal', { pos: [0, 0, -9] }));
  g.add(mesh(new THREE.TorusGeometry(9, 0.35, 8, 24, Math.PI), 'structMetal', { pos: [0, 0, 9] }));
  g.add(mesh(new THREE.BoxGeometry(14, 0.25, 0.25), 'windowLight', { pos: [0, 6.5, 9.2], shadow: false }));
  const colliders: Collider[] = [];
  for (let i = -2; i <= 2; i++) {
    const lp = new THREE.Vector3(0, 0, i * 4).applyAxisAngle(new THREE.Vector3(0, 1, 0), g.rotation.y).add(g.position);
    colliders.push({ x: lp.x, z: lp.z, r: 8.6 });
  }
  return { object: g, colliders, blinkers: [] };
}

function containers(d: FacilityDef, t: Terrain): Built {
  const g = new THREE.Group();
  const geo = new THREE.BoxGeometry(2.4, 2.4, 6);
  const ry = d.rot ?? 0;
  const h = d.size ?? 1;
  const v = d.variant ?? 0;
  for (let k = 0; k < h; k++) {
    const mat = new THREE.MeshStandardMaterial({ color: CONTAINER_COLORS[(v + k) % 4], roughness: 0.7, metalness: 0.4 });
    g.add(mesh(geo, mat, { pos: [d.x, t.height(d.x, d.z) + 1.2 + k * 2.4, d.z], rot: [0, ry + k * 0.08, 0] }));
  }
  const dir = new THREE.Vector3(Math.sin(ry), 0, Math.cos(ry));
  const colliders = [-1.8, 0, 1.8].map((o) => ({ x: d.x + dir.x * o, z: d.z + dir.z * o, r: 1.6 }));
  return { object: g, colliders, blinkers: [] };
}

function tank(d: FacilityDef, t: Terrain): Built {
  const g = new THREE.Group();
  const y = t.height(d.x, d.z);
  const at = (dx: number, dy: number, dz: number): [number, number, number] => [d.x + dx, y + dy, d.z + dz];
  g.add(mesh(new THREE.CylinderGeometry(1.8, 1.8, 4.5, 20), 'structPaint', { pos: at(0, 2.6, 0) }));
  g.add(mesh(new THREE.SphereGeometry(1.8, 20, 10, 0, Math.PI * 2, 0, Math.PI / 2), 'structPaint', { pos: at(0, 4.85, 0) }));
  g.add(mesh(new THREE.CylinderGeometry(1.85, 1.85, 0.3, 20), 'hullAccent', { pos: at(0, 3.6, 0) }));
  for (let k = 0; k < 4; k++) {
    const a = (k / 4) * Math.PI * 2;
    g.add(mesh(new THREE.BoxGeometry(0.2, 0.8, 0.2), 'structMetal', { pos: at(Math.cos(a) * 1.4, 0.4, Math.sin(a) * 1.4) }));
  }
  return { object: g, colliders: [{ x: d.x, z: d.z, r: 2.0 }], blinkers: [] };
}

function antenna(d: FacilityDef, t: Terrain): Built {
  const g = new THREE.Group();
  g.position.set(d.x, t.height(d.x, d.z), d.z);
  g.add(mesh(new THREE.CylinderGeometry(0.25, 0.4, 7, 8), 'structMetal', { pos: [0, 3.5, 0] }));
  const dish = mesh(new THREE.SphereGeometry(2.6, 24, 12, 0, Math.PI * 2, 0, 0.9), getMaterial('structPaint').clone(), { pos: [0, 7.2, 0] });
  (dish.material as THREE.MeshStandardMaterial).side = THREE.DoubleSide;
  dish.rotation.set(Math.PI + 0.7, 0, 0.3);
  g.add(dish);
  const mat = cloneMaterial('padStripe');
  g.add(mesh(new THREE.SphereGeometry(0.18, 10, 8), mat, { pos: [0, 7.4, 0], shadow: false }));
  return { object: g, colliders: [{ x: d.x, z: d.z, r: 0.8 }], blinkers: [{ mat, base: 5, phase: 1, speed: 1.3, hard: false }] };
}

/** 착륙장 둘레 투광등 4기(위치는 착륙장 기준 고정). */
function floodlights(t: Terrain): Built {
  const g = new THREE.Group();
  const colliders: Collider[] = [];
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2 + 0.4;
    const x = Math.cos(a) * (PAD_RADIUS + 3);
    const z = Math.sin(a) * (PAD_RADIUS + 3);
    const y = t.height(x, z);
    g.add(mesh(new THREE.CylinderGeometry(0.12, 0.18, 6, 8), 'structMetal', { pos: [x, y + 3, z] }));
    const head = mesh(new THREE.BoxGeometry(0.9, 0.3, 0.5), 'windowLight', { pos: [x, y + 6.1, z], shadow: false });
    head.lookAt(0, PAD_TOP, 0);
    g.add(head);
    const spot = new THREE.PointLight(0xffd9a0, 6, 24, 1.8);
    spot.position.set(x * 0.92, y + 5.6, z * 0.92);
    g.add(spot);
    colliders.push({ x, z, r: 0.4 });
  }
  return { object: g, colliders, blinkers: [] };
}
