import { CHASE_CEILING } from '../world/planets/station';
import type { Scenario } from './types';

/**
 * 5. 할로 정거장 — "밀수와 현상금". 베르단트가 끝나면 열린다.
 * 도착 무전 → 사냥꾼 추격(도킹 베이 착륙장에 내리면 끝) → 갑판을 걸어 정보상 → 선택(결말 표식) → 단서.
 * VX-07은 레아의 배라 사냥꾼들이 플레이어를 레아로 알고 쫓는다.
 */
export const HALO: Scenario = {
  encounters: [
    {
      id: 'halo-hunters',
      planet: 'station',
      drones: 3,
      startAltitude: 0,
      behavior: 'chase',
      ceiling: CHASE_CEILING,
      craft: 'hunter',
      startLine: { speaker: '사냥꾼', text: 'VX-07 확인. 현상금 대상이다.' },
    },
  ],
  clues: [
    {
      id: 'bounty',
      name: '레아의 현상금 수배서',
      description: '헬리오스가 레아 칸에게 건 현상금 수배서. 레아는 기업에 쫓기고 있었다.',
      planet: 'station',
    },
  ],
  points: [{ id: 'hl-broker', planet: 'station', x: -28, z: -24, radius: 2.4, prompt: '정보상과 이야기', prop: 'npc', look: 'broker' }],
  arcs: [
    {
      id: 'halo',
      planet: 'station',
      requires: ['done:arc:verdant'],
      steps: [
        {
          id: 'hl-intro',
          kind: 'say',
          lines: [
            { speaker: '하로', text: '할로 정거장입니다. 밀수꾼들이 모이는 곳이죠.' },
            { speaker: '하로', text: '레아가 여기 들른 기록이 있어요.' },
            { speaker: '하로', text: '도킹 베이 7에 자리를 요청할게요.' },
          ],
        },
        {
          id: 'hl-chase',
          kind: 'objective',
          text: '도킹 베이로 피하세요',
          planet: 'station',
          condition: { kind: 'escape', encounter: 'halo-hunters', planet: 'station' },
        },
        {
          id: 'hl-docked',
          kind: 'say',
          lines: [
            { speaker: '하로', text: '…따돌렸네요. 괜찮으세요?' },
            {
              speaker: '하로',
              text: '저 사람들, 이 배를 레아로 알고 쫓아왔어요.',
              choices: [
                { label: '레아가 무슨 짓을 했길래요?', reply: '그걸 알아봐야죠.' },
                { label: '다음엔 미리 말해 줘요', reply: '저도 몰랐어요. 정말로요.' },
              ],
            },
            { speaker: '하로', text: '갑판 안쪽에 정보상이 있어요. 가 보죠.' },
          ],
        },
        { id: 'hl-broker', kind: 'objective', text: '정보상과 이야기', planet: 'station', condition: { kind: 'interact', point: 'hl-broker' } },
        {
          id: 'hl-broker-talk',
          kind: 'say',
          lines: [
            { speaker: '베노', text: '그 배, 레아 칸 거지? 오랜만에 보네.' },
            { speaker: '베노', text: '레아는 여기서 보급품을 몰래 실어 날랐어.' },
            { speaker: '베노', text: '헬리오스가 길을 막은 곳마다 말이야.' },
            { speaker: '베노', text: '그러다 이게 붙었지. 레아 현상금 수배서.' },
            {
              speaker: '베노',
              text: '자, 이 얘기 어떻게 할 거야?',
              choices: [
                { label: '레아 얘긴 못 들은 걸로 해요', reply: '현명하네. 입 다무는 게 오래 사는 길이지.', flag: 'lean:deliver:station' },
                { label: '이 수배서, 기업 짓이라고 퍼뜨려요', reply: '하! 헬리오스가 꽤나 싫어하겠군.', flag: 'lean:expose:station' },
                { label: '레아 위치를 팔면 얼마 줘요?', reply: '…레아 친구라더니. 생각은 해 보지.', flag: 'lean:deal:station' },
              ],
            },
          ],
        },
        { id: 'hl-bounty', kind: 'clue', clue: 'bounty' },
        {
          id: 'hl-haro',
          kind: 'say',
          lines: [
            { speaker: '하로', text: '수배서 얘기는 우리만 알고 있죠.', ifFlag: 'lean:deliver:station' },
            { speaker: '하로', text: '사본을 정거장 곳곳에 뿌려 둘게요.', ifFlag: 'lean:expose:station' },
            { speaker: '하로', text: '…레아를 팔 생각이에요? 다시 생각해 봐요.', ifFlag: 'lean:deal:station' },
            { speaker: '하로', text: '레아는 쫓기면서도 사람들을 도왔군요.' },
          ],
        },
        { id: 'hl-done', kind: 'flag', flag: 'done:station' },
        { id: 'hl-end', kind: 'end' },
      ],
    },
  ],
};
