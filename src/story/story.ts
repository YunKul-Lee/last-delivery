import { BELT } from './belt';
import { CHAPTER1 } from './chapter1';
import { DUIN } from './duin';
import { ECHO } from './echo';
import { HALO } from './halo';
import { IGNIS } from './ignis';
import { THALASSA } from './thalassa';
import type { Scenario } from './types';
import { VERDANT } from './verdant';

/** 여러 이야기 부분을 하나의 시나리오로 잇는다. */
export function mergeScenarios(...parts: Scenario[]): Scenario {
  return {
    arcs: parts.flatMap((p) => p.arcs),
    points: parts.flatMap((p) => p.points),
    clues: parts.flatMap((p) => p.clues),
    encounters: parts.flatMap((p) => p.encounters),
    escorts: parts.flatMap((p) => p.escorts ?? []),
  };
}

/** 게임 전체 이야기. 아크 순서 = 목표 줄에 먼저 안내할 순서. */
export const STORY: Scenario = mergeScenarios(CHAPTER1, IGNIS, VERDANT, HALO, THALASSA, DUIN, BELT, ECHO);
