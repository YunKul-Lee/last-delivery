import type { PointDef } from './types';

/**
 * 이 행성에서 지금 보일 지점: 지금 단계의 지점 + 늘 서 있는 것(중계기·단말기, fixture 표시가 있는 지점).
 * 상자·놓는 곳·유나는 자기 단계에서만 보인다.
 */
export function shownPoints(points: PointDef[], planet: string, active: PointDef[]): PointDef[] {
  const standing = points.filter(
    (p) => p.planet === planet && (p.prop === 'relay' || p.prop === 'terminal' || p.fixture) && !active.includes(p),
  );
  return [...active, ...standing];
}

/**
 * 숨은 지점 표시: revealAt 안에 한 번 들면 seen에 남아 계속 보인다('shown').
 * 그 전에는 'faint'(빛기둥·거리 없이 나침반에 흐린 방향만).
 */
export function revealState(p: PointDef | undefined, dist: number, seen: Set<string>): 'shown' | 'faint' {
  if (!p || p.revealAt == null || seen.has(p.id)) return 'shown';
  if (dist < p.revealAt) {
    seen.add(p.id);
    return 'shown';
  }
  return 'faint';
}
