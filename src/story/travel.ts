import type { Step } from './types';

/** 지금 목표를 하러 워프해야 할 행성. 이미 거기 있거나 목표 단계가 아니면 null. 격추 목표는 위치가 없어 단계의 행성을 쓴다. */
export function travelTo(step: Step | null, target: { planet: string } | null, here: string): string | null {
  if (step?.kind !== 'objective') return null;
  const planet = target?.planet ?? step.planet;
  return planet === here ? null : planet;
}
