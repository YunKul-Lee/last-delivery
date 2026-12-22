/** 빛을 가리는 바위. top은 월드 높이. */
export interface Cover {
  x: number;
  z: number;
  r: number;
  top: number;
}

/** 탐조등 하나. 바닥의 빛 원이 from↔to를 오간다(period초에 한 번 왕복). */
export interface Lamp {
  /** 비추는 섬 */
  island: string;
  from: [number, number];
  to: [number, number];
  r: number;
  period: number;
  /** 0~1: 시작 위치를 주기의 이만큼 앞당긴다 */
  phase: number;
  /** 광원 [x, y, z] */
  source: [number, number, number];
}
