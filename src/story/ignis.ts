import type { Scenario } from './types';

/**
 * 3. 이그니스 채굴장 — "채굴 노동자 파업". 1장이 끝나면 열린다.
 * 냉각 셀 운반(용암 우회) → 펌프 재가동(근처 착륙 → 단말기) → 착륙장 복귀 → 도르의 장부 → 선택(결말 표식) → 단서.
 */
export const IGNIS: Scenario = {
  encounters: [],
  clues: [{ id: 'ledger', name: '레아의 보급품 장부', description: '레아 칸이 이그니스에서 몰래 사 간 보급품 기록', planet: 'volcano' }],
  points: [
    { id: 'ig-cell', planet: 'volcano', x: -6, z: -22, radius: 2.6, prompt: '냉각 셀 집기', prop: 'crate' },
    { id: 'ig-camp', planet: 'volcano', x: 8, z: -52, radius: 3.2, prompt: '냉각 셀 내려놓기', prop: 'dropzone' },
    { id: 'ig-pump-site', planet: 'volcano', x: 160, z: 95, radius: 45, prompt: '펌프장 근처에 착륙', prop: 'relay' },
    { id: 'ig-pump-term', planet: 'volcano', x: 164, z: 95, radius: 2.4, prompt: '냉각 펌프 재가동', prop: 'terminal' },
    { id: 'ig-dor', planet: 'volcano', x: -12, z: -20, radius: 2.4, prompt: '도르와 이야기', prop: 'npc', look: 'miner', fixture: true },
  ],
  arcs: [
    {
      id: 'ignis',
      planet: 'volcano',
      requires: ['done:arc:ch1'],
      steps: [
        {
          id: 'ig-intro',
          kind: 'say',
          lines: [
            { speaker: '도르', text: '착륙장 C, 들려요? 광부 대표 도르 마텐입니다.' },
            { speaker: '도르', text: '헬리오스가 파업을 꺾겠다고 냉각수를 끊었어요.' },
            {
              speaker: '도르',
              text: '갱도가 과열되고 있어요. 좀 도와줄 수 있어요?',
              choices: [
                { label: '도울게요', reply: '고마워요. 그 말 기다렸어요.' },
                { label: '얼마 줘요?', reply: '파업 중이라 빈털터리예요. 그래도 부탁해요.' },
              ],
            },
            { speaker: '도르', text: '냉각 셀 세 개를 캠프 입구로 날라 줘요.' },
            { speaker: '도르', text: '용암 조심해요. 서쪽에 걸어서 건널 틈이 있어요.' },
          ],
        },
        { id: 'ig-cells', kind: 'objective', text: '냉각 셀 운반', planet: 'volcano', condition: { kind: 'carry', from: 'ig-cell', to: 'ig-camp', count: 3 } },
        {
          id: 'ig-pump-brief',
          kind: 'say',
          lines: [
            { speaker: '도르', text: '셀은 됐어요. 이제 분화구 옆 펌프가 문제예요.' },
            { speaker: '하로', text: '펌프장 좌표를 표시했습니다. 비행으로 이동하세요.' },
          ],
        },
        { id: 'ig-pump-land', kind: 'objective', text: '펌프장 근처에 착륙', planet: 'volcano', condition: { kind: 'landNear', point: 'ig-pump-site' } },
        { id: 'ig-pump', kind: 'objective', text: '냉각 펌프 재가동', planet: 'volcano', condition: { kind: 'interact', point: 'ig-pump-term' } },
        {
          id: 'ig-pump-done',
          kind: 'say',
          lines: [
            { speaker: '도르', text: '물이 돈다! 갱도 온도가 내려가고 있어요.' },
            { speaker: '도르', text: '착륙장으로 와요. 보여 줄 게 있어요.' },
          ],
        },
        { id: 'ig-return', kind: 'objective', text: '착륙장 C로 복귀', planet: 'volcano', condition: { kind: 'landOnPad', planet: 'volcano' } },
        { id: 'ig-meet', kind: 'objective', text: '도르와 이야기', planet: 'volcano', condition: { kind: 'interact', point: 'ig-dor' } },
        {
          id: 'ig-ledger-talk',
          kind: 'say',
          lines: [
            { speaker: '도르', text: '레아 칸 알죠? 몇 달 동안 여기 드나들었어요.' },
            { speaker: '도르', text: '장부에 없는 보급품을 잔뜩 사 갔죠. 이거예요.' },
            {
              speaker: '도르',
              text: '회사가 알면 가만 안 둘 거예요. 어떻게 할래요?',
              choices: [
                { label: '아무도 못 보게 숨겨 두세요', reply: '알겠어요. 우리 입은 무거워요.', flag: 'lean:deliver:volcano' },
                { label: '사진을 찍어 둘게요. 증거가 될 거예요', reply: '좋아요. 언젠가 쓸모가 있겠죠.', flag: 'lean:expose:volcano' },
                { label: '헬리오스가 비싸게 사겠네요', reply: '…농담이었으면 좋겠네요.', flag: 'lean:deal:volcano' },
              ],
            },
          ],
        },
        { id: 'ig-ledger', kind: 'clue', clue: 'ledger' },
        {
          id: 'ig-haro',
          kind: 'say',
          lines: [
            { speaker: '하로', text: '기록에는 남기지 않겠습니다.', ifFlag: 'lean:deliver:volcano' },
            { speaker: '하로', text: '사본은 제 쪽에도 보관하죠.', ifFlag: 'lean:expose:volcano' },
            { speaker: '하로', text: '…그 말은 못 들은 걸로 하겠습니다.', ifFlag: 'lean:deal:volcano' },
            { speaker: '하로', text: '레아가 여기까지 왔었군요. 계속 따라가 보죠.' },
          ],
        },
        { id: 'ig-done', kind: 'flag', flag: 'done:volcano' },
        { id: 'ig-end', kind: 'end' },
      ],
    },
  ],
};
