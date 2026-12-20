import * as THREE from 'three';

/**
 * 키보드·마우스·터치를 한 가지 "의도"로 모은다.
 * 게임 코드는 move / vertical / boost / jump / consume*() 만 읽으면 되고, 입력 장치를 몰라도 된다.
 */
export class Input {
  /** x: 오른쪽 +, y: 앞 + (−1..1) */
  readonly move = new THREE.Vector2();
  /** 상승 +1, 하강 −1 */
  vertical = 0;
  jump = false;
  boost = false;
  /** 사격 버튼을 누르고 있음(R·마우스 왼쪽·터치 사격 버튼) */
  fire = false;
  readonly isTouch: boolean;

  private keys = new Set<string>();
  private joy = new THREE.Vector2();
  private joyId: number | null = null;
  private lookId: number | null = null;
  private lookLast = new THREE.Vector2();
  private look = new THREE.Vector2();
  private zoom = 0;
  private interactQueued = false;
  private mapToggleQueued = false;
  private mapCloseQueued = false;
  private virt = { up: false, down: false, boost: false, fire: false };
  private mouseFire = false;

  constructor(canvas: HTMLCanvasElement) {
    this.isTouch = matchMedia('(pointer: coarse)').matches || new URLSearchParams(location.search).has('touch');
    document.body.classList.toggle('touch', this.isTouch);

    window.addEventListener('keydown', (e) => {
      if ((e.code === 'KeyF' || e.code === 'KeyE') && !e.repeat) this.interactQueued = true;
      if (e.code === 'KeyM' && !e.repeat) this.mapToggleQueued = true;
      if (e.code === 'Escape' && !e.repeat) this.mapCloseQueued = true;
      if (e.code === 'Space') e.preventDefault();
      this.keys.add(e.code);
    });
    window.addEventListener('keyup', (e) => this.keys.delete(e.code));
    window.addEventListener('blur', () => {
      this.keys.clear();
      this.mouseFire = false;
    });

    this.bindLook(canvas);
    this.bindJoystick();
    this.bindButtons();
  }

  private bindLook(canvas: HTMLCanvasElement) {
    canvas.addEventListener('contextmenu', (e) => e.preventDefault());
    canvas.addEventListener('pointerdown', (e) => {
      if (e.pointerType === 'mouse' && e.button === 0) this.mouseFire = true;
      if (this.lookId !== null) return;
      this.lookId = e.pointerId;
      this.lookLast.set(e.clientX, e.clientY);
      canvas.setPointerCapture(e.pointerId);
    });
    canvas.addEventListener('pointermove', (e) => {
      if (e.pointerId !== this.lookId) return;
      this.look.x += e.clientX - this.lookLast.x;
      this.look.y += e.clientY - this.lookLast.y;
      this.lookLast.set(e.clientX, e.clientY);
    });
    const end = (e: PointerEvent) => {
      if (e.pointerType === 'mouse' && (e.type === 'pointercancel' || e.button === 0)) this.mouseFire = false;
      if (e.pointerId === this.lookId) this.lookId = null;
    };
    canvas.addEventListener('pointerup', end);
    canvas.addEventListener('pointercancel', end);
    canvas.addEventListener('wheel', (e) => (this.zoom += Math.sign(e.deltaY)), { passive: true });
  }

  private bindJoystick() {
    const base = document.getElementById('joy')!;
    const knob = document.getElementById('joy-knob')!;
    const R = 50;
    const setFrom = (e: PointerEvent) => {
      const r = base.getBoundingClientRect();
      const v = new THREE.Vector2(e.clientX - (r.left + r.width / 2), e.clientY - (r.top + r.height / 2));
      if (v.length() > R) v.setLength(R);
      knob.style.transform = `translate(${v.x}px, ${v.y}px)`;
      this.joy.set(v.x / R, -v.y / R);
    };
    base.addEventListener('pointerdown', (e) => {
      this.joyId = e.pointerId;
      base.setPointerCapture(e.pointerId);
      setFrom(e);
    });
    base.addEventListener('pointermove', (e) => e.pointerId === this.joyId && setFrom(e));
    const end = (e: PointerEvent) => {
      if (e.pointerId !== this.joyId) return;
      this.joyId = null;
      this.joy.set(0, 0);
      knob.style.transform = '';
    };
    base.addEventListener('pointerup', end);
    base.addEventListener('pointercancel', end);
  }

  private bindButtons() {
    const hold = (id: string, key: 'up' | 'down' | 'boost' | 'fire') => {
      const el = document.getElementById(id);
      if (!el) return;
      const set = (v: boolean) => {
        this.virt[key] = v;
        el.classList.toggle('active', v);
      };
      el.addEventListener('pointerdown', (e) => {
        el.setPointerCapture(e.pointerId);
        set(true);
      });
      el.addEventListener('pointerup', () => set(false));
      el.addEventListener('pointercancel', () => set(false));
    };
    hold('btn-up', 'up');
    hold('btn-down', 'down');
    hold('btn-boost', 'boost');
    hold('btn-fire', 'fire');
    document.getElementById('btn-action')!.addEventListener('pointerdown', () => (this.interactQueued = true));
    document.getElementById('btn-map')!.addEventListener('pointerdown', () => (this.mapToggleQueued = true));
  }

  /** 매 프레임 시작에 한 번 호출. */
  update() {
    const k = this.keys;
    const kx = (k.has('KeyD') || k.has('ArrowRight') ? 1 : 0) - (k.has('KeyA') || k.has('ArrowLeft') ? 1 : 0);
    const ky = (k.has('KeyW') || k.has('ArrowUp') ? 1 : 0) - (k.has('KeyS') || k.has('ArrowDown') ? 1 : 0);
    if (this.joyId !== null) this.move.copy(this.joy);
    else {
      this.move.set(kx, ky);
      if (this.move.lengthSq() > 1) this.move.normalize();
    }
    const up = k.has('Space') || this.virt.up;
    const down = k.has('KeyC') || k.has('ControlLeft') || this.virt.down;
    this.vertical = (up ? 1 : 0) - (down ? 1 : 0);
    this.jump = up;
    this.boost = k.has('ShiftLeft') || k.has('ShiftRight') || this.virt.boost;
    this.fire = k.has('KeyR') || this.mouseFire || this.virt.fire;
  }

  /**
   * 누르고 있던 터치 버튼·조이스틱을 모두 놓은 것으로 만든다.
   * 지도·워프 화면이 터치 UI를 숨기면 손가락을 떼도 pointerup이 버튼에 오지 않아 눌린 채로 남기 때문.
   */
  releaseAll() {
    this.virt.up = this.virt.down = this.virt.boost = this.virt.fire = false;
    this.mouseFire = false;
    this.fire = false;
    for (const id of ['btn-up', 'btn-down', 'btn-boost', 'btn-fire']) document.getElementById(id)?.classList.remove('active');
    this.joyId = null;
    this.joy.set(0, 0);
    document.getElementById('joy-knob')!.style.transform = '';
    this.lookId = null;
  }

  /** M 키·지도 버튼: 지도 열기/닫기 */
  consumeMapToggle(): boolean {
    const v = this.mapToggleQueued;
    this.mapToggleQueued = false;
    return v;
  }

  /** Esc: 지도 닫기 */
  consumeMapClose(): boolean {
    const v = this.mapCloseQueued;
    this.mapCloseQueued = false;
    return v;
  }

  consumeInteract(): boolean {
    const v = this.interactQueued;
    this.interactQueued = false;
    return v;
  }

  /** 지난 프레임 이후 누적된 시점 드래그(px)와 휠 값. */
  consumeLook(): { dx: number; dy: number; zoom: number } {
    const out = { dx: this.look.x, dy: this.look.y, zoom: this.zoom };
    this.look.set(0, 0);
    this.zoom = 0;
    return out;
  }
}
