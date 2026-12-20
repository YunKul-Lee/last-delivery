import type * as THREE from 'three';
import type { MaterialId } from '../../assets/manifest';
import type { Terrain, TerrainParams } from '../terrain';

export type FacilityKind = 'tower' | 'hangar' | 'containers' | 'tanks' | 'antenna' | 'floodlights';

export interface FacilityDef {
  kind: FacilityKind;
  x: number;
  z: number;
  rot?: number;
  /** containers: 쌓는 층 수 */
  size?: number;
  /** containers: 색 변형 번호 */
  variant?: number;
}

/** 시작 위치가 시설 안에 들어가지 않는지 검사할 때 쓰는 대략적인 반경(m). floodlights는 착륙장 둘레라 0. */
export const FACILITY_RADIUS: Record<FacilityKind, number> = {
  tower: 2.4, hangar: 9, containers: 3.5, tanks: 2.0, antenna: 0.8, floodlights: 0,
};

export interface SkyBodyDef {
  dir: [number, number, number];
  radius: number;
  color: number;
  /** 어두운 면이 완전히 검지 않게 */
  emissive?: number;
  ring?: { inner: number; outer: number; color: number; opacity: number; tilt: [number, number, number] };
  /** 천체 그룹 자체 기울기(z축) */
  roll?: number;
}

export interface ExtrasContext {
  group: THREE.Group;
  terrain: Terrain;
  def: PlanetDef;
}

export interface ExtrasHandle {
  update?(t: number): void;
  dispose?(): void;
}

/** 행성 하나의 모든 것. 새 행성 = 이 데이터 하나. */
export interface PlanetDef {
  id: string;
  /** HUD 위치명 */
  name: string;
  /** HUD 부제 */
  subtitle: string;
  /** 재생은 오디오 시스템이 생기면 */
  bgm?: string;
  sky: { top: number; horizon: number; sunColor: number; sunDir: [number, number, number]; starOpacity: number };
  fog: { color: number; near: number; far: number };
  light: {
    sunColor: number; sunIntensity: number;
    hemiSky: number; hemiGround: number; hemiIntensity: number;
    envIntensity: number; envFloor: number;
  };
  terrain: TerrainParams;
  groundMaterial: MaterialId;
  rockMaterial: MaterialId;
  rockCount: number;
  skyBodies: SkyBodyDef[];
  facilities: FacilityDef[];
  /** [x, z, yaw] */
  spawn: { player: [number, number, number]; ship: [number, number, number] };
  /**
   * 걸어 들어갈 수 없고 착륙할 수 없는 원(용암, 거대 식물 줄기 등). 충돌체로도 들어간다.
   * height가 있으면 지면에서 그 높이까지 서 있는 기둥이라 낮게 나는 우주선도 밀어낸다(world.pushOut).
   */
  hazards?: { x: number; z: number; r: number; height?: number }[];
  /** 이 행성에만 있는 요소(물, 오로라 등) */
  extras?: (ctx: ExtrasContext) => ExtrasHandle;
}
