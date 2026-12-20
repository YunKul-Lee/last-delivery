import type { SaveState } from './types';

export const SAVE_KEY = 'last-delivery-save';

export interface KV {
  getItem(k: string): string | null;
  setItem(k: string, v: string): void;
  removeItem(k: string): void;
}

/**
 * 저장을 읽는다. 판 3은 그대로.
 * 판 2(1장 하나뿐이던 때)는 1장 아크로, 판 1(단계 번호)은 v1StepIds(그때의 단계 id 순서)로 판 2를 거쳐 옮긴다.
 */
export function loadSave(kv: KV, v1StepIds?: readonly string[]): SaveState | null {
  const raw = kv.getItem(SAVE_KEY);
  if (raw == null) return null;
  try {
    const s = JSON.parse(raw);
    if (!s || !Array.isArray(s.clues) || !Array.isArray(s.flags) || typeof s.planet !== 'string') {
      console.warn('[save] ignoring save with unknown format', s?.version);
      return null;
    }
    const okId = (v: unknown) => typeof v === 'string' || v === null;
    if (s.version === 3 && okId(s.stepId) && okId(s.arc)) return s as SaveState;
    if (s.version === 2 && okId(s.stepId)) return fromV2(s.stepId, !!s.done, s.clues, s.flags, s.planet);
    if (s.version === 1 && typeof s.stepIndex === 'number' && v1StepIds) {
      const stepId = s.done ? null : v1StepIds[s.stepIndex];
      if (stepId !== undefined) return fromV2(stepId, !!s.done, s.clues, s.flags, s.planet);
    }
    console.warn('[save] ignoring save with unknown format', s.version);
    return null;
  } catch (err) {
    console.warn('[save] ignoring unreadable save', err);
    return null;
  }
}

function fromV2(stepId: string | null, done: boolean, clues: string[], flags: string[], planet: string): SaveState {
  return done
    ? { version: 3, arc: null, stepId: null, clues, flags: [...flags, 'done:arc:ch1'], planet }
    : { version: 3, arc: 'ch1', stepId, clues, flags, planet };
}

export function writeSave(kv: KV, s: SaveState) {
  kv.setItem(SAVE_KEY, JSON.stringify(s));
}

export function clearSave(kv: KV) {
  kv.removeItem(SAVE_KEY);
}
