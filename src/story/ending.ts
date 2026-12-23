import { ECHO, ECHO_CHOICE_STEP } from './echo';
import type { SaveState } from './types';

export type Ending = 'deliver' | 'expose' | 'deal';
const KINDS: Ending[] = ['deliver', 'expose', 'deal'];

export const ENDINGS: Record<Ending, { title: string; lines: string[] }> = {
  deliver: {
    title: '배송 완수',
    lines: ['함대는 빈 골짜기만 보고 돌아갔다.', '에코는 여전히 어느 지도에도 없다.', '한 달에 한 번, VX-07이 불빛을 찾아온다.', '마지막 배송은 아직 오지 않았다.'],
  },
  expose: {
    title: '폭로',
    lines: ['방송은 온 우주에 닿았고, 구조선이 왔다.', '에코는 다시 지도에 올랐다.', '헬리오스는 VX-07에 현상금을 걸었다.', '새 수배서에는 내 얼굴이 있다.'],
  },
  deal: {
    title: '거래',
    lines: ['계좌에는 평생 쓸 돈이 들어왔다.', '에코의 불빛은 그날 밤 모두 꺼졌다.', '헬리오스의 기록에 에코는 없다.', '레아의 이름도, 이제 어디에도 없다.'],
  },
};

/** 앞 행성에서 고른 쪽을 되짚는 문구. 순서가 이야기 순서다. */
const RECAP: [planet: string, text: Record<Ending, string>][] = [
  ['volcano', { deliver: '레아의 장부를 숨겨 두게 했다.', expose: '레아의 장부를 찍어 증거로 남겼다.', deal: '레아의 장부에 값을 매겼다.' }],
  ['jungle', { deliver: '옛 지도를 혼자만 알기로 했다.', expose: '옛 지도를 복사해 퍼뜨렸다.', deal: '옛 지도를 팔 생각을 했다.' }],
  ['station', { deliver: '레아의 이야기를 못 들은 걸로 했다.', expose: '수배서가 기업 짓이라고 퍼뜨렸다.', deal: '레아가 있는 곳의 값을 물었다.' }],
  ['ocean', { deliver: '아이들의 편지를 직접 전하기로 했다.', expose: '아이들의 편지를 방송에 내보냈다.', deal: '아이들의 편지에 값을 매겼다.' }],
  ['desert', { deliver: '항법 열쇠를 에코에만 쓰기로 했다.', expose: '항법 열쇠를 모두에게 공개했다.', deal: '항법 열쇠의 더 비싼 값을 떠올렸다.' }],
  ['belt', { deliver: '보급을 조용히 잇겠다고 했다.', expose: '에코를 온 우주에 알리자고 했다.', deal: '에코의 좌표에서 큰돈을 보았다.' }],
];

const leanOf = (flags: readonly string[], planet: string) => KINDS.find((k) => flags.includes(`lean:${k}:${planet}`)) ?? null;

/** 끝까지 본 결말. 아직이면 null. */
export function endingOf(flags: readonly string[]): Ending | null {
  return flags.includes('done:echo') ? leanOf(flags, 'echo') : null;
}

/** 마지막 선택 직전으로 되돌린 새 저장. 에코의 결과만 지우고 단서와 앞 행성 표식은 그대로 둔다. */
export function redoChoice(s: SaveState): SaveState {
  const gone = new Set(['done:echo', ...ECHO.arcs.map((a) => `done:arc:${a.id}`), ...KINDS.map((k) => `lean:${k}:echo`)]);
  return { ...s, arc: 'echo', stepId: ECHO_CHOICE_STEP, clues: [...s.clues], flags: s.flags.filter((f) => !gone.has(f)), planet: 'echo' };
}

/** 에코 하늘에 함대가 떠 있는지: 나타난 단계부터 배송 완수로 돌아갈 때까지. */
export function fleetShown(s: SaveState): boolean {
  if (s.arc === 'echo') {
    const ids = ECHO.arcs[0].steps.map((x) => x.id);
    return ids.indexOf(s.stepId ?? '') >= ids.indexOf('ec-fleet');
  }
  return s.flags.includes('done:arc:echo') && !s.flags.includes('done:arc:echo-deliver');
}

export function recap(flags: readonly string[]): { planet: string; text: string }[] {
  return RECAP.flatMap(([planet, text]) => {
    const k = leanOf(flags, planet);
    return k ? [{ planet, text: text[k] }] : [];
  });
}
