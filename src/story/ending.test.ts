import { expect, test } from 'vitest';
import { ECHO, ECHO_CHOICE_STEP } from './echo';
import { ENDINGS, endingOf, fleetShown, recap, redoChoice, type Ending } from './ending';
import { ScenarioRunner } from './runner';
import { STORY } from './story';
import type { SaveState } from './types';

const PAST = ['lean:expose:volcano', 'lean:deal:jungle', 'lean:deliver:station', 'lean:expose:ocean', 'lean:deal:desert', 'lean:deliver:belt'];
const DONE = ['ch1', 'ignis', 'verdant', 'halo', 'thalassa', 'duin', 'belt'].map((a) => `done:arc:${a}`);
const KINDS: Ending[] = ['deliver', 'expose', 'deal'];
const save = (over: Partial<SaveState>): SaveState => ({ version: 3, arc: null, stepId: null, clues: ['blackbox', 'echo-coords'], flags: [], planet: 'echo', ...over });
const ended = (k: Ending) => save({ flags: [...DONE, ...PAST, `lean:${k}:echo`, 'done:arc:echo', 'done:echo', `done:arc:echo-${k}`] });

test('endingOf is null before the end', () => {
  expect(endingOf([])).toBeNull();
  expect(endingOf(['lean:deal:echo'])).toBeNull();
  expect(endingOf(['done:echo'])).toBeNull();
  for (const k of KINDS) expect(endingOf(ended(k).flags)).toBe(k);
});

test("redoChoice clears only Echo's outcome", () => {
  const before = ended('deal');
  const copy = structuredClone(before);
  const after = redoChoice(before);
  expect(before).toEqual(copy);
  expect(after).toEqual({ version: 3, arc: 'echo', stepId: ECHO_CHOICE_STEP, clues: before.clues, flags: [...DONE, ...PAST], planet: 'echo' });
});

test('redo then another choice opens only that arc', () => {
  const r = new ScenarioRunner(STORY, redoChoice(ended('deal')));
  const out = r.start('echo');
  expect(out[0].type).toBe('say');
  r.choose('lean:expose:echo');
  r.handle({ type: 'dialogueDone' });
  expect(r.arc).toBeNull();
  expect(r.nextArc()?.id).toBe('echo-expose');
  expect(ECHO.arcs.filter((a) => a.requires.every((f) => r.state.flags.includes(f))).map((a) => a.id)).toEqual(['echo', 'echo-expose']);
});

test('recap follows the story order and skips missing planets', () => {
  const all = recap([...PAST].reverse());
  expect(all.map((l) => l.planet)).toEqual(['volcano', 'jungle', 'station', 'ocean', 'desert', 'belt']);
  expect(recap(PAST.filter((f) => !f.endsWith(':ocean'))).map((l) => l.planet)).toEqual(['volcano', 'jungle', 'station', 'desert', 'belt']);
  expect(recap([])).toEqual([]);
  expect(recap(['lean:deal:echo'])).toEqual([]);
});

test('recap and ending copy are short and differ per choice', () => {
  const texts = KINDS.flatMap((k) => recap(PAST.map((f) => f.replace(/^lean:[^:]+/, `lean:${k}`))).map((l) => l.text));
  expect(new Set(texts).size).toBe(18);
  for (const t of texts) expect(t.length, t).toBeLessThanOrEqual(40);
  for (const k of KINDS) {
    expect(ENDINGS[k].lines.length).toBeGreaterThanOrEqual(3);
    expect(ENDINGS[k].lines.length).toBeLessThanOrEqual(4);
    for (const l of ENDINGS[k].lines) expect(l.length, l).toBeLessThanOrEqual(40);
  }
});

test('the fleet shows from its arrival until the delivery ending', () => {
  const at = (stepId: string, arc = 'echo') => fleetShown(save({ arc, stepId }));
  expect(fleetShown(save({}))).toBe(false);
  for (const s of ['ec-intro', 'ec-supply', 'ec-child-talk']) expect(at(s), s).toBe(false);
  for (const s of ['ec-fleet', 'ec-rhea', 'ec-choice']) expect(at(s), s).toBe(true);
  expect(fleetShown(save({ arc: 'echo-deliver', stepId: 'ed-escape', flags: ['done:arc:echo'] }))).toBe(true);
  expect(fleetShown(ended('deliver'))).toBe(false);
  expect(fleetShown(ended('expose'))).toBe(true);
  expect(fleetShown(redoChoice(ended('deliver')))).toBe(true);
});
