import type { Scenario } from './types';

/**
 * 1장 「마지막 배송」 체험판: 벨라-3 「첫 계약」 → 글라시아 「고립된 연구소」.
 * 좌표는 vela3.ts·ice.ts의 시설 위치를 기준으로 정했다(착륙장은 원점).
 */
/** 판 1 저장(단계 번호)을 옮기기 위한, 교전 추가 전 1장 단계 id 순서. 바꾸지 말 것. */
export const CHAPTER1_V1_STEP_IDS: readonly string[] = [
  'v-flag', 'v-intro', 'v-crates', 'v-relay-brief', 'v-relay-land', 'v-relay', 'v-relay-done', 'v-return',
  'v-blackbox-talk', 'v-blackbox', 'v-done', 'i-open', 'v-distress', 'i-arrive', 'i-yuna-call', 'i-generator',
  'i-antenna-brief', 'i-antenna-land', 'i-antenna', 'i-pickup-brief', 'i-yuna', 'i-aboard', 'i-aboard-talk',
  'i-return', 'i-frequency-talk', 'i-frequency', 'i-done', 'finale', 'end',
];

export const CHAPTER1: Scenario = {
  encounters: [
    { id: 'glacia-drones', planet: 'ice', drones: 4, startAltitude: 25, startLine: { speaker: '유나', text: '뒤에 뭔가 따라와요!' } },
  ],
  clues: [
    { id: 'blackbox', name: '블랙박스 좌표', description: 'VX-07 블랙박스에 반복해서 찍힌 미확인 좌표', planet: 'vela3' },
    { id: 'frequency', name: '조난 신호 주파수', description: '유나가 녹음한 지도 밖 조난 신호의 주파수', planet: 'ice' },
  ],
  points: [
    // 벨라-3
    { id: 'v-crate', planet: 'vela3', x: 15.5, z: 8.5, radius: 2.6, prompt: '보급 상자 집기', prop: 'crate' },
    { id: 'v-drop', planet: 'vela3', x: 4.5, z: -17.0, radius: 3.2, prompt: '상자 내려놓기', prop: 'dropzone' },
    { id: 'v-relay-site', planet: 'vela3', x: -118, z: 152, radius: 45, prompt: '중계기 근처에 착륙', prop: 'relay' },
    { id: 'v-relay-term', planet: 'vela3', x: -114, z: 152, radius: 2.4, prompt: '중계기 점검', prop: 'terminal' },
    // 글라시아(ice)
    { id: 'i-gen', planet: 'ice', x: -19.5, z: 1.5, radius: 2.4, prompt: '발전기 재가동', prop: 'terminal' },
    { id: 'i-antenna-site', planet: 'ice', x: 138, z: -112, radius: 45, prompt: '안테나 근처에 착륙', prop: 'relay' },
    { id: 'i-antenna-term', planet: 'ice', x: 134, z: -112, radius: 2.4, prompt: '안테나 정렬', prop: 'terminal' },
    { id: 'i-yuna', planet: 'ice', x: -8.0, z: -17.0, radius: 2.8, prompt: '유나 태우기', prop: 'npc', doneText: '유나가 탑승했습니다' },
  ],
  arcs: [{ id: 'ch1', planet: 'vela3', requires: [], steps: [
    { id: 'v-flag', kind: 'flag', flag: 'event:vela3' },
    {
      id: 'v-intro',
      kind: 'say',
      lines: [
        { speaker: '하로', text: '벨라-3 관제소입니다. 새 조종사님, 환영합니다.' },
        { speaker: '하로', text: '그 배는 VX-07. 전임 조종사 레아 칸의 배였죠.' },
        {
          speaker: '하로',
          text: '이상하게도 운항 기록이 전부 지워져 있습니다.',
          choices: [
            { label: '레아 칸은 어디 있죠?', reply: '반년 전 마지막 배송 뒤로 연락이 끊겼습니다.' },
            { label: '일부터 하죠.', reply: '좋습니다. 그 태도, 마음에 드는군요.' },
          ],
        },
        { speaker: '하로', text: '첫 계약입니다. 보급 상자 두 개를 격납고로.' },
      ],
    },
    {
      id: 'v-crates',
      kind: 'objective',
      text: '보급 상자를 격납고 앞으로 운반',
      planet: 'vela3',
      condition: { kind: 'carry', from: 'v-crate', to: 'v-drop', count: 2 },
    },
    {
      id: 'v-relay-brief',
      kind: 'say',
      lines: [
        { speaker: '하로', text: '수고했습니다. 다음은 산등성이의 중계기입니다.' },
        { speaker: '하로', text: '근처 평지에 착륙해서 단말기를 점검해 주세요.' },
      ],
    },
    {
      id: 'v-relay-land',
      kind: 'objective',
      text: '산등성이 중계기 근처에 착륙',
      planet: 'vela3',
      condition: { kind: 'landNear', point: 'v-relay-site' },
    },
    {
      id: 'v-relay',
      kind: 'objective',
      text: '중계기 단말기 점검',
      planet: 'vela3',
      condition: { kind: 'interact', point: 'v-relay-term' },
    },
    {
      id: 'v-relay-done',
      kind: 'say',
      lines: [
        { speaker: '하로', text: '중계기 정상. 점검 중에 이상한 걸 찾았습니다.' },
        { speaker: '하로', text: '일단 착륙장으로 돌아오세요.' },
      ],
    },
    {
      id: 'v-return',
      kind: 'objective',
      text: '벨라-3 착륙장으로 복귀',
      planet: 'vela3',
      condition: { kind: 'landOnPad', planet: 'vela3' },
    },
    {
      id: 'v-blackbox-talk',
      kind: 'say',
      lines: [
        { speaker: '하로', text: 'VX-07 블랙박스가 중계기와 동기화됐습니다.' },
        { speaker: '하로', text: '지워진 기록 사이에 같은 좌표가 반복됩니다.' },
        { speaker: '하로', text: '어느 지도에도 없는 좌표입니다.' },
      ],
    },
    { id: 'v-blackbox', kind: 'clue', clue: 'blackbox' },
    { id: 'v-done', kind: 'flag', flag: 'done:vela3' },
    { id: 'i-open', kind: 'flag', flag: 'event:ice' },
    {
      id: 'v-distress',
      kind: 'say',
      lines: [
        { speaker: '하로', text: '잠깐, 글라시아 연구 위성에서 구조 요청입니다.' },
        { speaker: '하로', text: '신호가 끊겼어요. 가까운 배는 당신뿐입니다.' },
        { speaker: '하로', text: '지도(M)를 열고 글라시아로 워프하세요.' },
      ],
    },
    {
      id: 'i-arrive',
      kind: 'objective',
      text: '글라시아 착륙장에 착륙',
      planet: 'ice',
      condition: { kind: 'landOnPad', planet: 'ice' },
    },
    {
      id: 'i-yuna-call',
      kind: 'say',
      lines: [
        { speaker: '유나', text: '…들려요? 여기 글라시아 연구 기지예요!' },
        { speaker: '유나', text: '오로라 폭풍에 전력도 통신도 다 끊겼어요.' },
        {
          speaker: '유나',
          text: '저 혼자 남았어요. 발전기부터 켜 주세요.',
          choices: [
            { label: '곧 갑니다.', reply: '고마워요… 정말로요.' },
            { label: '다른 대원들은요?', reply: '폭풍 전에 철수했어요. 저만 데이터 때문에…' },
          ],
        },
      ],
    },
    {
      id: 'i-generator',
      kind: 'objective',
      text: '기지 발전기 재가동',
      planet: 'ice',
      condition: { kind: 'interact', point: 'i-gen' },
    },
    {
      id: 'i-antenna-brief',
      kind: 'say',
      lines: [
        { speaker: '유나', text: '불이 들어왔어요! 이제 통신 안테나가 문제예요.' },
        { speaker: '유나', text: '언덕 위 안테나가 폭풍에 틀어졌어요.' },
      ],
    },
    {
      id: 'i-antenna-land',
      kind: 'objective',
      text: '언덕 위 안테나 근처에 착륙',
      planet: 'ice',
      condition: { kind: 'landNear', point: 'i-antenna-site' },
    },
    {
      id: 'i-antenna',
      kind: 'objective',
      text: '안테나 정렬',
      planet: 'ice',
      condition: { kind: 'interact', point: 'i-antenna-term' },
    },
    {
      id: 'i-pickup-brief',
      kind: 'say',
      lines: [
        { speaker: '유나', text: '통신 복구! 저는 격납고 앞에 있어요.' },
        { speaker: '유나', text: '데리러 와 주실래요?' },
      ],
    },
    {
      id: 'i-yuna',
      kind: 'objective',
      text: '격납고 앞의 유나 태우기',
      planet: 'ice',
      condition: { kind: 'interact', point: 'i-yuna' },
    },
    { id: 'i-aboard', kind: 'flag', flag: 'yuna-aboard' },
    {
      id: 'i-aboard-talk',
      kind: 'say',
      lines: [
        { speaker: '유나', text: '탔어요. 벨라-3로 가 주세요.' },
        { speaker: '유나', text: '보여 드릴 게 있어요.' },
      ],
    },
    {
      id: 'i-ambush',
      kind: 'objective',
      text: '드론 격추',
      planet: 'ice',
      condition: { kind: 'defeat', encounter: 'glacia-drones', count: 4 },
    },
    {
      id: 'i-ambush-done',
      kind: 'say',
      lines: [
        { speaker: '유나', text: '다 떨어졌어요… 누가 우릴 노린 거죠?' },
        { speaker: '하로', text: '표식 없는 드론입니다. 벨라-3로 귀환하세요.' },
      ],
    },
    {
      id: 'i-return',
      kind: 'objective',
      text: '유나를 태우고 벨라-3 착륙장에 착륙',
      planet: 'vela3',
      condition: { kind: 'landOnPad', planet: 'vela3' },
    },
    {
      id: 'i-frequency-talk',
      kind: 'say',
      lines: [
        { speaker: '유나', text: '폭풍 중에 이상한 신호를 녹음했어요.' },
        { speaker: '유나', text: '지도 밖에서 오는 조난 신호예요. 주파수를 드릴게요.' },
      ],
    },
    { id: 'i-frequency', kind: 'clue', clue: 'frequency' },
    { id: 'i-done', kind: 'flag', flag: 'done:ice' },
    {
      id: 'finale',
      kind: 'say',
      lines: [
        { speaker: '하로', text: '블랙박스 좌표와 그 주파수를 겹쳐 봤습니다.' },
        { speaker: '하로', text: '…같은 곳을 가리킵니다.' },
        { speaker: '유나', text: '레아 칸이 마지막으로 간 곳이겠죠.' },
      ],
    },
    { id: 'end', kind: 'end' },
  ] }],
};
