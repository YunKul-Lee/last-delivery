import type * as THREE from 'three';
import type { MaterialId } from '../../assets/manifest';
import type { StealthLayout } from '../../game/stealth';
import type { Island } from '../islands';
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

/** 이야기 진행에 따라 바뀌는 무대 상태(파편대: 탐조등·경보·다리, 에코: 함대). */
export interface StageState {
  /** 탐조등 시계(초). 판정(StealthRun)과 같은 값 */
  time: number;
  lampsOn: boolean;
  alarm: boolean;
  gateOpen: boolean;
  /** 에코: 하늘에 헬리오스 함대가 떠 있는지 */
  fleet?: boolean;
}

export interface ExtrasHandle {
  stage?(s: StageState): void;
  /** camera: 카메라를 따라다니는 요소(바다·비)용. */
  update?(t: number, camera?: THREE.Camera): void;
  dispose?(): void;
}

/** 행성 하나의 모든 것. 새 행성 = 이 데이터 하나. */
export interface PlanetDef {
  id: string;
  /** HUD 위치명 */
  name: string;
  /** HUD 부제 */
  subtitle: string;
  /** 배경이 밝은 행성: HUD 글자를 진한 그림자와 밝은 색으로 그린다. */
  bright?: boolean;
  /** 재생은 오디오 시스템이 생기면 */
  bgm?: string;
  sky: { top: number; horizon: number; sunColor: number; sunDir: [number, number, number]; starOpacity: number; /** 발아래 하늘에도 별을 둔다(떠 있는 섬) */ starsBelow?: boolean };
  fog: { color: number; near: number; far: number };
  light: {
    sunColor: number; sunIntensity: number;
    hemiSky: number; hemiGround: number; hemiIntensity: number;
    envIntensity: number; envFloor: number;
  };
  terrain: TerrainParams;
  /** 'none'이면 지형 판을 짓지 않는다(extras가 바닥을 그림). 기본 'terrain'. */
  ground?: 'terrain' | 'none';
  /** 지형 판의 중심·한 변(m)·칸 수. 기본은 원점 중심 900m, 220칸. */
  groundPlate?: { x: number; z: number; size: number; segments: number };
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
  /** 워프 도착(airborne) 위치 [x, z, yaw, 지면 위 높이]. 없으면 spawn.ship 상공. */
  arrival?: [number, number, number, number];
  /** 비행 경계 반경(m, 원점 기준). 밖으로 나가면 밀려 돌아온다. */
  bounds?: number;
  /** 선체 가장자리 반경. 그 밖에는 착륙할 수 없고 걸어서 못 나간다. */
  edge?: number;
  /** 축 정렬 직사각형 지붕(중심·폭 x·깊이 z·지면 위 높이). 위·아래로 뚫고 지나갈 수 없고 위에 착륙할 수 없다. */
  roofs?: { x: number; z: number; w: number; d: number; height: number }[];
  /** 걷기·착륙할 수 있는 갑판(축 정렬 직사각형: 중심·폭 x·깊이 z)의 합. 없으면 제한 없음. 밖은 물. */
  decks?: { x: number; z: number; w: number; d: number }[];
  /** 중력(m/s²). 없으면 기본(walker.ts GRAVITY). */
  gravity?: number;
  /** 허공에 떠 있는 섬들. 있으면 terrain 대신 이것이 바닥이고, 섬 밖은 떨어지는 허공이다. */
  islands?: Island[];
  /** 섬 위 도보의 다시 서는 자리와 탐조등. islands와 함께 쓴다. */
  stealth?: StealthLayout;
  /** 있으면 이 원들 안에만 착륙할 수 있다. */
  landingZones?: { x: number; z: number; r: number }[];
  /** 착륙 구역 밖에서 내리려 할 때 안내 */
  landingDenied?: string;
  /** 이 행성에만 있는 요소(물, 오로라 등) */
  extras?: (ctx: ExtrasContext) => ExtrasHandle;
}
