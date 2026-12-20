import { expect, test, vi } from 'vitest';
import { clearSave, loadSave, SAVE_KEY, writeSave } from './save';
import type { SaveState } from './types';

const mem = () => {
  const m = new Map<string, string>();
  return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v), removeItem: (k: string) => void m.delete(k) };
};
const s: SaveState = { version: 3, arc: 'ch1', stepId: 'b', clues: ['blackbox'], flags: ['event:ice'], planet: 'ice' };

test('round trip', () => {
  const kv = mem();
  writeSave(kv, s);
  expect(loadSave(kv)).toEqual(s);
});
test('missing → null', () => expect(loadSave(mem())).toBeNull());
test('broken json → null with warning', () => {
  const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
  const kv = mem();
  kv.setItem(SAVE_KEY, '{oops');
  expect(loadSave(kv)).toBeNull();
  expect(warn).toHaveBeenCalled();
  warn.mockRestore();
});
test('other version → null', () => {
  const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
  const kv = mem();
  kv.setItem(SAVE_KEY, JSON.stringify({ ...s, version: 4 }));
  expect(loadSave(kv)).toBeNull();
  warn.mockRestore();
});
test('clear', () => {
  const kv = mem();
  writeSave(kv, s);
  clearSave(kv);
  expect(loadSave(kv)).toBeNull();
});

const v1 = { version: 1, stepIndex: 2, clues: ['blackbox'], flags: ['event:ice'], planet: 'ice', done: false };
test('v1 save migrates by old step order', () => {
  const kv = mem();
  kv.setItem(SAVE_KEY, JSON.stringify(v1));
  expect(loadSave(kv, ['a', 'b', 'c'])).toEqual({ version: 3, arc: 'ch1', stepId: 'c', clues: ['blackbox'], flags: ['event:ice'], planet: 'ice' });
});
test('v1 done save migrates to stepId null, done true', () => {
  const kv = mem();
  kv.setItem(SAVE_KEY, JSON.stringify({ ...v1, stepIndex: 3, done: true }));
  expect(loadSave(kv, ['a', 'b', 'c'])).toEqual({ version: 3, arc: null, stepId: null, clues: ['blackbox'], flags: ['event:ice', 'done:arc:ch1'], planet: 'ice' });
});
test('v1 save without id table or out of range → null', () => {
  const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
  const kv = mem();
  kv.setItem(SAVE_KEY, JSON.stringify(v1));
  expect(loadSave(kv)).toBeNull();
  kv.setItem(SAVE_KEY, JSON.stringify({ ...v1, stepIndex: 9 }));
  expect(loadSave(kv, ['a', 'b', 'c'])).toBeNull();
  warn.mockRestore();
});
test('v3 with a bad stepId type → null', () => {
  const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
  const kv = mem();
  kv.setItem(SAVE_KEY, JSON.stringify({ ...s, stepId: 3 }));
  expect(loadSave(kv)).toBeNull();
  warn.mockRestore();
});

const v2 = { version: 2, stepId: 'i-return', clues: ['blackbox'], flags: ['event:ice'], planet: 'ice', done: false };
test('v2 in-progress save → arc ch1', () => {
  const kv = mem();
  kv.setItem(SAVE_KEY, JSON.stringify(v2));
  expect(loadSave(kv)).toEqual({ version: 3, arc: 'ch1', stepId: 'i-return', clues: ['blackbox'], flags: ['event:ice'], planet: 'ice' });
});
test('v2 done save → arc null + done:arc:ch1', () => {
  const kv = mem();
  kv.setItem(SAVE_KEY, JSON.stringify({ ...v2, stepId: null, done: true }));
  expect(loadSave(kv)).toEqual({ version: 3, arc: null, stepId: null, clues: ['blackbox'], flags: ['event:ice', 'done:arc:ch1'], planet: 'ice' });
});
