import { expect, test } from 'vitest';
import { getPlanet } from '../world/planets';
import { VERDANT_FLOWER } from '../world/planets/jungle';
import { ScenarioRunner } from './runner';
import { STORY } from './story';
import { colliderCircles } from './testColliders';
import type { GameEvent, ObjectiveStep, SaveState } from './types';
import { VERDANT } from './verdant';

const steps = VERDANT.arcs[0].steps;
const point = (id: string) => VERDANT.points.find((p) => p.id === id)!;
const jungle = getPlanet('jungle')!;
const afterIgnis: SaveState = {
  version: 3,
  arc: null,
  stepId: null,
  clues: ['blackbox', 'frequency', 'ledger'],
  flags: ['done:arc:ch1', 'done:volcano', 'done:arc:ignis', 'lean:expose:volcano'],
  planet: 'volcano',
};

function autoEvent(r: ScenarioRunner): GameEvent {
  const s = r.step!;
  if (s.kind === 'say') return { type: 'dialogueDone' };
  if (s.kind !== 'objective') throw new Error(`unexpected ${s.kind}`);
  const c = s.condition;
  switch (c.kind) {
    case 'reach':
      return { type: 'reached', point: c.point };
    case 'interact':
      return { type: 'interacted', point: c.point };
    case 'landNear': {
      const p = point(c.point);
      return { type: 'landed', planet: p.planet, x: p.x - 10, z: p.z };
    }
    case 'landOnPad':
      return { type: 'landed', planet: c.planet, x: 0, z: 0 };
    default:
      throw new Error(`unexpected ${c.kind}`);
  }
}

function playThrough(pick: (r: ScenarioRunner) => void) {
  const r = new ScenarioRunner(STORY, afterIgnis);
  const said: string[] = [];
  const collect = (out: { type: string; lines?: { text: string }[] }[]) => {
    for (const o of out) if (o.type === 'say') said.push(...o.lines!.map((l) => l.text));
  };
  collect(r.start('jungle'));
  expect(r.arc).toBe('verdant');
  for (let guard = 0; guard < 100 && r.arc; guard++) {
    const s = r.step!;
    if (s.kind === 'say' && s.lines.some((l) => l.choices?.some((c) => c.flag))) pick(r);
    collect(r.handle(autoEvent(r)));
  }
  return { r, said };
}

const segDist = (px: number, pz: number, a: { x: number; z: number }, b: { x: number; z: number }) => {
  const dx = b.x - a.x, dz = b.z - a.z;
  const t = Math.max(0, Math.min(1, ((px - a.x) * dx + (pz - a.z) * dz) / (dx * dx + dz * dz)));
  return Math.hypot(a.x + dx * t - px, a.z + dz * t - pz);
};
const trail = [{ x: 0, z: 0 }, point('vd-camp'), point('vd-tent'), point('vd-recorder')];

test('points outside facility and trunk colliders', () => {
  for (const p of VERDANT.points) {
    expect(p.planet).toBe('jungle');
    for (const c of colliderCircles(jungle)) {
      expect(Math.hypot(p.x - c.x, p.z - c.z), `${p.id} vs ${c.kind}@${c.x},${c.z}`).toBeGreaterThan(c.r + 1.2);
    }
  }
});

test('trail legs 30–70 m and straight legs clear of trunks', () => {
  for (let i = 1; i < trail.length; i++) {
    const a = trail[i - 1], b = trail[i];
    const d = Math.hypot(b.x - a.x, b.z - a.z);
    expect(d, `leg ${i}`).toBeGreaterThanOrEqual(30);
    expect(d, `leg ${i}`).toBeLessThanOrEqual(70);
    for (const h of jungle.hazards!) expect(segDist(h.x, h.z, a, b), `leg ${i} vs trunk ${h.x},${h.z}`).toBeGreaterThan(h.r + 1);
  }
});

test('recorder within 6 m of the flower, crash site 150–250 m from the pad', () => {
  const rec = point('vd-recorder');
  expect(Math.hypot(rec.x - VERDANT_FLOWER.x, rec.z - VERDANT_FLOWER.z)).toBeLessThanOrEqual(6);
  const site = point('vd-crash-site');
  expect(Math.hypot(site.x, site.z)).toBeGreaterThanOrEqual(150);
  expect(Math.hypot(site.x, site.z)).toBeLessThanOrEqual(250);
  const mira = point('vd-mira');
  expect(Math.hypot(mira.x - site.x, mira.z - site.z)).toBeLessThan(site.radius);
  // 추락 지점 하늘은 비어 있다(착륙 반경 + 여유)
  for (const h of jungle.hazards!) expect(Math.hypot(h.x - site.x, h.z - site.z)).toBeGreaterThan(50);
});

test('trail points are hidden (revealAt 25), crash site and mira are not', () => {
  for (const id of ['vd-camp', 'vd-tent', 'vd-recorder']) expect(point(id).revealAt, id).toBe(25);
  for (const id of ['vd-crash-site', 'vd-mira']) expect(point(id).revealAt, id).toBeUndefined();
  expect(point('vd-mira').look).toBe('scientist');
});

test('trail objective texts carry the hint', () => {
  const text = (id: string) => (steps.find((s) => s.id === id) as ObjectiveStep).text;
  expect(text('vd-camp')).toBe('흔적 찾기 — 버려진 야영지');
  expect(text('vd-tent')).toBe('흔적 찾기 — 찢어진 텐트');
  expect(text('vd-recorder')).toBe('흔적 찾기 — 큰 꽃 골짜기');
});

test('lines ≤ 40 chars and ≤ 2 choice lines', () => {
  let choiceLines = 0;
  for (const s of steps) {
    if (s.kind !== 'say') continue;
    for (const l of s.lines) {
      expect(l.text.length, l.text).toBeLessThanOrEqual(40);
      if (l.choices) {
        choiceLines++;
        for (const c of l.choices) expect(c.reply.length, c.reply).toBeLessThanOrEqual(40);
      }
    }
  }
  expect(choiceLines).toBeLessThanOrEqual(2);
});

test('map choice labels are the agreed copy', () => {
  const labels = steps.flatMap((s) => (s.kind === 'say' ? s.lines.flatMap((l) => (l.choices ?? []).filter((c) => c.flag).map((c) => [c.label, c.flag])) : []));
  expect(labels).toEqual([
    ['지도는 나만 알게요', 'lean:deliver:jungle'],
    ['복사해서 퍼뜨려요', 'lean:expose:jungle'],
    ['헬리오스에 넘기면 값이 나가겠죠', 'lean:deal:jungle'],
  ]);
});

test.each(['deliver', 'expose', 'deal'])('play-through choosing %s leaves one lean:*:jungle, keeps volcano lean, and the clue', (k) => {
  const { r } = playThrough((run) => run.choose(`lean:${k}:jungle`));
  const flags = r.state.flags;
  expect(flags.filter((f) => f.startsWith('lean:'))).toEqual(['lean:expose:volcano', `lean:${k}:jungle`]);
  expect(r.state.clues).toContain('echo-map');
  expect(STORY.clues.find((c) => c.id === 'echo-map')!.name).toBe('에코의 옛 지도 조각');
  expect(flags).toEqual(expect.arrayContaining(['done:jungle', 'done:arc:verdant']));
  expect(r.arc).toBeNull();
  expect(r.nextArc()?.id).toBe('halo');
});

test('haro line differs per choice', () => {
  const haro = steps.find((s) => s.id === 'vd-haro')!;
  if (haro.kind !== 'say') throw new Error('vd-haro is not say');
  const byFlag = Object.fromEntries(haro.lines.filter((l) => l.ifFlag).map((l) => [l.ifFlag!, l.text]));
  for (const k of ['deliver', 'expose', 'deal']) {
    const { said } = playThrough((run) => run.choose(`lean:${k}:jungle`));
    for (const [flag, text] of Object.entries(byFlag)) expect(said.includes(text), `${k} → ${flag}`).toBe(flag === `lean:${k}:jungle`);
  }
  expect(Object.keys(byFlag)).toHaveLength(3);
});

test('verdant is locked until ignis ends', () => {
  const r = new ScenarioRunner(STORY, { version: 3, arc: null, stepId: null, clues: [], flags: ['done:arc:ch1'], planet: 'vela3' });
  expect(r.lockedPlanets().has('jungle')).toBe(true);
  expect(r.nextArc()?.id).toBe('ignis');
  expect(r.hasNewEvent('volcano')).toBe(true);
  expect(r.hasNewEvent('jungle')).toBe(false);
  expect(r.arrive('jungle')).toEqual([]);
  const after = new ScenarioRunner(STORY, afterIgnis);
  expect(after.lockedPlanets().has('jungle')).toBe(false);
  expect(after.nextArc()?.id).toBe('verdant');
  expect(after.hasNewEvent('jungle')).toBe(true);
});
