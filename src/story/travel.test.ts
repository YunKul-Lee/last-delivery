import { expect, test } from 'vitest';
import { ScenarioRunner } from './runner';
import { STORY } from './story';
import { travelTo } from './travel';

const at = (arc: string, stepId: string) =>
  new ScenarioRunner(STORY, { version: 3, arc, stepId, clues: [], flags: [], planet: 'vela3' });

test('drone wave left behind by a warp still points back to its planet', () => {
  for (const [arc, step, planet] of [['echo-expose', 'ex-wave1', 'echo'], ['echo-expose', 'ex-wave2', 'echo']]) {
    const r = at(arc, step);
    expect(r.target()).toBeNull();
    expect(travelTo(r.step, r.target(), 'vela3')).toBe(planet);
    expect(travelTo(r.step, r.target(), planet)).toBeNull();
  }
});

test('every objective in the story names a planet to go to from elsewhere', () => {
  for (const arc of STORY.arcs)
    for (const s of arc.steps) {
      const r = at(arc.id, s.id);
      const dest = travelTo(r.step, r.target(), 'nowhere');
      if (s.kind === 'objective') expect(dest, s.id).toBe(r.target()?.planet ?? s.planet);
      else expect(dest, s.id).toBeNull();
    }
});
