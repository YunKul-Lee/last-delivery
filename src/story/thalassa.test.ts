import { expect, test } from 'vitest';
import { getPlanet } from '../world/planets';
import { CONTAINER_SPOT, SALVAGER_SPOT, WRECK } from '../world/planets/ocean';
import { world } from '../world/world';
import { ScenarioRunner } from './runner';
import { STORY } from './story';
import { colliderCircles } from './testColliders';
import { THALASSA } from './thalassa';
import type { GameEvent, SaveState } from './types';

const steps = THALASSA.arcs[0].steps;
const point = (id: string) => THALASSA.points.find((p) => p.id === id)!;
const ocean = getPlanet('ocean')!;
const afterHalo: SaveState = {
  version: 3,
  arc: null,
  stepId: null,
  clues: ['blackbox', 'frequency', 'ledger', 'echo-map', 'bounty'],
  flags: [
    'done:arc:ch1', 'done:volcano', 'done:arc:ignis', 'lean:expose:volcano', 'done:jungle', 'done:arc:verdant', 'lean:deal:jungle',
    'done:station', 'done:arc:halo', 'lean:deliver:station',
  ],
  planet: 'station',
};

function autoEvent(r: ScenarioRunner): GameEvent {
  const s = r.step!;
  if (s.kind === 'say') return { type: 'dialogueDone' };
  if (s.kind !== 'objective') throw new Error(`unexpected ${s.kind}`);
  const c = s.condition;
  switch (c.kind) {
    case 'interact':
      return { type: 'interacted', point: c.point };
    case 'landOnPad':
      return { type: 'landed', planet: c.planet, x: 0, z: 0 };
    case 'salvage':
      return r.salvage?.carrying ? { type: 'landed', planet: c.planet, x: 0, z: 0 } : { type: 'salvaged', point: c.point };
    default:
      throw new Error(`unexpected ${c.kind}`);
  }
}

function playThrough(pick: (r: ScenarioRunner) => void) {
  const r = new ScenarioRunner(STORY, afterHalo);
  const said: string[] = [];
  const collect = (out: { type: string; lines?: { text: string }[]; line?: { text: string } }[]) => {
    for (const o of out) {
      if (o.type === 'say') said.push(...o.lines!.map((l) => l.text));
      if (o.type === 'radio') said.push(o.line!.text);
    }
  };
  collect(r.start('ocean'));
  expect(r.arc).toBe('thalassa');
  for (let guard = 0; guard < 100 && r.arc; guard++) {
    const s = r.step!;
    if (s.kind === 'say' && s.lines.some((l) => l.choices?.some((c) => c.flag))) pick(r);
    collect(r.handle(autoEvent(r)));
  }
  return { r, said };
}

test('salvager and container stand on decks, off the pad; wreck is the salvage point', () => {
  expect(THALASSA.points.every((p) => p.planet === 'ocean')).toBe(true);
  world.set(ocean, []);
  const s = point('th-salvager');
  expect(s).toMatchObject({ prop: 'npc', look: 'salvager', x: SALVAGER_SPOT.x, z: SALVAGER_SPOT.z });
  const c = point('th-container');
  expect(c).toMatchObject({ prop: 'crate', x: CONTAINER_SPOT.x, z: CONTAINER_SPOT.z });
  for (const p of [s, c]) {
    expect(world.onDeck(p.x, p.z, 1)).toBe(true);
    expect(Math.hypot(p.x, p.z)).toBeGreaterThan(16 + 3);
    for (const k of colliderCircles(ocean)) expect(Math.hypot(p.x - k.x, p.z - k.z), `${p.id} vs ${k.kind}@${k.x},${k.z}`).toBeGreaterThan(k.r + 1.2);
  }
  const w = point('th-wreck');
  expect(w).toMatchObject({ prop: 'wreck', radius: 12, x: WRECK.x, z: WRECK.z });
  const lift = steps.find((st) => st.id === 'th-salvage')!;
  if (lift.kind !== 'objective' || lift.condition.kind !== 'salvage') throw new Error('th-salvage is not a salvage objective');
  expect(lift.text).toBe('침몰선 위에서 인양하세요');
  expect(lift.condition).toMatchObject({ point: 'th-wreck', planet: 'ocean', carryText: '컨테이너를 수상 도시로 가져가세요' });
  world.set(getPlanet('vela3')!, []);
});

test('lines ≤ 40 chars and ≤ 2 choice lines', () => {
  let choiceLines = 0;
  const lift = steps.find((st) => st.id === 'th-salvage')!;
  const liftLine = lift.kind === 'objective' && lift.condition.kind === 'salvage' ? [lift.condition.liftLine] : [];
  for (const l of [...steps.flatMap((s) => (s.kind === 'say' ? s.lines : [])), ...liftLine]) {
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
    ['이 편지, 내가 에코로 가져갈게요', 'lean:deliver:ocean'],
    ['이 편지들, 방송에 내보내요', 'lean:expose:ocean'],
    ['헬리오스라면 값을 쳐주겠죠', 'lean:deal:ocean'],
  ]);
});

test.each(['deliver', 'expose', 'deal'])('play-through choosing %s leaves one lean:*:ocean, keeps earlier leans, and the clue', (k) => {
  const { r, said } = playThrough((run) => run.choose(`lean:${k}:ocean`));
  const flags = r.state.flags;
  expect(flags.filter((f) => f.startsWith('lean:'))).toEqual(['lean:expose:volcano', 'lean:deal:jungle', 'lean:deliver:station', `lean:${k}:ocean`]);
  expect(r.state.clues).toContain('letters');
  expect(STORY.clues.find((c) => c.id === 'letters')).toMatchObject({ name: '에코 아이들의 편지 컨테이너', planet: 'ocean' });
  expect(flags).toEqual(expect.arrayContaining(['done:ocean', 'done:arc:thalassa']));
  expect(said).toContain('올라왔어요! 도시로 돌아가요.');
  expect(r.arc).toBeNull();
  expect(r.nextArc()?.id).toBe('duin');
});

test('haro line differs per choice', () => {
  const haro = steps.find((s) => s.id === 'th-haro')!;
  if (haro.kind !== 'say') throw new Error('th-haro is not say');
  const byFlag = Object.fromEntries(haro.lines.filter((l) => l.ifFlag).map((l) => [l.ifFlag!, l.text]));
  expect(Object.keys(byFlag)).toHaveLength(3);
  for (const k of ['deliver', 'expose', 'deal']) {
    const { said } = playThrough((run) => run.choose(`lean:${k}:ocean`));
    for (const [flag, text] of Object.entries(byFlag)) expect(said.includes(text), `${k} → ${flag}`).toBe(flag === `lean:${k}:ocean`);
  }
});

test('thalassa is locked until halo ends', () => {
  const before = new ScenarioRunner(STORY, { ...afterHalo, flags: afterHalo.flags.filter((f) => f !== 'done:arc:halo') });
  expect(before.lockedPlanets().has('ocean')).toBe(true);
  expect(before.hasNewEvent('ocean')).toBe(false);
  expect(before.arrive('ocean')).toEqual([]);
  const after = new ScenarioRunner(STORY, afterHalo);
  expect(after.lockedPlanets().has('ocean')).toBe(false);
  expect(after.nextArc()?.id).toBe('thalassa');
  expect(after.hasNewEvent('ocean')).toBe(true);
});
