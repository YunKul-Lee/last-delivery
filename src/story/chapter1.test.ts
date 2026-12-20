import { expect, test } from 'vitest';
import { PLANETS } from '../world/planets';
import { CHAPTER1, CHAPTER1_V1_STEP_IDS } from './chapter1';
import { STORY } from './story';
import { ScenarioRunner } from './runner';
import { colliderCircles } from './testColliders';
import type { GameEvent } from './types';

const steps = CHAPTER1.arcs[0].steps;
const point = (id: string) => CHAPTER1.points.find((p) => p.id === id)!;

function autoEvent(r: ScenarioRunner): GameEvent {
  const s = r.step!;
  if (s.kind === 'say') return { type: 'dialogueDone' };
  if (s.kind !== 'objective') throw new Error(`unexpected ${s.kind}`);
  const c = s.condition;
  switch (c.kind) {
    case 'carry':
      return { type: 'interacted', point: r.carrying ? c.to : c.from };
    case 'interact':
      return { type: 'interacted', point: c.point };
    case 'reach':
      return { type: 'reached', point: c.point };
    case 'landNear': {
      const p = point(c.point);
      return { type: 'landed', planet: p.planet, x: p.x + 5, z: p.z };
    }
    case 'landOnPad':
      return { type: 'landed', planet: c.planet, x: 0, z: 0 };
    case 'defeat':
      return { type: 'destroyed', encounter: c.encounter };
  }
}

test('every point is on a real planet and outside facility colliders', () => {
  for (const p of CHAPTER1.points) {
    const def = PLANETS.find((d) => d.id === p.planet);
    expect(def, p.id).toBeDefined();
    for (const c of colliderCircles(def!)) {
      expect(Math.hypot(p.x - c.x, p.z - c.z), `${p.id} vs ${c.kind}`).toBeGreaterThan(c.r + 1.2);
    }
  }
});

test('interact points are off the landing pad', () => {
  for (const p of CHAPTER1.points) expect(Math.hypot(p.x, p.z), p.id).toBeGreaterThan(17);
});

test('remote sites are 150–250 m from the pad', () => {
  for (const id of ['v-relay-site', 'i-antenna-site']) {
    const d = Math.hypot(point(id).x, point(id).z);
    expect(d).toBeGreaterThanOrEqual(150);
    expect(d).toBeLessThanOrEqual(250);
  }
});

test('terminals sit within 6 m of their landing sites', () => {
  expect(Math.hypot(point('v-relay-term').x - point('v-relay-site').x, point('v-relay-term').z - point('v-relay-site').z)).toBeLessThanOrEqual(6);
  expect(Math.hypot(point('i-antenna-term').x - point('i-antenna-site').x, point('i-antenna-term').z - point('i-antenna-site').z)).toBeLessThanOrEqual(6);
});

test('referenced points and clues exist, step ids unique', () => {
  const ids = new Set(CHAPTER1.points.map((p) => p.id));
  const clueIds = new Set(CHAPTER1.clues.map((c) => c.id));
  for (const s of steps) {
    if (s.kind === 'objective') {
      const c = s.condition;
      const refs = c.kind === 'carry' ? [c.from, c.to] : c.kind === 'landOnPad' || c.kind === 'defeat' ? [] : [c.point];
      for (const r of refs) expect(ids.has(r), `${s.id} → ${r}`).toBe(true);
      for (const r of refs) expect(point(r).planet, `${s.id} planet`).toBe(s.planet);
    }
    if (s.kind === 'clue') expect(clueIds.has(s.clue)).toBe(true);
  }
  const stepIds = steps.map((s) => s.id);
  expect(new Set(stepIds).size).toBe(stepIds.length);
});

test('lines are short and choices are few', () => {
  let choices = 0;
  for (const s of steps) {
    if (s.kind !== 'say') continue;
    for (const l of s.lines) {
      expect(l.text.length, l.text).toBeLessThanOrEqual(40);
      if (l.choices) choices++;
    }
  }
  expect(choices).toBeLessThanOrEqual(2);
});

test('clues are blackbox (vela3) and frequency (ice)', () => {
  expect(CHAPTER1.clues.map((c) => [c.id, c.planet])).toEqual([['blackbox', 'vela3'], ['frequency', 'ice']]);
});

test('full play-through reaches the end with both clues', () => {
  const r = new ScenarioRunner(CHAPTER1);
  r.start('vela3');
  for (let guard = 0; guard < 200 && r.arc; guard++) r.handle(autoEvent(r));
  expect(r.arc).toBeNull();
  expect(r.state.flags).toContain('done:arc:ch1');
  expect(r.state.clues).toEqual(['blackbox', 'frequency']);
  expect(r.state.flags).toEqual(expect.arrayContaining(['event:vela3', 'done:vela3', 'event:ice', 'yuna-aboard', 'done:ice']));
});

test('glacia event opens only after the blackbox clue', () => {
  const r = new ScenarioRunner(CHAPTER1);
  r.start('vela3');
  while (!r.state.clues.includes('blackbox')) {
    expect(r.hasNewEvent('ice')).toBe(false);
    r.handle(autoEvent(r));
  }
  for (let i = 0; i < 5 && !r.hasNewEvent('ice'); i++) r.handle(autoEvent(r));
  expect(r.hasNewEvent('ice')).toBe(true);
  expect(r.hasNewEvent('vela3')).toBe(false);
});

test('V1 ids equal current steps minus the ambush steps', () => {
  expect(steps.map((s) => s.id).filter((id) => !id.startsWith('i-ambush'))).toEqual([...CHAPTER1_V1_STEP_IDS]);
});

test('ambush sits between Yuna boarding and the return', () => {
  const ids = steps.map((s) => s.id);
  expect(ids.indexOf('i-aboard-talk')).toBeLessThan(ids.indexOf('i-ambush'));
  expect(ids.indexOf('i-ambush')).toBeLessThan(ids.indexOf('i-ambush-done'));
  expect(ids.indexOf('i-ambush-done')).toBeLessThan(ids.indexOf('i-return'));
});

test('encounter referenced by the defeat step exists on the same planet', () => {
  const s = steps.find((x) => x.id === 'i-ambush')!;
  expect(s.kind).toBe('objective');
  if (s.kind !== 'objective' || s.condition.kind !== 'defeat') throw new Error('not a defeat step');
  const e = CHAPTER1.encounters.find((x) => x.id === (s.condition as { encounter: string }).encounter)!;
  expect(e).toMatchObject({ planet: 'ice', drones: 4, startAltitude: 25, startLine: { speaker: '유나', text: '뒤에 뭔가 따라와요!' } });
  expect(s.planet).toBe('ice');
  expect(s.condition.count).toBe(4);
  expect(s.text).toBe('드론 격추');
});

test('a v1 save from before the ambush resumes into the ambush; after it, skips it', () => {
  const at = (id: string) => CHAPTER1_V1_STEP_IDS.indexOf(id);
  const before = new ScenarioRunner(CHAPTER1, { version: 3, arc: 'ch1', stepId: CHAPTER1_V1_STEP_IDS[at('i-aboard-talk')], clues: [], flags: [], planet: 'ice' });
  before.start('ice');
  before.handle({ type: 'dialogueDone' });
  expect(before.step?.id).toBe('i-ambush');
  const after = new ScenarioRunner(CHAPTER1, { version: 3, arc: 'ch1', stepId: CHAPTER1_V1_STEP_IDS[at('i-return')], clues: [], flags: [], planet: 'ice' });
  after.start('vela3');
  expect(after.step?.id).toBe('i-return');
});

test('STORY merges parts without duplicate ids', () => {
  for (const ids of [STORY.arcs.map((a) => a.id), STORY.points.map((p) => p.id), STORY.clues.map((c) => c.id), STORY.encounters.map((e) => e.id)]) {
    expect(new Set(ids).size).toBe(ids.length);
  }
  expect(STORY.arcs[0]).toMatchObject({ id: 'ch1', planet: 'vela3', requires: [] });
});
