import * as THREE from 'three';
import { distanceAU, entryStatus, MAP_ENTRIES, orbitPosition, type EntryStatus, type MapEntry } from './catalog';

interface Body {
  entry: MapEntry;
  mesh: THREE.Mesh;
  orbit: THREE.LineLoop;
  label: HTMLDivElement;
  status: EntryStatus;
}

const OVERVIEW_DIST = 950;
const STATUS_TEXT: Record<EntryStatus, string> = { current: '현재 위치', open: '', uncharted: '항로 미개척', nosignal: '' };
const el = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;

/**
 * 3D 성계 지도. 장면은 처음 open()할 때 한 번 만들고 재사용한다.
 * 화면 전환(렌더러 setView)과 워프 판단은 Game이 맡고, 여기서는 그리기·조작·고르기만 한다.
 */
export class StarMap {
  readonly scene = new THREE.Scene();
  readonly camera = new THREE.PerspectiveCamera(50, window.innerWidth / window.innerHeight, 1, 9000);
  isOpen = false;
  onWarp: (id: string) => void = () => {};
  onClose: () => void = () => {};
  /** 선택이 바뀔 때(열 때 포함). Game이 워프 버튼 상태를 정한다. */
  onSelect: (id: string | null, status: EntryStatus | null) => void = () => {};

  private built = false;
  private bodies = new Map<string, Body>();
  private selected: string | null = null;
  private currentId = '';
  private info: (id: string) => { clue?: string; newEvent?: boolean } = () => ({});
  private t = 0;
  private marker!: THREE.Mesh;

  // 궤도 카메라
  private target = new THREE.Vector3();
  private wantTarget = new THREE.Vector3();
  private yaw = 0.7;
  private pitch = 0.8;
  private dist = OVERVIEW_DIST;
  private wantDist = OVERVIEW_DIST;

  // 포인터
  private pointers = new Map<number, { x: number; y: number }>();
  private downAt = { x: 0, y: 0, moved: 0 };
  private pinchDist = 0;
  private raycaster = new THREE.Raycaster();

  private ui = el('map-ui');
  private labels = el('map-labels');
  private warpBtn = el<HTMLButtonElement>('map-warp');

  constructor(private canvas: HTMLCanvasElement) {
    this.bindPointer();
    this.warpBtn.addEventListener('click', () => this.selected && this.onWarp(this.selected));
    el('map-close').addEventListener('click', () => this.onClose());
  }

  get selectedId() {
    return this.selected;
  }

  /** info: 행성별 단서 이름·새 사건 여부(시나리오 진행에서). */
  open(currentId: string, builtIds: ReadonlySet<string>, info?: (id: string) => { clue?: string; newEvent?: boolean }) {
    if (!this.built) this.build();
    this.currentId = currentId;
    if (info) this.info = info;
    for (const b of this.bodies.values()) {
      b.status = entryStatus(b.entry, builtIds, currentId);
      b.label.className = `map-label ${b.status}`;
      // 숨은 행성은 갈 수 있게 될 때까지 흐리게
      const dim = b.status === 'nosignal';
      (b.mesh.material as THREE.Material).opacity = dim ? 0.25 : 1;
      (b.orbit.material as THREE.Material).opacity = dim ? 0.15 : 0.55;
      const fresh = b.status !== 'nosignal' && this.info(b.entry.id).newEvent;
      const status = STATUS_TEXT[b.status];
      const small = [status, fresh ? '<b class="new-event">새 사건</b>' : ''].filter(Boolean).join(' · ');
      b.label.innerHTML = b.status === 'nosignal' ? '신호 없음' : `${b.entry.name}${small ? `<small>${small}</small>` : ''}`;
    }
    this.isOpen = true;
    this.ui.hidden = false;
    document.body.classList.add('map-open');
    this.pointers.clear();
    this.select(currentId, true);
  }

  close() {
    this.isOpen = false;
    this.ui.hidden = true;
    document.body.classList.remove('map-open');
    this.pointers.clear();
  }

  /** 행성 고르기. 같은 행성을 다시 고르거나 null이면 선택 해제(성계 전체 시점). */
  select(id: string | null, snap = false) {
    const b = id ? this.bodies.get(id) : undefined;
    if (!b || b.status === 'nosignal' || (id === this.selected && !snap)) id = null;
    this.selected = id;
    for (const x of this.bodies.values()) x.label.classList.toggle('selected', x.entry.id === id);
    this.showMessage('');

    if (id && b) {
      this.wantDist = THREE.MathUtils.clamp(b.entry.size * 18, 140, 300);
      el('map-name').textContent = b.entry.name;
      el('map-event').textContent = `사건: ${b.entry.event}`;
      el('map-clue').textContent = `단서: ${this.info(b.entry.id).clue ?? '미획득'}`;
      const cur = this.bodies.get(this.currentId);
      el('map-dist').textContent = b.status === 'current' || !cur ? '현재 위치' : `거리 ${distanceAU(cur.entry, b.entry, this.t).toFixed(1)} AU`;
      this.warpBtn.hidden = false;
    } else {
      this.wantDist = this.overviewDist();
      this.wantTarget.set(0, 0, 0);
      el('map-name').textContent = '목적지를 고르세요';
      el('map-event').textContent = '';
      el('map-clue').textContent = '';
      el('map-dist').textContent = '';
      this.warpBtn.hidden = true;
    }
    if (snap) {
      this.updateTargets();
      this.target.copy(this.wantTarget);
      this.dist = this.wantDist;
    }
    this.onSelect(id, b && id ? b.status : null);
  }

  setWarpEnabled(enabled: boolean, label?: string) {
    this.warpBtn.disabled = !enabled;
    this.warpBtn.textContent = enabled ? '워프 ▶' : (label ?? '워프 불가');
  }

  showMessage(text: string) {
    el('map-msg').textContent = text;
  }

  update(dt: number) {
    if (!this.isOpen) return;
    this.t += dt;
    for (const b of this.bodies.values()) {
      const p = orbitPosition(b.entry, this.t);
      b.mesh.position.set(p.x, 0, p.z);
      b.mesh.rotation.y += dt * 0.2;
    }
    this.updateTargets();
    const k = 1 - Math.exp(-4 * dt);
    this.target.lerp(this.wantTarget, k);
    this.dist += (this.wantDist - this.dist) * k;

    const cp = Math.cos(this.pitch);
    this.camera.position.set(
      this.target.x + Math.sin(this.yaw) * cp * this.dist,
      this.target.y + Math.sin(this.pitch) * this.dist,
      this.target.z + Math.cos(this.yaw) * cp * this.dist,
    );
    this.camera.lookAt(this.target);
    this.camera.updateMatrixWorld();

    const sel = this.selected ? this.bodies.get(this.selected) : undefined;
    this.marker.visible = !!sel;
    if (sel) {
      this.marker.position.copy(sel.mesh.position);
      this.marker.scale.setScalar(sel.entry.size * 1.9);
      this.marker.quaternion.copy(this.camera.quaternion);
    }
    this.placeLabels();
  }

  // ───────────────────────────────────────── build
  private build() {
    this.built = true;
    this.scene.background = new THREE.Color(0x01030a);
    this.scene.add(new THREE.AmbientLight(0x8fa7c9, 0.35));
    const sunLight = new THREE.PointLight(0xffe2b8, 3.2, 0, 0);
    this.scene.add(sunLight);

    // 항성: HDR 색으로 블룸이 걸리게
    const star = new THREE.Mesh(new THREE.SphereGeometry(30, 48, 24), new THREE.MeshBasicMaterial({ color: new THREE.Color(3.2, 2.3, 1.2) }));
    this.scene.add(star);
    const halo = new THREE.Mesh(
      new THREE.SphereGeometry(48, 32, 16),
      new THREE.MeshBasicMaterial({ color: 0xffa040, transparent: true, opacity: 0.18, blending: THREE.AdditiveBlending, depthWrite: false }),
    );
    this.scene.add(halo);

    // 배경 별
    const sp: number[] = [];
    let s = 7;
    const rnd = () => ((s = (s * 16807) % 2147483647) / 2147483647);
    for (let i = 0; i < 1600; i++) {
      const u = rnd() * 2 - 1;
      const a = rnd() * Math.PI * 2;
      const r = Math.sqrt(1 - u * u) * 3000;
      sp.push(Math.cos(a) * r, u * 3000, Math.sin(a) * r);
    }
    const sg = new THREE.BufferGeometry();
    sg.setAttribute('position', new THREE.Float32BufferAttribute(sp, 3));
    this.scene.add(new THREE.Points(sg, new THREE.PointsMaterial({ color: 0xcfe6ff, size: 1.6, sizeAttenuation: false })));

    for (const e of MAP_ENTRIES) {
      // 궤도선
      const pts: THREE.Vector3[] = [];
      for (let i = 0; i < 160; i++) {
        const a = (i / 160) * Math.PI * 2;
        pts.push(new THREE.Vector3(Math.cos(a) * e.orbit, 0, Math.sin(a) * e.orbit));
      }
      const orbit = new THREE.LineLoop(
        new THREE.BufferGeometry().setFromPoints(pts),
        new THREE.LineBasicMaterial({ color: 0x2f5878, transparent: true, opacity: 0.55 }),
      );
      this.scene.add(orbit);

      // 행성
      const mat = new THREE.MeshStandardMaterial({ color: e.color, roughness: 0.85, metalness: 0, transparent: !!e.hidden });
      const mesh = new THREE.Mesh(new THREE.SphereGeometry(e.size, 32, 16), mat);
      mesh.userData.id = e.id;
      if (e.ring) {
        const ring = new THREE.Mesh(
          new THREE.RingGeometry(e.size * 1.45, e.size * 2.3, 64),
          new THREE.MeshBasicMaterial({ color: 0xc9b89a, transparent: true, opacity: 0.55, side: THREE.DoubleSide }),
        );
        ring.rotation.x = -Math.PI / 2 + 0.35;
        mesh.add(ring);
      }
      this.scene.add(mesh);

      const label = document.createElement('div');
      label.className = 'map-label';
      label.addEventListener('pointerdown', (ev) => ev.stopPropagation());
      label.addEventListener('click', () => this.select(e.id));
      this.labels.appendChild(label);
      this.bodies.set(e.id, { entry: e, mesh, orbit, label, status: 'uncharted' });
    }

    // 선택 표시 고리(항상 카메라를 향함)
    this.marker = new THREE.Mesh(
      new THREE.RingGeometry(0.96, 1, 64),
      new THREE.MeshBasicMaterial({ color: new THREE.Color(1.1, 0.62, 0.22), transparent: true, opacity: 0.85, depthWrite: false }),
    );
    this.marker.visible = false;
    this.scene.add(this.marker);
  }

  private updateTargets() {
    const sel = this.selected ? this.bodies.get(this.selected) : undefined;
    if (sel) {
      const p = orbitPosition(sel.entry, this.t);
      this.wantTarget.set(p.x, 0, p.z);
    }
  }

  private placeLabels() {
    const w = window.innerWidth;
    const h = window.innerHeight;
    const v = new THREE.Vector3();
    const down = new THREE.Vector3(0, -1, 0).applyQuaternion(this.camera.quaternion);
    for (const b of this.bodies.values()) {
      v.copy(b.mesh.position).addScaledVector(down, b.entry.size * 1.15);
      v.project(this.camera);
      const visible = v.z < 1 && Math.abs(v.x) < 1.2 && Math.abs(v.y) < 1.2;
      b.label.hidden = !visible;
      if (visible) {
        b.label.style.left = `${((v.x + 1) / 2) * w}px`;
        b.label.style.top = `${((1 - v.y) / 2) * h + 4}px`;
      }
    }
  }

  // ───────────────────────────────────────── input
  private bindPointer() {
    const c = this.canvas;
    c.addEventListener('pointerdown', (e) => {
      if (!this.isOpen) return;
      this.pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (this.pointers.size === 1) this.downAt = { x: e.clientX, y: e.clientY, moved: 0 };
      if (this.pointers.size === 2) this.pinchDist = this.pinchSpan();
    });
    c.addEventListener('pointermove', (e) => {
      if (!this.isOpen) return;
      const p = this.pointers.get(e.pointerId);
      if (!p) return;
      const dx = e.clientX - p.x;
      const dy = e.clientY - p.y;
      p.x = e.clientX;
      p.y = e.clientY;
      if (this.pointers.size === 1) {
        this.downAt.moved += Math.abs(dx) + Math.abs(dy);
        this.yaw -= dx * 0.006;
        this.pitch = THREE.MathUtils.clamp(this.pitch + dy * 0.005, 0.12, 1.4);
      } else if (this.pointers.size === 2) {
        this.downAt.moved = 99;
        const span = this.pinchSpan();
        if (this.pinchDist > 0) this.zoomBy(this.pinchDist / span);
        this.pinchDist = span;
      }
    });
    const end = (e: PointerEvent) => {
      if (!this.isOpen || !this.pointers.has(e.pointerId)) return;
      const wasSingle = this.pointers.size === 1;
      this.pointers.delete(e.pointerId);
      if (e.type === 'pointerup' && wasSingle && this.downAt.moved < 6) this.pick(e.clientX, e.clientY);
    };
    c.addEventListener('pointerup', end);
    c.addEventListener('pointercancel', end);
    c.addEventListener('wheel', (e) => this.isOpen && this.zoomBy(e.deltaY > 0 ? 1.12 : 1 / 1.12), { passive: true });
  }

  /** 성계 전체 시점 거리. 세로로 긴 화면(모바일)에서도 양옆 궤도가 들어오게 늘린다. */
  private overviewDist() {
    return OVERVIEW_DIST * Math.max(1, 0.85 / this.camera.aspect);
  }

  private pinchSpan() {
    const [a, b] = [...this.pointers.values()];
    return Math.hypot(a.x - b.x, a.y - b.y) || 1;
  }

  private zoomBy(f: number) {
    const min = this.selected ? 50 : 300;
    this.wantDist = THREE.MathUtils.clamp(this.wantDist * f, min, this.overviewDist() * 1.6);
  }

  private pick(x: number, y: number) {
    const ndc = new THREE.Vector2((x / window.innerWidth) * 2 - 1, -(y / window.innerHeight) * 2 + 1);
    this.raycaster.setFromCamera(ndc, this.camera);
    const meshes = [...this.bodies.values()].filter((b) => b.status !== 'nosignal').map((b) => b.mesh);
    const hit = this.raycaster.intersectObjects(meshes, false)[0];
    this.select(hit ? (hit.object.userData.id as string) : null);
  }
}
