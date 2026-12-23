import * as THREE from 'three';
import { CombatView } from '../combat/CombatView';
import { Encounter } from '../combat/Encounter';
import { chaseOrigin, holdForChaseIntro } from './chase';
import { EscortRun, landingOnConvoy, routeLength, routePoint } from './escort';
import { gust, GUST_PERIOD, GUST_SPEED, salvageTick } from './salvage';
import { Trail } from './follow';
import { StealthRun } from './stealth';
import { recolor } from '../assets/materials';
import { FollowCamera } from '../core/FollowCamera';
import { Renderer } from '../core/Renderer';
import { Convoy } from '../entities/Convoy';
import { Player } from '../entities/Player';
import { Ship } from '../entities/Ship';
import { Input } from '../input/Input';
import { clueLine, entryStatus, MAP_ENTRIES } from '../map/catalog';
import { AutoOpen, warpDecision, type WarpContext } from '../map/rules';
import { StarMap } from '../map/StarMap';
import { WarpTunnel } from '../map/WarpTunnel';
import { CHAPTER1_V1_STEP_IDS } from '../story/chapter1';
import { revealState, shownPoints } from '../story/points';
import { ENDINGS, endingOf, fleetShown, recap, redoChoice } from '../story/ending';
import { STORY } from '../story/story';
import { travelTo } from '../story/travel';
import { PAD_LAND_RADIUS, ScenarioRunner } from '../story/runner';
import { clearSave, loadSave, writeSave, type KV } from '../story/save';
import { LOOKS, StoryProps } from '../story/StoryProps';
import type { EncounterDef, GameEvent, PointDef, RunnerOutput, SaveState } from '../story/types';
import { CombatHud } from '../ui/CombatHud';
import { Dialogue } from '../ui/Dialogue';
import { Hud } from '../ui/Hud';
import { Screens } from '../ui/Screens';
import { PlanetScene } from '../world/PlanetScene';
import { getPlanet, PLANETS, resolvePlanetId } from '../world/planets';
import { islandAt } from '../world/islands';
import { CELL } from '../world/planets/beltLayout';
import { SEA_LEVEL } from '../world/planets/oceanLayout';
import { vela3 } from '../world/planets/vela3';
import { PAD_TOP, type Collider } from '../world/terrain';
import { world } from '../world/world';

type Mode = 'foot' | 'ship';
type Screen = 'title' | 'planet' | 'map' | 'warp';
const BOARD_RANGE = 7;
const WARP_SECONDS = 3;
const ARRIVAL_HEIGHT = 120;
/** 추격 천장에 닿았을 때 안내(3초에 한 번 이하) */
const CEILING_TEXT = '정거장 교통 관제 구역 — 고도 제한';
const CEILING_TOAST_GAP = 3;
/** 1장을 마친 뒤 목표 줄에 계속 띄우는 안내 */
const NO_STORY_TEXT = '다음 이야기는 준비 중';
const STORY_DONE_TEXT = '이야기를 모두 마쳤습니다';
/** 추격 중 착륙장 밖에 내리려 할 때 안내 */
const CHASE_LAND_TEXT = '추격 중에는 도킹 베이에만 내릴 수 있습니다';
const DETECT_LABEL = '발각';
const CAUGHT_TEXT = '들켰습니다!';
/** 다시 시작을 기다리는 동안의 입력 */
const STILL = { move: new THREE.Vector2(), boost: false, jump: false };
const SALVAGE_LABEL = '인양';
const SALVAGE_HINT = '원 안에서 낮게 버티세요';
/** 패배 연출(어두워짐) 시간 */
const DEFEAT_SECONDS = 1.8;
const CONVOY_LOST_TEXT = '운반차가 부서졌습니다';
const CONVOY_WAIT_TEXT = '운반차가 기다립니다';
const SHAKE_SECONDS = 0.25;
const SHAKE_AMP = 0.25;

/** localStorage가 막힌 환경(사생활 보호 모드 등)에서도 죽지 않는 저장소. */
const storage: KV = {
  getItem: (k) => {
    try {
      return localStorage.getItem(k);
    } catch {
      return null;
    }
  },
  setItem: (k, v) => {
    try {
      localStorage.setItem(k, v);
    } catch (err) {
      console.warn('[save] write failed', err);
    }
  },
  removeItem: (k) => {
    try {
      localStorage.removeItem(k);
    } catch {
      /* 무시 */
    }
  },
};

/** 받침이 있으면 '으로', 없거나 ㄹ이면 '로'. */
function toward(name: string) {
  const code = name.charCodeAt(name.length - 1) - 0xac00;
  const jong = code >= 0 && code < 11172 ? code % 28 : 0;
  return `${name}${jong === 0 || jong === 8 ? '로' : '으로'}`;
}

interface Combat {
  enc: Encounter;
  def: EncounterDef;
  origin: { x: number; y: number; z: number; yaw: number };
  /** > 0: 패배 연출 중(남은 초) */
  defeat: number;
}

interface Escort {
  run: EscortRun;
  /** > 0: 패배 연출 중(남은 초) */
  defeat: number;
}

interface PendingWarp {
  target: string;
  /** wait: 자동 이륙이 끝나길 기다림, tunnel: 터널 화면 */
  phase: 'wait' | 'tunnel';
  elapsed: number;
  frames: number;
  loaded: boolean;
}

/** 장면·엔티티·입력·HUD를 묶고 "도보 ↔ 비행" 상태를 관리한다. */
export class Game {
  readonly scene = new THREE.Scene();
  readonly camera = new THREE.PerspectiveCamera(60, window.innerWidth / window.innerHeight, 0.1, 4000);
  readonly renderer: Renderer;
  readonly input: Input;
  readonly hud = new Hud();
  planet!: PlanetScene;
  readonly player = new Player();
  readonly ship = new Ship();
  readonly cam = new FollowCamera(this.camera);

  mode: Mode = 'foot';
  screen: Screen = 'title';
  readonly map: StarMap;
  private tunnel: WarpTunnel | null = null;
  private autoOpen = new AutoOpen();
  private pendingWarp: PendingWarp | null = null;
  private builtIds = new Set(PLANETS.map((p) => p.id));
  private clock = new THREE.Clock();
  private shipCollider: Collider = { x: 0, z: 0, r: 4.2 };
  private focus = new THREE.Vector3();
  // ── 시나리오
  runner: ScenarioRunner | null = null;
  readonly dialogue = new Dialogue();
  readonly props = new StoryProps();
  private insidePoints = new Set<string>();
  /** 한 번 드러난 숨은 지점(세션 동안 유지). */
  private revealed = new Set<string>();
  /** 띄울 끝 화면(1장 끝·엔딩). 지도·워프 화면 중에 끝나면 행성 화면으로 돌아온 뒤 띄운다. */
  private pendingEnd: 'chapter' | 'ending' | null = null;
  // ── 비행 전투
  readonly combatView = new CombatView();
  readonly combatHud = new CombatHud();
  combat: Combat | null = null;
  // ── 호위
  readonly convoy = new Convoy();
  escort: Escort | null = null;
  private convoyCollider: Collider = { x: 0, z: 0, r: 3 };
  // ── 섬·잠입
  /** 섬이 있는 행성에서만. 발각·낙하·다시 시작. */
  stealth: StealthRun | null = null;
  /** 착륙장이 있는 섬 id. 마지막으로 밟은 섬이 이것이면 기지 밖이다. */
  private homeIsland = '';
  /** 탈출할 때 따라 달리는 레아 */
  readonly companion = new Player();
  private trail = new Trail();
  private ceilingToastAt = -Infinity;
  private salvageGauge = 0;
  /** 돌풍마다 한 번만 흔들기 위한 마지막 돌풍 주기 번호 */
  private gustShaken = -1;
  private shake = 0;
  private ndc = new THREE.Vector3();

  constructor(container: HTMLElement) {
    this.renderer = new Renderer(container, this.scene, this.camera);
    this.input = new Input(this.renderer.gl.domElement);
    this.map = new StarMap(this.renderer.gl.domElement);
    this.map.onClose = () => this.closeMap();
    this.map.onWarp = (id) => this.requestWarp(id);
    this.map.onSelect = () => this.refreshWarpButton();

    this.scene.add(this.ship.group, this.player.group, this.props.group, this.combatView.group, this.convoy.group, this.companion.group);
    recolor(this.companion.group, LOOKS.rhea);
    this.companion.setVisible(false);
    this.loadPlanet(resolvePlanetId(location.search));

    this.renderer.gl.setAnimationLoop(() => this.tick());
    void this.showTitle();
  }

  // ───────────────────────────────────────── 시나리오
  private async showTitle() {
    this.screen = 'title';
    const save = loadSave(storage, CHAPTER1_V1_STEP_IDS);
    const choice = await Screens.title(!!save);
    if (choice === 'continue' && save) this.startStory(save);
    else {
      clearSave(storage);
      this.startStory(null);
    }
  }

  /** 새로 시작(save 없음: 지금 행성에서) 또는 이어하기(저장된 행성 착륙장, 지금 단계 처음부터). */
  private startStory(save: SaveState | null) {
    this.runner = new ScenarioRunner(STORY, save ?? undefined);
    // 추격(escape) 전에 저장됐으면 착륙장이 아니라 도착 지점(교전에 origin이 있으면 그곳) 상공에서 추격을 처음부터
    const up = save ? this.runner.upcomingObjective() : null;
    const chase = !!save && up?.condition.kind === 'escape' && up.planet === save.planet && !!getPlanet(save.planet);
    if (chase) this.loadPlanet(save!.planet, 'airborne', this.runner.upcomingEncounter()?.origin);
    else if (save && save.planet !== this.planet.def.id && getPlanet(save.planet)) this.loadPlanet(save.planet);
    this.runner.setPlanet(this.planet.def.id);
    this.input.releaseAll();
    this.screen = 'planet';
    // 엔딩을 본 저장: 엔딩 화면을 다시 보여 다른 결말을 고를 수 있게 한다
    if (save && endingOf(save.flags)) this.pendingEnd = 'ending';
    this.apply(this.runner.start(this.planet.def.id));
  }

  /** 착륙 목표가 나타났을 때 이미 이 행성에 착륙해 있으면 그 착륙을 바로 인정한다(다시 이륙·착륙하지 않게). */
  private checkAlreadyLanded() {
    const step = this.runner?.step;
    if (!step || step.kind !== 'objective' || step.planet !== this.planet.def.id) return;
    const kind = step.condition.kind;
    if ((kind !== 'landOnPad' && kind !== 'landNear') || this.mode !== 'foot' || this.ship.state !== 'landed') return;
    const p = this.ship.group.position;
    this.emit({ type: 'landed', planet: this.planet.def.id, x: p.x, z: p.z });
  }

  private apply(outputs: RunnerOutput[]) {
    const runner = this.runner;
    if (!runner) return;
    for (const o of outputs) {
      switch (o.type) {
        case 'say':
          this.dialogue.play(
            o.lines,
            () => this.apply(runner.handle({ type: 'dialogueDone' })),
            (c) => c.flag && runner.choose(c.flag),
          );
          break;
        case 'radio':
          this.dialogue.radio(o.line);
          break;
        case 'clue':
          this.hud.toast(`단서 획득: ${o.clue.name}`, 3.5);
          break;
        case 'save':
          runner.setPlanet(this.planet.def.id);
          writeSave(storage, runner.state);
          break;
        case 'end':
          if (o.arc === 'ch1') this.pendingEnd = 'chapter';
          else if (endingOf(runner.state.flags)) this.pendingEnd = 'ending';
          else if (o.arc !== 'echo') this.hud.toast(`${this.planet.def.name} 사건 완료`, 4);
          break;
        case 'objective':
          queueMicrotask(() => this.checkAlreadyLanded()); // 목표 줄 자체는 매 프레임 runner에서 읽는다
          break;
      }
    }
  }

  private emit(e: GameEvent) {
    if (this.runner) this.apply(this.runner.handle(e));
  }

  private async chapterEnd() {
    const runner = this.runner!;
    this.pendingEnd = null;
    this.screen = 'title';
    this.input.releaseAll();
    const clues = STORY.clues.filter((c) => runner.state.clues.includes(c.id));
    const choice = await Screens.chapterEnd(clues);
    if (choice === 'restart') {
      clearSave(storage);
      location.reload();
      return;
    }
    this.screen = 'planet';
  }

  /** 엔딩 화면. 다시 고르면 에코 착륙장에서 마지막 선택 대사부터 시작한다. */
  private async showEnding() {
    const runner = this.runner!;
    this.pendingEnd = null;
    const { flags } = runner.state;
    const ending = endingOf(flags);
    if (!ending) return;
    this.screen = 'title';
    this.stageFleet(this.clock.elapsedTime); // 엔딩 화면 뒤로 비치는 하늘도 결말에 맞춘다
    this.input.releaseAll();
    const past = recap(flags).map((r) => ({ planet: MAP_ENTRIES.find((e) => e.id === r.planet)?.name ?? r.planet, text: r.text }));
    if ((await Screens.ending(ENDINGS[ending], past)) === 'redo') {
      const save = redoChoice(runner.state);
      writeSave(storage, save);
      this.loadPlanet(save.planet); // 함대 착륙지나 다른 행성에 있을 수 있다
      this.startStory(save);
      return;
    }
    this.screen = 'planet';
  }

  /** 에코 하늘의 함대를 이야기에 맞춰 보이거나 숨긴다. */
  private stageFleet(now: number) {
    if (this.planet.def.id !== 'echo' || !this.runner) return;
    this.planet.stage({ time: now, lampsOn: false, alarm: false, gateOpen: false, fleet: fleetShown(this.runner.state) });
  }

  /** 매 프레임: 소품·빛기둥·목표 줄·나침반 표시를 진행 상태에 맞춘다. */
  private updateStory(dt: number, now: number) {
    const runner = this.runner;
    if (!runner) return;
    const pid = this.planet.def.id;
    this.stageFleet(now);
    const active = runner.activePoints(pid);
    const onBase = this.mode === 'foot' && !!this.stealth && this.stealth.island !== this.homeIsland;
    const guide = runner.guide(pid, onBase);
    const foot = this.mode === 'foot' ? runner.activeEncounter(pid)?.footText : undefined;
    const sp = this.ship.group.position;
    const target = foot ? { id: null, planet: pid, x: sp.x, z: sp.z } : guide ? guide.target : runner.target();
    const convoy = this.escort?.run.pos;
    const here = target && target.planet === pid ? (convoy ? { ...target, x: convoy.x, z: convoy.z } : target) : null;
    const hereDist = here ? Math.hypot(here.x - this.focus.x, here.z - this.focus.z) : 0;
    // 숨은 지점은 걸어서 다가가야 드러난다(안개 때문에 하늘에선 못 찾음): 비행 중엔 거리를 무한으로 본다
    const revealDist = this.mode === 'foot' ? hereDist : Infinity;
    const hidden = here?.id ? revealState(STORY.points.find((p) => p.id === here.id), revealDist, this.revealed) === 'faint' : false;
    this.props.sync(shownPoints(STORY.points, pid, active, [runner.step?.id, ...runner.state.flags]), hidden ? null : here);
    this.props.update(dt, now, this.focus);
    this.player.setCarrying(runner.carrying && !runner.salvage); // 인양 컨테이너는 우주선에 매달린다

    if (runner.arc === null) {
      const next = runner.nextArc();
      // 다음 아크의 무대에 이미 있으면 바로 시작(보통은 도착할 때 시작된다)
      if (next?.planet === pid && !this.dialogue.active && !this.pendingEnd) this.apply(runner.arrive(pid));
      const name = next ? getPlanet(next.planet)?.name ?? MAP_ENTRIES.find((e) => e.id === next.planet)?.name : null;
      this.hud.setObjective(name ? `새 사건: ${name} — 지도(M)에서 ${toward(name)} 이동` : endingOf(runner.state.flags) ? STORY_DONE_TEXT : NO_STORY_TEXT);
      this.hud.setTarget(null);
      return;
    }
    const text = foot ?? guide?.text ?? runner.objectiveText();
    if (text && !foot && runner.activeEncounter(pid) && (this.mode === 'foot' || this.ship.state === 'landed')) {
      this.hud.setObjective(`${text} — 이륙하세요`);
      this.hud.setTarget(null);
      return;
    }
    const away = travelTo(runner.step, target, pid);
    if (text && away) {
      this.hud.setObjective(`${text} — 지도(M)에서 ${toward(getPlanet(away)?.name ?? away)} 이동`);
      this.hud.setTarget(null);
      return;
    }
    if (!text || !here) {
      this.hud.setObjective(text);
      this.hud.setTarget(null);
      return;
    }
    const dx = here.x - this.focus.x;
    const dz = here.z - this.focus.z;
    const grounded = !!convoy && (this.mode === 'foot' || this.ship.state === 'landed');
    this.hud.setObjective(grounded ? `${text} — 이륙하세요` : text, hidden ? undefined : hereDist);
    this.hud.setTarget(-THREE.MathUtils.radToDeg(Math.atan2(dx, dz)), hidden);
  }

  /** 도보 중 시나리오 지점: 들어갈 때 reached, F로 진행되는 지점이면 안내를 돌려준다. */
  private storyPointNear(): PointDef | null {
    const runner = this.runner;
    if (!runner) return null;
    const pid = this.planet.def.id;
    const pp = this.player.group.position;
    const inside = (p: PointDef) => Math.hypot(pp.x - p.x, pp.z - p.z) < p.radius;
    for (const p of runner.activePoints(pid)) {
      const now = inside(p);
      if (now && !this.insidePoints.has(p.id)) {
        this.insidePoints.add(p.id);
        this.emit({ type: 'reached', point: p.id });
      } else if (!now) this.insidePoints.delete(p.id);
    }
    return runner.interactable(pid).find(inside) ?? null;
  }

  /**
   * 행성 전환: 이전 행성 정리 → 새 행성 생성.
   * at: airborne일 때 행성 도착 지점 대신 쓸 자리 [x, z, yaw, 높이].
   * landed: 시작 위치에 착륙·도보, airborne(워프 도착): 착륙장 상공에 비행·탑승 상태.
   */
  loadPlanet(id: string, arrival: 'landed' | 'airborne' = 'landed', at?: [number, number, number, number]) {
    const def = getPlanet(id) ?? vela3;
    this.planet?.dispose();
    this.planet = new PlanetScene(def, this.scene, this.renderer.gl);

    const [sx, sz, syaw] = def.spawn.ship;
    this.ship.placeAt(sx, sz, syaw);
    const [px, pz, pyaw] = def.spawn.player;
    this.player.placeAt(px, pz, pyaw);
    this.player.setVisible(true);

    this.mode = 'foot';
    this.cam.targetDistance = 8;
    this.cam.height = 1.6;
    this.cam.yaw = pyaw;
    this.cam.update(this.player.group.position, 0, true);
    this.camera.fov = 60;
    this.camera.updateProjectionMatrix();
    this.hud.setMode('foot');
    this.hud.setPrompt(null);
    this.hud.setLocation(def.name, def.subtitle);
    document.body.classList.toggle('bright', !!def.bright);
    this.props.sync([], null);
    this.insidePoints.clear();
    this.endCombat();
    this.endEscort();
    this.convoy.hide();
    this.homeIsland = def.islands ? islandAt(def.islands, px, pz, false)?.id ?? '' : '';
    this.stealth = def.islands && def.stealth ? new StealthRun({ islands: def.islands, ...def.stealth }, this.homeIsland) : null;
    this.companion.setVisible(false);
    this.hud.setFade(false);
    this.runner?.setPlanet(def.id);

    if (arrival === 'airborne') {
      const from = at ?? def.arrival;
      if (from) {
        const [ax, az, ayaw, ah] = from;
        this.ship.placeAirborne(ax, az, ayaw, world.flightGround(ax, az) + ah);
      } else this.ship.placeAirborne(sx, sz, syaw, PAD_TOP + ARRIVAL_HEIGHT);
      this.player.setVisible(false);
      this.mode = 'ship';
      this.cam.targetDistance = 22;
      this.cam.height = 3;
      this.cam.yaw = at ? at[2] : syaw;
      this.cam.update(this.ship.group.position, 0, true);
      this.hud.setMode('ship');
    }
  }

  // ───────────────────────────────────────── 지도·워프
  private openMap() {
    this.screen = 'map';
    this.input.releaseAll();
    this.hud.setPrompt(null);
    this.renderer.setView(this.map.scene, this.map.camera); // 먼저: 카메라 비율을 맞춘 뒤 open이 시점 거리를 정한다
    this.map.open(this.planet.def.id, this.availableIds(), (id) => ({
      clue: clueLine(STORY.clues, id, this.runner?.clueFor(id)?.name),
      newEvent: this.runner?.hasNewEvent(id),
    }));
  }

  private closeMap() {
    if (this.screen !== 'map') return;
    this.map.close();
    this.screen = 'planet';
    this.renderer.setView(this.scene, this.camera);
  }

  private warpContext(): WarpContext {
    const sp = this.ship.group.position;
    const pp = this.player.group.position;
    return {
      mode: this.mode,
      shipState: this.ship.state,
      nearShip: this.mode === 'foot' && this.ship.state === 'landed' && Math.hypot(pp.x - sp.x, pp.z - sp.z) < BOARD_RANGE,
      busy: this.pendingWarp !== null,
      combat: !!this.runner?.activeEncounter(this.planet.def.id) || !!this.escort?.run.underway,
    };
  }

  /** 월드가 있고 이야기로 잠기지 않은 행성(지금 행성은 늘 포함). */
  private availableIds(): Set<string> {
    const ids = new Set(this.builtIds);
    for (const id of this.runner?.lockedPlanets() ?? []) if (id !== this.planet.def.id) ids.delete(id);
    return ids;
  }

  private statusOf(id: string) {
    const e = MAP_ENTRIES.find((m) => m.id === id);
    return e ? entryStatus(e, this.availableIds(), this.planet.def.id) : 'uncharted';
  }

  private refreshWarpButton() {
    const id = this.map.selectedId;
    if (!id) return;
    const status = this.statusOf(id);
    const d = warpDecision(this.warpContext(), status);
    const label = this.pendingWarp ? '워프 중' : status === 'current' ? '현재 위치' : status === 'uncharted' ? '항로 미개척' : undefined;
    this.map.setWarpEnabled(d.kind !== 'disabled', label);
  }

  private requestWarp(id: string) {
    const d = warpDecision(this.warpContext(), this.statusOf(id));
    switch (d.kind) {
      case 'disabled':
        return;
      case 'board-first':
      case 'blocked':
        this.map.showMessage(d.message);
        return;
      case 'auto-takeoff':
        this.closeMap();
        this.board();
        this.pendingWarp = { target: id, phase: 'wait', elapsed: 0, frames: 0, loaded: false };
        return;
      case 'after-takeoff':
        this.closeMap();
        this.pendingWarp = { target: id, phase: 'wait', elapsed: 0, frames: 0, loaded: false };
        return;
      case 'now':
        this.closeMap();
        this.startTunnel(id);
    }
  }

  private startTunnel(target: string) {
    this.tunnel ??= new WarpTunnel();
    this.screen = 'warp';
    this.input.releaseAll();
    document.body.classList.add('warping');
    this.hud.setPrompt(null);
    this.renderer.setView(this.tunnel.scene, this.tunnel.camera);
    this.pendingWarp = { target, phase: 'tunnel', elapsed: 0, frames: 0, loaded: false };
  }

  private tickTunnel(dt: number, now: number) {
    const w = this.pendingWarp!;
    w.elapsed += dt;
    w.frames++;
    this.tunnel!.update(now, w.elapsed / WARP_SECONDS);
    // 터널 첫 화면이 그려진 뒤에 행성을 바꿔, 그 순간의 멈칫거림이 터널 속에 묻히게 한다
    if (!w.loaded && w.frames >= 2) {
      this.loadPlanet(w.target, 'airborne');
      w.loaded = true;
    }
    if (w.loaded && w.elapsed >= WARP_SECONDS) {
      this.pendingWarp = null;
      this.screen = 'planet';
      document.body.classList.remove('warping');
      this.renderer.setView(this.scene, this.camera);
      this.hud.toast(`${this.planet.def.name} 상공에 도착했습니다`, 3);
      if (this.runner) this.apply(this.runner.arrive(this.planet.def.id));
    }
  }

  private board() {
    this.mode = 'ship';
    this.player.setVisible(false);
    this.ship.takeOff();
    this.cam.targetDistance = 22;
    this.cam.height = 3;
    this.hud.setMode('ship');
    this.hud.toast('이륙 — W/S 추력 · A/D 선회 · Space/C 고도');
  }

  private disembark() {
    this.mode = 'foot';
    const e = this.ship.exitPoint();
    const on = this.planet.def.islands && islandAt(this.planet.def.islands, e.x, e.z, false);
    if (on) this.stealth?.enter(on.id);
    this.player.placeAt(e.x, e.z, this.ship.yaw);
    this.player.setVisible(true);
    this.cam.targetDistance = 8;
    this.cam.height = 1.6;
    this.hud.setMode('foot');
  }

  private tick() {
    const dt = Math.min(this.clock.getDelta(), 0.05);
    const now = this.clock.elapsedTime;
    const input = this.input;
    input.update();
    const look = input.consumeLook();
    const interact = input.consumeInteract();
    const toggleMap = input.consumeMapToggle();
    const closeMap = input.consumeMapClose();

    // 제목·1장 끝·엔딩 화면: 입력 없이 배경만 그린다
    if (this.screen === 'title') {
      this.cam.update(this.focus, dt);
      this.planet.update(now, this.camera, this.focus);
      this.renderer.render();
      return;
    }
    this.dialogue.update(dt); // 무전은 지도·워프 중에도 흐른다

    // 지도·터널 화면: 게임은 멈춘 채(캐릭터 정지, 우주선 제자리) 그 화면만 그린다
    if (this.screen === 'warp') {
      this.tickTunnel(dt, now);
      this.renderer.render();
      return;
    }
    if (this.screen === 'map') {
      if (toggleMap || closeMap) this.closeMap();
      else this.map.update(dt);
      this.renderer.render();
      return;
    }
    if (this.pendingEnd && !this.pendingWarp) {
      void (this.pendingEnd === 'ending' ? this.showEnding() : this.chapterEnd());
      this.renderer.render();
      return;
    }
    if (toggleMap && !this.pendingWarp) {
      this.openMap();
      this.renderer.render();
      return;
    }
    this.cam.addLook(look.dx, look.dy, look.zoom, now);

    if (this.mode === 'foot') {
      this.ship.update(dt, null);
      const sp = this.ship.group.position;
      this.shipCollider.x = sp.x;
      this.shipCollider.z = sp.z;
      const frozen = !!this.stealth?.frozen;
      this.player.update(dt, frozen ? STILL : input, this.cam.yaw, [...this.planet.colliders, this.shipCollider, ...(this.convoy.group.visible ? [this.convoyCollider] : [])]);
      const pp = this.player.group.position;
      const bounded = world.clampToBounds(pp.x, pp.z, 1);
      const inside = world.clampToDecks(bounded.x, bounded.z, 0.6);
      pp.x = inside.x;
      pp.z = inside.z;

      const near = Math.hypot(pp.x - sp.x, pp.z - sp.z) < BOARD_RANGE && this.ship.state === 'landed';
      const point = frozen ? null : this.storyPointNear();
      if (frozen) this.hud.setPrompt(null);
      else if (point) {
        // 시나리오 지점이 우주선 탑승보다 먼저
        this.hud.setPrompt(`<kbd>F</kbd> ${point.prompt}`, point.prompt);
        if (interact) {
          if (point.doneText) this.hud.toast(point.doneText);
          this.emit({ type: 'interacted', point: point.id });
        }
      } else {
        this.hud.setPrompt(near ? '<kbd>F</kbd> 우주선 탑승' : null, '탑승');
        if (near && interact) this.board();
      }

      this.focus.copy(pp);
      this.hud.update(-THREE.MathUtils.radToDeg(this.cam.yaw), pp.y - PAD_TOP, this.player.speed);
    } else {
      const ship = this.ship;
      const waiting = this.pendingWarp?.phase === 'wait';
      const defeated = (this.combat?.defeat ?? 0) > 0 || (this.escort?.defeat ?? 0) > 0;
      const escorting = !!this.escort?.run.underway;
      const r = this.runner;
      const holdIntro = !!r && holdForChaseIntro(r.upcomingObjective(), this.planet.def.id, !!this.combat, r.step?.kind);
      ship.update(dt, waiting || defeated || holdIntro ? null : input);
      this.cam.autoAlign(ship.yaw, dt, now);

      if (waiting) {
        this.hud.setPrompt(null);
        if (ship.state === 'flying') this.startTunnel(this.pendingWarp!.target);
      } else if (ship.state === 'flying' && (escorting || (this.combat && this.combat.def.behavior !== 'chase'))) {
        this.hud.setPrompt(ship.altitude < 14 && !defeated ? '교전 중에는 착륙할 수 없습니다' : null);
      } else if (ship.state === 'flying' && !defeated && !holdIntro) {
        this.hud.setPrompt(ship.altitude < 14 ? '<kbd>F</kbd> 착륙' : null, '착륙');
        if (interact) {
          // 추격 중에는 도킹 베이 착륙장에만 내린다(다른 곳에 내리면 추격이 멈춘 채 걸어 다니게 된다)
          const p = ship.group.position;
          const v = ship.velocity;
          const onConvoy = this.convoy.group.visible && ship.altitude <= 14 && landingOnConvoy(this.convoyCollider, p.x, p.z, v.x, v.z);
          const why =
            this.combat && Math.hypot(p.x, p.z) > PAD_LAND_RADIUS
              ? this.combat.def.landText ?? CHASE_LAND_TEXT
              : onConvoy
                ? '운반차와 너무 가깝습니다'
                : ship.tryLand();
          if (why) this.hud.toast(why);
        }
      } else {
        this.hud.setPrompt(null);
      }
      if (ship.state === 'landed') {
        const p = ship.group.position;
        this.disembark();
        this.emit({ type: 'landed', planet: this.planet.def.id, x: p.x, z: p.z });
      }

      this.updateCombat(dt, now);
      const fighting = !!this.runner?.activeEncounter(this.planet.def.id) || escorting;
      if (!this.pendingWarp && this.autoOpen.update(ship.group.position.y - PAD_TOP, ship.state === 'flying' && !fighting)) this.openMap();

      this.focus.copy(ship.group.position);
      this.hud.update(-THREE.MathUtils.radToDeg(this.cam.yaw), ship.altitude, ship.speed);
    }

    this.updateEscort(dt, now);
    this.updateSalvage(dt, now);
    this.updateStealth(dt);

    // 비행 중엔 속도에 따라 시야각을 넓혀 속도감
    const fov = this.mode === 'ship' ? 60 + Math.min(18, this.ship.speed * 0.12) : 60;
    if (Math.abs(this.camera.fov - fov) > 0.05) {
      this.camera.fov += (fov - this.camera.fov) * (1 - Math.exp(-3 * dt));
      this.camera.updateProjectionMatrix();
    }

    this.cam.update(this.focus, dt);
    if (this.shake > 0) {
      this.shake = Math.max(0, this.shake - dt);
      const a = SHAKE_AMP * (this.shake / SHAKE_SECONDS);
      this.camera.position.x += (Math.random() - 0.5) * 2 * a;
      this.camera.position.y += (Math.random() - 0.5) * 2 * a;
    }
    this.combatView.update(dt);
    this.updateCombatHud();
    this.updateStory(dt, now);
    this.planet.update(now, this.camera, this.focus);
    this.renderer.render();
  }

  // ───────────────────────────────────────── 섬·잠입
  /** 매 프레임(섬이 있는 행성에서만): 발각·낙하·다시 시작, 무대 상태(탐조등·경보·다리), 동행. */
  private updateStealth(dt: number) {
    const s = this.stealth;
    if (!s) return;
    const pid = this.planet.def.id;
    const inf = this.runner?.infiltration(pid) ?? null;
    const freed = inf?.phase === 'after';
    world.gateOpen = freed;
    if (this.mode !== 'foot') s.idle(dt);
    else {
      const p = this.player.group.position;
      const e = s.update(dt, { x: p.x, y: p.y, z: p.z, grounded: this.player.grounded }, !!this.runner?.watched(pid));
      if (e === 'caught') this.hud.toast(CAUGHT_TEXT, 1.4);
      if (e === 'respawn') {
        this.player.placeAt(s.spot.x, s.spot.z, s.spot.yaw);
        this.cam.yaw = s.spot.yaw;
        this.focus.copy(p);
        this.cam.update(this.focus, 0, true);
      }
      if (e) this.hud.setFade(e !== 'respawn');
      if (s.gauge > 0) this.hud.setGauge(DETECT_LABEL, s.gauge);
    }
    const next = this.runner?.upcomingEncounter() ?? null;
    const escaping = freed && next?.planet === pid;
    this.planet.stage({ time: s.time, lampsOn: !freed, alarm: escaping, gateOpen: freed });
    this.updateCompanion(dt, escaping && this.mode === 'foot');
  }

  /** 레아를 풀어 준 뒤 우주선에 탈 때까지 플레이어의 발자취를 따라 달린다. */
  private updateCompanion(dt: number, on: boolean) {
    const c = this.companion;
    if (on && !c.group.visible) {
      const at = { x: CELL.x, y: world.terrain.ground(CELL.x, CELL.z), z: CELL.z };
      c.placeAt(at.x, at.z, 0);
      this.trail.reset(at);
    }
    c.setVisible(on);
    if (!on) return;
    const p = this.player.group.position;
    const t = this.trail.update(dt, p);
    c.trackTo(t.x, t.y, t.z, dt, t.y - world.terrain.ground(t.x, t.z) < 0.2);
    if (c.speed < 0.5) c.faceTowards(p.x, p.z, dt);
  }

  // ───────────────────────────────────────── 인양
  /** 매 프레임: 인양 단계면 게이지·돌풍·윈치 연출, 아니면 모두 끈다(다른 행성·도보·끝난 뒤 돌풍 없음). */
  private updateSalvage(dt: number, now: number) {
    const ship = this.ship;
    const sv = this.runner?.salvage;
    const here = sv && sv.point.planet === this.planet.def.id ? sv : null;
    let active = false;
    let ok = false;
    if (!here) this.salvageGauge = 0;
    else if (!here.carrying && this.mode === 'ship' && ship.state === 'flying') {
      const p = ship.group.position;
      const r = salvageTick(this.salvageGauge, dt, {
        dist: Math.hypot(p.x - here.point.x, p.z - here.point.z),
        altitude: ship.altitude,
        speed: Math.hypot(ship.velocity.x, ship.velocity.z),
        radius: here.point.radius,
      });
      this.salvageGauge = r.gauge;
      active = r.active;
      ok = r.ok;
      if (r.done) {
        this.salvageGauge = 0;
        this.emit({ type: 'salvaged', point: here.point.id });
      }
    }
    // 돌풍: 인양 범위 안에서만. 세게 불 때 한 번 살짝 흔들어 알린다.
    if (active) {
      const g = gust(now);
      const k = 1 - Math.exp(-2 * dt);
      ship.drift.x += (g.x - ship.drift.x) * k;
      ship.drift.z += (g.z - ship.drift.z) * k;
      const period = Math.floor(now / GUST_PERIOD);
      if (Math.hypot(g.x, g.z) > GUST_SPEED * 0.8 && period !== this.gustShaken) {
        this.gustShaken = period;
        this.shake = Math.max(this.shake, SHAKE_SECONDS * 0.6);
      }
    } else ship.drift.set(0, 0, 0);

    // 'salvaged'를 보낸 이 프레임부터 매단 상태로 그린다(위에서 읽은 here는 그 전 값).
    const carrying = !!here && !!this.runner?.salvage?.carrying;
    ship.setCargo(carrying ? 'carry' : active ? 'winch' : 'none', this.salvageGauge, SEA_LEVEL);
    this.props.setWreckOk(ok);
    this.hud.setGauge(active ? SALVAGE_LABEL : null, this.salvageGauge, SALVAGE_HINT, ok);
  }

  // ───────────────────────────────────────── 비행 전투
  /** 비행 중 매 프레임: 교전 시작 조건 확인, 진행, 끝 처리. */
  private updateCombat(dt: number, now: number) {
    const runner = this.runner;
    const ship = this.ship;
    const def = runner?.activeEncounter(this.planet.def.id) ?? null;
    if (!def) {
      this.endCombat();
      return;
    }
    if (!this.combat) {
      if (ship.state !== 'flying' || ship.group.position.y - PAD_TOP < def.startAltitude) return;
      const ground = (x: number, z: number) => world.flightGround(x, z);
      const p0 = ship.group.position;
      const o = chaseOrigin(def, this.planet.def.arrival, { x: p0.x, y: p0.y, z: p0.z, yaw: ship.yaw }, ground);
      if (Math.hypot(o.x - p0.x, o.z - p0.z) > 1 || Math.abs(o.y - p0.y) > 1) ship.placeAirborne(o.x, o.z, o.yaw, o.y);
      const p = ship.group.position;
      this.combat = {
        enc: new Encounter(def.drones, { pos: p.clone(), yaw: o.yaw }, ground, Math.random, {
          behavior: def.behavior,
          ceiling: def.ceiling,
          push: (x, z, y) => world.pushOut(x, z, y, 4),
        }),
        def,
        origin: { x: p.x, y: p.y, z: p.z, yaw: ship.yaw },
        defeat: 0,
      };
      this.dialogue.radio(def.startLine);
      this.combatHud.show(true);
    }
    const c = this.combat;
    ship.ceiling = c.def.ceiling ?? null;
    if (ship.atCeiling && now - this.ceilingToastAt > CEILING_TOAST_GAP) {
      this.ceilingToastAt = now;
      this.hud.toast(c.def.ceilingText ?? CEILING_TEXT);
    }
    if (c.defeat > 0) {
      c.defeat -= dt;
      if (c.defeat <= 0) this.retryCombat(c);
      this.combatView.sync(c.enc, now, c.def.craft);
      return;
    }
    const firing = this.input.fire && this.mode === 'ship' && ship.state === 'flying';
    // 도킹 베이 지붕 아래에 들어오면 사냥꾼은 쏘지 않고 물러선다
    const sp = ship.group.position;
    const holdOff = c.def.behavior === 'chase' && world.underRoof(sp.x, sp.z, sp.y);
    const events = c.enc.update(dt, { pos: sp, vel: ship.velocity, yaw: ship.yaw }, firing, holdOff);
    this.combatView.sync(c.enc, now, c.def.craft);
    for (const e of events) {
      switch (e.type) {
        case 'kill':
          this.combatView.burst(e.at, true);
          this.emit({ type: 'destroyed', encounter: c.def.id });
          break;
        case 'hit':
          this.combatView.burst(e.at);
          break;
        case 'playerHit':
          this.combatHud.flash();
          this.shake = SHAKE_SECONDS;
          break;
        case 'defeat':
          this.combatView.burst(ship.group.position, true);
          ship.group.visible = false;
          this.combatHud.showDefeat(true);
          this.input.releaseAll();
          c.defeat = DEFEAT_SECONDS;
          break;
      }
    }
    // 마지막 격추로 목표가 넘어갔으면 정리
    if (this.combat && !runner!.activeEncounter(this.planet.def.id)) this.endCombat();
  }

  /** 패배 뒤: 교전 시작점에서 실드·선체 가득, 드론 새로. */
  private retryCombat(c: Combat) {
    c.defeat = 0;
    c.enc.reset();
    this.runner?.restartStep();
    this.combatView.clear();
    const o = c.origin;
    this.ship.placeAirborne(o.x, o.z, o.yaw, o.y);
    this.ship.group.visible = true;
    this.cam.yaw = o.yaw;
    this.cam.update(this.ship.group.position, 0, true);
    this.combatHud.showDefeat(false);
  }

  private endCombat() {
    this.ship.ceiling = null;
    if (!this.combat) return;
    this.combat = null;
    this.combatView.clear();
    this.combatHud.show(false);
    this.ship.group.visible = true;
  }

  // ───────────────────────────────────────── 구간 호위
  /** 매 프레임(도보 중에도): 호위 진행과 운반차 그리기. 지도·워프 화면에서는 멈춘다. */
  private updateEscort(dt: number, now: number) {
    const pid = this.planet.def.id;
    const def = this.runner?.activeEscort(pid) ?? null;
    if (!def || this.escort?.run.def !== def) this.endEscort();
    if (def) {
      this.escort ??= {
        run: new EscortRun(def, (x, z) => world.terrain.ground(x, z), Math.random, (x, z, y) => world.pushOut(x, z, y, 4), (x, z, y) => world.pillarAt(x, z, y)),
        defeat: 0,
      };
      this.stepEscort(this.escort, dt, now);
    }
    const run = this.escort?.run;
    this.hud.setConvoy(
      run
        ? {
            hp: run.hp,
            raid: Math.min(run.raid + 1, run.def.raids.length),
            total: run.def.raids.length,
            note: run.state === 'waiting' || run.state === 'paused' ? CONVOY_WAIT_TEXT : undefined,
          }
        : null,
    );
    this.placeConvoy(dt, now);
  }

  private stepEscort(e: Escort, dt: number, now: number) {
    const { run } = e;
    const ship = this.ship;
    if (e.defeat > 0) {
      e.defeat -= dt;
      if (e.defeat <= 0) this.retryEscort(e);
      return;
    }
    // 워프를 기다리는 자동 이륙은 호위 출발로 치지 않는다
    const airborne = this.mode === 'ship' && ship.state === 'flying' && !this.pendingWarp;
    const events = run.update(dt, { pos: ship.group.position, vel: ship.velocity, yaw: ship.yaw }, airborne, this.input.fire && airborne);
    if (run.enc) this.combatView.sync(run.enc, now, 'raider');
    for (const ev of events) {
      switch (ev.type) {
        case 'raidStart':
          this.combatHud.show(true);
          this.dialogue.radio(run.def.raids[ev.raid].startLine, true);
          break;
        case 'raidClear': {
          this.combatView.hideCraft();
          this.combatHud.show(false);
          const line = run.def.raids[ev.raid].clearLine;
          if (line) this.dialogue.radio(line, true);
          break;
        }
        case 'low':
          this.dialogue.radio(run.def.lowLine, true);
          break;
        case 'kill':
          this.combatView.burst(ev.at, true);
          break;
        case 'hit':
          this.combatView.burst(ev.at);
          break;
        case 'wardHit':
          this.combatView.burst(ev.at);
          this.hud.flashConvoy();
          break;
        case 'playerHit':
          this.combatHud.flash();
          this.shake = SHAKE_SECONDS;
          break;
        case 'lost':
          if (ev.cause === 'convoy') this.combatView.burst(run.pos.clone().setY(run.pos.y + 2), true);
          else {
            this.combatView.burst(ship.group.position, true);
            ship.group.visible = false;
          }
          this.combatHud.showDefeat(true, ev.cause === 'convoy' ? CONVOY_LOST_TEXT : undefined);
          this.input.releaseAll();
          e.defeat = DEFEAT_SECONDS;
          break;
        case 'arrived':
          this.emit({ type: 'escorted', escort: run.def.id });
          break;
      }
    }
    if (this.runner?.activeEscort(this.planet.def.id) !== run.def) this.endEscort();
  }

  /** 진 뒤: 그 습격부터. 운반차 뒤쪽 상공에서 운반차를 바라보고 시작한다. */
  private retryEscort(e: Escort) {
    e.defeat = 0;
    const o = e.run.retry();
    this.combatView.clear();
    this.ship.placeAirborne(o.x, o.z, o.yaw, o.y);
    this.ship.group.visible = true;
    this.cam.yaw = o.yaw;
    this.cam.update(this.ship.group.position, 0, true);
    this.combatHud.showDefeat(false);
  }

  private endEscort() {
    if (!this.escort) return;
    this.escort = null;
    this.combatView.hideCraft();
    this.combatHud.show(false);
    this.hud.setConvoy(null);
    this.ship.group.visible = true;
  }

  /** 운반차 자리: 호위 전엔 길 시작, 호위 중엔 진행 자리, 끝난 뒤엔 길 끝. */
  private placeConvoy(dt: number, now: number) {
    const at = this.runner?.escortPhase(this.planet.def.id);
    if (!at) {
      if (this.convoy.group.visible) this.convoy.hide();
      return;
    }
    const run = this.escort?.run;
    const { route } = at.def;
    const p = run ? { x: run.pos.x, z: run.pos.z, yaw: run.yaw } : routePoint(route, at.phase === 'after' ? routeLength(route) : 0);
    this.convoy.place(p.x, p.z, p.yaw, dt);
    this.convoy.update(run?.state === 'driving', now);
    this.convoyCollider.x = p.x;
    this.convoyCollider.z = p.z;
  }

  /** 실드·선체 막대, 조준 괄호, 화면 밖 적 화살표. */
  private updateCombatHud() {
    const enc = this.combat?.enc ?? this.escort?.run.enc;
    if (!enc) return;
    const defeated = (this.combat?.defeat ?? this.escort?.defeat ?? 0) > 0;
    this.combatHud.setHealth(enc.health.shield, enc.health.hull);
    const w = innerWidth;
    const h = innerHeight;
    const lock = enc.drones.find((d) => d.alive && d.id === enc.lockId);
    let lockScreen: { x: number; y: number } | null = null;
    const arrows: number[] = [];
    for (const d of enc.drones) {
      if (!d.alive) continue;
      const v = this.ndc.copy(d.pos).project(this.camera);
      const behind = v.z > 1;
      const onScreen = !behind && Math.abs(v.x) <= 1 && Math.abs(v.y) <= 1;
      if (d === lock && onScreen) lockScreen = { x: (v.x + 1) * 0.5 * w, y: (1 - v.y) * 0.5 * h };
      if (!onScreen && !defeated) {
        const sx = behind ? -v.x : v.x;
        const sy = behind ? -v.y : v.y;
        arrows.push(Math.atan2(sx, sy));
      }
    }
    this.combatHud.setLock(defeated ? null : lockScreen, lock ? lock.pos.distanceTo(this.ship.group.position) : undefined);
    this.combatHud.setArrows(arrows);
  }
}
