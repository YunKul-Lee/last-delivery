import { CAPTAIN, CHASE_ORIGIN, CHILD, CRATES, DECOY, DECOY_ZONE, ECHO_CEILING, FLEET_ZONE, RHEA, STORE } from '../world/planets/echoLayout';
import type { Scenario } from './types';

/** 마지막 선택 단계. '마지막 선택부터 다시'가 여기로 돌아온다. */
export const ECHO_CHOICE_STEP = 'ec-choice';

/**
 * 9. 에코 — 마지막 배송. 파편대가 끝나면 지도에 나타난다.
 * 공통 아크(보급 → 아이 → 함대 → 선택)의 선택이 lean:<결말>:echo를 남기고, 그 표식이 결말 아크 하나를 연다.
 * 앞 행성의 표식은 결말을 막지 않고 대사만 바꾼다. done:echo는 결말 아크에서만 남긴다(엔딩 판정은 ending.ts).
 */
export const ECHO: Scenario = {
  encounters: [
    {
      id: 'echo-scouts',
      planet: 'echo',
      drones: 3,
      startAltitude: 0,
      behavior: 'chase',
      ceiling: ECHO_CEILING,
      craft: 'hunter',
      origin: CHASE_ORIGIN,
      startLine: { speaker: '헬리오스 정찰대', text: '신호원 포착. 달아나는 배를 쫓는다!' },
      footText: '우주선으로 돌아가세요',
      ceilingText: '함대 레이더 — 고도 제한',
      landText: '추격 중에는 에코 착륙장에만 내릴 수 있습니다',
    },
    { id: 'echo-wave1', planet: 'echo', drones: 3, startAltitude: 40, startLine: { speaker: '하로', text: '드론이 와요! 안테나를 노리고 있어요!' } },
    { id: 'echo-wave2', planet: 'echo', drones: 3, startAltitude: 40, startLine: { speaker: '하로', text: '한 무리 더 와요! 조금만 버텨 줘요!' } },
  ],
  clues: [],
  points: [
    { id: 'ec-crates', planet: 'echo', ...CRATES, radius: 2.6, prompt: '보급 상자 들기', prop: 'crate' },
    { id: 'ec-store', planet: 'echo', ...STORE, radius: 2.8, prompt: '창고에 내려놓기', prop: 'dropzone' },
    {
      id: 'ec-child', planet: 'echo', ...CHILD, radius: 2.4, prompt: '아이와 이야기', prop: 'npc', look: 'child',
      standsWith: ['ec-brief', 'ec-supply', 'ec-child-talk', 'ec-fleet', 'ec-rhea', 'ec-choice', 'done:arc:echo'],
    },
    {
      id: 'ec-rhea', planet: 'echo', ...RHEA, radius: 2.4, prompt: '레아와 이야기', prop: 'npc', look: 'rhea',
      standsWith: ['ec-brief', 'ec-supply', 'ec-child', 'ec-child-talk', 'ec-fleet', 'ec-choice', 'done:arc:echo'],
    },
    { id: 'ed-ridge', planet: 'echo', x: DECOY_ZONE.x, z: DECOY_ZONE.z, radius: DECOY_ZONE.r, prompt: '', prop: 'dropzone' },
    { id: 'ed-beacon', planet: 'echo', ...DECOY, radius: 2.6, prompt: '신호기 켜기', prop: 'relay', doneText: '신호기가 켜졌습니다' },
    { id: 'el-site', planet: 'echo', x: FLEET_ZONE.x, z: FLEET_ZONE.z, radius: FLEET_ZONE.r, prompt: '', prop: 'dropzone' },
    { id: 'el-captain', planet: 'echo', ...CAPTAIN, radius: 2.4, prompt: '증거 넘기기', prop: 'npc', look: 'captain', standsWith: ['el-land', 'el-talk'] },
  ],
  arcs: [
    {
      id: 'echo',
      planet: 'echo',
      requires: ['done:arc:belt'],
      steps: [
        {
          id: 'ec-intro',
          kind: 'say',
          lines: [
            { speaker: '하로', text: '여기예요. 지도에는 아무것도 없는 곳이요.' },
            { speaker: '레아', text: '골짜기를 봐. 불빛이 보이지?' },
            { speaker: '레아', text: '저게 에코야. 다들 아직 저기 살아.' },
            { speaker: '레아', text: '착륙장은 바위 지붕 밑이야. 낮게 들어가.' },
          ],
        },
        { id: 'ec-land', kind: 'objective', text: '에코 착륙장에 착륙하세요', planet: 'echo', condition: { kind: 'landOnPad', planet: 'echo' } },
        {
          id: 'ec-brief',
          kind: 'say',
          lines: [
            { speaker: '레아', text: '석 달이나 늦었네. 보급품부터 내리자.' },
            { speaker: '하로', text: '상자 세 개예요. 마을 창고로 옮겨 주세요.' },
          ],
        },
        { id: 'ec-supply', kind: 'objective', text: '보급 상자를 창고로 옮기세요', planet: 'echo', condition: { kind: 'carry', from: 'ec-crates', to: 'ec-store', count: 3 } },
        { id: 'ec-child', kind: 'objective', text: '아이와 이야기하세요', planet: 'echo', condition: { kind: 'interact', point: 'ec-child' } },
        {
          id: 'ec-child-talk',
          kind: 'say',
          lines: [
            { speaker: '아이', text: '레아 언니 배다! 근데 언니가 아니네?' },
            { speaker: '아이', text: '내 편지 가져온 거 맞지? 답장도 있어?', ifFlag: 'lean:deliver:ocean' },
            { speaker: '아이', text: '내 편지, 온 우주가 읽는다는 게 진짜야?', ifFlag: 'lean:expose:ocean' },
            { speaker: '아이', text: '내 편지… 판다는 얘기가 있던데, 아니지?', ifFlag: 'lean:deal:ocean' },
            {
              speaker: '아이',
              text: '다음에도 또 올 거야?',
              choices: [
                { label: '또 올게', reply: '약속했다! 여기서 기다릴게.' },
                { label: '아직 모르겠어', reply: '괜찮아. 다들 처음엔 그렇게 말해.' },
              ],
            },
          ],
        },
        {
          id: 'ec-fleet',
          kind: 'say',
          lines: [
            { speaker: '하로', text: '하늘을 보세요! 헬리오스 함대예요!' },
            { speaker: '하로', text: '우리 워프 흔적을 따라왔어요. 죄송해요…' },
            { speaker: '하로', text: '아직 마을은 못 찾았어요. 시간이 없어요.' },
            { speaker: '하로', text: '레아가 착륙장 옆에서 불러요.' },
          ],
        },
        { id: 'ec-rhea', kind: 'objective', text: '레아에게 가세요', planet: 'echo', condition: { kind: 'interact', point: 'ec-rhea' } },
        {
          id: ECHO_CHOICE_STEP,
          kind: 'say',
          lines: [
            { speaker: '레아', text: '조용히 이어 가겠다고 했지. 지금도 그래?', ifFlag: 'lean:deliver:belt' },
            { speaker: '레아', text: '온 우주에 알리자고 했지. 지금도 그래?', ifFlag: 'lean:expose:belt' },
            { speaker: '레아', text: '얼굴 보고 정하라고 했지. 이제 봤네.', ifFlag: 'lean:deal:belt' },
            { speaker: '레아', text: '배도, 기록도, 좌표도 다 너한테 있어.' },
            {
              speaker: '레아',
              text: '네가 정해. 난 원망 안 해.',
              choices: [
                { label: '끝까지 숨겨 줄게요. 배송은 계속돼요', reply: '그럼 저 함대부터 따돌려야겠네.', flag: 'lean:deliver:echo' },
                { label: '전부 방송해요. 온 우주가 보게', reply: '안테나는 살아 있어. 시간을 벌어 줘.', flag: 'lean:expose:echo' },
                { label: '증거를 넘기고 값을 받을게요', reply: '…그래. 네가 정한 거니까.', flag: 'lean:deal:echo' },
              ],
            },
          ],
        },
        { id: 'ec-end', kind: 'end' },
      ],
    },
    {
      id: 'echo-deliver',
      planet: 'echo',
      requires: ['lean:deliver:echo'],
      steps: [
        {
          id: 'ed-brief',
          kind: 'say',
          lines: [
            { speaker: '레아', text: '골짜기 북쪽 끝에 낡은 신호기가 있어.' },
            { speaker: '하로', text: '그걸 켜면 함대가 그쪽을 볼 거예요.' },
          ],
        },
        { id: 'ed-land', kind: 'objective', text: '신호기 능선에 착륙하세요', planet: 'echo', condition: { kind: 'landNear', point: 'ed-ridge' } },
        { id: 'ed-beacon', kind: 'objective', text: '낡은 신호기를 켜세요', planet: 'echo', condition: { kind: 'interact', point: 'ed-beacon' } },
        {
          id: 'ed-alarm',
          kind: 'say',
          lines: [
            { speaker: '하로', text: '걸렸어요! 정찰선 세 대가 내려와요!' },
            { speaker: '하로', text: '바위 사이로 따돌리고 지붕 밑에 숨어요!' },
          ],
        },
        { id: 'ed-escape', kind: 'objective', text: '따돌리고 착륙장으로 돌아가세요', planet: 'echo', condition: { kind: 'escape', encounter: 'echo-scouts', planet: 'echo' } },
        {
          id: 'ed-after',
          kind: 'say',
          lines: [
            { speaker: '하로', text: '정찰선이 돌아가요. 함대도 떠나고 있어요.' },
            { speaker: '하로', text: '빈 신호기 하나뿐이라고 보고했대요.' },
            { speaker: '레아', text: '다음 배송은 언제야, 조종사?' },
          ],
        },
        { id: 'ed-done', kind: 'flag', flag: 'done:echo' },
        { id: 'ed-end', kind: 'end' },
      ],
    },
    {
      id: 'echo-expose',
      planet: 'echo',
      requires: ['lean:expose:echo'],
      steps: [
        {
          id: 'ex-brief',
          kind: 'say',
          lines: [
            { speaker: '하로', text: '장부, 편지, 수배서… 전부 내보낼게요.' },
            { speaker: '하로', text: '방송이 끝날 때까지 드론을 막아 주세요!' },
          ],
        },
        { id: 'ex-wave1', kind: 'objective', text: '방송을 지키세요', planet: 'echo', condition: { kind: 'defeat', encounter: 'echo-wave1', count: 3 } },
        {
          id: 'ex-mid',
          kind: 'say',
          lines: [
            { speaker: '하로', text: '절반 나갔어요! 벌써 듣는 곳이 있어요!' },
          ],
        },
        { id: 'ex-wave2', kind: 'objective', text: '방송을 끝까지 지키세요', planet: 'echo', condition: { kind: 'defeat', encounter: 'echo-wave2', count: 3 } },
        {
          id: 'ex-after',
          kind: 'say',
          lines: [
            { speaker: '하로', text: '다 나갔어요! 온 우주가 에코를 봤어요!' },
            { speaker: '하로', text: '함대가 사격을 멈췄어요. 이제 돌아와요.' },
          ],
        },
        { id: 'ex-return', kind: 'objective', text: '에코 착륙장으로 돌아가세요', planet: 'echo', condition: { kind: 'landOnPad', planet: 'echo' } },
        { id: 'ex-done', kind: 'flag', flag: 'done:echo' },
        { id: 'ex-end', kind: 'end' },
      ],
    },
    {
      id: 'echo-deal',
      planet: 'echo',
      requires: ['lean:deal:echo'],
      steps: [
        {
          id: 'el-brief',
          kind: 'say',
          lines: [
            { speaker: '함장', text: 'VX-07, 거래하겠다고? 자리를 정해 주지.' },
            { speaker: '하로', text: '착륙 지점을 받았어요. 쏘지는 않는대요.' },
          ],
        },
        { id: 'el-land', kind: 'objective', text: '함대 착륙 지점에 착륙하세요', planet: 'echo', condition: { kind: 'landNear', point: 'el-site' } },
        { id: 'el-captain', kind: 'objective', text: '함장에게 증거를 넘기세요', planet: 'echo', condition: { kind: 'interact', point: 'el-captain' } },
        {
          id: 'el-talk',
          kind: 'say',
          lines: [
            { speaker: '함장', text: '장부, 지도, 좌표. 전부 확인했다.' },
            { speaker: '함장', text: '약속한 돈은 보냈다. 이 일은 없던 일이다.' },
            { speaker: '하로', text: '…입금됐어요. 아주 큰 금액이에요.' },
          ],
        },
        { id: 'el-done', kind: 'flag', flag: 'done:echo' },
        { id: 'el-end', kind: 'end' },
      ],
    },
  ],
};
