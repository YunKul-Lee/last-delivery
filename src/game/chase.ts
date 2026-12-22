import type { EncounterDef, ObjectiveStep, Step } from '../story/types';

type Pose = { x: number; y: number; z: number; yaw: number };

/** 우주선이 교전의 origin에서 이 거리(수평 m) 안이면 옮기지 않고 그 자리에서 시작한다. */
export const NEAR_ORIGIN = 150;

/**
 * 교전 시작점(패배 재시도 위치). 추격은 행성 도착 지점에서 시작한다 — 도착 무전 동안 어디까지 갔든,
 * 착륙장에 내렸다 다시 떴든 늘 같은 거리에서 쫓기게. 교전에 origin이 있으면 도착 지점 대신 그곳. 맴도는 교전은 지금 우주선 자리.
 */
export function chaseOrigin(
  def: Pick<EncounterDef, 'behavior' | 'origin'>,
  arrival: [number, number, number, number] | undefined,
  ship: Pose,
  ground: (x: number, z: number) => number,
): Pose {
  const from = def.origin ?? arrival;
  if (def.behavior !== 'chase' || !from) return ship;
  const [x, z, yaw, h] = from;
  if (def.origin && Math.hypot(ship.x - x, ship.z - z) < NEAR_ORIGIN) return ship;
  return { x, y: ground(x, z) + h, z, yaw };
}

/** 추격(escape) 직전 무전 동안에는 우주선을 제자리에 둔다(조종·착륙 막음). */
export function holdForChaseIntro(upcoming: ObjectiveStep | null, planet: string, combatActive: boolean, currentKind: Step['kind'] | undefined): boolean {
  return !combatActive && currentKind !== 'objective' && upcoming?.condition.kind === 'escape' && upcoming.planet === planet;
}
