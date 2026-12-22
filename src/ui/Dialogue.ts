import type { Line } from '../story/types';
import { interrupt, type Entry } from './radioQueue';

/** 한 줄이 화면에 머무는 시간(초). */
export const lineSeconds = (text: string) => 1.4 + text.length * 0.055;

/**
 * 무전 대사창. 게임을 멈추지 않는다. 줄은 시간에 맞춰 자동으로 넘어가고,
 * 대사창 클릭/탭·Enter로 바로 넘긴다. 선택지 줄은 버튼이나 숫자키(1~3)로 고를 때까지 기다린다.
 * F·Space는 쓰지 않는다(탑승·점프와 겹치지 않게).
 */
export class Dialogue {
  private el = document.getElementById('dialogue')!;
  private speakerEl = document.getElementById('dlg-speaker')!;
  private textEl = document.getElementById('dlg-text')!;
  private choicesEl = document.getElementById('dlg-choices')!;
  private queue: Entry[] = [];
  private timer = 0;
  private onDone: (() => void) | null = null;
  private onChoice: ((c: { flag?: string }) => void) | null = null;

  constructor() {
    this.el.addEventListener('pointerdown', (e) => {
      if ((e.target as HTMLElement).closest('button')) return;
      e.preventDefault();
      this.skip();
    });
    window.addEventListener('keydown', (e) => {
      if (!this.active || e.repeat) return;
      if (e.code === 'Enter' || e.code === 'NumpadEnter') {
        e.preventDefault();
        this.skip();
        return;
      }
      const m = /^(?:Digit|Numpad)([1-3])$/.exec(e.code);
      if (m) this.choose(Number(m[1]) - 1);
    });
  }

  get active() {
    return this.queue.length > 0;
  }

  /** 대사 목록을 재생한다(지금 큐를 교체). 선택지를 고르면 onChoice, 다 끝나면 onDone. */
  play(lines: Line[], onDone?: () => void, onChoice?: (c: { flag?: string }) => void) {
    this.queue = lines.map((line) => ({ line }));
    this.onDone = onDone ?? null;
    this.onChoice = onChoice ?? null;
    this.show();
  }

  /** 한 줄을 지금 줄 앞에 끼워 넣는다. 끝나면 하던 줄을 다시 보여 준다. replace면 앞선 무전은 다시 보여 주지 않는다. */
  radio(line: Line, replace = false) {
    this.queue = interrupt(this.queue, line, replace);
    this.show();
  }

  update(dt: number) {
    const cur = this.queue[0];
    if (!cur || cur.line.choices) return;
    this.timer -= dt;
    if (this.timer <= 0) this.next();
  }

  clear() {
    this.queue = [];
    this.onDone = null;
    this.onChoice = null;
    this.el.hidden = true;
  }

  private skip() {
    const cur = this.queue[0];
    if (cur && !cur.line.choices) this.next();
  }

  private choose(i: number) {
    const cur = this.queue[0];
    const c = cur?.line.choices?.[i];
    if (!cur || !c) return;
    this.onChoice?.(c);
    this.queue.shift();
    this.queue.unshift({ line: { speaker: cur.line.speaker, text: c.reply } });
    this.show();
  }

  private next() {
    this.queue.shift();
    if (this.queue.length) return this.show();
    this.el.hidden = true;
    const done = this.onDone;
    this.onDone = null;
    done?.();
  }

  private show() {
    const cur = this.queue[0];
    if (!cur) {
      this.el.hidden = true;
      return;
    }
    const { speaker, text, choices } = cur.line;
    this.el.hidden = false;
    this.speakerEl.textContent = speaker;
    this.textEl.textContent = text;
    this.timer = lineSeconds(text);
    this.choicesEl.replaceChildren();
    this.el.classList.toggle('has-choices', !!choices);
    choices?.forEach((c, i) => {
      const b = document.createElement('button');
      b.innerHTML = `<kbd>${i + 1}</kbd> `;
      b.append(c.label);
      b.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        this.choose(i);
      });
      this.choicesEl.append(b);
    });
  }
}
