import type { EntryStatus } from './catalog';

export interface WarpContext {
  mode: 'foot' | 'ship';
  shipState: 'landed' | 'takeoff' | 'flying' | 'landing';
  /** 도보이고, 착륙한 우주선의 탑승 거리 안 */
  nearShip: boolean;
  /** 워프가 이미 진행 중(자동 이륙 대기·터널) */
  busy: boolean;
  /** 교전 목표가 활성(시작 전 포함) */
  combat: boolean;
}

export type WarpDecision =
  | { kind: 'disabled' }
  | { kind: 'board-first'; message: string }
  | { kind: 'blocked'; message: string }
  | { kind: 'auto-takeoff' }
  | { kind: 'after-takeoff' }
  | { kind: 'now' };

/** 워프 버튼을 눌렀을 때 할 일. */
export function warpDecision(ctx: WarpContext, status: EntryStatus): WarpDecision {
  if (ctx.busy || status !== 'open') return { kind: 'disabled' };
  if (ctx.combat) return { kind: 'blocked', message: '교전 중에는 워프할 수 없습니다' };
  if (ctx.mode === 'foot') {
    return ctx.nearShip && ctx.shipState === 'landed' ? { kind: 'auto-takeoff' } : { kind: 'board-first', message: '우주선에 탑승하세요' };
  }
  switch (ctx.shipState) {
    case 'flying':
      return { kind: 'now' };
    case 'takeoff':
      return { kind: 'after-takeoff' };
    case 'landing':
      return { kind: 'blocked', message: '착륙 중에는 워프할 수 없습니다' };
    default:
      return { kind: 'disabled' };
  }
}

/** 고도 400m에서 지도를 자동으로 연다. 한 번 열리면 300m 밑으로 내려가야 다시 열린다. */
export class AutoOpen {
  static OPEN = 400;
  static REARM = 300;
  private armed = true;

  update(heightAbovePad: number, flying: boolean): boolean {
    if (heightAbovePad < AutoOpen.REARM) this.armed = true;
    if (this.armed && flying && heightAbovePad > AutoOpen.OPEN) {
      this.armed = false;
      return true;
    }
    return false;
  }
}
