import { expect, test } from 'vitest';
import { chaseOrigin, holdForChaseIntro } from './chase';

const chaseDef = { behavior: 'chase' as const };
const escapeStep = { id: 'x', kind: 'objective' as const, text: '', planet: 'station', condition: { kind: 'escape' as const, encounter: 'h', planet: 'station' } };

test('chase origin is the planet arrival point, not where the ship drifted', () => {
  const o = chaseOrigin(chaseDef, [0, 900, Math.PI, 35], { x: 10, y: 60, z: 40, yaw: 0 }, () => 0);
  expect(o).toEqual({ x: 0, y: 35, z: 900, yaw: Math.PI });
});

test('orbit encounters (or planets without arrival) start where the ship is', () => {
  const ship = { x: 10, y: 60, z: 40, yaw: 1 };
  expect(chaseOrigin({}, [0, 900, Math.PI, 35], ship, () => 0)).toEqual(ship);
  expect(chaseOrigin(chaseDef, undefined, ship, () => 0)).toEqual(ship);
});

test('ship holds still during the intro before an escape on this planet', () => {
  expect(holdForChaseIntro(escapeStep, 'station', false, 'say')).toBe(true);
  expect(holdForChaseIntro(escapeStep, 'station', true, 'objective')).toBe(false);
  expect(holdForChaseIntro(escapeStep, 'jungle', false, 'say')).toBe(false);
  expect(holdForChaseIntro({ ...escapeStep, condition: { kind: 'landOnPad' as const, planet: 'station' } }, 'station', false, 'say')).toBe(false);
  expect(holdForChaseIntro(null, 'station', false, 'say')).toBe(false);
});

test('chaseOrigin uses the encounter origin, keeps a ship already near it, and leaves halo unchanged', () => {
  const def = { ...chaseDef, origin: [0, -1000, 0, 25] as [number, number, number, number] };
  const arrival: [number, number, number, number] = [120, -600, Math.PI, 50];
  expect(chaseOrigin(def, arrival, { x: 120, y: 50, z: -600, yaw: Math.PI }, () => 2)).toEqual({ x: 0, y: 27, z: -1000, yaw: 0 });
  // 뒤편 바위에서 막 이륙했으면 제자리에서 시작한다
  const lifting = { x: 5, y: 6, z: -995, yaw: 2 };
  expect(chaseOrigin(def, arrival, lifting, () => 0)).toEqual(lifting);
  expect(chaseOrigin(chaseDef, [0, 900, Math.PI, 35], { x: 0, y: 6, z: 890, yaw: 0 }, () => 0)).toEqual({ x: 0, y: 35, z: 900, yaw: Math.PI });
});
