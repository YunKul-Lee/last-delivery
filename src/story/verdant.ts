import type { Scenario } from './types';

/**
 * 4. 베르단트 — "실종된 탐사대 수색". 이그니스가 끝나면 열린다.
 * 안개 속 흔적 셋(숨은 지점)을 걸어서 따라감 → 추락 지점 착륙 → 미라 탑승 → 착륙장 복귀 → 지도 조각 → 선택(결말 표식) → 단서.
 * 흔적 좌표는 world/planets/jungle.ts의 줄기 배치와 함께 정했다(직선 길이 줄기를 피함, 테스트로 검사).
 */
export const VERDANT: Scenario = {
  encounters: [],
  clues: [{ id: 'echo-map', name: '에코의 옛 지도 조각', description: '탐사대가 찾아낸, 에코로 가는 옛 항로가 그려진 지도 조각', planet: 'jungle' }],
  points: [
    { id: 'vd-camp', planet: 'jungle', x: 35, z: 40, radius: 3.5, prompt: '버려진 야영지', prop: 'relay', revealAt: 25 },
    { id: 'vd-tent', planet: 'jungle', x: 75, z: 85, radius: 3.5, prompt: '찢어진 텐트', prop: 'crate', revealAt: 25 },
    { id: 'vd-recorder', planet: 'jungle', x: 60, z: 137, radius: 2.4, prompt: '기록기 켜기', prop: 'terminal', revealAt: 25 },
    { id: 'vd-crash-site', planet: 'jungle', x: -140, z: -120, radius: 45, prompt: '추락 지점 근처에 착륙', prop: 'relay' },
    { id: 'vd-mira', planet: 'jungle', x: -133, z: -113, radius: 2.4, prompt: '미라와 이야기', prop: 'npc', look: 'scientist' },
  ],
  arcs: [
    {
      id: 'verdant',
      planet: 'jungle',
      requires: ['done:arc:ignis'],
      steps: [
        {
          id: 'vd-intro',
          kind: 'say',
          lines: [
            { speaker: '하로', text: '착륙장 D 도착 확인. 시야가 30m도 안 됩니다.' },
            {
              speaker: '하로',
              text: '탐사대가 3주째 연락이 없습니다.',
              choices: [
                { label: '찾아볼게요', reply: '고맙습니다. 그럴 줄 알았어요.' },
                { label: '3주면 이미 늦은 거 아니에요?', reply: '그래도 확인은 해야죠.' },
              ],
            },
            { speaker: '하로', text: '마지막 신호는 이 착륙장 근처였습니다.' },
            { speaker: '하로', text: '안개 때문에 하늘에선 못 찾아요. 걸어서 가죠.' },
            { speaker: '하로', text: '야영지 드론이 아직 깜빡일 겁니다.' },
          ],
        },
        { id: 'vd-camp', kind: 'objective', text: '흔적 찾기 — 버려진 야영지', planet: 'jungle', condition: { kind: 'reach', point: 'vd-camp' } },
        {
          id: 'vd-camp-talk',
          kind: 'say',
          lines: [
            { speaker: '하로', text: '야영지를 급하게 버리고 떠났군요.' },
            { speaker: '하로', text: '발자국이 거대한 줄기들 쪽으로 이어집니다.' },
            { speaker: '하로', text: '그 너머에 텐트 신호가 약하게 잡혀요.' },
          ],
        },
        { id: 'vd-tent', kind: 'objective', text: '흔적 찾기 — 찢어진 텐트', planet: 'jungle', condition: { kind: 'reach', point: 'vd-tent' } },
        {
          id: 'vd-tent-talk',
          kind: 'say',
          lines: [
            { speaker: '하로', text: '텐트 안에 일지가 있네요. 읽어 보죠.' },
            { speaker: '일지', text: '"큰 꽃이 핀 골짜기로 간다. 신호가 거기서 온다."' },
            { speaker: '하로', text: '안개 위로 빛나는 꽃, 보이세요? 그쪽입니다.' },
          ],
        },
        { id: 'vd-recorder', kind: 'objective', text: '흔적 찾기 — 큰 꽃 골짜기', planet: 'jungle', condition: { kind: 'interact', point: 'vd-recorder' } },
        {
          id: 'vd-recorder-talk',
          kind: 'say',
          lines: [
            { speaker: '탐사대장', text: '…보급이 끊겼다. 셔틀로 일부를 내보낸다.' },
            { speaker: '탐사대장', text: '미라, 신호를 계속 보내. 누군가 올 거야.' },
            { speaker: '하로', text: '셔틀 신호를 잡았습니다. 추락한 것 같아요.' },
            { speaker: '하로', text: '추락 지점 좌표를 표시합니다. 비행으로 가세요.' },
          ],
        },
        { id: 'vd-crash-land', kind: 'objective', text: '추락 지점 근처에 착륙', planet: 'jungle', condition: { kind: 'landNear', point: 'vd-crash-site' } },
        { id: 'vd-mira', kind: 'objective', text: '미라와 이야기', planet: 'jungle', condition: { kind: 'interact', point: 'vd-mira' } },
        {
          id: 'vd-aboard',
          kind: 'say',
          lines: [
            { speaker: '미라', text: '사람이다…! 정말 누가 왔네요.' },
            { speaker: '미라', text: '미라 소른이에요. 탐사대 과학자예요.' },
            { speaker: '미라', text: '다른 사람들은… 셔틀이 떨어질 때.' },
            { speaker: '하로', text: '착륙장 D로 모시겠습니다. 탑승하세요.' },
          ],
        },
        { id: 'vd-return', kind: 'objective', text: '착륙장 D로 복귀', planet: 'jungle', condition: { kind: 'landOnPad', planet: 'jungle' } },
        {
          id: 'vd-map-talk',
          kind: 'say',
          lines: [
            { speaker: '미라', text: '사실 우린 헬리오스 의뢰로 왔어요.' },
            { speaker: '미라', text: '에코의 옛 지도를 찾는 일이었죠.' },
            { speaker: '미라', text: '찾고 나니 회사가 보급을 끊더군요.' },
            {
              speaker: '미라',
              text: '이게 그 지도 조각이에요. 어떻게 할까요?',
              choices: [
                { label: '지도는 나만 알게요', reply: '네. 당신이라면 믿을게요.', flag: 'lean:deliver:jungle' },
                { label: '복사해서 퍼뜨려요', reply: '좋아요. 숨기는 건 이제 지겨워요.', flag: 'lean:expose:jungle' },
                { label: '헬리오스에 넘기면 값이 나가겠죠', reply: '…그 사람들이 우릴 버렸는데요.', flag: 'lean:deal:jungle' },
              ],
            },
          ],
        },
        { id: 'vd-map', kind: 'clue', clue: 'echo-map' },
        {
          id: 'vd-haro',
          kind: 'say',
          lines: [
            { speaker: '하로', text: '지도 이야기는 우리끼리만 하죠.', ifFlag: 'lean:deliver:jungle' },
            { speaker: '하로', text: '사본을 몇 군데에 흩어 두겠습니다.', ifFlag: 'lean:expose:jungle' },
            { speaker: '하로', text: '…헬리오스와 거래라니, 신중하세요.', ifFlag: 'lean:deal:jungle' },
            { speaker: '하로', text: '에코로 가는 길이 조금 보이기 시작하네요.' },
          ],
        },
        { id: 'vd-done', kind: 'flag', flag: 'done:jungle' },
        { id: 'vd-end', kind: 'end' },
      ],
    },
  ],
};
