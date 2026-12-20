import { expect, test } from 'vitest';
import { AutoOpen, warpDecision, type WarpContext } from './rules';

const ctx = (o: Partial<WarpContext>): WarpContext => ({ mode: 'foot', shipState: 'landed', nearShip: false, busy: false, combat: false, ...o });

test('combat blocks warp with a message', () => {
  expect(warpDecision(ctx({ mode: 'ship', shipState: 'flying', combat: true }), 'open')).toEqual({ kind: 'blocked', message: '교전 중에는 워프할 수 없습니다' });
  expect(warpDecision(ctx({ mode: 'foot', nearShip: true, combat: true }), 'open')).toEqual({ kind: 'blocked', message: '교전 중에는 워프할 수 없습니다' });
  expect(warpDecision(ctx({ mode: 'ship', shipState: 'flying', combat: true }), 'current')).toEqual({ kind: 'disabled' });
});

test.each(['current', 'uncharted', 'nosignal'] as const)('%s is disabled', (s) => {
  expect(warpDecision(ctx({ mode: 'ship', shipState: 'flying' }), s)).toEqual({ kind: 'disabled' });
});

test('busy disables everything', () => {
  expect(warpDecision(ctx({ mode: 'ship', shipState: 'flying', busy: true }), 'open')).toEqual({ kind: 'disabled' });
});

test('foot far from ship → board first', () => {
  expect(warpDecision(ctx({}), 'open')).toEqual({ kind: 'board-first', message: '우주선에 탑승하세요' });
});

test('foot near landed ship → auto takeoff', () => {
  expect(warpDecision(ctx({ nearShip: true }), 'open')).toEqual({ kind: 'auto-takeoff' });
});

test('ship states', () => {
  expect(warpDecision(ctx({ mode: 'ship', shipState: 'flying' }), 'open')).toEqual({ kind: 'now' });
  expect(warpDecision(ctx({ mode: 'ship', shipState: 'takeoff' }), 'open')).toEqual({ kind: 'after-takeoff' });
  expect(warpDecision(ctx({ mode: 'ship', shipState: 'landing' }), 'open')).toEqual({ kind: 'blocked', message: '착륙 중에는 워프할 수 없습니다' });
});

test('auto open at 400, rearm only below 300', () => {
  const a = new AutoOpen();
  expect(a.update(399, true)).toBe(false);
  expect(a.update(401, true)).toBe(true);
  expect(a.update(450, true)).toBe(false);
  expect(a.update(320, true)).toBe(false);
  expect(a.update(410, true)).toBe(false);
  a.update(290, true);
  expect(a.update(401, true)).toBe(true);
});

test('auto open needs flying', () => {
  expect(new AutoOpen().update(500, false)).toBe(false);
});
