# 가벼운 비행 전투 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 자동 조준 비행 전투를 별도 묶음으로 만들고, 1장에 "글라시아 이륙 후 드론 4대" 교전을 데이터로 넣는다.

**Architecture:** `src/combat/`에 화면을 모르는 전투 시뮬레이션(`Encounter`, THREE.Vector3만 사용)과 그 3D 표현(`CombatView`)을 둔다. 시나리오 진행기에는 목표 조건 `defeat`와 교전 정의(`EncounterDef`)를 더하고, 저장을 판 2(단계 id)로 올린다. Game은 교전 목표가 활성이고 조건이 맞으면 `Encounter`를 만들고 매 프레임 돌리며, 격추 사건을 진행기로, 피격·패배를 HUD로 보낸다.

**Tech Stack:** Three.js 0.187, Vite, TypeScript, Vitest(node)

**Spec:** docs/superpowers/specs/2026-12-20-flight-combat-design.md

## Global Constraints
- git 저장소 아님: 커밋 단계 없음, ledger에 기록.
- 새 라이브러리 없음, 물리 엔진 없음(거리 계산 판정).
- 셰이더: `pow` 밑 clamp, `smoothstep` edge0 < edge1. 새 3D 물체는 manifest 머티리얼 id.
- 전투 상수(spec 값 그대로): 조준 원뿔 수평 ±30°·수직 ±35°, 사거리 220m, 고정 유지 0.5초; 사격 초당 6발, 아군 탄 160m/s; 드론 체력 3, 맴돌기 40~80m, 사격 간격 1.6~2.4초, 적 탄 35m/s, 동시 사격 드론 최대 2대, 교전 시작점에서 300m 안; 실드 100·선체 100, 적 탄 피해 12, 3초 뒤 실드 초당 25 회복, 선체는 회복 없음; 드론 등장 우주선 앞뒤 60~120m.
- 교전 시작: 교전 목표 활성 + 그 행성 + 비행 중 + 착륙장 위 고도(`y - PAD_TOP`) 25m 이상.
- 문구(그대로): "교전 중에는 워프할 수 없습니다", "교전 중에는 착륙할 수 없습니다", "VX-07 손상 — 재시도", 착륙 상태의 교전 목표 접미 " — 이륙하세요", 유나 무전 "뒤에 뭔가 따라와요!".
- 사격 입력: `R` 또는 마우스 왼쪽 버튼(캔버스, 시점 드래그는 그대로), 모바일 "사격" 버튼. 비행 중에만 효과.
- 저장 판 2: `stepId` 저장. 판 1은 교전 추가 전 1장 단계 순서로 번호→id 변환.
- 교전 중 저장 없음, 착륙 불가, 지도는 열리되 워프 막힘, 자동 지도 열기 없음.

## Review Focus
1. 패배 연출(어두워짐) 중에 탄이 더 맞거나 F·사격이 먹어 패배가 두 번 나거나 재시도가 꼬이지 않는다. (Task 1 테스트: 패배 후 update는 사건 없음)
2. 교전 중 지도를 열었다 닫으면 교전이 그대로 이어지고 시간이 튀지 않는다(실드 회복 포함). (Task 5 브라우저)
3. 도보·착륙·제목 화면에서 R·마우스 왼쪽은 아무것도 쏘지 않는다. (Task 5 브라우저)
4. 우주선이 천장(600m)이나 지면 가까이 있어도 드론이 땅에 박히거나 닿지 못할 곳으로 가지 않는다(드론 높이는 지면+8m ~ 400m로 제한). (Task 1 테스트)
5. 승리 뒤 워프·행성 전환 시 전투 물체가 정리되고, 교전 5번(재시도 포함) 뒤 메모리가 같다. (Task 4·5)

---

### Task 1: 전투 시뮬레이션 (순수 로직)

**Files:**
- Create: `src/combat/constants.ts`, `src/combat/rules.ts`, `src/combat/Encounter.ts`
- Test: `src/combat/rules.test.ts`, `src/combat/Encounter.test.ts`

**Interfaces:**
- Produces (`rules.ts`):
  - `pickTarget(shipPos: Vector3, shipYaw: number, candidates: { id: number; pos: Vector3 }[], current: number | null, sinceInCone: number): number | null` — 원뿔(수평 ±30°, 수직 ±35°, 220m) 안 가장 가까운 id. `current`가 원뿔 밖이어도 `sinceInCone < 0.5`면 유지. 우주선 앞 방향은 `(sin yaw, 0, cos yaw)`.
  - `inCone(shipPos, shipYaw, pos): boolean`
  - `class Health { shield = 100; hull = 100; damage(n: number): void; update(dt: number): void; get dead(): boolean; reset(): void }` — 실드 먼저, 마지막 피격 3초 뒤 실드 초당 25.
  - `segmentHitsSphere(a: Vector3, b: Vector3, c: Vector3, r: number): boolean` — 한 프레임 이동 구간 판정(빠른 탄이 지나치는 경우).
  - `leadPoint(from: Vector3, target: Vector3, targetVel: Vector3, speed: number): Vector3`
  - `shooters(drones: { id: number; pos: Vector3; alive: boolean }[], shipPos: Vector3): Set<number>` — 살아 있는 드론 중 가까운 2대.
- Produces (`Encounter.ts`):
  - `interface ShipView { pos: Vector3; vel: Vector3; yaw: number }`
  - `interface Drone { id: number; pos: Vector3; vel: Vector3; hp: number; alive: boolean; cooldown: number; orbit: number; phase: number }`
  - `interface Bolt { pos: Vector3; vel: Vector3; life: number; enemy: boolean; active: boolean }`
  - `type CombatEvent = { type: 'kill'; at: Vector3 } | { type: 'hit'; at: Vector3 } | { type: 'playerHit' } | { type: 'defeat' } | { type: 'shot'; enemy: boolean }`
  - `class Encounter { constructor(droneCount: number, origin: { pos: Vector3; yaw: number }, ground: (x: number, z: number) => number, rng?: () => number); readonly drones: Drone[]; readonly bolts: Bolt[]; readonly health: Health; lockId: number | null; update(dt: number, ship: ShipView, firing: boolean): CombatEvent[]; reset(): void; get kills(): number; get done(): boolean; get defeated(): boolean }`
  - 탄은 고정 크기 풀(아군 48, 적 16)을 재사용. 드론 높이는 `ground+8` ~ `400`. 드론은 늘 우주선 주위를 맴돌며 따라온다(spec의 "시작점 300m 안, 멀어지면 따라옴"을 "우주선을 따라 맴돎" 하나로 충족).

- [ ] **Step 1: 실패하는 테스트 작성** (`rules.test.ts`)
```ts
test('pickTarget: nearest in cone, out of range ignored', () => { /* ship at origin yaw 0 (facing +z): drones at (0,0,50) id1, (0,0,30) id2, (0,0,300) id3 → 2 */ });
test('pickTarget: behind or too steep is not locked', () => { /* (0,0,-40) → null; (0,60,40) (56° up) → null; (20,0,40) (26.6°) → id */ });
test('pickTarget: keeps current for 0.5 s after leaving cone', () => { /* current=1 out of cone, sinceInCone 0.3 → 1; 0.6 → nearest in cone or null */ });
test('Health: shield first, then hull; regen after 3 s at 25/s', () => {
  const h = new Health(); for (let i = 0; i < 9; i++) h.damage(12);
  expect(h.shield).toBe(0); expect(h.hull).toBe(92);
  h.update(2.9); expect(h.shield).toBe(0);
  h.update(0.1); h.update(1); expect(h.shield).toBeCloseTo(25, 0); expect(h.hull).toBe(92);
});
test('segmentHitsSphere catches a fast bolt passing through', () => {
  expect(segmentHitsSphere(new Vector3(0, 0, -5), new Vector3(0, 0, 5), new Vector3(0.5, 0, 0), 1)).toBe(true);
  expect(segmentHitsSphere(new Vector3(0, 0, -5), new Vector3(0, 0, 5), new Vector3(3, 0, 0), 1)).toBe(false);
});
test('shooters: at most the two nearest alive drones', () => { /* 4 drones, nearest one dead → the 2nd and 3rd nearest */ });
```
`Encounter.test.ts` (결정적 `rng`: `() => 0.5`, `ground: () => 0`):
```ts
test('spawns drones 60–120 m from the ship, above ground+8', () => {});
test('holding fire with a lock kills a stationary-ish drone in ≤3 hits and emits kill', () => {
  // ship hovering at (0,50,0) yaw 0, move drone 1 to (0,50,40) and freeze others far away; run update(1/60, ship, true) up to 3 s
  // expect a 'kill' event, kills === 1, drones[id].alive === false
});
test('enemy bolts damage shield then hull; defeat once, then no more events', () => {
  // ship parked, drones fire for long enough → 'playerHit' events; when hull hits 0 → exactly one 'defeat'
  // after defeat: update(...) returns [] and defeated === true
});
test('no more than 2 drones fire within one fire window', () => { /* count distinct shooters over 2.4 s */ });
test('drones stay between ground+8 and 400 m even when the ship is at 600 m or near ground', () => {});
test('reset restores health, drones and clears bolts', () => {});
test('done when all drones are killed', () => {});
test('no friendly fire and bolts expire', () => { /* bolts.filter(b=>b.active) shrinks after life */ });
```
- [ ] **Step 2: 실패 확인** — Run: `npx vitest run src/combat` / Expected: FAIL(모듈 없음)
- [ ] **Step 3: `constants.ts`, `rules.ts`, `Encounter.ts` 구현** — 드론 이동: 우주선 중심 반경 `orbit`(40~80) 원 궤도로 `phase`를 돌리며 목표점 쪽으로 감속 이동(최대 45m/s). 아군 탄은 `lockId`가 있으면 `leadPoint` 방향, 없으면 우주선 정면.
- [ ] **Step 4: 통과 확인** — Run: `npx vitest run` / Expected: 전부 PASS

---

### Task 2: 시나리오 연결 — 교전 목표, 교전 정의, 저장 판 2

**Files:**
- Modify: `src/story/types.ts`, `src/story/runner.ts`, `src/story/save.ts`, `src/story/chapter1.ts`
- Test: `src/story/runner.test.ts`, `src/story/save.test.ts`, `src/story/chapter1.test.ts`

**Interfaces:**
- Produces (`types.ts`):
  - `Condition`에 `| { kind: 'defeat'; encounter: string; count: number }`
  - `GameEvent`에 `| { type: 'destroyed'; encounter: string }`
  - `interface EncounterDef { id: string; planet: string; drones: number; startAltitude: number; startLine: Line }`
  - `Scenario`에 `encounters: EncounterDef[]`
  - `SaveState` → `{ version: 2; stepId: string | null; clues: string[]; flags: string[]; planet: string; done: boolean }` (`stepId` null = 끝남)
- Produces (`runner.ts`):
  - 생성자: `state?: SaveState` — `stepId`로 단계 번호를 찾고, 없는 id면 `console.warn` 후 0.
  - `state` getter는 `stepId`(지금 단계 id, 끝났으면 null)를 돌려준다.
  - `activeEncounter(planet: string): EncounterDef | null` — 지금 단계가 그 행성의 `defeat` 목표일 때.
  - `objectiveText()` — `defeat`면 `${text} (${n}/${count})`.
  - `defeat` 조건: `destroyed` 사건의 encounter id가 같을 때만 n++. n은 저장하지 않음(이어하면 0).
- Produces (`save.ts`):
  - `loadSave(kv: KV, v1StepIds?: readonly string[]): SaveState | null` — 판 2는 그대로, 판 1은 `v1StepIds[stepIndex]`로 변환(`done`이면 null id). 그 밖은 null + warn.
- Produces (`chapter1.ts`):
  - `CHAPTER1_V1_STEP_IDS: readonly string[]` — 교전 추가 전 단계 id 순서(지금 CHAPTER1.steps에서 새 단계를 뺀 것과 같음, 리터럴로 고정).
  - 새 단계 `i-ambush`(objective, 글라시아, text '드론 격추', `{kind:'defeat', encounter:'glacia-drones', count:4}`)와 `i-ambush-done`(유나 say, 1~2줄) — `i-aboard-talk` 다음, `i-return` 앞.
  - `encounters: [{ id: 'glacia-drones', planet: 'ice', drones: 4, startAltitude: 25, startLine: { speaker: '유나', text: '뒤에 뭔가 따라와요!' } }]`

- [ ] **Step 1: 실패하는 테스트 작성**
```ts
// runner.test.ts (mini 시나리오에 defeat 목표 추가한 변형)
test('defeat objective completes after count destroyed events of its encounter', () => {});
test('destroyed events of another encounter are ignored', () => {});
test('activeEncounter only on the objective planet', () => {});
test('resume mid-combat restarts at 0 kills', () => {});
test('state stores the step id, and an unknown id falls back to the first step', () => {});
// save.test.ts
test('v1 save migrates by old step order', () => { /* {version:1, stepIndex:2} with ids ['a','b','c'] → stepId 'c' */ });
test('v1 done save migrates to stepId null, done true', () => {});
test('v1 save without id table → null', () => {});
// chapter1.test.ts
test('V1 ids equal current steps minus the ambush steps', () => {
  expect(CHAPTER1.steps.map((s) => s.id).filter((id) => !id.startsWith('i-ambush'))).toEqual([...CHAPTER1_V1_STEP_IDS]);
});
test('ambush sits between Yuna boarding and the return', () => { /* index order i-aboard-talk < i-ambush < i-return */ });
test('encounter referenced by the defeat step exists on the same planet', () => {});
// 기존 full play-through: autoEvent에 defeat → { type: 'destroyed', encounter }를 추가해 계속 끝까지 감
```
기존 테스트의 `SaveState` 리터럴은 판 2 형식(`stepId`)으로 바꾼다.
- [ ] **Step 2: 실패 확인** — Run: `npx vitest run src/story` / Expected: FAIL
- [ ] **Step 3: 구현**
- [ ] **Step 4: 통과 확인** — Run: `npx vitest run` / Expected: 전부 PASS

---

### Task 3: 워프 규칙과 사격 입력

**Files:**
- Modify: `src/map/rules.ts`, `src/input/Input.ts`
- Test: `src/map/rules.test.ts`

**Interfaces:**
- Produces: `WarpContext`에 `combat: boolean` — 참이면 (busy·status 검사 뒤) `{ kind: 'blocked', message: '교전 중에는 워프할 수 없습니다' }`.
- Produces: `Input.fire: boolean` — `KeyR` 눌림 또는 캔버스 위 마우스 왼쪽 버튼 눌림(`pointerType === 'mouse' && button === 0`, pointerup/cancel/blur에서 해제) 또는 `#btn-fire` 터치 눌림. `releaseAll()`이 함께 해제.

- [ ] **Step 1: 실패하는 테스트** — `test('combat blocks warp with a message', ...)`: 비행 중·combat true → blocked + 문구; combat true여도 status 'current'면 disabled. 기존 테스트의 WarpContext 리터럴에 `combat: false` 추가.
- [ ] **Step 2: 실패 확인** — Run: `npx vitest run src/map` / Expected: FAIL
- [ ] **Step 3: 구현** (Input의 `#btn-fire`는 Task 4의 마크업에 생기므로 없으면 건너뛰게 `getElementById` 결과를 확인)
- [ ] **Step 4: 통과 확인** — Run: `npx tsc --noEmit && npx vitest run` / Expected: 통과

---

### Task 4: 전투 3D와 전투 HUD

**Files:**
- Create: `src/combat/CombatView.ts`, `src/ui/CombatHud.ts`
- Modify: `src/assets/manifest.ts`, `index.html`, `src/style.css`

**Interfaces:**
- Consumes: Task 1 `Encounter`, `Drone`, `Bolt`
- Produces:
  - manifest 새 id: `droneHull`(어두운 금속), `droneEye`(붉은 발광), `boltPlayer`(청록 발광), `boltEnemy`(붉은 발광)
  - `class CombatView { readonly group: THREE.Group; sync(enc: Encounter): void; burst(at: THREE.Vector3, big?: boolean): void; update(dt: number, t: number): void; clear(): void; dispose(): void }` — 드론 메시는 최대 8개를 한 번 만들어 보였다 숨김, 탄은 `InstancedMesh`(아군 48·적 16), 폭발은 파편 풀(InstancedMesh 1개, 최대 6개 폭발 동시). `clear()`는 모두 숨김(지오메트리 유지). 지오메트리·머티리얼은 생성자에서 한 번.
  - `class CombatHud { show(on: boolean): void; setHealth(shield: number, hull: number): void; setLock(screen: { x: number; y: number } | null, distM?: number): void; setArrows(angles: number[]): void; flash(): void; showDefeat(on: boolean): void }` — 마크업: `#combat-hud`(막대 2개, 목표 줄 아래), `#lock`(괄호 조준 표시 + 거리), `#offscreen`(화살표들), `#hit-flash`(가장자리 붉은 번쩍임), `#defeat`("VX-07 손상 — 재시도"), 터치 `#btn-fire`(비행 중 `body.mode-ship.in-combat`에서만 보임, `#buttons` 안에서 `#btn-action`과 다른 칸).

- [ ] **Step 1: manifest·마크업·스타일·CombatHud·CombatView**
- [ ] **Step 2: 타입·테스트** — Run: `npx tsc --noEmit && npx vitest run` / Expected: 통과
- [ ] **Step 3: 브라우저 확인(콘솔)** — `new Encounter(...)`+`CombatView`를 장면에 붙여 드론·탄·폭발이 보이고 블룸으로 검게 깨지지 않음(스크린샷). `CombatHud` 막대·조준 표시·화살표·번쩍임·패배 문구 표시. 375×812에서 `#btn-fire`가 다른 버튼과 겹치지 않음(사각형 좌표). 교전 생성·`clear()` 20회 뒤 `renderer.info.memory` 동일.

---

### Task 5: 게임 연결과 1장 교전 플레이

**Files:**
- Modify: `src/game/Game.ts`, `README.md`, `docs/story.md`

**Interfaces:**
- Consumes: Task 1~4 전부.
- 동작:
  - `loadSave(storage, CHAPTER1_V1_STEP_IDS)`.
  - 매 프레임(planet 화면, 비행 중): `runner.activeEncounter(pid)`가 있고 교전이 없고 `ship.state === 'flying'`이고 `y - PAD_TOP ≥ startAltitude`면 교전 시작: `new Encounter(def.drones, {pos: ship 위치 복사, yaw})`, `dialogue.radio(def.startLine)`, `combatHud.show(true)`, `body.in-combat`.
  - 교전 중: `enc.update(dt, {pos, vel, yaw}, input.fire && mode==='ship' && !defeatTimer)` → `kill`마다 `emit({type:'destroyed', encounter: def.id})`·`view.burst(at)`, `hit`→작은 burst, `playerHit`→`hud.flash()`+카메라 흔들림(0.25초, 진폭 0.25m), `defeat`→큰 burst·우주선 숨김·`showDefeat(true)`·1.8초 뒤 `enc.reset()`, `ship.placeAirborne(origin)`, 우주선 보임, `showDefeat(false)`. 패배 연출 중 우주선 입력 없음.
  - 조준 표시: `enc.lockId` 드론 위치를 화면 좌표로 투영해 `setLock`. 화면 밖 살아 있는 드론은 `setArrows`(화면 중심 기준 각도).
  - 교전이 끝나면(`enc.done`, 진행기 목표가 넘어감) `view.clear()`, `combatHud.show(false)`, `body.in-combat` 해제.
  - 교전 중 착륙: 고도 14m 미만이면 `setPrompt('교전 중에는 착륙할 수 없습니다')`, F 무시. 교전 중 자동 지도 열기 안 함. `warpContext().combat = !!runner.activeEncounter(pid)`.
  - 목표 줄: 교전 목표인데 착륙·도보면 `${objectiveText()} — 이륙하세요`.
  - 행성 전환(`loadPlanet`): 교전 중이면 정리(`view.clear()`, HUD 숨김, 교전 null).
  - `README.md` 조작표에 "사격 | R · 마우스 왼쪽 | 사격 버튼(교전 중)", `docs/story.md` 로드맵 4단계에 spec 경로, 1장 표에 "글라시아 이륙 후 드론 매복" 전투 칸.

- [ ] **Step 1: Game 연결**
- [ ] **Step 2: 타입·테스트·빌드** — Run: `npx tsc --noEmit && npx vitest run && npm run build` / Expected: 통과
- [ ] **Step 3: 브라우저 플레이**
  - 유나 탑승 직전 저장으로 이어하기 → 이륙 → 25m에서 교전 시작(무전, HUD, 목표 "드론 격추 (0/4)").
  - 직접 비행·사격으로 4대 격추 → 목표가 벨라-3 귀환으로, HUD 사라짐, 저장 확인.
  - 일부러 맞아 패배 → "VX-07 손상 — 재시도" → 시작점에서 다시, 실드·선체 가득, 드론 4대. 패배 연출 중 사격·F 무시 — Review Focus 1.
  - 교전 중 지도 열고 3초 뒤 닫기: 드론·실드 상태가 열기 전과 같게 이어짐 — Review Focus 2.
  - 교전 중 워프 버튼 → 문구, 고도 14m 미만에서 착륙 안내 대신 문구.
  - 도보·제목 화면에서 R·마우스 왼쪽: 탄 없음 — Review Focus 3.
  - 교전 중 새로고침 → 이어하기: 교전 목표 (0/4)부터.
  - 판 1 저장(예: `{version:1, stepIndex:<i-return의 옛 번호>}`)으로 이어하기 → 교전 없이 귀환 목표.
  - 375×812 `?touch=1`: 교전 중 사격 버튼·조이스틱·상황 버튼 겹침 없음(스크린샷).
  - 누수: 교전 5번(재시도 포함) 뒤 `renderer.info.memory` 동일 — Review Focus 5.
  - 콘솔 에러 없음.
