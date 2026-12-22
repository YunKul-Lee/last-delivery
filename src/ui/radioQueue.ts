import type { Line } from '../story/types';

export interface Entry {
  line: Line;
  /** 끼어든 무전인지(이야기 대사가 아님) */
  radio?: boolean;
}

/** 무전 한 줄을 맨 앞에 끼운다. replace면 아직 남은 앞선 무전은 버린다(상황이 바뀌어 낡은 말). */
export function interrupt(queue: Entry[], line: Line, replace: boolean): Entry[] {
  return [{ line, radio: true }, ...(replace ? queue.filter((e) => !e.radio) : queue)];
}
