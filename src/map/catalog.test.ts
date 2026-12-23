import { expect, test } from 'vitest';
import { PLANETS } from '../world/planets';
import { STORY } from '../story/story';
import { clueLine, distanceAU, entryStatus, MAP_ENTRIES } from './catalog';

test('9 entries, one hidden echo, unique ids', () => {
  expect(MAP_ENTRIES).toHaveLength(9);
  expect(MAP_ENTRIES.filter((e) => e.hidden).map((e) => e.id)).toEqual(['echo']);
  expect(new Set(MAP_ENTRIES.map((e) => e.id)).size).toBe(9);
});

test('every built planet is on the map and open', () => {
  const built = new Set(PLANETS.map((p) => p.id));
  for (const id of built) {
    const e = MAP_ENTRIES.find((m) => m.id === id)!;
    expect(e).toBeDefined();
    expect(entryStatus(e, built, 'zzz')).toBe('open');
  }
});

test('status priorities', () => {
  const built = new Set(['vela3', 'ice']);
  const get = (id: string) => MAP_ENTRIES.find((e) => e.id === id)!;
  expect(entryStatus(get('vela3'), built, 'vela3')).toBe('current');
  expect(entryStatus(get('volcano'), built, 'vela3')).toBe('uncharted');
});

test('echo is nosignal until available', () => {
  const echo = MAP_ENTRIES.find((e) => e.id === 'echo')!;
  expect(entryStatus(echo, new Set(['vela3']), 'vela3')).toBe('nosignal');
  expect(entryStatus(echo, new Set(['vela3', 'echo']), 'vela3')).toBe('open');
  expect(entryStatus(echo, new Set(['echo']), 'echo')).toBe('current');
});

test('names match the spec', () => {
  expect(MAP_ENTRIES.map((e) => e.name)).toEqual(['벨라-3 전초기지', '글라시아 연구 위성', '이그니스 채굴장', '베르단트', '할로 정거장', '탈라사', '두인 유적지', '파편대 K-9', '에코']);
});

test('distanceAU is symmetric and positive', () => {
  const [a, b] = MAP_ENTRIES;
  expect(distanceAU(a, b, 5)).toBe(distanceAU(b, a, 5));
  expect(distanceAU(a, b, 5)).toBeGreaterThan(0);
});

test('clue line: found name, missing, or nothing where the story has no clue', () => {
  expect(clueLine(STORY.clues, 'station', '현상금 수배서')).toBe('단서: 현상금 수배서');
  expect(clueLine(STORY.clues, 'station')).toBe('단서: 미획득');
  expect(clueLine(STORY.clues, 'echo')).toBe('');
});
