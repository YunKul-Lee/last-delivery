import { expect, test } from 'vitest';
import { getPlanet } from '../world/planets';
import { BAY, CHASE_CEILING } from '../world/planets/station';
import { HALO } from './halo';
import { ScenarioRunner } from './runner';
import { STORY } from './story';
import { colliderCircles } from './testColliders';
import type { GameEvent, SaveState } from './types';

const steps = HALO.arcs[0].steps;
const point = (id: string) => HALO.points.find((p) => p.id === id)!;
const station = getPlanet('station')!;
const afterVerdant: SaveState = {
  version: 3,
  arc: null,
  stepId: null,
  clues: ['blackbox', 'frequency', 'ledger', 'echo-map'],
  flags: ['done:arc:ch1', 'done:volcano', 'done:arc:ignis', 'lean:expose:volcano', 'done:jungle', 'done:arc:verdant', 'lean:deal:jungle'],
  planet: 'jungle',
};

function autoEvent(r: ScenarioRunner): GameEvent {
  const s = r.step!;
  if (s.kind === 'say') return { type: 'dialogueDone' };
  if (s.kind !== 'objective') throw new Error(`unexpected ${s.kind}`);
  const c = s.condition;
  switch (c.kind) {
    case 'interact':
      return { type: 'interacted', point: c.point };
    case 'escape':
      return { type: 'landed', planet: c.planet, x: 0, z: 0 };
    default:
      throw new Error(`unexpected ${c.kind}`);
  }
}

function playThrough(pick: (r: ScenarioRunner) => void) {
  const r = new ScenarioRunner(STORY, afterVerdant);
  const said: string[] = [];
  const collect = (out: { type: string; lines?: { text: string }[] }[]) => {
    for (const o of out) if (o.type === 'say') said.push(...o.lines!.map((l) => l.text));
  };
  collect(r.start('station'));
  expect(r.arc).toBe('halo');
  for (let guard = 0; guard < 100 && r.arc; guard++) {
    const s = r.step!;
    if (s.kind === 'say' && s.lines.some((l) => l.choices?.some((c) => c.flag))) pick(r);
    collect(r.handle(autoEvent(r)));
  }
  return { r, said };
}

test('broker stands inside the bay, off the pad and wall colliders', () => {
  const b = point('hl-broker');
  expect(HALO.points.every((p) => p.planet === 'station')).toBe(true);
  expect(b.prop).toBe('npc');
  expect(b.look).toBe('broker');
  expect(Math.abs(b.x - BAY.x)).toBeLessThan(BAY.w / 2 - 4);
  expect(Math.abs(b.z - BAY.z)).toBeLessThan(BAY.d / 2 - 4);
  expect(Math.hypot(b.x, b.z)).toBeGreaterThan(16 + 3);
  for (const c of colliderCircles(station)) {
    expect(Math.hypot(b.x - c.x, b.z - c.z), `broker vs ${c.kind}@${c.x},${c.z}`).toBeGreaterThan(c.r + 1.2);
  }
});

test('chase step uses the hunter chase encounter with the ceiling', () => {
  const chase = steps.find((s) => s.id === 'hl-chase')!;
  if (chase.kind !== 'objective' || chase.condition.kind !== 'escape') throw new Error('hl-chase is not an escape objective');
  expect(chase.text).toBe('도킹 베이로 피하세요');
  expect(chase.planet).toBe('station');
  const enc = HALO.encounters.find((e) => e.id === chase.condition.encounter)!;
  expect(enc).toMatchObject({ planet: 'station', drones: 3, behavior: 'chase', ceiling: CHASE_CEILING, craft: 'hunter', startAltitude: 0 });
  expect(enc.startLine.text).toContain('VX-07');
});

test('lines ≤ 40 chars and ≤ 2 choice lines', () => {
  let choiceLines = 0;
  const all = [...steps.flatMap((s) => (s.kind === 'say' ? s.lines : [])), ...HALO.encounters.map((e) => e.startLine)];
  for (const l of all) {
    expect(l.text.length, l.text).toBeLessThanOrEqual(40);
    if (l.choices) {
      choiceLines++;
      for (const c of l.choices) expect(c.reply.length, c.reply).toBeLessThanOrEqual(40);
    }
  }
  expect(choiceLines).toBeLessThanOrEqual(2);
});

test('choice labels are the agreed copy', () => {
  const labels = steps.flatMap((s) => (s.kind === 'say' ? s.lines.flatMap((l) => (l.choices ?? []).filter((c) => c.flag).map((c) => [c.label, c.flag])) : []));
  expect(labels).toEqual([
    ['레아 얘긴 못 들은 걸로 해요', 'lean:deliver:station'],
    ['이 수배서, 기업 짓이라고 퍼뜨려요', 'lean:expose:station'],
    ['레아 위치를 팔면 얼마 줘요?', 'lean:deal:station'],
  ]);
});

test.each(['deliver', 'expose', 'deal'])('play-through choosing %s leaves one lean:*:station, keeps earlier leans, and the clue', (k) => {
  const { r } = playThrough((run) => run.choose(`lean:${k}:station`));
  const flags = r.state.flags;
  expect(flags.filter((f) => f.startsWith('lean:'))).toEqual(['lean:expose:volcano', 'lean:deal:jungle', `lean:${k}:station`]);
  expect(r.state.clues).toContain('bounty');
  expect(STORY.clues.find((c) => c.id === 'bounty')!.name).toBe('레아의 현상금 수배서');
  expect(flags).toEqual(expect.arrayContaining(['done:station', 'done:arc:halo']));
  expect(r.arc).toBeNull();
  expect(r.nextArc()?.id).toBe('thalassa');
});

test('haro line differs per choice', () => {
  const haro = steps.find((s) => s.id === 'hl-haro')!;
  if (haro.kind !== 'say') throw new Error('hl-haro is not say');
  const byFlag = Object.fromEntries(haro.lines.filter((l) => l.ifFlag).map((l) => [l.ifFlag!, l.text]));
  expect(Object.keys(byFlag)).toHaveLength(3);
  for (const k of ['deliver', 'expose', 'deal']) {
    const { said } = playThrough((run) => run.choose(`lean:${k}:station`));
    for (const [flag, text] of Object.entries(byFlag)) expect(said.includes(text), `${k} → ${flag}`).toBe(flag === `lean:${k}:station`);
  }
});

test('halo is locked until verdant ends', () => {
  const before = new ScenarioRunner(STORY, { ...afterVerdant, flags: ['done:arc:ch1', 'done:arc:ignis'], clues: [] });
  expect(before.lockedPlanets().has('station')).toBe(true);
  expect(before.hasNewEvent('station')).toBe(false);
  expect(before.arrive('station')).toEqual([]);
  const after = new ScenarioRunner(STORY, afterVerdant);
  expect(after.lockedPlanets().has('station')).toBe(false);
  expect(after.nextArc()?.id).toBe('halo');
  expect(after.hasNewEvent('station')).toBe(true);
});

test('resume on the intro or chase step: upcoming objective is the escape', () => {
  for (const stepId of ['hl-intro', 'hl-chase']) {
    const r = new ScenarioRunner(STORY, { ...afterVerdant, arc: 'halo', stepId, planet: 'station' });
    r.start('station');
    const up = r.upcomingObjective();
    expect(up?.id, stepId).toBe('hl-chase');
    expect(up?.condition.kind).toBe('escape');
  }
});
