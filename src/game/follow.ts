type P3 = { x: number; y: number; z: number };

/** 따라오는 사람이 앞사람 발자취를 따라 유지하는 거리(m) */
export const FOLLOW_GAP = 2.5;
/** 이보다 멀어지면 가까이로 옮긴다(m) */
export const FOLLOW_MAX = 12;
/** 따라잡는 최고 속도(m/s). 달리기(8.5)와 점프보다 빠르다. */
const CATCH_UP = 12;
const MARK = 0.05;

const dist = (a: P3, b: P3) => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);

/** 앞사람이 지나간 자리를 그대로 밟는다. 앞사람이 갈 수 있던 길이라 충돌이나 낙하를 볼 필요가 없다. */
export class Trail {
  private pos: P3 = { x: 0, y: 0, z: 0 };
  private marks: P3[] = [];

  reset(p: P3): void {
    this.pos = { ...p };
    this.marks = [];
  }

  update(dt: number, lead: P3): P3 {
    const last = this.marks.at(-1) ?? this.pos;
    if (dist(last, lead) > FOLLOW_MAX) {
      // 앞사람이 다시 시작 자리로 옮겨졌거나 끼었다: 바로 곁으로
      this.reset(lead);
      return { ...this.pos };
    }
    if (dist(last, lead) > MARK) this.marks.push({ ...lead });
    let left = this.length(lead) - FOLLOW_GAP;
    let step = Math.min(CATCH_UP * dt, left);
    while (step > 0 && this.marks.length) {
      const next = this.marks[0];
      const d = dist(this.pos, next);
      if (d <= step) {
        this.pos = this.marks.shift()!;
        step -= d;
      } else {
        const k = step / d;
        this.pos = { x: this.pos.x + (next.x - this.pos.x) * k, y: this.pos.y + (next.y - this.pos.y) * k, z: this.pos.z + (next.z - this.pos.z) * k };
        step = 0;
      }
    }
    return { ...this.pos };
  }

  /** 지금 자리에서 발자취를 따라 앞사람까지의 거리 */
  private length(lead: P3) {
    let sum = 0;
    let from = this.pos;
    for (const m of this.marks) {
      sum += dist(from, m);
      from = m;
    }
    return sum + dist(from, lead);
  }
}
