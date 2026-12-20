# 여러 행성 지원 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 행성을 데이터(`PlanetDef`)로 정의하고, 공용 빌더로 장면을 만들고, 벨라-3 ↔ 얼음 위성을 메모리 누수 없이 오갈 수 있게 한다.

**Architecture:** 지형은 수치로 만든 순수 함수(`makeTerrain`)가 되고, 전역 창구 `world`가 "현재 행성"의 지형·충돌체를 들고 있어 캐릭터·우주선·카메라가 그것만 본다. `PlanetScene`이 `PlanetDef`를 받아 하늘·지형·착륙장·시설·`extras`를 만들고 `dispose()`로 자기가 만든 GPU 자원을 정리한다. `Game.loadPlanet(id)`가 전환을 담당한다.

**Tech Stack:** Three.js 0.187, Vite 8, TypeScript 7, Vitest(새로 추가, 순수 로직 테스트용).

**Spec:** `docs/superpowers/specs/2026-12-20-multi-planet-design.md` (이야기 전체: `docs/story.md`)

## Global Constraints
- 모든 표면은 `src/assets/manifest.ts`의 머티리얼 id로 만든다. 행성별 지면·바위는 새 id(`groundIce`, `rockIce`)로 추가.
- 착륙장과 치수(`PAD_RADIUS = 16`, `PAD_TOP = 0.4`)는 모든 행성 공통.
- 행성은 한 번에 하나만 메모리에 둔다. manifest 공유 머티리얼(`getMaterial`)은 dispose하지 않는다.
- BGM은 `PlanetDef.bgm?: string` 칸만, 재생 없음.
- 임시 전환: URL `?planet=<id>`, 그리고 `import.meta.env.DEV`일 때만 `P` 키로 다음 행성.
- 이 폴더는 git 저장소가 아니다. 커밋 단계는 저장소를 만들기 전까지 건너뛴다.

## Review Focus
1. **비행 중 전환:** 우주선이 비행·착륙 중일 때 `P`를 눌러도 새 행성에서 착륙 상태 + 도보 모드로 깨끗이 시작해야 한다 → Task 4 수동 확인.
2. **알 수 없는 `?planet=` 값:** 오타가 나도 벨라-3로 시작하고 콘솔 경고만 남아야 한다 → Task 4 테스트 `resolvePlanetId`.
3. **반복 전환 누수:** 10회 왕복 후 `renderer.info.memory` 지오메트리·텍스처 수가 1회 왕복 후와 같아야 한다 → Task 4 브라우저 확인.
4. **벨라-3 동일성:** 이식 후 같은 카메라에서 장면이 달라지지 않아야 한다(지형은 숫자로, 화면은 스크린샷으로) → Task 1 골든 테스트, Task 3 스크린샷.
5. **시작 위치가 충돌체 안:** 시작 위치가 시설 충돌 원 안이면 캐릭터가 튕겨 나간다 → Task 2 테스트 `spawn은 충돌체 밖`.

---

### Task 1: 지형을 수치로 만드는 함수 + 테스트 환경

**Files:**
- Modify: `package.json` (devDependency `vitest`, script `"test": "vitest run"`)
- Modify: `src/world/terrain.ts`
- Test: `src/world/terrain.test.ts`

**Interfaces:**
- Produces:
  ```ts
  export interface TerrainParams { hillAmp: number; hillFreq: number; ridgeHeight: number; flatRadius: number; seed: number }
  export interface Terrain { height(x: number, z: number): number; ground(x: number, z: number): number }
  export function makeTerrain(p: TerrainParams): Terrain
  export const VELA3_TERRAIN: TerrainParams  // hillAmp 1, hillFreq 1, ridgeHeight 55, flatRadius 30, seed 0
  ```
  `PAD_RADIUS`, `PAD_TOP`, `Collider`는 그대로 유지. 기존 `terrainHeight`/`groundHeight` export는 Task 2에서 제거.

- [ ] **Step 1: 골든 값 채록** — 리팩터링 전 `terrainHeight`를 (0,0), (40,10), (-75,60), (120,-200), (300,300), (-350,20)에서 계산해 테스트 상수로 박는다.
- [ ] **Step 2: 실패하는 테스트 작성**
  ```ts
  test('VELA3 params reproduce original terrain', () => { const t = makeTerrain(VELA3_TERRAIN); for (const [x,z,h] of GOLDEN) expect(t.height(x,z)).toBeCloseTo(h, 6) })
  test('flat inside flatRadius', () => { expect(makeTerrain({...VELA3_TERRAIN, seed: 7}).height(10, 10)).toBe(0) })
  test('ground is PAD_TOP on pad', () => { expect(makeTerrain(VELA3_TERRAIN).ground(5, 5)).toBe(PAD_TOP) })
  test('seed changes shape', () => { const a = makeTerrain(VELA3_TERRAIN), b = makeTerrain({...VELA3_TERRAIN, seed: 3}); expect(a.height(120,-80)).not.toBeCloseTo(b.height(120,-80), 3) })
  ```
- [ ] **Step 3:** `npx vitest run src/world/terrain.test.ts` → FAIL(`makeTerrain` 없음)
- [ ] **Step 4: 구현** — 기존 식에서 언덕 항 전체에 `hillAmp`, 사인 인자에 `hillFreq` 배율, 능선 55를 `ridgeHeight`로, 평지 smoothstep의 30/70을 `flatRadius`/`flatRadius+40`으로, `seed`는 x·z에 더하는 오프셋(`seed * 137.1`, `seed * 91.7`). seed 0이면 원래 식과 같아야 한다.
- [ ] **Step 5:** 같은 명령 → PASS, `npx tsc --noEmit` 통과

### Task 2: `PlanetDef` 타입, 벨라-3 데이터, `world` 창구

**Files:**
- Create: `src/world/planets/types.ts`, `src/world/planets/vela3.ts`, `src/world/planets/index.ts`, `src/world/world.ts`
- Modify: `src/entities/Player.ts`, `src/entities/Ship.ts`, `src/core/FollowCamera.ts`, `src/game/Game.ts`, `src/world/terrain.ts`(옛 export 제거)
- Test: `src/world/world.test.ts`, `src/world/planets/planets.test.ts`

**Interfaces:**
- Consumes: Task 1 `makeTerrain`, `TerrainParams`, `Terrain`, `Collider`
- Produces:
  ```ts
  // types.ts
  export type FacilityKind = 'tower' | 'hangar' | 'containers' | 'tanks' | 'antenna' | 'floodlights'
  export interface FacilityDef { kind: FacilityKind; x: number; z: number; rot?: number }
  export interface SkyBodyDef { dir: [number, number, number]; radius: number; color: number; ring?: { inner: number; outer: number; color: number; tilt: [number, number, number] } }
  export interface ExtrasContext { group: THREE.Group; terrain: Terrain; def: PlanetDef }
  export interface ExtrasHandle { update?(t: number): void; dispose?(): void }
  export interface PlanetDef {
    id: string; name: string; subtitle: string; bgm?: string
    sky: { top: number; horizon: number; sunColor: number; sunDir: [number, number, number]; starOpacity: number }
    fog: { color: number; near: number; far: number }
    light: { sunColor: number; sunIntensity: number; hemiSky: number; hemiGround: number; hemiIntensity: number; envIntensity: number; envFloor: number }
    terrain: TerrainParams; groundMaterial: MaterialId; rockMaterial: MaterialId; rockCount: number
    skyBodies: SkyBodyDef[]; facilities: FacilityDef[]
    spawn: { player: [number, number, number]; ship: [number, number, number] }  // [x, z, yaw]
    extras?: (ctx: ExtrasContext) => ExtrasHandle
  }
  // index.ts
  export const PLANETS: PlanetDef[]   // [vela3] (Task 5에서 ice 추가)
  export function getPlanet(id: string): PlanetDef | undefined
  // world.ts
  export const world: { planet: PlanetDef; terrain: Terrain; colliders: Collider[]; set(def: PlanetDef, colliders: Collider[]): void }
  ```
  `vela3.ts`의 값은 지금 `Planet.ts`의 숫자를 그대로 옮긴다(하늘 0x02040c/0x8a4a3c/0xffc890, 해 방향 (-0.55,0.32,-0.75), 안개 0x6b4038 90~650, 햇빛 0xffd2a8 2.4, 반구광 0x5c6b94/0x4a2a20 0.45, 환경맵 1.05·바닥 0x3a2018, 바위 320, 고리 행성 1개, 시설 위치, 시작 위치 플레이어 (9,-7,-0.7π)·우주선 (0,0,0.15π)).

- [ ] **Step 1: 실패하는 테스트**
  ```ts
  test('world.set swaps terrain', () => { world.set({...vela3, terrain: {...vela3.terrain, seed: 5}}, []); expect(world.terrain.height(120,-80)).not.toBeCloseTo(makeTerrain(vela3.terrain).height(120,-80), 3) })
  test('getPlanet unknown → undefined', () => expect(getPlanet('nope')).toBeUndefined())
  test.each(PLANETS)('$id ids unique', ...)                         // id 중복 없음
  test.each(PLANETS)('$id spawn은 충돌체 밖', (p) => ...)            // 시작 위치가 시설 충돌 원(종류별 반경 + 0.4) 밖
  ```
  충돌 반경은 Task 3의 `facilityRadius(kind): number`를 쓰지 않고, 이 테스트용으로 `planets/types.ts`에 `FACILITY_RADIUS: Record<FacilityKind, number>`(tower 2.4, hangar 9, containers 3.5, tanks 2.0, antenna 0.8, floodlights 0 — 투광등은 착륙장 둘레라 별도)로 둔다.
- [ ] **Step 2:** `npx vitest run` → FAIL
- [ ] **Step 3: 구현** — 타입·데이터·`world` 작성. Player/Ship/FollowCamera/Game의 `groundHeight`/`terrainHeight` 호출을 `world.terrain.ground`/`world.terrain.height`로 교체.
- [ ] **Step 4:** `npx vitest run` → PASS, `npx tsc --noEmit` 통과, 브라우저에서 기존처럼 걷기·탑승·비행·착륙 동작

### Task 3: `PlanetScene` 공용 빌더로 `Planet.ts` 대체

**Files:**
- Create: `src/world/PlanetScene.ts`, `src/world/facilities.ts`
- Delete: `src/world/Planet.ts`
- Modify: `src/game/Game.ts`

**Interfaces:**
- Consumes: Task 2 `PlanetDef`, `world`, `FACILITY_RADIUS`
- Produces:
  ```ts
  // facilities.ts — 지금 Planet.buildFacilities의 각 블록을 함수로
  export interface Built { object: THREE.Object3D; colliders: Collider[]; blinkers: Blinker[]; dispose(): void }
  export function buildFacility(def: FacilityDef, terrain: Terrain): Built
  // PlanetScene.ts
  export class PlanetScene {
    constructor(def: PlanetDef, scene: THREE.Scene, gl: THREE.WebGLRenderer)  // 장면 추가 + 환경맵 굽기 + world.set
    readonly def: PlanetDef; readonly colliders: Collider[]
    update(t: number, camera: THREE.Camera, focus: THREE.Vector3): void
    dispose(): void   // 장면에서 제거, 자기 지오메트리·복제 머티리얼·텍스처·Reflector·환경맵 정리, scene.fog/environment 해제, extras.dispose()
  }
  ```
  `Blinker`는 `facilities.ts`에서 export. 착륙장·하늘·별·바위·지형은 `PlanetScene` 안에 두고 값은 `def`에서 읽는다. 정리 대상 추적: 빌더가 만든 지오메트리와 `cloneMaterial`/`new Material`로 만든 것만 배열에 모아 `dispose()`에서 해제(공유 manifest 머티리얼 제외).

- [ ] **Step 1: 기준 스크린샷** — 리팩터링 전, 브라우저에서 `game.cam` 고정값(yaw 0.63, pitch 0.25, distance 14, 플레이어 (-6,-9))으로 스크린샷 저장(스크래치 폴더).
- [ ] **Step 2: 구현** — `PlanetScene`/`facilities` 작성, Game이 `new PlanetScene(vela3, …)` 사용, `Planet.ts` 삭제.
- [ ] **Step 3:** `npx tsc --noEmit && npx vitest run` 통과
- [ ] **Step 4:** 같은 카메라로 스크린샷 → 기준과 눈으로 비교해 차이 없음(블룸 깜빡임·점멸등 위상 차이는 허용)

### Task 4: 행성 전환 + HUD 위치명 + 임시 전환 수단

**Files:**
- Modify: `src/game/Game.ts`, `src/ui/Hud.ts`, `index.html`(위치명 요소에 id), `src/input/Input.ts`(`P` 키 소비 함수)
- Test: `src/world/planets/planets.test.ts`(추가)

**Interfaces:**
- Consumes: Task 3 `PlanetScene`, Task 2 `getPlanet`, `PLANETS`
- Produces:
  ```ts
  export function resolvePlanetId(search: string): string   // planets/index.ts — ?planet= 값이 없거나 모르면 'vela3'(모를 때 console.warn)
  Game.loadPlanet(id: string): void
  Hud.setLocation(name: string, subtitle: string): void
  Input.consumeDebugNext(): boolean   // DEV에서만 P 키
  ```
- [ ] **Step 1: 실패하는 테스트** — `resolvePlanetId('')` → `'vela3'`, `resolvePlanetId('?planet=vela3')` → `'vela3'`, `resolvePlanetId('?planet=xx')` → `'vela3'`
- [ ] **Step 2:** `npx vitest run` → FAIL
- [ ] **Step 3: 구현** — `loadPlanet`: 기존 `PlanetScene.dispose()` → 새로 생성 → 우주선 `placeAt`(착륙) → 플레이어 `placeAt`·보이기·도보 모드 → 카메라 즉시 맞춤 → `hud.setLocation`. 시작은 `loadPlanet(resolvePlanetId(location.search))`.
- [ ] **Step 4:** `npx vitest run` → PASS
- [ ] **Step 5: 브라우저 확인** — (a) 비행 중 `P` → 새 행성에서 도보 시작, (b) `game.loadPlanet`를 10회 왕복한 뒤 `game.renderer.gl.info.memory`가 1회 왕복 후와 같음, (c) `?planet=xx`로 열면 벨라-3 + 콘솔 경고. 이 시점엔 행성이 1개라 왕복 확인은 Task 5 뒤에 다시 한다.

### Task 5: 얼음 위성

**Files:**
- Create: `src/world/planets/ice.ts`, `src/world/extras/aurora.ts`
- Modify: `src/world/planets/index.ts`(PLANETS에 추가), `src/assets/manifest.ts`(`groundIce`, `rockIce`)

**Interfaces:**
- Consumes: Task 2 `PlanetDef`, `ExtrasContext`, `ExtrasHandle`
- Produces: `export const ice: PlanetDef` (id `'ice'`, 이름 "글라시아 연구 위성", 부제 "착륙장 A · 지표 온도 -128°C"), `export function aurora(ctx: ExtrasContext): ExtrasHandle`

- [ ] **Step 1: 데이터 작성** — 짙은 남색 하늘, 차가운 흰 햇빛, 완만한 지형(hillAmp 0.6, ridgeHeight 35, 다른 seed), 밝은 얼음 지면(낮은 거칠기), 푸른 회색 바위, 큰 행성 1개(고리 없음), 연구 기지 배치(격납고·안테나·연료탱크 위주), 시작 위치.
- [ ] **Step 2: 오로라** — 하늘 높이(고도 250~400m 원호)에 세로 띠 메시 2~3장, 가산 혼합 셰이더로 초록·청록 커튼이 시간에 따라 출렁임. `fog: false`. pow 등 음수 밑이 생길 수 있는 연산은 clamp(블룸 NaN 방지). `dispose`에서 지오메트리·머티리얼 해제.
- [ ] **Step 3:** `npx vitest run && npx tsc --noEmit` 통과(Task 2의 spawn·id 테스트가 ice에도 돈다)
- [ ] **Step 4: 브라우저 확인** — `?planet=ice`로 열어 스크린샷, 걷기·탑승·이륙·비행·착륙·하선 동작, `P`로 오가기, Task 4 Step 5(b) 누수 확인을 두 행성으로 수행, 콘솔 에러 없음, `npm run build` 통과.
