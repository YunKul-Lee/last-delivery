import { CONTAINER_SPOT, SALVAGER_SPOT, WRECK } from '../world/planets/oceanLayout';
import type { Scenario } from './types';

/**
 * 6. 탈라사 — "침몰선 인양". 할로가 끝나면 열린다.
 * 도착 무전 → 착륙장 → 인양꾼 → 폭풍 속 정지 비행 인양 → 매단 채 귀환 → 컨테이너를 열면 에코 아이들의 편지 → 선택(결말 표식) → 단서.
 */
export const THALASSA: Scenario = {
  encounters: [],
  clues: [
    {
      id: 'letters',
      name: '에코 아이들의 편지 컨테이너',
      description: '에코의 아이들이 "레아 언니"에게 쓴 답장들. 에코에는 아이들이 산다.',
      planet: 'ocean',
    },
  ],
  points: [
    { id: 'th-salvager', planet: 'ocean', x: SALVAGER_SPOT.x, z: SALVAGER_SPOT.z, radius: 2.4, prompt: '인양꾼과 이야기', prop: 'npc', look: 'salvager' },
    { id: 'th-wreck', planet: 'ocean', x: WRECK.x, z: WRECK.z, radius: 12, prompt: '침몰선 위에서 인양하세요', prop: 'wreck' },
    { id: 'th-container', planet: 'ocean', x: CONTAINER_SPOT.x, z: CONTAINER_SPOT.z, radius: 2.4, prompt: '컨테이너 열기', prop: 'crate' },
  ],
  arcs: [
    {
      id: 'thalassa',
      planet: 'ocean',
      requires: ['done:arc:halo'],
      steps: [
        {
          id: 'th-intro',
          kind: 'say',
          lines: [
            { speaker: '하로', text: '탈라사예요. 폭풍 경보가 떠 있네요.' },
            { speaker: '하로', text: '수상 도시 마레, 레아가 자주 들른 곳이에요.' },
            { speaker: '하로', text: '도시 착륙장에 내려요. 바람 조심하고요.' },
          ],
        },
        { id: 'th-land', kind: 'objective', text: '수상 도시 착륙장에 내리세요', planet: 'ocean', condition: { kind: 'landOnPad', planet: 'ocean' } },
        { id: 'th-salvager', kind: 'objective', text: '인양꾼과 이야기', planet: 'ocean', condition: { kind: 'interact', point: 'th-salvager' } },
        {
          id: 'th-salvager-talk',
          kind: 'say',
          lines: [
            { speaker: '오르테', text: '그 배… VX-07이잖아. 레아는?' },
            { speaker: '오르테', text: '며칠 전 표식 없는 화물선이 가라앉았어.' },
            { speaker: '오르테', text: '레아 배랑 같은 항로를 타던 배였지.' },
            {
              speaker: '오르테',
              text: '배로는 이 폭풍을 못 뚫어. 네 윈치라면 몰라도.',
              choices: [
                { label: '제가 건져 올게요', reply: '침몰선 위에서 낮게 버텨. 바람에 밀리지 말고.' },
                { label: '뭐가 실려 있는데요?', reply: '모르지. 그러니 건져 봐야지.' },
              ],
            },
          ],
        },
        {
          id: 'th-salvage',
          kind: 'objective',
          text: '침몰선 위에서 인양하세요',
          planet: 'ocean',
          condition: {
            kind: 'salvage',
            point: 'th-wreck',
            planet: 'ocean',
            carryText: '컨테이너를 수상 도시로 가져가세요',
            liftLine: { speaker: '하로', text: '올라왔어요! 도시로 돌아가요.' },
          },
        },
        { id: 'th-open', kind: 'objective', text: '컨테이너 열기', planet: 'ocean', condition: { kind: 'interact', point: 'th-container' } },
        {
          id: 'th-letters',
          kind: 'say',
          lines: [
            { speaker: '오르테', text: '보급품이 아니네. 전부… 편지야.' },
            { speaker: '하로', text: '받는 사람이 다 "레아 언니"예요.' },
            { speaker: '하로', text: '"약 고마워요. 동생이 다 나았어요."' },
            { speaker: '오르테', text: '그림도 있어. 집이랑, 별 하나.' },
            { speaker: '하로', text: '에코엔… 아이들이 살고 있었어요.' },
            {
              speaker: '오르테',
              text: '레아가 받아 오던 답장이겠지. 어쩔 거야?',
              choices: [
                { label: '이 편지, 내가 에코로 가져갈게요', reply: '레아가 하던 대로네. 조심해.', flag: 'lean:deliver:ocean' },
                { label: '이 편지들, 방송에 내보내요', reply: '온 우주가 읽게 되겠군.', flag: 'lean:expose:ocean' },
                { label: '헬리오스라면 값을 쳐주겠죠', reply: '…아이들 편지를? 네 맘대로 해.', flag: 'lean:deal:ocean' },
              ],
            },
          ],
        },
        { id: 'th-clue', kind: 'clue', clue: 'letters' },
        {
          id: 'th-haro',
          kind: 'say',
          lines: [
            { speaker: '하로', text: '답장, 꼭 전해 줘요. 레아 대신에요.', ifFlag: 'lean:deliver:ocean' },
            { speaker: '하로', text: '사본을 떠 둘게요. 다들 읽어야 해요.', ifFlag: 'lean:expose:ocean' },
            { speaker: '하로', text: '…그 편지로 돈을 받겠다고요?', ifFlag: 'lean:deal:ocean' },
            { speaker: '하로', text: '레아가 왜 거기 갔는지 이제 알겠어요.' },
          ],
        },
        { id: 'th-done', kind: 'flag', flag: 'done:ocean' },
        { id: 'th-end', kind: 'end' },
      ],
    },
  ],
};
