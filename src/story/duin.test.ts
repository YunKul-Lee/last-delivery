import { expect, test } from 'vitest';
import { getPlanet } from '../world/planets';
import { ALTAR, CONVOY_ROUTE, ISAR_PAD, ISAR_RUIN, RAID_STOPS } from '../world/planets/desertLayout';
import { DUIN } from './duin';
import { ScenarioRunner } from './runner';
import { STORY } from './story';
import { colliderCircles } from './testColliders';
import type { GameEvent, Line, SaveState } from './types';

const steps = DUIN.arcs[0].steps;
const escort = DUIN.escorts![0];
const point = (id: string) => DUIN.points.find((p) => p.id === id)!;
const desert = getPlanet('desert')!;
const afterThalassa: SaveState = {
  version: 3,
  arc: null,
  stepId: null,
  clues: ['blackbox', 'frequency', 'ledger', 'echo-map', 'bounty', 'letters'],
  flags: [
    'done:arc:ch1', 'done:volcano', 'done:arc:ignis', 'lean:expose:volcano', 'done:jungle', 'done:arc:verdant', 'lean:deal:jungle',
    'done:station', 'done:arc:halo', 'lean:deliver:station', 'done:ocean', 'done:arc:thalassa', 'lean:expose:ocean',
  ],
  planet: 'ocean',
};

function autoEvent(r: ScenarioRunner): GameEvent {
  const s = r.step!;
  if (s.kind === 'say') return { type: 'dialogueDone' };
  if (s.kind !== 'objective') throw new Error(`unexpected ${s.kind}`);
  const c = s.condition;
  switch (c.kind) {
    case 'interact':
      return { type: 'interacted', point: c.point };
    case 'landNear': {
      const p = point(c.point);
      return { type: 'landed', planet: p.planet, x: p.x, z: p.z };
    }
    case 'landOnPad':
      return { type: 'landed', planet: c.planet, x: 0, z: 0 };
    case 'escort':
      return { type: 'escorted', escort: c.escort };
    default:
      throw new Error(`unexpected ${c.kind}`);
  }
}

function playThrough(pick: (r: ScenarioRunner) => void) {
  const r = new ScenarioRunner(STORY, afterThalassa);
  const said: string[] = [];
  const texts: string[] = [];
  const collect = (out: ReturnType<ScenarioRunner['handle']>) => {
    for (const o of out) {
      if (o.type === 'say') said.push(...o.lines.map((l) => l.text));
      if (o.type === 'objective') texts.push(o.step.text);
    }
  };
  collect(r.start('desert'));
  expect(r.arc).toBe('duin');
  for (let guard = 0; guard < 100 && r.arc; guard++) {
    const s = r.step!;
    if (s.kind === 'say' && s.lines.some((l) => l.choices?.some((c) => c.flag))) pick(r);
    collect(r.handle(autoEvent(r)));
  }
  return { r, said, texts };
}

test('points stand clear of colliders and off the pad', () => {
  expect(DUIN.points.every((p) => p.planet === 'desert')).toBe(true);
  expect(point('du-isar')).toMatchObject({ prop: 'npc', look: 'archaeologist', ...ISAR_RUIN });
  expect(point('du-altar')).toMatchObject({ prop: 'key', prompt: '열쇠 집기', ...ALTAR });
  expect(point('du-isar-pad')).toMatchObject({ prop: 'npc', look: 'archaeologist', ...ISAR_PAD });
  for (const id of ['du-isar', 'du-altar', 'du-isar-pad']) {
    const p = point(id);
    expect(Math.hypot(p.x, p.z)).toBeGreaterThan(16 + 3);
    for (const k of colliderCircles(desert)) expect(Math.hypot(p.x - k.x, p.z - k.z), `${id} vs ${k.kind}@${k.x},${k.z}`).toBeGreaterThan(k.r + 1.2);
    // 서 있는 운반차(반경 3)와도 떨어져 있다
    for (const [x, z] of [CONVOY_ROUTE[0], CONVOY_ROUTE.at(-1)!]) expect(Math.hypot(p.x - x, p.z - z)).toBeGreaterThan(3 + 2.4);
  }
});

test('escort raids are 2, 3 and 4 raiders at the ruin stops', () => {
  expect(escort.planet).toBe('desert');
  expect(escort.route).toEqual(CONVOY_ROUTE);
  expect(escort.raids.map((r) => [r.at, r.raiders])).toEqual(RAID_STOPS.map((at, i) => [at, i + 2]));
});

test('the second raid reveals Helios', () => {
  expect(escort.raids[1].startLine.text).toContain('헬리오스');
  expect(escort.raids[1].clearLine?.text).toContain('헬리오스');
  expect(escort.raids[0].startLine.text).not.toContain('헬리오스');
});

test('lines ≤ 40 chars (escort radio included) and ≤ 2 choice lines', () => {
  const radio: Line[] = [...escort.raids.flatMap((r) => (r.clearLine ? [r.startLine, r.clearLine] : [r.startLine])), escort.lowLine];
  let choiceLines = 0;
  for (const l of [...steps.flatMap((s) => (s.kind === 'say' ? s.lines : [])), ...radio]) {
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
    ['에코에 가는 데만 쓸게요', 'lean:deliver:desert'],
    ['이 열쇠, 모두에게 공개해요', 'lean:expose:desert'],
    ['헬리오스가 더 비싸게 사겠죠', 'lean:deal:desert'],
  ]);
  expect(playThrough((r) => r.choose('lean:deal:desert')).texts).toEqual([
    '유적 근처에 착륙하세요', '이사르와 이야기', '제단에서 열쇠를 찾으세요', '운반차를 지키세요', '착륙장에 내리세요', '이사르와 이야기',
  ]);
});

test.each(['deliver', 'expose', 'deal'])('play-through choosing %s keeps earlier leans and gives the key', (k) => {
  const { r } = playThrough((run) => run.choose(`lean:${k}:desert`));
  const flags = r.state.flags;
  expect(flags.filter((f) => f.startsWith('lean:'))).toEqual([
    'lean:expose:volcano', 'lean:deal:jungle', 'lean:deliver:station', 'lean:expose:ocean', `lean:${k}:desert`,
  ]);
  expect(r.state.clues).toContain('nav-key');
  expect(STORY.clues.find((c) => c.id === 'nav-key')).toMatchObject({ name: '고대 항법 열쇠', planet: 'desert' });
  expect(flags).toEqual(expect.arrayContaining(['done:desert', 'done:arc:duin']));
  expect(r.arc).toBeNull();
  expect(r.nextArc()?.id).toBe('belt');
});

test('haro line differs per choice', () => {
  const haro = steps.find((s) => s.id === 'du-haro')!;
  if (haro.kind !== 'say') throw new Error('du-haro is not say');
  const byFlag = Object.fromEntries(haro.lines.filter((l) => l.ifFlag).map((l) => [l.ifFlag!, l.text]));
  expect(Object.keys(byFlag)).toHaveLength(3);
  for (const k of ['deliver', 'expose', 'deal']) {
    const { said } = playThrough((run) => run.choose(`lean:${k}:desert`));
    for (const [flag, text] of Object.entries(byFlag)) expect(said.includes(text), `${k} → ${flag}`).toBe(flag === `lean:${k}:desert`);
  }
});

test('duin is locked until thalassa ends', () => {
  const before = new ScenarioRunner(STORY, { ...afterThalassa, flags: afterThalassa.flags.filter((f) => f !== 'done:arc:thalassa') });
  expect(before.lockedPlanets().has('desert')).toBe(true);
  expect(before.arrive('desert')).toEqual([]);
  const after = new ScenarioRunner(STORY, afterThalassa);
  expect(after.lockedPlanets().has('desert')).toBe(false);
  expect(after.nextArc()?.id).toBe('duin');
  expect(after.hasNewEvent('desert')).toBe(true);
});
