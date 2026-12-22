import { expect, test, vi } from 'vitest';
import { NO_CONTRACT, ScenarioRunner } from './runner';
import { mergeScenarios } from './story';
import type { Scenario } from './types';

const mini: Scenario = {
  encounters: [],
  points: [
    { id: 'crate', planet: 'vela3', x: 10, z: 0, radius: 3, prompt: '상자 집기', prop: 'crate' },
    { id: 'drop', planet: 'vela3', x: -10, z: 0, radius: 3, prompt: '상자 놓기', prop: 'dropzone' },
    { id: 'gen', planet: 'ice', x: 5, z: 5, radius: 3, prompt: '발전기 켜기', prop: 'terminal' },
    { id: 'site', planet: 'ice', x: 100, z: 100, radius: 40, prompt: '', prop: 'relay' },
  ],
  clues: [{ id: 'c1', name: '단서 하나', description: '설명', planet: 'vela3' }],
  arcs: [{ id: 'a1', planet: 'vela3', requires: [], steps: [
    { id: 's-hello', kind: 'say', lines: [{ speaker: '하로', text: '안녕' }] },
    { id: 's-carry', kind: 'objective', text: '상자 운반', planet: 'vela3', condition: { kind: 'carry', from: 'crate', to: 'drop', count: 2 } },
    { id: 's-clue', kind: 'clue', clue: 'c1' },
    { id: 's-flag', kind: 'flag', flag: 'event:ice' },
    { id: 'gen', kind: 'objective', text: '발전기', planet: 'ice', condition: { kind: 'interact', point: 'gen' } },
    { id: 's-pad', kind: 'objective', text: '복귀', planet: 'vela3', condition: { kind: 'landOnPad', planet: 'vela3' } },
    { id: 's-end', kind: 'end' },
  ] }],
};
const combat: Scenario = {
  points: [],
  clues: [],
  encounters: [
    { id: 'e1', planet: 'ice', drones: 2, startAltitude: 25, startLine: { speaker: '유나', text: '뒤에!' } },
  ],
  arcs: [{ id: 'c', planet: 'ice', requires: [], steps: [
    { id: 'c-fight', kind: 'objective', text: '드론 격추', planet: 'ice', condition: { kind: 'defeat', encounter: 'e1', count: 2 } },
    { id: 'c-pad', kind: 'objective', text: '복귀', planet: 'vela3', condition: { kind: 'landOnPad', planet: 'vela3' } },
    { id: 'c-end', kind: 'end' },
  ] }],
};
const types = (o: { type: string }[]) => o.map((x) => x.type);
const toCarry = () => {
  const r = new ScenarioRunner(mini);
  r.start('vela3');
  r.handle({ type: 'dialogueDone' });
  return r;
};

test('runs to the end and collects the clue', () => {
  const r = new ScenarioRunner(mini);
  expect(types(r.start('vela3'))).toEqual(['say']);
  expect(types(r.handle({ type: 'dialogueDone' }))).toEqual(['objective']);
  expect(r.objectiveText()).toBe('상자 운반 (0/2)');
  r.handle({ type: 'interacted', point: 'crate' });
  expect(r.carrying).toBe(true);
  r.handle({ type: 'interacted', point: 'drop' });
  expect(r.objectiveText()).toBe('상자 운반 (1/2)');
  r.handle({ type: 'interacted', point: 'crate' });
  expect(types(r.handle({ type: 'interacted', point: 'drop' }))).toEqual(['save', 'clue', 'save', 'objective']);
  expect(r.state.clues).toEqual(['c1']);
  expect(r.step?.id).toBe('gen');
  r.handle({ type: 'interacted', point: 'gen' });
  expect(r.handle({ type: 'landed', planet: 'vela3', x: 3, z: -4 })).toEqual([{ type: 'save' }, { type: 'end', arc: 'a1' }, { type: 'save' }]);
  expect(r.arc).toBeNull();
  expect(r.step).toBeNull();
});

test('drop before pick-up is ignored', () => {
  const r = toCarry();
  expect(r.handle({ type: 'interacted', point: 'drop' })).toEqual([]);
  expect(r.carried).toBe(0);
  expect(r.carrying).toBe(false);
});

test('events for other planets or unrelated points are ignored', () => {
  const r = toCarry();
  expect(r.handle({ type: 'interacted', point: 'gen' })).toEqual([]);
  expect(r.handle({ type: 'reached', point: 'crate' })).toEqual([]);
  expect(r.step?.id).toBe('s-carry');
});

test('landNear requires radius, landOnPad requires 25m', () => {
  const near: Scenario = {
    ...mini,
    arcs: [{ id: 'n', planet: 'ice', requires: [], steps: [
      { id: 'a', kind: 'objective', text: 'a', planet: 'ice', condition: { kind: 'landNear', point: 'site' } },
      { id: 'b', kind: 'objective', text: 'b', planet: 'vela3', condition: { kind: 'landOnPad', planet: 'vela3' } },
      { id: 'c', kind: 'end' },
    ] }],
  };
  const r = new ScenarioRunner(near, { version: 3, arc: 'n', stepId: 's-hello', clues: [], flags: ['event:vela3'], planet: 'ice' });
  r.start('vela3');
  r.handle({ type: 'landed', planet: 'ice', x: 100, z: 145 });
  expect(r.step?.id).toBe('a');
  r.handle({ type: 'landed', planet: 'ice', x: 100, z: 130 });
  expect(r.step?.id).toBe('b');
  r.handle({ type: 'landed', planet: 'vela3', x: 0, z: 30 });
  expect(r.step?.id).toBe('b');
  r.handle({ type: 'landed', planet: 'vela3', x: 0, z: 20 });
  expect(r.arc).toBeNull();
});

test('no-contract radio once per landing on a planet without open event', () => {
  const r = toCarry();
  expect(r.handle({ type: 'landed', planet: 'ice', x: 0, z: 0 })).toEqual([{ type: 'radio', line: { speaker: '하로', text: NO_CONTRACT } }]);
  for (let i = 0; i < 2; i++) {
    r.handle({ type: 'interacted', point: 'crate' });
    r.handle({ type: 'interacted', point: 'drop' });
  }
  // event:ice가 섰으니 글라시아 착륙에 무전 없음(목표 행성이기도 함)
  expect(r.handle({ type: 'landed', planet: 'ice', x: 50, z: 50 })).toEqual([]);
});

test('resume mid-carry restarts the step with zero progress', () => {
  const r = toCarry();
  r.handle({ type: 'interacted', point: 'crate' });
  r.handle({ type: 'interacted', point: 'drop' });
  r.handle({ type: 'interacted', point: 'crate' });
  const again = new ScenarioRunner(mini, r.state);
  expect(types(again.start('vela3'))).toEqual(['objective']);
  expect(again.carried).toBe(0);
  expect(again.carrying).toBe(false);
  expect(again.objectiveText()).toBe('상자 운반 (0/2)');
});

test('resume on a say step replays it', () => {
  const r = new ScenarioRunner(mini, { version: 3, arc: 'a1', stepId: 's-hello', clues: [], flags: [], planet: 'vela3' });
  expect(r.start('vela3')).toEqual([{ type: 'say', lines: [{ speaker: '하로', text: '안녕' }] }]);
});

test('target follows carry state and landOnPad points at origin', () => {
  const r = toCarry();
  expect(r.target()).toEqual({ id: 'crate', planet: 'vela3', x: 10, z: 0 });
  r.handle({ type: 'interacted', point: 'crate' });
  expect(r.target()).toEqual({ id: 'drop', planet: 'vela3', x: -10, z: 0 });
  const p = new ScenarioRunner(mini, { version: 3, arc: 'a1', stepId: 's-pad', clues: [], flags: [], planet: 'ice' });
  p.start('ice');
  expect(p.target()).toEqual({ id: null, planet: 'vela3', x: 0, z: 0 });
  expect(new ScenarioRunner(mini).target()).toBeNull();
});

test('activePoints only for the objective planet', () => {
  const r = toCarry();
  expect(r.activePoints('vela3').map((p) => p.id)).toEqual(['crate', 'drop']);
  expect(r.activePoints('ice')).toEqual([]);
});

test('clueFor and hasNewEvent', () => {
  const r = toCarry();
  expect(r.clueFor('vela3')).toBeUndefined();
  expect(r.hasNewEvent('ice')).toBe(false);
  for (let i = 0; i < 2; i++) {
    r.handle({ type: 'interacted', point: 'crate' });
    r.handle({ type: 'interacted', point: 'drop' });
  }
  expect(r.clueFor('vela3')?.id).toBe('c1');
  expect(r.hasNewEvent('ice')).toBe(true);
  const s = r.state;
  const d = new ScenarioRunner(mini, { ...s, flags: [...s.flags, 'done:ice'] });
  expect(d.hasNewEvent('ice')).toBe(false);
});

test('state is a copy', () => {
  const r = toCarry();
  r.state.clues.push('x');
  expect(r.state.clues).toEqual([]);
});

test('interactable: only the point an F press would advance', () => {
  const r = toCarry();
  expect(r.interactable('vela3').map((p) => p.id)).toEqual(['crate']);
  r.handle({ type: 'interacted', point: 'crate' });
  expect(r.interactable('vela3').map((p) => p.id)).toEqual(['drop']);
  expect(r.interactable('ice')).toEqual([]);
  const g = new ScenarioRunner(mini, { version: 3, arc: 'a1', stepId: 'gen', clues: [], flags: [], planet: 'ice' });
  g.start('ice');
  expect(g.interactable('ice').map((p) => p.id)).toEqual(['gen']);
  const pad = new ScenarioRunner(mini, { version: 3, arc: 'a1', stepId: 's-pad', clues: [], flags: [], planet: 'vela3' });
  pad.start('vela3');
  expect(pad.interactable('vela3')).toEqual([]);
});

test('defeat objective completes after count destroyed events of its encounter', () => {
  const r = new ScenarioRunner(combat);
  r.start('ice');
  expect(r.objectiveText()).toBe('드론 격추 (0/2)');
  expect(r.handle({ type: 'destroyed', encounter: 'e1' })).toEqual([]);
  expect(r.objectiveText()).toBe('드론 격추 (1/2)');
  expect(types(r.handle({ type: 'destroyed', encounter: 'e1' }))).toEqual(['save', 'objective']);
  expect(r.step?.id).toBe('c-pad');
});

test('destroyed events of another encounter are ignored', () => {
  const r = new ScenarioRunner(combat);
  r.start('ice');
  r.handle({ type: 'destroyed', encounter: 'other' });
  expect(r.objectiveText()).toBe('드론 격추 (0/2)');
});

test('activeEncounter only on the objective planet and only while the defeat step is current', () => {
  const r = new ScenarioRunner(combat);
  r.start('ice');
  expect(r.activeEncounter('ice')?.id).toBe('e1');
  expect(r.activeEncounter('vela3')).toBeNull();
  r.handle({ type: 'destroyed', encounter: 'e1' });
  r.handle({ type: 'destroyed', encounter: 'e1' });
  expect(r.activeEncounter('ice')).toBeNull();
  expect(toCarry().activeEncounter('vela3')).toBeNull();
});

test('defeat target and activePoints: none (no map point)', () => {
  const r = new ScenarioRunner(combat);
  r.start('ice');
  expect(r.activePoints('ice')).toEqual([]);
  expect(r.interactable('ice')).toEqual([]);
  expect(r.target()).toBeNull();
});

test('resume mid-combat restarts at 0 kills', () => {
  const r = new ScenarioRunner(combat);
  r.start('ice');
  r.handle({ type: 'destroyed', encounter: 'e1' });
  const again = new ScenarioRunner(combat, r.state);
  again.start('ice');
  expect(again.objectiveText()).toBe('드론 격추 (0/2)');
});

test('state stores the step id, and an unknown id falls back to the first step', () => {
  const r = toCarry();
  expect(r.state).toMatchObject({ version: 3, arc: 'a1', stepId: 's-carry' });
  const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
  const x = new ScenarioRunner(mini, { version: 3, arc: 'a1', stepId: 'nope', clues: [], flags: [], planet: 'vela3' });
  expect(x.step?.id).toBe('s-hello');
  expect(warn).toHaveBeenCalled();
  warn.mockRestore();
  const done = new ScenarioRunner(combat);
  done.start('ice');
  done.handle({ type: 'destroyed', encounter: 'e1' });
  done.handle({ type: 'destroyed', encounter: 'e1' });
  done.handle({ type: 'landed', planet: 'vela3', x: 0, z: 0 });
  expect(done.state).toMatchObject({ arc: null, stepId: null });
  expect(done.state.flags).toContain('done:arc:c');
  const again2 = new ScenarioRunner(combat, done.state);
  expect(again2.start('ice')).toEqual([]);
  expect(again2.step).toBeNull();
});

test('restartStep resets defeat progress (retry after losing)', () => {
  const r = new ScenarioRunner(combat);
  r.start('ice');
  r.handle({ type: 'destroyed', encounter: 'e1' });
  expect(r.objectiveText()).toBe('드론 격추 (1/2)');
  r.restartStep();
  expect(r.objectiveText()).toBe('드론 격추 (0/2)');
  expect(r.step?.id).toBe('c-fight');
});

// ── 아크 ───────────────────────────────────
const two: Scenario = {
  ...mini,
  arcs: [
    mini.arcs[0],
    {
      id: 'a2',
      planet: 'ice',
      requires: ['done:arc:a1'],
      steps: [
        {
          id: 'b-ask',
          kind: 'say',
          lines: [{ speaker: '도르', text: '어떻게 할래요?', choices: [{ label: 'X', reply: 'x', flag: 'lean:x:ice' }, { label: 'Y', reply: 'y', flag: 'lean:y:ice' }] }],
        },
        {
          id: 'b-react',
          kind: 'say',
          lines: [
            { speaker: '하로', text: 'X 반응', ifFlag: 'lean:x:ice' },
            { speaker: '하로', text: 'Y 반응', ifFlag: 'lean:y:ice' },
            { speaker: '하로', text: '공통' },
          ],
        },
        { id: 'b-end', kind: 'end' },
      ],
    },
  ],
};
const finishA1 = (r: ScenarioRunner) => {
  r.start('vela3');
  r.handle({ type: 'dialogueDone' });
  for (let i = 0; i < 2; i++) {
    r.handle({ type: 'interacted', point: 'crate' });
    r.handle({ type: 'interacted', point: 'drop' });
  }
  r.handle({ type: 'interacted', point: 'gen' });
  r.handle({ type: 'landed', planet: 'vela3', x: 0, z: 0 });
};

test('arc starts on arrival only when open', () => {
  const r = new ScenarioRunner(two);
  r.start('vela3');
  expect(r.arrive('ice')).toEqual([]);
  expect(r.arc).toBe('a1');
  finishA1(r);
  expect(r.arc).toBeNull();
  expect(r.arrive('vela3')).toEqual([]);
  expect(types(r.arrive('ice'))).toEqual(['say']);
  expect(r.arc).toBe('a2');
});

test('end marks done:arc and emits end with the arc id', () => {
  const r = new ScenarioRunner(two);
  finishA1(r);
  expect(r.state.flags).toContain('done:arc:a1');
  expect(r.state).toMatchObject({ version: 3, arc: null, stepId: null });
});

test('arrive does not start another arc while one is active', () => {
  const r = new ScenarioRunner(two);
  finishA1(r);
  r.arrive('ice');
  expect(r.arrive('ice')).toEqual([]);
  expect(r.arrive('vela3')).toEqual([]);
  expect(r.step?.id).toBe('b-ask');
});

test('choose replaces lean flag of the same planet', () => {
  const r = new ScenarioRunner(two);
  r.choose('lean:x:ice');
  r.choose('lean:y:ice');
  r.choose('lean:x:vela3');
  r.choose('foo');
  r.choose('foo');
  expect([...r.state.flags].sort()).toEqual(['foo', 'lean:x:vela3', 'lean:y:ice']);
});

test('ifFlag lines are filtered at say time', () => {
  const r = new ScenarioRunner(two);
  finishA1(r);
  r.arrive('ice');
  r.choose('lean:y:ice');
  const out = r.handle({ type: 'dialogueDone' });
  expect(out).toEqual([{ type: 'say', lines: [{ speaker: '하로', text: 'Y 반응', ifFlag: 'lean:y:ice' }, { speaker: '하로', text: '공통' }] }]);
  expect(r.handle({ type: 'dialogueDone' })).toEqual([{ type: 'end', arc: 'a2' }, { type: 'save' }]);
});

test('nextArc and lockedPlanets', () => {
  const r = new ScenarioRunner(two);
  r.start('vela3');
  expect([...r.lockedPlanets()]).toEqual(['ice']);
  expect(r.nextArc()).toBeNull();
  finishA1(r);
  expect([...r.lockedPlanets()]).toEqual([]);
  expect(r.nextArc()?.id).toBe('a2');
  expect(r.hasNewEvent('ice')).toBe(true);
  r.arrive('ice');
  expect(r.nextArc()).toBeNull();
  r.handle({ type: 'dialogueDone' });
  r.handle({ type: 'dialogueDone' });
  expect(r.nextArc()).toBeNull();
  expect(r.state.flags).toContain('done:arc:a2');
});

test('unknown arc in save starts fresh with a warning', () => {
  const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
  const r = new ScenarioRunner(two, { version: 3, arc: 'zzz', stepId: 'q', clues: [], flags: [], planet: 'vela3' });
  expect(warn).toHaveBeenCalled();
  expect(r.arc).toBeNull();
  expect(types(r.start('vela3'))).toEqual(['say']);
  expect(r.arc).toBe('a1');
  warn.mockRestore();
});

test('resume mid-arc restarts that step', () => {
  const r = new ScenarioRunner(two, { version: 3, arc: 'a2', stepId: 'b-react', clues: [], flags: ['done:arc:a1'], planet: 'ice' });
  expect(r.start('vela3')).toEqual([{ type: 'say', lines: [{ speaker: '하로', text: '공통' }] }]);
});

test('target carries the point id (null for the pad)', () => {
  const r = toCarry();
  expect(r.target()?.id).toBe('crate');
  const p = new ScenarioRunner(mini, { version: 3, arc: 'a1', stepId: 's-pad', clues: [], flags: [], planet: 'ice' });
  p.start('ice');
  expect(p.target()?.id).toBeNull();
});

const chase: Scenario = {
  points: [],
  clues: [],
  encounters: [{ id: 'h1', planet: 'station', drones: 3, startAltitude: 0, behavior: 'chase', startLine: { speaker: '사냥꾼', text: '찾았다' } }],
  arcs: [{ id: 'h', planet: 'station', requires: [], steps: [
    { id: 'h-intro', kind: 'say', lines: [{ speaker: '하로', text: '도착' }] },
    { id: 'h-clue', kind: 'flag', flag: 'x' },
    { id: 'h-run', kind: 'objective', text: '도킹 베이로 피하세요', planet: 'station', condition: { kind: 'escape', encounter: 'h1', planet: 'station' } },
    { id: 'h-after', kind: 'say', lines: [{ speaker: '하로', text: '휴' }] },
    { id: 'h-end', kind: 'end' },
  ] }],
};

test('escape is satisfied by landing on that planet pad and exposes its encounter', () => {
  const r = new ScenarioRunner(chase);
  r.start('station');
  expect(r.activeEncounter('station')).toBeNull();
  r.handle({ type: 'dialogueDone' });
  expect(r.step?.id).toBe('h-run');
  expect(r.activeEncounter('station')?.id).toBe('h1');
  expect(r.activeEncounter('vela3')).toBeNull();
  expect(r.target()).toEqual({ id: null, planet: 'station', x: 0, z: 0 });
  expect(r.objectiveText()).toBe('도킹 베이로 피하세요');
  expect(r.activePoints('station')).toEqual([]);
  // 다른 곳 착륙·처치는 무시
  expect(r.handle({ type: 'landed', planet: 'station', x: 200, z: 0 }).some((o) => o.type === 'save')).toBe(false);
  r.handle({ type: 'destroyed', encounter: 'h1' });
  expect(r.step?.id).toBe('h-run');
  const out = r.handle({ type: 'landed', planet: 'station', x: 3, z: -2 });
  expect(types(out)).toContain('save');
  expect(r.step?.id).toBe('h-after');
  expect(r.activeEncounter('station')).toBeNull();
});

test('upcomingObjective looks past say steps', () => {
  const r = new ScenarioRunner(chase);
  expect(r.upcomingObjective()).toBeNull();
  r.start('station');
  expect(r.step?.id).toBe('h-intro');
  expect(r.upcomingObjective()?.id).toBe('h-run');
  r.handle({ type: 'dialogueDone' });
  expect(r.upcomingObjective()?.id).toBe('h-run');
  r.handle({ type: 'landed', planet: 'station', x: 0, z: 0 });
  expect(r.upcomingObjective()).toBeNull();
});

const salvageMini: Scenario = {
  encounters: [],
  clues: [],
  points: [{ id: 'wreck', planet: 'ocean', x: 700, z: -700, radius: 12, prompt: '인양', prop: 'wreck' }],
  arcs: [{ id: 'sv', planet: 'ocean', requires: [], steps: [
    { id: 'sv-lift', kind: 'objective', text: '인양하세요', planet: 'ocean',
      condition: { kind: 'salvage', point: 'wreck', planet: 'ocean', carryText: '가져가세요', liftLine: { speaker: '하로', text: '올라왔어요!' } } },
    { id: 'sv-end', kind: 'end' },
  ] }],
};

test('salvage: lifting holds the container, landing on the pad completes', () => {
  const r = new ScenarioRunner(salvageMini);
  r.start('ocean');
  expect(r.handle({ type: 'landed', planet: 'ocean', x: 0, z: 0 })).toEqual([]);
  expect(r.salvage?.carrying).toBe(false);
  expect(r.activePoints('ocean').map((p) => p.id)).toEqual(['wreck']);
  const out = r.handle({ type: 'salvaged', point: 'wreck' });
  expect(out).toEqual([{ type: 'radio', line: { speaker: '하로', text: '올라왔어요!' } }]);
  expect(r.salvage).toMatchObject({ carrying: true, point: { id: 'wreck' } });
  expect(r.carrying).toBe(true);
  expect(r.target()).toEqual({ id: null, planet: 'ocean', x: 0, z: 0 });
  expect(r.objectiveText()).toBe('가져가세요');
  expect(r.activePoints('ocean')).toEqual([]);
  expect(r.interactable('ocean')).toEqual([]);
  expect(r.handle({ type: 'salvaged', point: 'wreck' })).toEqual([]);
  expect(types(r.handle({ type: 'landed', planet: 'ocean', x: 3, z: 4 }))).toEqual(['save', 'end', 'save']);
});

test('landing off the pad keeps the container', () => {
  const r = new ScenarioRunner(salvageMini);
  r.start('ocean');
  r.handle({ type: 'salvaged', point: 'wreck' });
  r.handle({ type: 'landed', planet: 'ocean', x: 60, z: 0 });
  expect(r.step?.id).toBe('sv-lift');
  expect(r.salvage?.carrying).toBe(true);
  r.handle({ type: 'landed', planet: 'ocean', x: 0, z: 0 });
  expect(r.arc).toBeNull();
});

test('resume while carrying restarts the salvage', () => {
  const r = new ScenarioRunner(salvageMini);
  r.start('ocean');
  r.handle({ type: 'salvaged', point: 'wreck' });
  const again = new ScenarioRunner(salvageMini, r.state);
  again.start('ocean');
  expect(again.step?.id).toBe('sv-lift');
  expect(again.salvage?.carrying).toBe(false);
  expect(again.activePoints('ocean').map((p) => p.id)).toEqual(['wreck']);
  expect(again.objectiveText()).toBe('인양하세요');
});

// ── 호위(escort)
const escortScenario = (): Scenario => ({
  encounters: [],
  clues: [],
  points: [],
  escorts: [{ id: 'esc', planet: 'desert', route: [[20, -640], [30, -24]], raids: [], lowLine: { speaker: '하로', text: 'x' } }],
  arcs: [
    {
      id: 'd',
      planet: 'desert',
      requires: [],
      steps: [
        { id: 'd-say', kind: 'say', lines: [{ speaker: '하로', text: 'x' }] },
        { id: 'd-escort', kind: 'objective', text: '운반차를 지키세요', planet: 'desert', condition: { kind: 'escort', escort: 'esc' } },
        { id: 'd-pad', kind: 'objective', text: '착륙장에 내리세요', planet: 'desert', condition: { kind: 'landOnPad', planet: 'desert' } },
        { id: 'd-end', kind: 'end' },
      ],
    },
  ],
});
const atEscort = () => {
  const r = new ScenarioRunner(escortScenario());
  r.start('desert');
  r.handle({ type: 'dialogueDone' });
  return r;
};

test('escorted completes the escort step and saves', () => {
  const r = atEscort();
  expect(r.handle({ type: 'escorted', escort: 'other' })).toEqual([]);
  expect(r.step?.id).toBe('d-escort');
  const out = r.handle({ type: 'escorted', escort: 'esc' });
  expect(out.map((o) => o.type)).toEqual(['save', 'objective']);
  expect(r.step?.id).toBe('d-pad');
});

test('escort step targets the route start and shows its text', () => {
  const r = atEscort();
  expect(r.target()).toEqual({ id: null, planet: 'desert', x: 20, z: -640 });
  expect(r.objectiveText()).toBe('운반차를 지키세요');
  expect(r.activePoints('desert')).toEqual([]);
});

test('activeEscort only on its planet and step', () => {
  const r = atEscort();
  expect(r.activeEscort('desert')?.id).toBe('esc');
  expect(r.activeEscort('ocean')).toBeNull();
  expect(r.activeEncounter('desert')).toBeNull();
  r.handle({ type: 'escorted', escort: 'esc' });
  expect(r.activeEscort('desert')).toBeNull();
});

test('escortPhase goes before → active → after and stays after once the arc is done', () => {
  const r = new ScenarioRunner(escortScenario());
  expect(r.escortPhase('desert')).toBeNull();
  r.start('desert');
  expect(r.escortPhase('desert')?.phase).toBe('before');
  expect(r.escortPhase('ocean')).toBeNull();
  r.handle({ type: 'dialogueDone' });
  expect(r.escortPhase('desert')).toMatchObject({ phase: 'active', def: { id: 'esc' } });
  r.handle({ type: 'escorted', escort: 'esc' });
  expect(r.escortPhase('desert')?.phase).toBe('after');
  r.handle({ type: 'landed', planet: 'desert', x: 0, z: 0 });
  expect(r.arc).toBeNull();
  expect(r.escortPhase('desert')?.phase).toBe('after');
});

test('resume on the escort step starts it over; resume after it does not', () => {
  const r = atEscort();
  expect(new ScenarioRunner(escortScenario(), r.state).escortPhase('desert')?.phase).toBe('active');
  r.handle({ type: 'escorted', escort: 'esc' });
  const later = new ScenarioRunner(escortScenario(), r.state);
  expect(later.escortPhase('desert')?.phase).toBe('after');
  expect(later.activeEscort('desert')).toBeNull();
});

test('mergeScenarios keeps escorts', () => {
  const none: Scenario = { arcs: [], points: [], clues: [], encounters: [] };
  expect(mergeScenarios(none, escortScenario()).escorts?.map((e) => e.id)).toEqual(['esc']);
});
