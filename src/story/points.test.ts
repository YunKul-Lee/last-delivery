import { expect, test } from 'vitest';
import { revealState, shownPoints } from './points';
import type { PointDef } from './types';
import { STORY } from './story';

test('npc marked as fixture stays visible after its step (도르 during the ledger talk)', () => {
  const ids = shownPoints(STORY.points, 'volcano', []).map((p) => p.id);
  expect(ids).toContain('ig-dor');
  expect(ids).toEqual(expect.arrayContaining(['ig-pump-site', 'ig-pump-term']));
  expect(ids).not.toContain('ig-cell');
});

test('active points come first and are not duplicated', () => {
  const dor = STORY.points.find((p) => p.id === 'ig-dor')!;
  const ids = shownPoints(STORY.points, 'volcano', [dor]).map((p) => p.id);
  expect(ids[0]).toBe('ig-dor');
  expect(ids.filter((id) => id === 'ig-dor')).toHaveLength(1);
});

test('yuna is not a fixture', () => {
  expect(shownPoints(STORY.points, 'ice', []).map((p) => p.id)).not.toContain('i-yuna');
});

test('revealState: hidden until within revealAt, then stays shown', () => {
  const p = { id: 't1', planet: 'jungle', x: 0, z: 0, radius: 3, prompt: '', prop: 'terminal', revealAt: 25 } as PointDef;
  const seen = new Set<string>();
  expect(revealState(p, 40, seen)).toBe('faint');
  expect(revealState(p, 24, seen)).toBe('shown');
  expect(revealState(p, 60, seen)).toBe('shown');
  expect(revealState({ ...p, id: 't2' }, 60, seen)).toBe('faint');
  expect(revealState({ ...p, revealAt: undefined }, 500, new Set())).toBe('shown');
  expect(revealState(undefined, 500, new Set())).toBe('shown');
});

test('standsWith keeps a point up during the listed steps or after a flag', () => {
  const rhea = { id: 'r', planet: 'belt', x: 0, z: 0, radius: 2, prompt: '', prop: 'npc' as const, standsWith: ['talk', 'done:belt'] };
  expect(shownPoints([rhea], 'belt', [], ['talk'])).toEqual([rhea]);
  expect(shownPoints([rhea], 'belt', [], [undefined, 'done:belt'])).toEqual([rhea]);
  expect(shownPoints([rhea], 'belt', [], ['other'])).toEqual([]);
  expect(shownPoints([rhea], 'belt', [rhea], ['talk'])).toEqual([rhea]);
  expect(shownPoints([rhea], 'belt', [])).toEqual([]);
});
