import type { Arc, ClueDef, Condition, EncounterDef, EscortDef, GameEvent, Line, ObjectiveStep, PointDef, RunnerOutput, SaveState, Scenario, Step } from './types';

interface Progress {
  arc: Arc | null;
  stepIndex: number;
  clues: string[];
  flags: string[];
  planet: string;
}

const LEAN = /^lean:[^:]+:(.+)$/;

export const NO_CONTRACT = '이곳엔 아직 계약이 없습니다';
export const PAD_LAND_RADIUS = 25;

/**
 * 시나리오 진행기. 한 번에 한 아크를 진행한다: 단계를 하나씩 실행하고, 게임이 알려 주는 사건으로 완료를 판단한다.
 * 아크는 무대 행성에 도착했을 때(arrive) 열려 있으면 시작한다.
 * 운반 진행(들고 있음·옮긴 수)과 격추 수는 저장하지 않는다: 이어하면 그 단계를 처음부터 한다.
 */
export class ScenarioRunner {
  private s: Progress;
  private holding = false;
  private moved = 0;
  private points = new Map<string, PointDef>();

  constructor(private scenario: Scenario, state?: SaveState) {
    let arc: Arc | null = null;
    let stepIndex = 0;
    if (state?.arc) {
      arc = scenario.arcs.find((a) => a.id === state.arc) ?? null;
      if (!arc) console.warn('[story] unknown arc in save, ignoring', state.arc);
      else {
        stepIndex = arc.steps.findIndex((s) => s.id === state.stepId);
        if (stepIndex < 0) {
          console.warn('[story] unknown step id in save, restarting the arc', state.stepId);
          stepIndex = 0;
        }
      }
    }
    this.s = state
      ? { arc, stepIndex, clues: [...state.clues], flags: [...state.flags], planet: state.planet }
      : { arc: null, stepIndex: 0, clues: [], flags: [], planet: 'vela3' };
    for (const p of scenario.points) this.points.set(p.id, p);
  }

  get state(): SaveState {
    const arc = this.s.arc;
    const stepId = arc ? arc.steps[this.s.stepIndex]?.id ?? null : null;
    return { version: 3, arc: arc?.id ?? null, stepId, clues: [...this.s.clues], flags: [...this.s.flags], planet: this.s.planet };
  }
  get arc(): string | null {
    return this.s.arc?.id ?? null;
  }
  get step(): Step | null {
    return this.s.arc?.steps[this.s.stepIndex] ?? null;
  }
  /** 지금 단계가 objective면 그것, 아니면 그 뒤 첫 objective(say·clue·flag는 건너뜀). end나 아크 없음 → null. */
  upcomingObjective(): ObjectiveStep | null {
    const steps = this.s.arc?.steps ?? [];
    for (let i = this.s.stepIndex; i < steps.length; i++) {
      const s = steps[i];
      if (s.kind === 'objective') return s;
      if (s.kind === 'end') return null;
    }
    return null;
  }
  /** 지금 단계가 인양이면 그 지점과 들고 있는지. */
  get salvage(): { point: PointDef; carrying: boolean } | null {
    const step = this.step;
    if (!step || step.kind !== 'objective' || step.condition.kind !== 'salvage') return null;
    const point = this.points.get(step.condition.point);
    return point ? { point, carrying: this.holding } : null;
  }
  get carrying() {
    return this.holding;
  }
  get carried() {
    return this.moved;
  }

  setPlanet(id: string) {
    this.s.planet = id;
  }

  /** 게임 시작·이어하기: 진행 중 아크가 있으면 지금 단계부터, 없으면 이 행성에서 시작할 아크를 찾는다. */
  start(planet: string): RunnerOutput[] {
    this.holding = false;
    this.moved = 0;
    return this.s.arc ? this.run() : this.arrive(planet);
  }

  /** 행성에 도착: 진행 중 아크가 없으면 이 행성이 무대인, 열린, 안 끝난 첫 아크를 시작한다. */
  arrive(planet: string): RunnerOutput[] {
    if (this.s.arc) return [];
    const arc = this.openArcs().find((a) => a.planet === planet);
    if (!arc) return [];
    this.s.arc = arc;
    this.s.stepIndex = 0;
    this.holding = false;
    this.moved = 0;
    return this.run();
  }

  /** 선택지 표식. lean:<결말>:<행성>은 같은 행성의 다른 lean 표식을 대신한다. */
  choose(flag: string) {
    const m = LEAN.exec(flag);
    if (m) this.s.flags = this.s.flags.filter((f) => f === flag || LEAN.exec(f)?.[1] !== m[1]);
    if (!this.s.flags.includes(flag)) this.s.flags.push(flag);
  }

  /** 진행 중 아크가 없을 때 다음에 할 아크(열렸고 안 끝난 첫 아크). */
  nextArc(): Arc | null {
    return this.s.arc ? null : this.openArcs()[0] ?? null;
  }

  /** 아크의 무대인데 그 행성의 아크가 하나도 열리지 않은 행성(지도에서 잠근다). */
  lockedPlanets(): Set<string> {
    const staged = new Set(this.scenario.arcs.map((a) => a.planet));
    for (const a of this.scenario.arcs) if (this.isOpen(a)) staged.delete(a.planet);
    return staged;
  }

  /** 지금 단계의 진행(운반·격추 수)을 처음으로. 교전 패배 뒤 재시도에 쓴다. */
  restartStep() {
    this.holding = false;
    this.moved = 0;
  }

  handle(e: GameEvent): RunnerOutput[] {
    const step = this.step;
    if (!step) return [];
    if (step.kind === 'say') return e.type === 'dialogueDone' ? this.advance(false) : [];
    if (step.kind !== 'objective') return [];
    const out: RunnerOutput[] = [];
    if (e.type === 'landed' && e.planet !== step.planet && !this.hasNewEvent(e.planet)) {
      out.push({ type: 'radio', line: { speaker: '하로', text: NO_CONTRACT } });
    }
    const c = step.condition;
    const lifting = c.kind === 'salvage' && !this.holding && e.type === 'salvaged' && e.point === c.point;
    if (this.satisfies(c, e)) out.push(...this.advance(true));
    else if (lifting && c.kind === 'salvage') out.push({ type: 'radio', line: c.liftLine });
    return out;
  }

  activePoints(planet: string): PointDef[] {
    const step = this.step;
    if (!step || step.kind !== 'objective' || step.planet !== planet) return [];
    return this.pointIds(step.condition).map((id) => this.points.get(id)!).filter(Boolean);
  }

  /** F를 누르면 진행되는 지점(지금 행성에서). 운반은 들고 있는지에 따라 집는 곳 또는 놓는 곳. */
  interactable(planet: string): PointDef[] {
    const step = this.step;
    if (!step || step.kind !== 'objective' || step.planet !== planet) return [];
    const c = step.condition;
    const id = c.kind === 'interact' || c.kind === 'infiltrate' ? c.point : c.kind === 'carry' ? (this.holding ? c.to : c.from) : null;
    const p = id ? this.points.get(id) : undefined;
    return p ? [p] : [];
  }

  /** 지금 단계가 이 행성의 교전 목표면 그 교전. */
  activeEncounter(planet: string): EncounterDef | null {
    const step = this.step;
    if (!step || step.kind !== 'objective' || step.planet !== planet) return null;
    if (step.condition.kind !== 'defeat' && step.condition.kind !== 'escape') return null;
    const id = step.condition.encounter;
    return this.scenario.encounters.find((e) => e.id === id) ?? null;
  }

  /** 다음 목표가 교전이면 그 교전(이어하기 때 어디서 시작할지). */
  upcomingEncounter(): EncounterDef | null {
    const c = this.upcomingObjective()?.condition;
    if (c?.kind !== 'defeat' && c?.kind !== 'escape') return null;
    return this.scenario.encounters.find((e) => e.id === c.encounter) ?? null;
  }

  /** 탐조등이 켜져 플레이어를 잡는지: 레아를 풀어 주기 전까지. 브리핑에 답하지 않은 동안도 잡는다. */
  watched(planet: string): boolean {
    const phase = this.infiltration(planet)?.phase;
    return phase === 'before' || phase === 'active';
  }

  /** 이 행성이 무대인 아크의 잠입과, 지금이 그 전·중·후 어디인지(탐조등·다리·경보). 아크가 시작 전이면 null. */
  infiltration(planet: string): { phase: 'before' | 'active' | 'after'; landing: PointDef } | null {
    for (const arc of this.scenario.arcs) {
      if (arc.planet !== planet) continue;
      for (const [i, step] of arc.steps.entries()) {
        if (step.kind !== 'objective' || step.condition.kind !== 'infiltrate') continue;
        const landing = this.points.get(step.condition.landing);
        if (!landing) continue;
        if (this.s.arc === arc) return { landing, phase: this.s.stepIndex < i ? 'before' : this.s.stepIndex === i ? 'active' : 'after' };
        if (this.s.flags.includes(`done:arc:${arc.id}`)) return { landing, phase: 'after' };
      }
    }
    return null;
  }

  /** 잠입 단계인데 기지 밖이면(이어하기, 다시 이륙) 착륙 지점으로 안내한다. 문구는 그 지점에 내리는 단계의 것. */
  guide(planet: string, onBase: boolean): { text: string; target: PointDef } | null {
    const inf = this.infiltration(planet);
    if (onBase || inf?.phase !== 'active') return null;
    const land = this.s.arc?.steps.find((s) => s.kind === 'objective' && s.condition.kind === 'landNear' && s.condition.point === inf.landing.id);
    return land?.kind === 'objective' ? { text: land.text, target: inf.landing } : null;
  }

  /** 지금 단계가 이 행성의 호위면 그 정의. */
  activeEscort(planet: string): EscortDef | null {
    const p = this.escortPhase(planet);
    return p?.phase === 'active' ? p.def : null;
  }

  /** 이 행성이 무대인 아크의 호위와, 지금이 그 전·중·후 어디인지(운반차를 어디에 세울지). 아크가 시작 전이면 null. */
  escortPhase(planet: string): { def: EscortDef; phase: 'before' | 'active' | 'after' } | null {
    for (const arc of this.scenario.arcs) {
      if (arc.planet !== planet) continue;
      for (const [i, step] of arc.steps.entries()) {
        if (step.kind !== 'objective' || step.condition.kind !== 'escort') continue;
        const id = step.condition.escort;
        const def = this.scenario.escorts?.find((e) => e.id === id);
        if (!def) continue;
        if (this.s.arc === arc) return { def, phase: this.s.stepIndex < i ? 'before' : this.s.stepIndex === i ? 'active' : 'after' };
        if (this.s.flags.includes(`done:arc:${arc.id}`)) return { def, phase: 'after' };
      }
    }
    return null;
  }

  /** 지금 목표 위치. id는 지점 id(착륙장은 null). */
  target(): { id: string | null; planet: string; x: number; z: number } | null {
    const step = this.step;
    if (!step || step.kind !== 'objective') return null;
    const c = step.condition;
    if (c.kind === 'landOnPad' || c.kind === 'escape' || (c.kind === 'salvage' && this.holding)) return { id: null, planet: c.planet, x: 0, z: 0 };
    if (c.kind === 'defeat') return null;
    if (c.kind === 'escort') {
      // 움직이는 운반차 자리는 Game이 덮는다
      const start = this.scenario.escorts?.find((e) => e.id === c.escort)?.route[0];
      return start ? { id: null, planet: step.planet, x: start[0], z: start[1] } : null;
    }
    const id = c.kind === 'carry' ? (this.holding ? c.to : c.from) : c.point;
    const p = this.points.get(id);
    return p ? { id: p.id, planet: p.planet, x: p.x, z: p.z } : null;
  }

  objectiveText(): string | null {
    const step = this.step;
    if (!step || step.kind !== 'objective') return null;
    const c = step.condition;
    if (c.kind === 'salvage' && this.holding) return c.carryText;
    return c.kind === 'carry' || c.kind === 'defeat' ? `${step.text} (${this.moved}/${c.count})` : step.text;
  }

  clueFor(planet: string): ClueDef | undefined {
    return this.scenario.clues.find((c) => c.planet === planet && this.s.clues.includes(c.id));
  }

  hasNewEvent(planet: string): boolean {
    if (this.s.flags.includes(`event:${planet}`) && !this.s.flags.includes(`done:${planet}`)) return true;
    return this.nextArc()?.planet === planet;
  }

  private isOpen(a: Arc) {
    return a.requires.every((f) => this.s.flags.includes(f));
  }

  private openArcs(): Arc[] {
    return this.scenario.arcs.filter((a) => this.isOpen(a) && !this.s.flags.includes(`done:arc:${a.id}`));
  }

  private visible(lines: Line[]): Line[] {
    return lines.filter((l) => !l.ifFlag || this.s.flags.includes(l.ifFlag));
  }

  private pointIds(c: Condition): string[] {
    switch (c.kind) {
      case 'carry':
        return [c.from, c.to];
      case 'landOnPad':
      case 'defeat':
      case 'escape':
      case 'escort':
        return [];
      case 'salvage':
        return this.holding ? [] : [c.point];
      default:
        return [c.point];
    }
  }

  private satisfies(c: Condition, e: GameEvent): boolean {
    switch (c.kind) {
      case 'reach':
        return e.type === 'reached' && e.point === c.point;
      case 'interact':
      case 'infiltrate':
        return e.type === 'interacted' && e.point === c.point;
      case 'carry':
        if (e.type !== 'interacted') return false;
        if (!this.holding && e.point === c.from) this.holding = true;
        else if (this.holding && e.point === c.to) {
          this.holding = false;
          this.moved++;
        }
        return this.moved >= c.count;
      case 'landNear': {
        const p = this.points.get(c.point);
        return !!p && e.type === 'landed' && e.planet === p.planet && Math.hypot(e.x - p.x, e.z - p.z) <= p.radius;
      }
      case 'landOnPad':
      case 'escape':
        return e.type === 'landed' && e.planet === c.planet && Math.hypot(e.x, e.z) <= PAD_LAND_RADIUS;
      case 'escort':
        return e.type === 'escorted' && e.escort === c.escort;
      case 'defeat':
        if (e.type === 'destroyed' && e.encounter === c.encounter) this.moved++;
        return this.moved >= c.count;
      case 'salvage':
        if (e.type === 'salvaged' && e.point === c.point) {
          this.holding = true;
          return false;
        }
        return this.holding && e.type === 'landed' && e.planet === c.planet && Math.hypot(e.x, e.z) <= PAD_LAND_RADIUS;
    }
  }

  private advance(save: boolean): RunnerOutput[] {
    this.s.stepIndex++;
    this.holding = false;
    this.moved = 0;
    const out: RunnerOutput[] = save ? [{ type: 'save' }] : [];
    return [...out, ...this.run()];
  }

  /** 지금 단계부터 즉시 단계(clue·flag)를 처리하고 say·objective·end에서 멈춘다. */
  private run(): RunnerOutput[] {
    const out: RunnerOutput[] = [];
    for (;;) {
      const step = this.step;
      if (!step) return out;
      switch (step.kind) {
        case 'say':
          out.push({ type: 'say', lines: this.visible(step.lines) });
          return out;
        case 'objective':
          out.push({ type: 'objective', step });
          return out;
        case 'end': {
          const id = this.s.arc!.id;
          if (!this.s.flags.includes(`done:arc:${id}`)) this.s.flags.push(`done:arc:${id}`);
          this.s.arc = null;
          this.s.stepIndex = 0;
          out.push({ type: 'end', arc: id }, { type: 'save' });
          return out;
        }
        case 'clue': {
          const clue = this.scenario.clues.find((c) => c.id === step.clue);
          if (clue && !this.s.clues.includes(clue.id)) this.s.clues.push(clue.id);
          if (clue) out.push({ type: 'clue', clue });
          out.push({ type: 'save' });
          this.s.stepIndex++;
          break;
        }
        case 'flag':
          if (!this.s.flags.includes(step.flag)) this.s.flags.push(step.flag);
          this.s.stepIndex++;
          break;
      }
    }
  }
}
