import { BELT_CEILING, CELL, CHASE_ORIGIN, REAR_ZONE, RHEA_HIDEOUT } from '../world/planets/beltLayout';
import type { Scenario } from './types';

/**
 * 8. 파편대 K-9 — "해적 기지 잠입". 두인이 끝나면 열린다.
 * 뒤편 바위 착륙 → 저중력 잠입 → 레아 구출 → 추격(은신처에 내리면 끝) → 선택(결말 표식) → 에코 좌표.
 * bt-rhea-talk은 이어하기 때 우주선 안에서도 나오므로 장소를 못 박지 않는다.
 */
export const BELT: Scenario = {
  encounters: [
    {
      id: 'belt-pirates',
      planet: 'belt',
      drones: 3,
      startAltitude: 0,
      behavior: 'chase',
      ceiling: BELT_CEILING,
      craft: 'raider',
      origin: CHASE_ORIGIN,
      startLine: { speaker: '해적', text: '인질이 달아난다! 헬리오스 돈이 날아가!' },
      footText: '레아와 함께 우주선으로',
      ceilingText: '해적 감시망 — 고도 제한',
      landText: '추격 중에는 은신처에만 내릴 수 있습니다',
    },
  ],
  clues: [{ id: 'echo-coords', name: '에코 최종 좌표', description: '레아가 끝까지 숨긴 에코의 위치. 항법 열쇠와 함께라면 지도 밖으로 갈 수 있다.', planet: 'belt' }],
  points: [
    { id: 'bt-rear', planet: 'belt', x: REAR_ZONE.x, z: REAR_ZONE.z, radius: REAR_ZONE.r, prompt: '', prop: 'dropzone' },
    { id: 'bt-cell', planet: 'belt', ...CELL, radius: 2.6, prompt: '레아 풀어 주기', prop: 'npc', look: 'rhea' },
    { id: 'bt-rhea-hide', planet: 'belt', ...RHEA_HIDEOUT, radius: 2.4, prompt: '레아와 이야기', prop: 'npc', look: 'rhea', standsWith: ['bt-hideout', 'bt-choice', 'bt-haro', 'done:belt'] },
  ],
  arcs: [
    {
      id: 'belt',
      planet: 'belt',
      requires: ['done:arc:duin'],
      steps: [
        {
          id: 'bt-intro',
          kind: 'say',
          lines: [
            { speaker: '하로', text: '파편대 K-9예요. 해적들의 소굴이죠.' },
            { speaker: '하로', text: '…잠깐만요. 레아의 신호예요. 살아 있어요!' },
            { speaker: '하로', text: '기지 안에 갇혀 있어요. 정면은 위험해요.' },
            { speaker: '하로', text: '기지 뒤편 바위엔 감시가 없어요. 거기로요.' },
          ],
        },
        { id: 'bt-land', kind: 'objective', text: '기지 뒤편 바위에 착륙하세요', planet: 'belt', condition: { kind: 'landNear', point: 'bt-rear' } },
        {
          id: 'bt-brief',
          kind: 'say',
          lines: [
            { speaker: '하로', text: '중력이 약해요. 한 번에 멀리 뛸 수 있어요.' },
            { speaker: '하로', text: '탐조등 빛에 오래 있으면 들켜요. 조심해요.' },
            {
              speaker: '하로',
              text: '바위 뒤 그늘은 안전해요. 준비됐어요?',
              choices: [
                { label: '레아를 데려올게요', reply: '기다릴게요. 둘 다 돌아오세요.' },
                { label: '떨어지면 어떻게 돼요?', reply: '제가 끌어올릴게요. 그래도 조심하세요.' },
              ],
            },
          ],
        },
        { id: 'bt-rhea', kind: 'objective', text: '레아를 찾으세요', planet: 'belt', condition: { kind: 'infiltrate', point: 'bt-cell', landing: 'bt-rear' } },
        {
          id: 'bt-rhea-talk',
          kind: 'say',
          lines: [
            { speaker: '레아', text: 'VX-07 소리였어. 내 배가 날 데리러 왔네.' },
            { speaker: '레아', text: '난 레아 칸. 인사는 나중에 하자.' },
            { speaker: '하로', text: '경보예요! 해적들이 눈치챘어요!' },
            { speaker: '레아', text: '내가 쓰던 은신처가 있어. 거기로 가자!' },
          ],
        },
        { id: 'bt-escape', kind: 'objective', text: '은신처로 탈출하세요', planet: 'belt', condition: { kind: 'escape', encounter: 'belt-pirates', planet: 'belt' } },
        {
          id: 'bt-hideout',
          kind: 'say',
          lines: [
            { speaker: '하로', text: '따돌렸어요. 여긴 신호도 안 잡히네요.' },
            { speaker: '하로', text: '레아가 할 말이 있대요. 가 봐요.' },
          ],
        },
        { id: 'bt-rhea-hide', kind: 'objective', text: '레아와 이야기', planet: 'belt', condition: { kind: 'interact', point: 'bt-rhea-hide' } },
        {
          id: 'bt-choice',
          kind: 'say',
          lines: [
            { speaker: '레아', text: '해적은 헬리오스 돈을 받고 날 가뒀어.' },
            { speaker: '레아', text: '에코의 좌표를 불 때까지 말이야.' },
            { speaker: '레아', text: '끝까지 말 안 했어. 이제 너한테 줄게.' },
            { speaker: '레아', text: '에코엔 아직 사람들이 살아. 아이들도.' },
            {
              speaker: '레아',
              text: '거기 가면, 넌 뭘 할 거야?',
              choices: [
                { label: '보급을 이어 갈게요. 조용히', reply: '내가 하던 일이네. 고마워, 정말로.', flag: 'lean:deliver:belt' },
                { label: '에코를 온 우주에 알려요', reply: '위험하지만… 숨어 사는 것도 끝나겠지.', flag: 'lean:expose:belt' },
                { label: '좌표면 큰돈이 되겠네요', reply: '…가서 그 애들 얼굴을 보고 정해.', flag: 'lean:deal:belt' },
              ],
            },
          ],
        },
        { id: 'bt-clue', kind: 'clue', clue: 'echo-coords' },
        {
          id: 'bt-haro',
          kind: 'say',
          lines: [
            { speaker: '하로', text: '좌표는 제가 꼭 숨겨 둘게요. 조용히 가요.', ifFlag: 'lean:deliver:belt' },
            { speaker: '하로', text: '방송 준비를 해 둘게요. 때가 되면 말해요.', ifFlag: 'lean:expose:belt' },
            { speaker: '하로', text: '…아직 아무에게도 안 넘겼어요. 알죠?', ifFlag: 'lean:deal:belt' },
            { speaker: '하로', text: '열쇠도 좌표도 있어요. 이제 에코예요.' },
          ],
        },
        { id: 'bt-done', kind: 'flag', flag: 'done:belt' },
        { id: 'bt-end', kind: 'end' },
      ],
    },
  ],
};
