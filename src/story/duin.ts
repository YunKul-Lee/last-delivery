import { ALTAR, CONVOY_ROUTE, ISAR_PAD, ISAR_RUIN, RAID_STOPS, RUIN_LANDING } from '../world/planets/desertLayout';
import type { Scenario } from './types';

/**
 * 7. 두인 유적지 — "발굴단 vs 도굴꾼". 탈라사가 끝나면 열린다.
 * 유적 착륙 → 이사르 → 제단의 열쇠 → 운반차 구간 호위(습격 셋) → 착륙장 → 선택(결말 표식) → 단서.
 * 어떤 선택이든 열쇠는 플레이어에게 남는다(에코에 가려면 필요).
 */
export const DUIN: Scenario = {
  encounters: [],
  clues: [
    { id: 'nav-key', name: '고대 항법 열쇠', description: '지도에 없는 좌표로도 워프할 수 있게 하는 유물. 헬리오스가 도굴꾼까지 고용해 노렸다.', planet: 'desert' },
  ],
  points: [
    { id: 'du-ruin', planet: 'desert', x: RUIN_LANDING.x, z: RUIN_LANDING.z, radius: RUIN_LANDING.r, prompt: '', prop: 'dropzone' },
    { id: 'du-isar', planet: 'desert', ...ISAR_RUIN, radius: 2.4, prompt: '이사르와 이야기', prop: 'npc', look: 'archaeologist' },
    { id: 'du-altar', planet: 'desert', ...ALTAR, radius: 2.4, prompt: '열쇠 집기', prop: 'key' },
    { id: 'du-isar-pad', planet: 'desert', ...ISAR_PAD, radius: 2.4, prompt: '이사르와 이야기', prop: 'npc', look: 'archaeologist' },
  ],
  escorts: [
    {
      id: 'du-convoy',
      planet: 'desert',
      route: CONVOY_ROUTE,
      raids: [
        {
          at: RAID_STOPS[0],
          raiders: 2,
          startLine: { speaker: '도굴꾼', text: '멈춰! 그 열쇠만 두고 가면 살려 주지.' },
          clearLine: { speaker: '이사르', text: '살았다! 바퀴 멀쩡해. 다시 달릴게.' },
        },
        {
          at: RAID_STOPS[1],
          raiders: 3,
          startLine: { speaker: '도굴꾼', text: '헬리오스가 값을 치른 물건이다. 내놔!' },
          clearLine: { speaker: '하로', text: '들었죠? 헬리오스가 도굴꾼을 고용했어요.' },
        },
        {
          at: RAID_STOPS[2],
          raiders: 4,
          startLine: { speaker: '도굴꾼', text: '전부 붙어! 착륙장에 닿기 전에 부숴!' },
          clearLine: { speaker: '이사르', text: '캠프가 보여! 거의 다 왔어.' },
        },
      ],
      lowLine: { speaker: '하로', text: '운반차가 위험해요! 도굴꾼을 떼어 내요.' },
    },
  ],
  arcs: [
    {
      id: 'duin',
      planet: 'desert',
      requires: ['done:arc:thalassa'],
      steps: [
        {
          id: 'du-intro',
          kind: 'say',
          lines: [
            { speaker: '하로', text: '두인 유적지예요. 태양이 정말 둘이네요.' },
            { speaker: '하로', text: '레아가 마지막까지 찾던 유적이에요.' },
            { speaker: '하로', text: '앞쪽 유적에 발굴단이 있어요. 내려가 봐요.' },
          ],
        },
        { id: 'du-land', kind: 'objective', text: '유적 근처에 착륙하세요', planet: 'desert', condition: { kind: 'landNear', point: 'du-ruin' } },
        { id: 'du-isar', kind: 'objective', text: '이사르와 이야기', planet: 'desert', condition: { kind: 'interact', point: 'du-isar' } },
        {
          id: 'du-isar-talk',
          kind: 'say',
          lines: [
            { speaker: '이사르', text: '발굴단장 이사르야. 그 배, 레아 거지?' },
            { speaker: '이사르', text: '레아가 부탁한 열쇠를 드디어 찾았어.' },
            { speaker: '이사르', text: '그런데 도굴꾼이 며칠째 하늘을 맴돌아.' },
            {
              speaker: '이사르',
              text: '열쇠는 두 그림자가 겹치는 제단에 있어.',
              choices: [
                { label: '제가 가져올게요', reply: '고마워. 난 운반차 시동을 걸어 둘게.' },
                { label: '무슨 열쇠인데요?', reply: '길 없는 곳에 길을 내는 열쇠지. 가 봐.' },
              ],
            },
          ],
        },
        { id: 'du-key', kind: 'objective', text: '제단에서 열쇠를 찾으세요', planet: 'desert', condition: { kind: 'interact', point: 'du-altar' } },
        {
          id: 'du-loaded',
          kind: 'say',
          lines: [
            { speaker: '하로', text: '반응이 있어요. 진짜 항법 열쇠예요.' },
            { speaker: '이사르', text: '열쇠는 장갑 운반차에 실을게. 그게 안전해.' },
            { speaker: '이사르', text: '착륙장까지 하늘을 맡아 줘. 뜨면 출발할게.' },
          ],
        },
        { id: 'du-escort', kind: 'objective', text: '운반차를 지키세요', planet: 'desert', condition: { kind: 'escort', escort: 'du-convoy' } },
        { id: 'du-pad', kind: 'objective', text: '착륙장에 내리세요', planet: 'desert', condition: { kind: 'landOnPad', planet: 'desert' } },
        { id: 'du-isar-pad', kind: 'objective', text: '이사르와 이야기', planet: 'desert', condition: { kind: 'interact', point: 'du-isar-pad' } },
        {
          id: 'du-choice',
          kind: 'say',
          lines: [
            { speaker: '이사르', text: '덕분에 살았어. 자, 열쇠는 네가 맡아.' },
            { speaker: '이사르', text: '이거면 지도에 없는 곳으로도 갈 수 있어.' },
            { speaker: '하로', text: '헬리오스가 노린 이유네요. 에코로 가는 길.' },
            {
              speaker: '이사르',
              text: '그 열쇠, 어떻게 쓸 생각이야?',
              choices: [
                { label: '에코에 가는 데만 쓸게요', reply: '레아도 그렇게 말했을 거야. 믿을게.', flag: 'lean:deliver:desert' },
                { label: '이 열쇠, 모두에게 공개해요', reply: '숨겨 둔 길을 다 보여 주자는 거군.', flag: 'lean:expose:desert' },
                { label: '헬리오스가 더 비싸게 사겠죠', reply: '…농담이길 바라. 이미 네 손에 있으니.', flag: 'lean:deal:desert' },
              ],
            },
          ],
        },
        { id: 'du-clue', kind: 'clue', clue: 'nav-key' },
        {
          id: 'du-haro',
          kind: 'say',
          lines: [
            { speaker: '하로', text: '열쇠 신호는 숨겨 둘게요. 우리만 알게요.', ifFlag: 'lean:deliver:desert' },
            { speaker: '하로', text: '열쇠 구조를 기록해 둘게요. 알릴 수 있게요.', ifFlag: 'lean:expose:desert' },
            { speaker: '하로', text: '…팔기 전에 한 번만 더 생각해 줘요.', ifFlag: 'lean:deal:desert' },
            { speaker: '하로', text: '이제 에코의 좌표만 알면 갈 수 있어요.' },
          ],
        },
        { id: 'du-done', kind: 'flag', flag: 'done:desert' },
        { id: 'du-end', kind: 'end' },
      ],
    },
  ],
};
