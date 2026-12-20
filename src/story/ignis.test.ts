import { expect, test } from 'vitest';
import { getPlanet } from '../world/planets';
import { IGNIS } from './ignis';
import { ScenarioRunner } from './runner';
import { STORY } from './story';
import { colliderCircles } from './testColliders';
import type { GameEvent, SaveState } from './types';

const steps = IGNIS.arcs[0].steps;
const point = (id: string) => IGNIS.points.find((p) => p.id === id)!;
const volcano = getPlanet('volcano')!;
const afterCh1: SaveState = { version: 3, arc: null, stepId: null, clues: ['blackbox', 'frequency'], flags: ['done:arc:ch1'], planet: 'vela3' };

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

/** 끝까지 진행. 선택지가 있는 say를 만나면 pick(그 줄)을 부르고, say 출력은 모아 둔다. */
function playThrough(pick: (r: ScenarioRunner) => void) {
  const r = new ScenarioRunner(STORY, afterCh1);
  const said: string[] = [];
  const collect = (out: { type: string; lines?: { text: string }[] }[]) => {
    for (const o of out) if (o.type === 'say') said.push(...o.lines!.map((l) => l.text));
  };
  collect(r.start('volcano'));
  for (let guard = 0; guard < 100 && r.arc; guard++) {
    const s = r.step!;
    if (s.kind === 'say' && s.lines.some((l) => l.choices?.some((c) => c.flag))) pick(r);
    collect(r.handle(autoEvent(r)));
  }
  return { r, said };
}

test('points outside facility and lava colliders', () => {
  for (const p of IGNIS.points) {
    expect(p.planet).toBe('volcano');
    for (const c of colliderCircles(volcano)) {
      expect(Math.hypot(p.x - c.x, p.z - c.z), `${p.id} vs ${c.kind}@${c.x},${c.z}`).toBeGreaterThan(c.r + 1.2);
    }
  }
});

test('pump site 150–250 m from the pad and terminal within 6 m', () => {
  const site = point('ig-pump-site');
  const term = point('ig-pump-term');
  expect(Math.hypot(site.x, site.z)).toBeGreaterThanOrEqual(150);
  expect(Math.hypot(site.x, site.z)).toBeLessThanOrEqual(250);
  expect(Math.hypot(term.x - site.x, term.z - site.z)).toBeLessThanOrEqual(6);
});

test('lava crosses the straight line from cell to camp', () => {
  const a = point('ig-cell');
  const b = point('ig-camp');
  const crosses = volcano.hazards!.some((h) => {
    const dx = b.x - a.x, dz = b.z - a.z;
    const t = Math.max(0, Math.min(1, ((h.x - a.x) * dx + (h.z - a.z) * dz) / (dx * dx + dz * dz)));
    return Math.hypot(a.x + dx * t - h.x, a.z + dz * t - h.z) < h.r;
  });
  expect(crosses).toBe(true);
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

test.each(['deliver', 'expose', 'deal'])('play-through choosing %s leaves exactly one lean flag and the ledger clue', (k) => {
  const { r } = playThrough((run) => run.choose(`lean:${k}:volcano`));
  const flags = r.state.flags;
  expect(flags.filter((f) => f.startsWith('lean:'))).toEqual([`lean:${k}:volcano`]);
  expect(r.state.clues).toContain('ledger');
  expect(flags).toEqual(expect.arrayContaining(['done:volcano', 'done:arc:ignis']));
  expect(r.arc).toBeNull();
  expect(r.nextArc()?.id).toBe('verdant');
});

test('choosing again before the save still leaves one lean flag', () => {
  const { r } = playThrough((run) => {
    run.choose('lean:deal:volcano');
    run.choose('lean:expose:volcano');
  });
  expect(r.state.flags.filter((f) => f.startsWith('lean:'))).toEqual(['lean:expose:volcano']);
});

test('haro line differs per choice', () => {
  const lines = { deliver: '기록에는 남기지 않겠습니다.', expose: '사본은 제 쪽에도 보관하죠.', deal: '…그 말은 못 들은 걸로 하겠습니다.' } as const;
  for (const k of Object.keys(lines) as (keyof typeof lines)[]) {
    const { said } = playThrough((run) => run.choose(`lean:${k}:volcano`));
    for (const other of Object.keys(lines) as (keyof typeof lines)[]) {
      expect(said.includes(lines[other]), `${k} → ${other}`).toBe(other === k);
    }
  }
});

test('ignis is locked before chapter 1 ends', () => {
  const r = new ScenarioRunner(STORY, { version: 3, arc: 'ch1', stepId: 'i-return', clues: [], flags: [], planet: 'ice' });
  expect(r.lockedPlanets().has('volcano')).toBe(true);
  expect(r.arrive('volcano')).toEqual([]);
  const after = new ScenarioRunner(STORY, afterCh1);
  expect(after.lockedPlanets().has('volcano')).toBe(false);
  expect(after.hasNewEvent('volcano')).toBe(true);
});
