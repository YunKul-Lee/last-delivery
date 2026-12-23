import { expect, test } from 'vitest';
import { getPlanet } from '../world/planets';
import { BELT_CEILING, CELL, CHASE_ORIGIN, REAR_ZONE, RHEA_HIDEOUT } from '../world/planets/beltLayout';
import { BELT } from './belt';
import { ScenarioRunner } from './runner';
import { STORY } from './story';
import { colliderCircles } from './testColliders';
import type { GameEvent, Line, SaveState } from './types';

const steps = BELT.arcs[0].steps;
const pirates = BELT.encounters[0];
const point = (id: string) => BELT.points.find((p) => p.id === id)!;
const afterDuin: SaveState = {
  version: 3,
  arc: null,
  stepId: null,
  clues: ['blackbox', 'frequency', 'ledger', 'echo-map', 'bounty', 'letters', 'nav-key'],
  flags: [
    'done:arc:ch1', 'done:volcano', 'done:arc:ignis', 'lean:expose:volcano', 'done:jungle', 'done:arc:verdant', 'lean:deal:jungle',
    'done:station', 'done:arc:halo', 'lean:deliver:station', 'done:ocean', 'done:arc:thalassa', 'lean:expose:ocean',
    'done:desert', 'done:arc:duin', 'lean:deal:desert',
  ],
  planet: 'desert',
};

function autoEvent(r: ScenarioRunner): GameEvent {
  const s = r.step!;
  if (s.kind === 'say') return { type: 'dialogueDone' };
  if (s.kind !== 'objective') throw new Error(`unexpected ${s.kind}`);
  const c = s.condition;
  switch (c.kind) {
    case 'interact':
    case 'infiltrate':
      return { type: 'interacted', point: c.point };
    case 'landNear':
      return { type: 'landed', planet: 'belt', x: point(c.point).x, z: point(c.point).z };
    case 'escape':
      return { type: 'landed', planet: c.planet, x: 0, z: 0 };
    default:
      throw new Error(`unexpected ${c.kind}`);
  }
}

function playThrough(pick: (r: ScenarioRunner) => void) {
  const r = new ScenarioRunner(STORY, afterDuin);
  const said: string[] = [];
  const texts: string[] = [];
  const collect = (out: ReturnType<ScenarioRunner['handle']>) => {
    for (const o of out) {
      if (o.type === 'say') said.push(...o.lines.map((l) => l.text));
      if (o.type === 'objective') texts.push(o.step.text);
    }
  };
  collect(r.start('belt'));
  expect(r.arc).toBe('belt');
  for (let guard = 0; guard < 100 && r.arc; guard++) {
    const s = r.step!;
    if (s.kind === 'say' && s.lines.some((l) => l.choices?.some((c) => c.flag))) pick(r);
    collect(r.handle(autoEvent(r)));
  }
  return { r, said, texts };
}

/** 지금 단계가 stepId가 될 때까지 진행한다. */
function runTo(stepId: string) {
  const r = new ScenarioRunner(STORY, afterDuin);
  r.start('belt');
  for (let guard = 0; guard < 100 && r.step?.id !== stepId; guard++) r.handle(autoEvent(r));
  expect(r.step?.id).toBe(stepId);
  return r;
}

test('step ids are fixed (they are stored in saves)', () => {
  expect(steps.map((s) => s.id)).toEqual([
    'bt-intro', 'bt-land', 'bt-brief', 'bt-rhea', 'bt-rhea-talk', 'bt-escape', 'bt-hideout', 'bt-rhea-hide', 'bt-choice', 'bt-clue', 'bt-haro', 'bt-done', 'bt-end',
  ]);
});

test('points stand clear of colliders', () => {
  expect(BELT.points.every((p) => p.planet === 'belt')).toBe(true);
  expect(point('bt-rear')).toMatchObject({ x: REAR_ZONE.x, z: REAR_ZONE.z, radius: REAR_ZONE.r });
  expect(point('bt-cell')).toMatchObject({ prop: 'npc', look: 'rhea', ...CELL });
  expect(point('bt-rhea-hide')).toMatchObject({ prop: 'npc', look: 'rhea', ...RHEA_HIDEOUT });
  for (const id of ['bt-cell', 'bt-rhea-hide']) {
    const p = point(id);
    for (const k of colliderCircles(getPlanet('belt')!)) expect(Math.hypot(p.x - k.x, p.z - k.z), `${id} vs ${k.kind}@${k.x},${k.z}`).toBeGreaterThan(k.r + 1.2);
  }
});

test('the pirates chase under a ceiling from the rear rock', () => {
  expect(pirates).toMatchObject({
    id: 'belt-pirates', planet: 'belt', drones: 3, startAltitude: 0, behavior: 'chase', craft: 'raider', ceiling: BELT_CEILING, origin: CHASE_ORIGIN,
    footText: '레아와 함께 우주선으로', ceilingText: '해적 감시망 — 고도 제한', landText: '추격 중에는 은신처에만 내릴 수 있습니다',
  });
});

test('lines ≤ 40 chars (radio included) and ≤ 2 choice lines', () => {
  let choiceLines = 0;
  const lines: Line[] = [...steps.flatMap((s) => (s.kind === 'say' ? s.lines : [])), pirates.startLine];
  for (const l of lines) {
    expect(l.text.length, l.text).toBeLessThanOrEqual(40);
    if (l.choices) {
      choiceLines++;
      for (const c of l.choices) expect(c.reply.length, c.reply).toBeLessThanOrEqual(40);
    }
  }
  expect(choiceLines).toBeLessThanOrEqual(2);
});

test('choice labels and objectives are the agreed copy', () => {
  const labels = steps.flatMap((s) => (s.kind === 'say' ? s.lines.flatMap((l) => (l.choices ?? []).filter((c) => c.flag).map((c) => [c.label, c.flag])) : []));
  expect(labels).toEqual([
    ['보급을 이어 갈게요. 조용히', 'lean:deliver:belt'],
    ['에코를 온 우주에 알려요', 'lean:expose:belt'],
    ['좌표면 큰돈이 되겠네요', 'lean:deal:belt'],
  ]);
  expect(playThrough((r) => r.choose('lean:deal:belt')).texts).toEqual(['기지 뒤편 바위에 착륙하세요', '레아를 찾으세요', '은신처로 탈출하세요', '레아와 이야기']);
});

test.each(['deliver', 'expose', 'deal'])('play-through choosing %s keeps earlier leans and gives the coordinates', (k) => {
  const { r } = playThrough((run) => run.choose(`lean:${k}:belt`));
  const flags = r.state.flags;
  expect(flags.filter((f) => f.startsWith('lean:'))).toEqual([
    'lean:expose:volcano', 'lean:deal:jungle', 'lean:deliver:station', 'lean:expose:ocean', 'lean:deal:desert', `lean:${k}:belt`,
  ]);
  expect(r.state.clues).toContain('echo-coords');
  expect(STORY.clues.find((c) => c.id === 'echo-coords')).toMatchObject({ name: '에코 최종 좌표', planet: 'belt' });
  expect(flags).toEqual(expect.arrayContaining(['done:belt', 'done:arc:belt']));
  expect(r.arc).toBeNull();
  expect(r.nextArc()?.id).toBe('echo');
});

test('haro line differs per choice', () => {
  const haro = steps.find((s) => s.id === 'bt-haro')!;
  if (haro.kind !== 'say') throw new Error('bt-haro is not say');
  const byFlag = Object.fromEntries(haro.lines.filter((l) => l.ifFlag).map((l) => [l.ifFlag!, l.text]));
  expect(Object.keys(byFlag)).toHaveLength(3);
  for (const k of ['deliver', 'expose', 'deal']) {
    const { said } = playThrough((run) => run.choose(`lean:${k}:belt`));
    for (const [flag, text] of Object.entries(byFlag)) expect(said.includes(text), `${k} → ${flag}`).toBe(flag === `lean:${k}:belt`);
  }
});

test('belt is locked until duin ends', () => {
  const before = new ScenarioRunner(STORY, { ...afterDuin, flags: afterDuin.flags.filter((f) => f !== 'done:arc:duin') });
  expect(before.lockedPlanets().has('belt')).toBe(true);
  expect(before.arrive('belt')).toEqual([]);
  const after = new ScenarioRunner(STORY, afterDuin);
  expect(after.lockedPlanets().has('belt')).toBe(false);
  expect(after.nextArc()?.id).toBe('belt');
});

test('guide points to the rear rock when off base and is silent on base', () => {
  const r = runTo('bt-rhea');
  expect(r.guide('belt', false)).toEqual({ text: '기지 뒤편 바위에 착륙하세요', target: point('bt-rear') });
  expect(r.guide('belt', true)).toBeNull();
  expect(r.guide('desert', false)).toBeNull();
  expect(runTo('bt-land').guide('belt', false)).toBeNull();
  expect(r.interactable('belt').map((p) => p.id)).toEqual(['bt-cell']);
  expect(r.target()).toMatchObject({ id: 'bt-cell', planet: 'belt' });
});

test('the lamps watch from the first step until Rhea is free, also while the briefing waits for an answer', () => {
  for (const step of ['bt-land', 'bt-brief', 'bt-rhea']) expect(runTo(step).watched('belt'), step).toBe(true);
  for (const step of ['bt-rhea-talk', 'bt-escape']) expect(runTo(step).watched('belt'), step).toBe(false);
});

test('infiltration phase is before, active, after', () => {
  expect(new ScenarioRunner(STORY, afterDuin).infiltration('belt')).toBeNull();
  expect(runTo('bt-brief').infiltration('belt')?.phase).toBe('before');
  expect(runTo('bt-rhea').infiltration('belt')?.phase).toBe('active');
  expect(runTo('bt-rhea-talk').infiltration('belt')?.phase).toBe('after');
  expect(runTo('bt-rhea').infiltration('desert')).toBeNull();
  const done = playThrough((run) => run.choose('lean:deal:belt')).r;
  expect(done.infiltration('belt')?.phase).toBe('after');
});

test('a save after freeing Rhea resumes with escape upcoming', () => {
  const r = runTo('bt-rhea');
  const out = r.handle({ type: 'interacted', point: 'bt-cell' });
  expect(out[0]).toEqual({ type: 'save' });
  const resumed = new ScenarioRunner(STORY, r.state);
  expect(resumed.step?.id).toBe('bt-rhea-talk');
  expect(resumed.upcomingObjective()?.id).toBe('bt-escape');
  expect(resumed.upcomingEncounter()?.origin).toEqual(CHASE_ORIGIN);
});
