const PX_PER_DEG = 3;
const CARDINALS: Record<number, string> = { 0: 'N', 45: 'NE', 90: 'E', 135: 'SE', 180: 'S', 225: 'SW', 270: 'W', 315: 'NW' };

const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;

/** HTML/CSS 오버레이 HUD. 3D 장면과 분리되어 있어 디자인을 따로 손보기 쉽다. */
export class Hud {
  private strip = $('compass-strip');
  private readout = $('compass-readout');
  private compassWidth = $('compass').clientWidth;
  private mode = $('t-mode');
  private alt = $('t-alt');
  private spd = $('t-spd');
  private prompt = $('prompt');
  private toastEl = $('toast');
  private action = $<HTMLButtonElement>('btn-action');
  private objective = $('objective');
  private objText = $('obj-text');
  private objDist = $('obj-dist');
  private target = $('compass-target');
  private targetBearing: number | null = null;
  private heading = 0;
  private toastTimer = 0;
  private lastPrompt = '';

  constructor() {
    // −360°..720° 범위로 눈금을 깔아 두고 translateX로 돌린다.
    const frag = document.createDocumentFragment();
    for (let d = -360; d <= 720; d += 15) {
      const x = (d + 360) * PX_PER_DEG;
      const norm = ((d % 360) + 360) % 360;
      const tick = document.createElement('div');
      tick.className = norm % 45 === 0 ? 'tick major' : 'tick';
      tick.style.left = `${x}px`;
      frag.appendChild(tick);
      if (norm % 45 === 0) {
        const label = document.createElement('div');
        label.className = norm % 90 === 0 ? 'label card' : 'label';
        label.style.left = `${x}px`;
        label.textContent = CARDINALS[norm];
        frag.appendChild(label);
      }
    }
    this.strip.appendChild(frag);
    window.addEventListener('resize', () => (this.compassWidth = $('compass').clientWidth));
  }

  setLocation(name: string, subtitle: string) {
    $('loc-name').textContent = name;
    $('loc-sub').textContent = subtitle;
  }

  setMode(mode: 'foot' | 'ship') {
    this.mode.textContent = mode === 'foot' ? 'EVA' : 'FLIGHT';
    document.body.classList.toggle('mode-foot', mode === 'foot');
    document.body.classList.toggle('mode-ship', mode === 'ship');
    $('btn-up').textContent = mode === 'foot' ? '⤒' : '▲';
  }

  /** 상호작용 안내. html에 <kbd> 사용 가능. mobileLabel은 터치 버튼 글자. */
  setPrompt(html: string | null, mobileLabel?: string) {
    const key = html ?? '';
    if (key === this.lastPrompt) return;
    this.lastPrompt = key;
    this.prompt.hidden = !html;
    if (html) this.prompt.innerHTML = html;
    this.action.hidden = !html;
    if (mobileLabel) this.action.textContent = mobileLabel;
  }

  toast(text: string, seconds = 2.2) {
    this.toastEl.textContent = text;
    this.toastEl.hidden = false;
    clearTimeout(this.toastTimer);
    this.toastTimer = window.setTimeout(() => (this.toastEl.hidden = true), seconds * 1000);
  }

  /** 지금 계약 목표 한 줄. distanceM이 있으면 옆에 거리. */
  setObjective(text: string | null, distanceM?: number) {
    this.objective.hidden = !text;
    if (!text) return;
    if (this.objText.textContent !== text) this.objText.textContent = text;
    this.objDist.textContent = distanceM == null ? '' : `${Math.round(distanceM)} m`;
  }

  /** 목표 줄 아래 작은 진행 막대(인양). label이 null이면 숨김. ok면 막대 색이 바뀐다. */
  setGauge(label: string | null, value: number, hint = '', ok = false) {
    const el = $('gauge');
    el.hidden = !label;
    if (!label) return;
    $('gauge-label').textContent = label;
    $('gauge-fill').style.width = `${Math.round(Math.max(0, Math.min(1, value)) * 100)}%`;
    $('gauge-hint').textContent = hint;
    el.classList.toggle('ok', ok);
  }

  /** 화면을 어둡게(들키거나 떨어져 다시 시작할 때). */
  setFade(on: boolean) {
    $('fade').classList.toggle('on', on);
  }

  /** 호위 중 운반차 막대와 습격 번호(raid는 1부터). null이면 숨김. */
  setConvoy(v: { hp: number; raid: number; total: number; note?: string } | null) {
    const el = $('convoy');
    el.hidden = !v;
    if (!v) return;
    $('convoy-fill').style.width = `${Math.max(0, Math.min(100, v.hp))}%`;
    $('convoy-raid').textContent = `습격 ${v.raid}/${v.total}`;
    $('convoy-note').textContent = v.note ?? '';
    el.classList.toggle('low', v.hp < 30);
  }

  /** 운반차가 맞았을 때 막대를 번쩍인다. */
  flashConvoy() {
    const el = $('convoy');
    el.classList.remove('hit');
    void el.offsetWidth; // 애니메이션 다시 시작
    el.classList.add('hit');
  }

  /** 나침반 띠 위 목표 방향 표시. 방위는 update()의 headingDeg와 같은 기준. null이면 숨김. faint면 흐리게(숨은 지점). */
  setTarget(bearingDeg: number | null, faint = false) {
    this.targetBearing = bearingDeg;
    this.target.classList.toggle('faint', faint);
    this.placeTarget();
  }

  private placeTarget() {
    if (this.targetBearing == null) {
      this.target.hidden = true;
      return;
    }
    const diff = ((((this.targetBearing - this.heading) % 360) + 540) % 360) - 180;
    const half = this.compassWidth / 2;
    const x = Math.max(-half * 0.82, Math.min(half * 0.82, diff * PX_PER_DEG));
    this.target.hidden = false;
    this.target.style.left = `${half + x}px`;
  }

  update(headingDeg: number, altitude: number, speed: number) {
    const h = ((headingDeg % 360) + 360) % 360;
    this.heading = h;
    this.placeTarget();
    this.strip.style.transform = `translateX(${this.compassWidth / 2 - (h + 360) * PX_PER_DEG}px)`;
    this.readout.textContent = String(Math.round(h) % 360).padStart(3, '0');
    this.alt.textContent = altitude.toFixed(1);
    this.spd.textContent = speed.toFixed(1);
  }
}
