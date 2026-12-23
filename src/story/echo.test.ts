import { expect, test } from 'vitest';
import { CHASE_ORIGIN, ECHO_CEILING } from '../world/planets/echoLayout';
import { ECHO } from './echo';
import { endingOf, type Ending } from './ending';
import { ScenarioRunner } from './runner';
import { STORY } from './story';
import type { GameEvent, Line, SaveState } from './types';

const KINDS: Ending[] = ['deliver', 'expose', 'deal'];
const LABELS: Record<Ending, string> = {
  deliver: '끝까지 숨겨 줄게요. 배송은 계속돼요',
  expose: '전부 방송해요. 온 우주가 보게',
  deal: '증거를 넘기고 값을 받을게요',
};
const PLANETS = ['volcano', 'jungle', 'station', 'ocean', 'desert', 'belt'];
const DONE = ['ch1', 'ignis', 'verdant', 'halo', 'thalassa', 'duin', 'belt'].map((a) => `done:arc:${a}`);
const afterBelt = (lean: Ending | null = 'deliver'): SaveState => ({
  version: 3, arc: null, stepId: null, clues: ['echo-coords'],
  flags: [...DONE, 'done:belt', ...(lean ? PLANETS.map((p) => `lean:${lean}:${p}`) : [])],
  planet: 'belt',
});
const point = (id: string) => ECHO.points.find((p) => p.id === id)!;
const sayLines = (arc: (typeof ECHO.arcs)[number]): Line[] => arc.steps.flatMap((s) => (s.kind === 'say' ? s.lines : []));

function autoEvent(r: ScenarioRunner): GameEvent {
  const s = r.step!;
  if (s.kind === 'say') return { type: 'dialogueDone' };
  if (s.kind !== 'objective') throw new Error(`unexpected ${s.kind}`);
  const c = s.condition;
  switch (c.kind) {
    case 'interact':
      return { type: 'interacted', point: c.point };
    case 'carry':
      return { type: 'interacted', point: r.carrying ? c.to : c.from };
    case 'landNear':
      return { type: 'landed', planet: 'echo', x: point(c.point).x, z: point(c.point).z };
    case 'landOnPad':
    case 'escape':
      return { type: 'landed', planet: 'echo', x: 0, z: 0 };
    case 'defeat':
      return { type: 'destroyed', encounter: c.encounter };
    default:
      throw new Error(`unexpected ${c.kind}`);
  }
}

/** 공통 아크를 끝까지. 선택은 pick. 나온 대사를 함께 돌려준다. */
function playCommon(pick: Ending, lean: Ending | null = 'deliver') {
  const r = new ScenarioRunner(STORY, afterBelt(lean));
  const said: Line[] = [];
  const collect = (out: ReturnType<ScenarioRunner['handle']>) => out.forEach((o) => o.type === 'say' && said.push(...o.lines));
  collect(r.arrive('echo'));
  for (let guard = 0; guard < 100 && r.arc === 'echo'; guard++) {
    if (r.step!.id === 'ec-choice') r.choose(`lean:${pick}:echo`);
    collect(r.handle(autoEvent(r)));
  }
  expect(r.arc).toBeNull();
  return { r, said };
}

test('step ids are fixed (they are stored in saves)', () => {
  expect(Object.fromEntries(ECHO.arcs.map((a) => [a.id, a.steps.map((s) => s.id)]))).toEqual({
    echo: ['ec-intro', 'ec-land', 'ec-brief', 'ec-supply', 'ec-child', 'ec-child-talk', 'ec-fleet', 'ec-rhea', 'ec-choice', 'ec-end'],
    'echo-deliver': ['ed-brief', 'ed-land', 'ed-beacon', 'ed-alarm', 'ed-escape', 'ed-after', 'ed-done', 'ed-end'],
    'echo-expose': ['ex-brief', 'ex-wave1', 'ex-mid', 'ex-wave2', 'ex-after', 'ex-return', 'ex-done', 'ex-end'],
    'echo-deal': ['el-brief', 'el-land', 'el-captain', 'el-talk', 'el-done', 'el-end'],
  });
  expect(ECHO.arcs.map((a) => a.requires)).toEqual([['done:arc:belt'], ['lean:deliver:echo'], ['lean:expose:echo'], ['lean:deal:echo']]);
});

test.each(KINDS)('the %s ending plays through', (k) => {
  const { r } = playCommon(k, 'deal');
  expect(endingOf(r.state.flags)).toBeNull();
  expect(r.nextArc()?.id).toBe(`echo-${k}`);
  r.arrive('echo');
  for (let guard = 0; guard < 100 && r.arc; guard++) {
    expect(r.arc).toBe(`echo-${k}`);
    r.handle(autoEvent(r));
  }
  expect(endingOf(r.state.flags)).toBe(k);
  expect(r.nextArc()).toBeNull();
});

test('echo is locked until belt ends', () => {
  const s = afterBelt();
  expect(new ScenarioRunner(STORY, { ...s, flags: s.flags.filter((f) => f !== 'done:arc:belt') }).lockedPlanets().has('echo')).toBe(true);
  const r = new ScenarioRunner(STORY, s);
  expect(r.lockedPlanets().has('echo')).toBe(false);
  expect(r.nextArc()?.id).toBe('echo');
});

test.each([null, ...KINDS])('every ending is offered whatever the past leans (%s)', (lean) => {
  const { said } = playCommon('deliver', lean);
  const choices = said.flatMap((l) => l.choices ?? []).filter((c) => c.flag);
  expect(choices.map((c) => [c.label, c.flag])).toEqual(KINDS.map((k) => [LABELS[k], `lean:${k}:echo`]));
});

test('child and Rhea lines differ per past choice', () => {
  for (const planet of ['ocean', 'belt']) {
    const lines = sayLines(ECHO.arcs[0]).filter((l) => l.ifFlag?.endsWith(`:${planet}`));
    expect(lines.map((l) => l.ifFlag)).toEqual(KINDS.map((k) => `lean:${k}:${planet}`));
    for (const k of KINDS) {
      const said = playCommon('deal', k).said.map((l) => l.text);
      expect(lines.filter((l) => said.includes(l.text)).map((l) => l.ifFlag)).toEqual([`lean:${k}:${planet}`]);
    }
  }
});

test('lines ≤ 40 chars (radio included) and ≤ 2 choice lines per arc', () => {
  for (const arc of ECHO.arcs) {
    const lines = sayLines(arc);
    expect(lines.filter((l) => l.choices).length).toBeLessThanOrEqual(2);
    for (const l of lines) for (const t of [l.text, ...(l.choices ?? []).map((c) => c.reply)]) expect(t.length, t).toBeLessThanOrEqual(40);
  }
  for (const e of ECHO.encounters) expect(e.startLine.text.length).toBeLessThanOrEqual(40);
});

test('the scouts chase from the ridge, the drones come in two waves of three', () => {
  const get = (id: string) => ECHO.encounters.find((e) => e.id === id);
  expect(get('echo-scouts')).toMatchObject({ drones: 3, behavior: 'chase', origin: CHASE_ORIGIN, ceiling: ECHO_CEILING, craft: 'hunter' });
  for (const id of ['echo-wave1', 'echo-wave2']) expect(get(id)).toMatchObject({ drones: 3, startAltitude: 40 });
  const { r } = playCommon('deliver');
  r.arrive('echo');
  while (r.step!.id !== 'ed-alarm') r.handle(autoEvent(r));
  expect(new ScenarioRunner(STORY, r.state).upcomingEncounter()?.origin).toEqual(CHASE_ORIGIN);
});

test('resume right after the choice', () => {
  for (const k of KINDS) {
    const resumed = new ScenarioRunner(STORY, playCommon(k).r.state);
    resumed.start('echo');
    expect(resumed.arc).toBe(`echo-${k}`);
  }
});
