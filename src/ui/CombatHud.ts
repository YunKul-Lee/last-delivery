const DEFEAT_TEXT = 'VX-07 손상 — 재시도';

const $ = (id: string) => document.getElementById(id)!;

/** 교전 HUD: 실드·선체 막대, 조준 괄호, 화면 밖 적 화살표, 피격 번쩍임, 패배 문구. */
export class CombatHud {
  private root = $('combat-hud');
  private shield = $('bar-shield');
  private hull = $('bar-hull');
  private lock = $('lock');
  private lockDist = $('lock-dist');
  private arrowsRoot = $('offscreen');
  private arrows: HTMLElement[] = [];
  private flashEl = $('hit-flash');
  private defeat = $('defeat');

  show(on: boolean) {
    this.root.hidden = !on;
    document.body.classList.toggle('in-combat', on);
    if (!on) {
      this.setLock(null);
      this.setArrows([]);
      this.showDefeat(false);
    }
  }

  setHealth(shield: number, hull: number) {
    this.shield.style.width = `${Math.max(0, Math.min(100, shield))}%`;
    this.hull.style.width = `${Math.max(0, Math.min(100, hull))}%`;
    this.hull.parentElement!.parentElement!.classList.toggle('low', hull <= 30);
  }

  /** screen: 화면 픽셀 좌표(null이면 숨김). */
  setLock(screen: { x: number; y: number } | null, distM?: number) {
    this.lock.hidden = !screen;
    if (!screen) return;
    this.lock.style.transform = `translate(${screen.x}px, ${screen.y}px)`;
    this.lockDist.textContent = distM === undefined ? '' : `${Math.round(distM)} m`;
  }

  /** 화면 밖 적 방향(라디안, 화면 위쪽 0, 시계 방향 +). 화면 가장자리 타원에 화살표를 둔다. */
  setArrows(angles: number[]) {
    while (this.arrows.length < angles.length) {
      const a = document.createElement('div');
      a.className = 'arrow';
      this.arrowsRoot.appendChild(a);
      this.arrows.push(a);
    }
    const rx = innerWidth * 0.42;
    const ry = innerHeight * 0.4;
    this.arrows.forEach((el, i) => {
      const ang = angles[i];
      el.hidden = ang === undefined;
      if (ang === undefined) return;
      el.style.transform = `translate(${Math.sin(ang) * rx}px, ${-Math.cos(ang) * ry}px) rotate(${ang}rad)`;
    });
  }

  flash() {
    this.flashEl.classList.remove('on');
    void this.flashEl.offsetWidth; // 애니메이션 다시 시작
    this.flashEl.classList.add('on');
  }

  showDefeat(on: boolean, text = DEFEAT_TEXT) {
    this.defeat.textContent = text;
    this.defeat.hidden = !on;
  }
}
