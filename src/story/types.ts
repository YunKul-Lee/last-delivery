/** 시나리오 데이터 형식. three·DOM과 무관한 순수 타입. */
export interface Line {
  speaker: string;
  text: string;
  /** 고르면 flag가 표식으로 남는다(lean:<결말>:<행성>는 행성당 하나). */
  choices?: { label: string; reply: string; flag?: string }[];
  /** 이 표식이 있을 때만 나오는 줄 */
  ifFlag?: string;
}

export type PropKind = 'crate' | 'dropzone' | 'terminal' | 'relay' | 'npc' | 'wreck' | 'key';

export interface PointDef {
  id: string;
  planet: string;
  x: number;
  z: number;
  radius: number;
  prompt: string;
  prop: PropKind;
  /** 상호작용했을 때 띄울 알림(선택). */
  doneText?: string;
  /** 자기 단계가 아니어도 늘 서 있다(예: 도르). */
  fixture?: boolean;
  /** 이 단계 id 동안, 또는 이 표식을 가진 뒤에도 서 있다(대화 중에 사라지지 않게). */
  standsWith?: string[];
  /** npc 모습. 없으면 유나. */
  look?: 'yuna' | 'miner' | 'scientist' | 'broker' | 'salvager' | 'archaeologist' | 'rhea' | 'child' | 'captain';
  /** 숨은 지점: 이 거리(m) 안에 들기 전엔 빛기둥·거리를 보이지 않는다(나침반엔 흐린 방향). */
  revealAt?: number;
}

export type Condition =
  | { kind: 'reach'; point: string }
  | { kind: 'interact'; point: string }
  | { kind: 'carry'; from: string; to: string; count: number }
  | { kind: 'landNear'; point: string }
  | { kind: 'landOnPad'; planet: string }
  | { kind: 'defeat'; encounter: string; count: number }
  /** 교전에 쫓기다 그 행성 착륙장에 내리면 끝(추격). */
  | { kind: 'escape'; encounter: string; planet: string }
  /** 지점 위에서 정지 비행으로 끌어올리면(salvaged) 들고, 그 행성 착륙장에 내리면 끝. 들고 있음은 저장하지 않는다. */
  | { kind: 'salvage'; point: string; planet: string; carryText: string; liftLine: Line }
  /** 섬을 건너 지점까지 가 상호작용하면 끝(잠입). landing: 기지 밖에 있을 때 안내할 착륙 지점. */
  | { kind: 'infiltrate'; point: string; landing: string }
  /** 운반차가 길 끝에 닿으면(escorted) 끝. 진행은 저장하지 않는다. */
  | { kind: 'escort'; escort: string };

export type ObjectiveStep = { id: string; kind: 'objective'; text: string; planet: string; condition: Condition };

export type Step =
  | { id: string; kind: 'say'; lines: Line[] }
  | ObjectiveStep
  | { id: string; kind: 'clue'; clue: string }
  | { id: string; kind: 'flag'; flag: string }
  | { id: string; kind: 'end' };

export interface ClueDef {
  id: string;
  name: string;
  description: string;
  /** 이 단서가 속한 행성(지도 정보 띠에 표시). 얻는 장소와 다를 수 있다. */
  planet: string;
}

/** 비행 교전 하나. 전투 수치는 src/combat/constants.ts에 있다. */
export interface EncounterDef {
  id: string;
  planet: string;
  drones: number;
  /** 착륙장 위 이 고도(m)를 넘으면 시작 */
  startAltitude: number;
  startLine: Line;
  /** orbit: 맴도는 드론(기본). chase: 뒤에서 쫓아오는 사냥꾼. */
  behavior?: 'orbit' | 'chase';
  /** 이 교전 동안 우주선과 적이 넘지 못하는 높이(지면 위 m). */
  ceiling?: number;
  /** 적 기체 모양. 기본 drone. */
  craft?: 'drone' | 'hunter' | 'raider';
  /** 추격 시작·재시도 위치 [x, z, yaw, 높이]. 없으면 행성 도착 지점. */
  origin?: [number, number, number, number];
  /** 아직 걷는 중일 때의 목표 줄. 있으면 우주선을 가리킨다. */
  footText?: string;
  /** 천장에 닿았을 때 안내 */
  ceilingText?: string;
  /** 추격 중 다른 곳에 내리려 할 때 안내 */
  landText?: string;
}

/** 구간 호위 하나: 운반차가 route를 달리고, 정해진 꼭짓점에서 멈춰 습격을 치른다. 수치는 src/game/escort.ts에 있다. */
export interface EscortDef {
  id: string;
  planet: string;
  /** [x, z] 꼭짓점. 첫 점에서 출발해 끝 점에 선다. */
  route: [number, number][];
  /** at: 멈추는 route 꼭짓점 번호(오름차순). */
  raids: { at: number; raiders: number; startLine: Line; clearLine?: Line }[];
  /** 운반차 체력이 처음 낮아졌을 때 */
  lowLine: Line;
}

/** 이야기 한 덩어리. 무대 행성에 도착했을 때 requires 표식을 다 가지고 있으면 시작한다. */
export interface Arc {
  id: string;
  planet: string;
  requires: string[];
  steps: Step[];
}

export interface Scenario {
  arcs: Arc[];
  points: PointDef[];
  clues: ClueDef[];
  encounters: EncounterDef[];
  escorts?: EscortDef[];
}

export type GameEvent =
  | { type: 'dialogueDone' }
  | { type: 'reached'; point: string }
  | { type: 'interacted'; point: string }
  | { type: 'landed'; planet: string; x: number; z: number }
  | { type: 'destroyed'; encounter: string }
  | { type: 'salvaged'; point: string }
  | { type: 'escorted'; escort: string };

export type RunnerOutput =
  | { type: 'say'; lines: Line[] }
  | { type: 'objective'; step: ObjectiveStep }
  | { type: 'clue'; clue: ClueDef }
  | { type: 'radio'; line: Line }
  | { type: 'save' }
  | { type: 'end'; arc: string };

export interface SaveState {
  version: 3;
  /** 진행 중인 아크. 없으면 null. */
  arc: string | null;
  /** 그 아크 안의 지금 단계 id */
  stepId: string | null;
  clues: string[];
  flags: string[];
  planet: string;
}
