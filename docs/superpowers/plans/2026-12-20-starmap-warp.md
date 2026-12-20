# 우주 지도와 워프 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** M 키·모바일 버튼으로 여는 3D 성계 지도에서 목적지를 고르고, 워프 터널을 지나 그 행성 상공에 비행 상태로 도착한다.

**Architecture:** 지도와 워프 터널은 각자 장면+카메라를 가진 객체로, 처음 쓸 때 한 번 만들고 재사용한다. `Renderer.setView()`가 같은 컴포저(블룸 포함)에 그릴 장면을 바꿔 끼운다. 워프 규칙·자동 열림·지도 데이터는 three를 모르는 순수 모듈로 두고 단위 테스트한다. `Game`이 화면 상태(`planet`/`map`/`warp`)와 워프 진행을 관리한다.

**Tech Stack:** Three.js 0.187, Vite, TypeScript, Vitest(`npm test`)

**Spec:** docs/superpowers/specs/2026-12-20-starmap-warp-design.md

## Global Constraints
- 프로젝트 폴더는 git 저장소가 아니다. 커밋 단계는 없다. 진행은 ledger에 남긴다.
- 렌더러·WebGL 컨텍스트는 하나. 블룸 파이프라인(`src/core/Renderer.ts`) 그대로.
- 이름표·정보 띠·버튼은 HTML/CSS. 지금 HUD의 색(`#9fe6ff` 계열, 강조 `#ffb054`)과 글꼴을 따른다.
- 셰이더: `pow` 밑은 clamp, `smoothstep`은 edge0 < edge1 (`src/shaders.test.ts`가 리터럴 인자를 검사).
- 자동 열림 400m, 다시 열림 조건 300m 밑. 고도는 착륙장 기준 높이(우주선 y − `PAD_TOP`). 비행 상한 600m 그대로.
- 워프 터널 약 3초(`WARP_SECONDS = 3`). 도착: 목적지 우주선 시작 위치 상공, 착륙장 기준 120m(`ARRIVAL_HEIGHT = 120`), 비행 상태, 탑승 중.
- 지도 문구(그대로): "현재 위치", "항로 미개척", "신호 없음", "우주선에 탑승하세요", "목적지를 고르세요", 단서 "미획득".
- 지도 이름: 1 벨라-3 전초기지, 2 글라시아 연구 위성, 3 이그니스 채굴장, 4 베르단트, 5 할로 정거장, 6 탈라사, 7 두인 유적지, 8 파편대 K-9, 9 에코.
- 개발용 `P` 키 제거, `?planet=<id>`는 유지.

## Review Focus
1. 워프 진행 중(자동 이륙·터널) 워프 버튼·M·Esc를 다시 누름 → 무시되고 행성 로드는 한 번만. (Task 1 `busy` 테스트 + Task 4 브라우저 확인)
2. 지도를 연 채 몇 초 뒤 닫음 → 우주선이 같은 자리·고도에서 이어 날고, 속도·고도가 튀지 않는다. (Task 4 브라우저 확인)
3. 지도에서 드래그·휠 → 지도를 닫은 뒤 게임 카메라 시점이 변해 있지 않다. (Task 4 브라우저 확인)
4. 지도를 연 채 창 크기 변경(모바일 회전) → 지도 화면도, 돌아온 게임 화면도 찌그러지지 않는다. (Task 2 브라우저 확인)
5. 착륙 동작 중 워프 → 막히고 이유가 보이며, 착륙·하선이 정상 진행된다. (Task 1 규칙 테스트 + Task 4 브라우저 확인)

---

### Task 1: 지도 데이터·워프 규칙·자동 열림 (순수 로직)

**Files:**
- Create: `src/map/catalog.ts`, `src/map/rules.ts`
- Test: `src/map/catalog.test.ts`, `src/map/rules.test.ts`

**Interfaces:**
- Consumes: `PLANETS` (`src/world/planets/index.ts`)
- Produces:
  - `interface MapEntry { id: string; name: string; event: string; orbit: number; phase: number; size: number; color: number; ring?: boolean; hidden?: boolean }`
  - `MAP_ENTRIES: MapEntry[]` — 9개, 순서는 story.md 번호. id: `vela3`, `ice`, `volcano`, `jungle`, `station`, `ocean`, `desert`, `belt`, `echo`(hidden). `event`는 story.md의 사건 칸 문장.
  - `type EntryStatus = 'current' | 'open' | 'uncharted' | 'nosignal'`
  - `entryStatus(e: MapEntry, builtIds: ReadonlySet<string>, currentId: string): EntryStatus` — hidden → nosignal, 우선순위 nosignal > current > open(built) > uncharted
  - `orbitPosition(e: MapEntry, t: number): { x: number; z: number }` — 각도 `phase + t * 0.6 / orbit` (바깥 궤도일수록 느림)
  - `distanceAU(a: MapEntry, b: MapEntry, t: number): number` — 두 orbitPosition 거리 × 0.02, 소수 1자리 반올림
  - `interface WarpContext { mode: 'foot' | 'ship'; shipState: 'landed' | 'takeoff' | 'flying' | 'landing'; nearShip: boolean; busy: boolean }`
  - `type WarpDecision = { kind: 'disabled' } | { kind: 'board-first'; message: string } | { kind: 'blocked'; message: string } | { kind: 'auto-takeoff' } | { kind: 'after-takeoff' } | { kind: 'now' }`
  - `warpDecision(ctx: WarpContext, status: EntryStatus): WarpDecision`
  - `class AutoOpen { static OPEN = 400; static REARM = 300; update(heightAbovePad: number, flying: boolean): boolean }` — 처음엔 armed. armed && flying && h > 400 → true 반환 후 disarm. h < 300 → rearm.

- [ ] **Step 1: 실패하는 테스트 작성**

`catalog.test.ts`:
```ts
test('9 entries, one hidden echo, unique ids', () => {
  expect(MAP_ENTRIES).toHaveLength(9);
  expect(MAP_ENTRIES.filter((e) => e.hidden).map((e) => e.id)).toEqual(['echo']);
  expect(new Set(MAP_ENTRIES.map((e) => e.id)).size).toBe(9);
});
test('every built planet is on the map and open', () => {
  const built = new Set(PLANETS.map((p) => p.id));
  for (const id of built) {
    const e = MAP_ENTRIES.find((m) => m.id === id)!;
    expect(e).toBeDefined();
    expect(entryStatus(e, built, 'zzz')).toBe('open');
  }
});
test('status priorities', () => {
  const built = new Set(['vela3', 'ice']);
  const get = (id: string) => MAP_ENTRIES.find((e) => e.id === id)!;
  expect(entryStatus(get('vela3'), built, 'vela3')).toBe('current');
  expect(entryStatus(get('volcano'), built, 'vela3')).toBe('uncharted');
  expect(entryStatus(get('echo'), new Set(['echo']), 'echo')).toBe('nosignal');
});
test('names match the spec', () => {
  expect(MAP_ENTRIES.map((e) => e.name)).toEqual(['벨라-3 전초기지', '글라시아 연구 위성', '이그니스 채굴장', '베르단트', '할로 정거장', '탈라사', '두인 유적지', '파편대 K-9', '에코']);
});
test('distanceAU is symmetric and positive', () => {
  const [a, b] = MAP_ENTRIES;
  expect(distanceAU(a, b, 5)).toBe(distanceAU(b, a, 5));
  expect(distanceAU(a, b, 5)).toBeGreaterThan(0);
});
```

`rules.test.ts`:
```ts
const ctx = (o: Partial<WarpContext>): WarpContext => ({ mode: 'foot', shipState: 'landed', nearShip: false, busy: false, ...o });
test.each(['current', 'uncharted', 'nosignal'] as const)('%s is disabled', (s) => {
  expect(warpDecision(ctx({ mode: 'ship', shipState: 'flying' }), s)).toEqual({ kind: 'disabled' });
});
test('busy disables everything', () => {
  expect(warpDecision(ctx({ mode: 'ship', shipState: 'flying', busy: true }), 'open')).toEqual({ kind: 'disabled' });
});
test('foot far from ship → board first', () => {
  expect(warpDecision(ctx({}), 'open')).toEqual({ kind: 'board-first', message: '우주선에 탑승하세요' });
});
test('foot near landed ship → auto takeoff', () => {
  expect(warpDecision(ctx({ nearShip: true }), 'open')).toEqual({ kind: 'auto-takeoff' });
});
test('ship states', () => {
  expect(warpDecision(ctx({ mode: 'ship', shipState: 'flying' }), 'open')).toEqual({ kind: 'now' });
  expect(warpDecision(ctx({ mode: 'ship', shipState: 'takeoff' }), 'open')).toEqual({ kind: 'after-takeoff' });
  expect(warpDecision(ctx({ mode: 'ship', shipState: 'landing' }), 'open').kind).toBe('blocked');
});
test('auto open at 400, rearm only below 300', () => {
  const a = new AutoOpen();
  expect(a.update(399, true)).toBe(false);
  expect(a.update(401, true)).toBe(true);
  expect(a.update(450, true)).toBe(false);
  expect(a.update(320, true)).toBe(false);
  expect(a.update(410, true)).toBe(false);
  a.update(290, true);
  expect(a.update(401, true)).toBe(true);
});
test('auto open needs flying', () => {
  expect(new AutoOpen().update(500, false)).toBe(false);
});
```
착륙 동작 중 `blocked`의 message: "착륙 중에는 워프할 수 없습니다".

- [ ] **Step 2: 실행해서 실패 확인**
Run: `npx vitest run src/map`
Expected: FAIL (모듈 없음)

- [ ] **Step 3: `catalog.ts`, `rules.ts` 구현** (위 Interfaces 그대로, three import 없음)
궤도 반경은 벨라-3 110 ~ 에코 400 범위에서 겹치지 않게, 크기 6~16.

- [ ] **Step 4: 통과 확인**
Run: `npx vitest run`
Expected: 전부 PASS

---

### Task 2: 렌더러 장면 교체 + 워프 터널

**Files:**
- Modify: `src/core/Renderer.ts`
- Create: `src/map/WarpTunnel.ts`

**Interfaces:**
- Produces:
  - `Renderer.setView(scene: THREE.Scene, camera: THREE.PerspectiveCamera): void` — RenderPass의 scene·camera를 바꾼다. resize는 생성자 카메라와 현재 view 카메라 둘 다 aspect 갱신.
  - `class WarpTunnel { readonly scene: THREE.Scene; readonly camera: THREE.PerspectiveCamera; update(t: number, progress: number): void }` — progress 0→1. 별빛 줄기(가산 혼합 선/가는 사각형 수백 개)가 카메라 쪽으로 흐르고, 시작·끝 0.15 구간에서 밝기 페이드. 장면은 생성자에서 한 번 만든다.

- [ ] **Step 1: `setView` 구현, `RenderPass`를 필드로 보관**
- [ ] **Step 2: `WarpTunnel` 구현**
- [ ] **Step 3: 타입·테스트 확인**
Run: `npx tsc --noEmit && npx vitest run`
Expected: 오류 없음, 전부 PASS (`shaders.test.ts` 포함)
- [ ] **Step 4: 브라우저 확인 (개발 콘솔에서 임시 호출)**
`window.game.renderer.setView(tunnel.scene, tunnel.camera)`로 터널을 띄워 스크린샷: 화면이 검게 깨지지 않고 줄기가 보인다. 그 상태로 창 크기를 375×812로 바꿔 찌그러지지 않는지 본다(Review Focus 4). 다시 게임 장면으로 `setView` → 게임 화면 정상.

---

### Task 3: 3D 성계 지도

**Files:**
- Create: `src/map/StarMap.ts`
- Modify: `index.html`(지도 UI 마크업, 터치 지도 버튼 `#btn-map`), `src/style.css`, `src/input/Input.ts`

**Interfaces:**
- Consumes: Task 1의 `MAP_ENTRIES`, `entryStatus`, `orbitPosition`, `distanceAU`
- Produces:
  - `class StarMap { readonly scene: THREE.Scene; readonly camera: THREE.PerspectiveCamera; isOpen: boolean; onWarp: (id: string) => void; open(currentId: string, builtIds: ReadonlySet<string>): void; close(): void; update(dt: number, t: number): void; setWarpEnabled(enabled: boolean, label?: string): void; showMessage(text: string): void }`
  - `Input.consumeMapToggle(): boolean` (M 키, `#btn-map`), `Input.consumeMapClose(): boolean` (Esc). `consumeDebugNext`와 P 키 처리는 삭제.
- 마크업: `#map-ui`(hidden 토글) 안에 `#map-labels`, `#map-close`, 정보 띠 `#map-info`(`#map-name`, `#map-event`, `#map-clue`, `#map-dist`, `#map-warp` 버튼, `#map-msg`).
- 동작:
  - 장면: 항성(발광 구 + 스프라이트, 블룸), 궤도선(LineLoop), 행성 구(크기·색, 고리 있으면 RingGeometry), 배경 별. 에코는 희미한 반투명 구. 첫 `open` 때 만들고 재사용.
  - 카메라: 궤도 카메라(대상점·거리·yaw·pitch). 드래그 → yaw/pitch, 휠·핀치 → 거리. pitch·거리 범위 제한. 포인터 리스너는 캔버스에 걸고 `isOpen`일 때만 처리.
  - 고르기: 포인터를 떼었을 때 이동이 6px 미만이면 클릭으로 보고 레이캐스트. 이름표 클릭도 같은 선택. 같은 행성 다시 누르거나 빈 곳 → 선택 해제, 카메라는 성계 전체 시점으로. 선택 시 대상점이 그 행성의 현재 위치를 부드럽게 따라간다.
  - `open` 시 현재 행성 선택 상태로 시작. 이름표에 상태 표시("현재 위치"/"항로 미개척"/"신호 없음"). 에코 이름표는 "신호 없음"만, 클릭 불가.
  - 정보 띠: 이름, 사건, "단서: 미획득", "거리 N AU"(현재 행성 기준). 선택 없음 → "목적지를 고르세요". 상태가 open이 아니면 워프 버튼 비활성 + 상태 문구. `#map-warp` 클릭 → `onWarp(id)`.

- [ ] **Step 1: Input에 지도 키 추가, P 키 제거**
- [ ] **Step 2: 마크업·스타일 추가** (모바일에서 정보 띠는 화면 아래 전체 폭, safe-area 여백)
- [ ] **Step 3: `StarMap` 구현**
- [ ] **Step 4: 타입·테스트**
Run: `npx tsc --noEmit && npx vitest run`
Expected: 오류 없음, 전부 PASS
- [ ] **Step 5: 브라우저 확인 (콘솔로 `setView(map.scene, map.camera)` + `map.open('vela3', new Set(['vela3','ice']))`)**
스크린샷: 항성 빛남, 9개 행성·이름표, 벨라-3에 "현재 위치". 글라시아 클릭 → 카메라 이동, 정보 띠 갱신, 워프 활성. 화산 클릭 → "항로 미개척", 버튼 비활성. 에코 이름표 클릭해도 변화 없음.

---

### Task 4: 게임 통합 (열기·닫기·워프·도착·자동 열림)

**Files:**
- Modify: `src/game/Game.ts`, `src/entities/Ship.ts`, `src/ui/Hud.ts`(필요 시)

**Interfaces:**
- Consumes: Task 1 `warpDecision`, `AutoOpen`, `entryStatus`; Task 2 `setView`, `WarpTunnel`; Task 3 `StarMap`, `consumeMapToggle`, `consumeMapClose`
- Produces:
  - `Ship.placeAirborne(x: number, z: number, yaw: number, y: number): void` — state `flying`, deploy 0, thrust 0.6, velocity 0, roll/pitch 0.
  - `Game.loadPlanet(id: string, arrival: 'landed' | 'airborne' = 'landed'): void` — airborne이면 우주선을 `spawn.ship` x,z 상공 `PAD_TOP + 120`에 `placeAirborne`, 플레이어 숨김, mode `ship`, 카메라 거리 22·높이 3으로 즉시 맞춤, FOV 60.
  - `Game.screen: 'planet' | 'map' | 'warp'`
- 동작:
  - `planet`에서 `consumeMapToggle()` → 지도 열기(`setView(map)`, HUD 숨김 클래스 `body.map-open`). `map`에서 toggle/close/닫기 버튼 → 닫기. `warp` 중엔 둘 다 무시.
  - `map`/`warp` 동안 player·ship `update`를 부르지 않는다(제자리). `consumeLook()`·`consumeInteract()` 값은 버린다.
  - 워프 버튼 → `warpDecision({mode, shipState, nearShip: 탑승 거리(7m) 안 && landed, busy: pendingWarp != null}, status)`:
    - `board-first`/`blocked` → `map.showMessage(message)`, 지도 유지.
    - `auto-takeoff` → 지도 닫고 `board()`(이미 takeOff 호출), pendingWarp 설정. 비행 상태가 되면 터널 시작. 대기 중 ship은 `update(dt, null)`로 조종 입력 무시.
    - `after-takeoff` → 지도 닫고 pendingWarp 설정, 같은 대기.
    - `now` → 바로 터널.
  - 터널: `screen='warp'`, `setView(tunnel)`. 터널 첫 프레임을 그린 다음 프레임에 `loadPlanet(target, 'airborne')`. `WARP_SECONDS` 뒤 `setView(game)`, `screen='planet'`, toast "<행성 이름> 상공에 도착했습니다", pendingWarp 해제.
  - 자동 열림: `planet` 화면, mode ship일 때 매 프레임 `autoOpen.update(ship.group.position.y - PAD_TOP, ship.state === 'flying')`가 true면 지도 열기.
  - 지도의 워프 버튼 활성 여부는 열 때와 선택이 바뀔 때 `warpDecision` 결과가 `disabled`인지로 정한다.

- [ ] **Step 1: `Ship.placeAirborne`, `loadPlanet(arrival)` 구현**
- [ ] **Step 2: 화면 상태·지도 열고 닫기·자동 열림 구현, P 키 처리 삭제**
- [ ] **Step 3: 워프 흐름 구현**
- [ ] **Step 4: 타입·테스트·빌드**
Run: `npx tsc --noEmit && npx vitest run && npm run build`
Expected: 오류 없음, 전부 PASS, `built`
- [ ] **Step 5: 브라우저 플레이 확인** (창이 숨겨져 있으면 rAF가 느려지므로 브라우저 패널을 띄운 상태에서)
  - 우주선에서 먼 곳에서 M → 글라시아 → 워프: "우주선에 탑승하세요", 지도 유지.
  - 우주선 옆에서 워프: 자동 탑승·이륙 → 터널 → 글라시아 상공 약 120m, 비행 상태. 바로 조종·착륙·하선 동작.
  - 비행 중 M → 워프: 바로 터널.
  - 자동 이륙·터널 중 워프 버튼·M·Esc 연타: 행성 로드 1회(콘솔에서 `loadPlanet` 호출 횟수 계측) — Review Focus 1.
  - 400m 넘게 상승 → 지도 자동 열림. 닫은 뒤 450m 유지해도 다시 안 열림, 280m로 내려갔다 410m → 다시 열림.
  - 비행 중 지도 열고 3초 뒤 닫기: 우주선 위치·고도 차이 0.5m 이내 — Review Focus 2.
  - 지도에서 드래그·휠 후 닫기: `game.cam.yaw`·거리 변화 없음 — Review Focus 3.
  - 착륙 동작 중 M → 워프: "착륙 중에는 워프할 수 없습니다", 착륙·하선 정상 — Review Focus 5.
  - 375×812(`?touch=1`)에서 지도 버튼·이름표 탭·드래그·정보 띠가 잘리지 않음(스크린샷).
  - 누수: 벨라-3 ↔ 글라시아 워프 10회 왕복(콘솔에서 워프 흐름 호출) 후 `renderer.info.memory` 지오메트리·텍스처가 1회 왕복 후와 같음. 지도 열고 닫기 20회도 같음.
  - 콘솔 에러 없음.
