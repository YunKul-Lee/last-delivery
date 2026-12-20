# 시나리오 시스템과 1장 체험판 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 무전 대사·계약·단서·자동 저장을 데이터로 돌리는 시나리오 시스템을 만들고, 벨라-3 + 글라시아 1장을 제목 화면부터 1장 끝 화면까지 플레이할 수 있게 한다.

**Architecture:** `src/story/`에 three·DOM을 모르는 순수 진행기(`ScenarioRunner`)와 저장, 1장 데이터를 둔다. Game은 플레이 상황을 `GameEvent`로 진행기에 알리고, 진행기가 돌려주는 `RunnerOutput`(대사·목표·단서·저장·끝)을 UI와 3D 소품에 반영한다. 대사창·목표 줄·제목/끝 화면은 HTML, 상호작용 지점의 소품·빛기둥·유나는 `StoryProps`가 장면에 붙였다 뗀다.

**Tech Stack:** Three.js 0.187, Vite, TypeScript, Vitest(`npm test`, node 환경)

**Spec:** docs/superpowers/specs/2026-12-20-scenario-chapter1-design.md

## Global Constraints
- 프로젝트 폴더는 git 저장소가 아니다. 커밋 단계 없음, 진행은 ledger.
- 새 라이브러리 없음. HUD 색(`--hud #9fe6ff`, `--warn #ffb054`)·글꼴(`--font`) 그대로.
- 새 3D 물체는 manifest 머티리얼 id로(`getMaterial`/`mesh`). 셰이더 규칙: `pow` 밑 clamp, `smoothstep` edge0 < edge1.
- 저장: `localStorage` 키 `last-delivery-save`, 형식 버전 `1`. 다른 버전·깨진 JSON은 무시 + `console.warn`.
- 대사: 게임을 멈추지 않음. 자동 넘김 시간 = `1.4 + 글자수 × 0.055`초. 대사창 클릭/탭 또는 `Enter`로 넘김. 선택지는 버튼 또는 숫자키 `1`~`3`. `F`·`Space`는 대사에 쓰지 않음.
- 문구(그대로): 제목 "마지막 배송", 버튼 "이어하기" / "새로 시작" / "시작", 새로 시작 확인 "저장된 진행을 지우고 새로 시작할까요?", 먼저 간 행성 "이곳엔 아직 계약이 없습니다", 다른 행성 목표 접미 "— 지도(M)에서 <행성 이름>로 이동", 끝 화면 "1장 끝 — 마지막 배송", 버튼 "계속 둘러보기" / "처음부터", 지도 "새 사건".
- 1장 단서: `blackbox`(블랙박스 좌표, 행성 `vela3`), `frequency`(조난 신호 주파수, 행성 `ice`).
- 착륙장: 모든 행성 원점, 반경 `PAD_RADIUS`(16). "착륙장에 착륙" 판정 반경 25m.
- 이어하기: 저장 행성 착륙장에서 도보·착륙 상태, 지금 단계 처음부터(운반 진행 수 0으로). 1장 완료 저장은 벨라-3 자유 비행(목표 없음).

## Review Focus
1. 운반 중(상자를 든 채) 저장·새로고침 → 이어하기에서 손에 든 상자가 없고 운반 수가 0부터, 진행이 막히지 않는다. (Task 1 테스트)
2. 대사가 흐르는 중 `F`로 탑승·착륙·상호작용 → 대사가 넘어가지 않고 그 동작만 일어난다. (Task 5 브라우저 확인)
3. 목표가 다른 행성인데 지금 행성에 착륙·도착 → 목표가 진행되지 않고, 사건이 안 열린 행성이면 "이곳엔 아직 계약이 없습니다"가 착륙마다 한 번씩만. (Task 1 테스트)
4. 상호작용 지점과 우주선 탑승 범위가 겹침(유나는 격납고 앞, 우주선은 착륙장) → 시나리오 지점이 우선, 탑승은 지점 밖에서. (Task 5 브라우저 확인)
5. 워프·행성 전환 직후 소품(빛기둥·상자·유나)이 이전 행성 것으로 남지 않고 메모리가 늘지 않는다. (Task 4·5 확인)

---

### Task 1: 진행기와 저장 (순수 로직)

**Files:**
- Create: `src/story/types.ts`, `src/story/runner.ts`, `src/story/save.ts`
- Test: `src/story/runner.test.ts`, `src/story/save.test.ts`

**Interfaces:**
- Produces (`types.ts`):
  - `interface Line { speaker: string; text: string; choices?: { label: string; reply: string }[] }`
  - `type PropKind = 'crate' | 'dropzone' | 'terminal' | 'relay' | 'npc'`
  - `interface PointDef { id: string; planet: string; x: number; z: number; radius: number; prompt: string; prop: PropKind }`
  - `type Condition = { kind: 'reach'; point: string } | { kind: 'interact'; point: string } | { kind: 'carry'; from: string; to: string; count: number } | { kind: 'landNear'; point: string } | { kind: 'landOnPad'; planet: string }`
  - `type Step = { id: string; kind: 'say'; lines: Line[] } | { id: string; kind: 'objective'; text: string; planet: string; condition: Condition } | { id: string; kind: 'clue'; clue: string } | { id: string; kind: 'flag'; flag: string } | { id: string; kind: 'end' }`
  - `interface ClueDef { id: string; name: string; description: string; planet: string }`
  - `interface Scenario { steps: Step[]; points: PointDef[]; clues: ClueDef[] }`
  - `type GameEvent = { type: 'dialogueDone' } | { type: 'reached'; point: string } | { type: 'interacted'; point: string } | { type: 'landed'; planet: string; x: number; z: number }`
  - `type RunnerOutput = { type: 'say'; lines: Line[] } | { type: 'objective'; step: Extract<Step, { kind: 'objective' }> } | { type: 'clue'; clue: ClueDef } | { type: 'radio'; line: Line } | { type: 'save' } | { type: 'end' }`
  - `interface SaveState { version: 1; stepIndex: number; clues: string[]; flags: string[]; planet: string; done: boolean }`
- Produces (`runner.ts`): `NO_CONTRACT = '이곳엔 아직 계약이 없습니다'`, `class ScenarioRunner`
  - `constructor(scenario: Scenario, state?: SaveState)` — state 없으면 `{version:1, stepIndex:0, clues:[], flags:[], planet:'vela3', done:false}`
  - `start(): RunnerOutput[]` — 지금 단계부터 실행(즉시 단계 clue·flag는 연달아 처리, say·objective·end에서 멈춤)
  - `handle(e: GameEvent): RunnerOutput[]`
  - `get state(): SaveState` (복사본), `get step(): Step | null`, `get carrying(): boolean`, `get carried(): number`
  - `setPlanet(id: string): void` — state.planet 갱신(저장용)
  - `activePoints(planet: string): PointDef[]` — 지금 objective가 이 행성일 때 조건이 가리키는 지점들(carry: `from`과 `to` 둘 다, landNear 지점 포함). 아니면 [].
  - `target(): { planet: string; x: number; z: number } | null` — reach/interact/landNear: 그 지점, carry: 들고 있으면 `to` 아니면 `from`, landOnPad: (0,0). say/end/완료 후: null.
  - `objectiveText(): string | null` — objective의 text, carry면 끝에 ` (n/count)`.
  - `clueFor(planet: string): ClueDef | undefined` — 얻은 단서 중 그 행성 소속
  - `hasNewEvent(planet: string): boolean` — flags에 `event:<planet>`가 있고 `done:<planet>`가 없음
- 규칙:
  - objective 완료 → 다음 단계로 + 출력에 `save`. clue 단계 → `clue` 출력 + `save`. flag 단계는 조용히. say 단계는 `dialogueDone`을 받아야 넘어감. end → `end` 출력, `state.done = true`, `save`.
  - carry: `interacted from`(안 들고 있을 때) → carrying=true. `interacted to`(들고 있을 때) → carrying=false, carried++. carried == count → 완료.
  - landNear: `landed`가 그 지점 행성이고 지점 중심과 거리 ≤ 지점 radius. landOnPad: 그 행성이고 원점 거리 ≤ 25.
  - 다른 행성 이벤트·지금 조건과 무관한 지점 이벤트는 무시.
  - `landed` 행성이 지금 objective의 행성과 다르고 `hasNewEvent(그 행성)`이 false이며 done=false면 `radio` 출력 `{speaker:'하로', text: NO_CONTRACT}`. 같은 착륙이 두 번 오지 않으므로 착륙마다 한 번.
  - 진행 중 운반 수·들고 있음은 저장하지 않는다(재개 시 0/false).
- Produces (`save.ts`):
  - `SAVE_KEY = 'last-delivery-save'`
  - `interface KV { getItem(k: string): string | null; setItem(k: string, v: string): void; removeItem(k: string): void }`
  - `loadSave(kv: KV): SaveState | null` — 없음/깨짐/버전 다름 → null(깨짐·버전은 `console.warn`)
  - `writeSave(kv: KV, s: SaveState): void`, `clearSave(kv: KV): void`

- [ ] **Step 1: 실패하는 테스트 작성** — 테스트용 미니 시나리오(`runner.test.ts` 안에 정의): say(하로 1줄) → objective carry crate→drop count 2 (vela3) → clue `c1`(planet vela3) → flag `event:ice` → objective interact `gen` (ice) → objective landOnPad vela3 → end.
```ts
test('runs to the end and collects the clue', () => {
  const r = new ScenarioRunner(mini);
  expect(r.start().map((o) => o.type)).toEqual(['say']);
  expect(r.handle({ type: 'dialogueDone' }).map((o) => o.type)).toEqual(['objective']);
  expect(r.objectiveText()).toBe('상자 운반 (0/2)');
  for (let i = 0; i < 2; i++) {
    r.handle({ type: 'interacted', point: 'crate' });
    expect(r.carrying).toBe(true);
    r.handle({ type: 'interacted', point: 'drop' });
  }
  // 두 번째 drop에서 완료 → save, clue, save, (flag), objective
  expect(r.state.clues).toEqual(['c1']);
  expect(r.step?.id).toBe('gen');
  r.handle({ type: 'interacted', point: 'gen' });
  const out = r.handle({ type: 'landed', planet: 'vela3', x: 3, z: -4 });
  expect(out.map((o) => o.type)).toEqual(['save', 'end', 'save']);
  expect(r.state.done).toBe(true);
});
test('drop before pick-up is ignored', () => { /* interacted drop first → carried 0 */ });
test('events for other planets or unrelated points are ignored', () => { /* interacted gen during carry → no change */ });
test('landNear requires radius, landOnPad requires 25m', () => { /* landed (0,30) → no; (0,20) → yes */ });
test('no-contract radio once per landing on a planet without open event', () => {
  // objective on vela3, landed on ice (no event:ice) → [{type:'radio', line:{speaker:'하로', text:NO_CONTRACT}}]
  // after flag event:ice → landing on ice gives no radio
});
test('resume mid-carry restarts the step with zero progress', () => {
  // carry 1 of 2, carrying=true → new ScenarioRunner(mini, r.state).start() → objective, carried 0, carrying false
});
test('resume on a say step replays it', () => { /* state.stepIndex at say → start() gives say */ });
test('target follows carry state and landOnPad points at origin', () => { /* from → to → … ; landOnPad → {planet:'vela3',x:0,z:0} */ });
test('clueFor and hasNewEvent', () => { /* clueFor('vela3') after c1; hasNewEvent('ice') true after flag until done:ice */ });
```
`save.test.ts`:
```ts
const mem = () => { const m = new Map<string, string>(); return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v), removeItem: (k: string) => void m.delete(k) }; };
test('round trip', () => { const kv = mem(); writeSave(kv, s); expect(loadSave(kv)).toEqual(s); });
test('missing → null', () => expect(loadSave(mem())).toBeNull());
test('broken json → null', () => { const kv = mem(); kv.setItem(SAVE_KEY, '{oops'); expect(loadSave(kv)).toBeNull(); });
test('other version → null', () => { const kv = mem(); kv.setItem(SAVE_KEY, JSON.stringify({ ...s, version: 2 })); expect(loadSave(kv)).toBeNull(); });
test('clear', () => { const kv = mem(); writeSave(kv, s); clearSave(kv); expect(loadSave(kv)).toBeNull(); });
```
테스트 본문의 주석 부분은 구현자가 주석이 말하는 단언 그대로 채운다.

- [ ] **Step 2: 실패 확인** — Run: `npx vitest run src/story` / Expected: FAIL(모듈 없음)
- [ ] **Step 3: `types.ts`, `runner.ts`, `save.ts` 구현**
- [ ] **Step 4: 통과 확인** — Run: `npx vitest run` / Expected: 전부 PASS

---

### Task 2: 1장 데이터

**Files:**
- Create: `src/story/chapter1.ts`
- Test: `src/story/chapter1.test.ts`

**Interfaces:**
- Consumes: Task 1 타입, `ScenarioRunner`; `PLANETS`, `FACILITY_RADIUS` (`src/world/planets`)
- Produces: `CHAPTER1: Scenario`
- 내용: spec의 "1장 콘텐츠" 흐름 그대로. 단계 id는 영문 kebab(`v-intro`, `v-crates`, `v-relay`, `v-blackbox`, `i-arrive`, `i-generator`, `i-antenna`, `i-yuna`, `i-return`, `end` 등). 플래그: 시작 직후 `event:vela3`, 단서 1 뒤 `done:vela3`·`event:ice`, 유나 탑승 `yuna-aboard`, 단서 2 뒤 `done:ice`.
  - 벨라-3 지점: 상자 `v-crate`(prop crate, 컨테이너 무리 옆), 놓는 곳 `v-drop`(dropzone, 격납고 앞), 중계기 `v-relay-site`(landNear, relay, 착륙장에서 150~250m, 반경 45), 단말기 `v-relay-term`(terminal, 중계기 옆 6m 이내).
  - 글라시아 지점: 발전기 `i-gen`(terminal, 기지 안), 안테나 `i-antenna-site`(landNear, relay, 150~250m, 반경 45), `i-antenna-term`(terminal), 유나 `i-yuna`(npc, 격납고 앞).
  - 글라시아 도착 단계(`i-arrive`)는 `landOnPad` ice 목표("글라시아 착륙장에 착륙") 다음 유나 say.
  - 대사 각 줄은 40자 이내. 선택지는 두 군데 이하(분위기용).

- [ ] **Step 1: 실패하는 테스트 작성**
```ts
test('every point is on a real planet and outside facility colliders', () => {
  for (const p of CHAPTER1.points) {
    const def = PLANETS.find((d) => d.id === p.planet)!;
    expect(def).toBeDefined();
    for (const f of def.facilities) {
      const r = (f.kind === 'hangar' ? 17 : FACILITY_RADIUS[f.kind]) + 1;
      expect(Math.hypot(p.x - f.x, p.z - f.z), `${p.id} vs ${f.kind}`).toBeGreaterThan(r);
    }
  }
});
test('remote sites are 150–250 m from the pad', () => {
  for (const id of ['v-relay-site', 'i-antenna-site']) {
    const p = CHAPTER1.points.find((x) => x.id === id)!;
    const d = Math.hypot(p.x, p.z);
    expect(d).toBeGreaterThanOrEqual(150);
    expect(d).toBeLessThanOrEqual(250);
  }
});
test('referenced points and clues exist, step ids unique', () => { /* every condition point id in points; clue step ids in clues; ids unique */ });
test('clues are blackbox (vela3) and frequency (ice)', () => {
  expect(CHAPTER1.clues.map((c) => [c.id, c.planet])).toEqual([['blackbox', 'vela3'], ['frequency', 'ice']]);
});
test('full play-through reaches the end with both clues', () => {
  const r = new ScenarioRunner(CHAPTER1);
  let out = r.start();
  for (let guard = 0; guard < 200 && !r.state.done; guard++) out = r.handle(autoEvent(r));
  expect(r.state.done).toBe(true);
  expect(r.state.clues).toEqual(['blackbox', 'frequency']);
});
```
`autoEvent(r)`: 테스트 파일의 도우미. 지금 단계가 say면 `dialogueDone`, objective면 조건에 맞는 이벤트(carry는 carrying에 따라 from/to interacted, landNear는 지점 좌표로 landed, landOnPad는 (0,0) landed, reach는 reached).

- [ ] **Step 2: 실패 확인** — Run: `npx vitest run src/story/chapter1.test.ts` / Expected: FAIL
- [ ] **Step 3: `chapter1.ts` 작성** (좌표는 vela3.ts·ice.ts의 시설 위치를 보고 정한다)
- [ ] **Step 4: 통과 확인** — Run: `npx vitest run` / Expected: 전부 PASS

---

### Task 3: 이야기 UI (대사창·목표 줄·나침반 표시·제목·끝 화면)

**Files:**
- Create: `src/ui/Dialogue.ts`, `src/ui/Screens.ts`
- Modify: `src/ui/Hud.ts`, `index.html`, `src/style.css`

**Interfaces:**
- Consumes: Task 1 `Line`, `ClueDef`
- Produces:
  - `class Dialogue { play(lines: Line[], onDone?: () => void): void; radio(line: Line): void; update(dt: number): void; get active(): boolean; clear(): void }` — `play`는 큐를 교체. 줄마다 자동 넘김(Global Constraints 시간), 클릭/탭·`Enter`로 즉시 넘김, 선택지 줄은 자동 넘김 없이 버튼·숫자키로 고르면 `reply`를 같은 화자 줄로 한 번 보여 준 뒤 다음 줄. 큐가 끝나면 `onDone`. `radio`는 지금 큐 앞에 한 줄 끼워 넣고 onDone에 영향 없음. 키 리스너는 Dialogue가 직접 건다(`Enter`, `Digit1`~`3`).
  - `Hud.setObjective(text: string | null, distanceM?: number): void` — 위치명 아래 줄
  - `Hud.setTarget(bearingDeg: number | null): void` — 나침반 띠 위 목표 표시(◆, `--warn`), `update()`의 방위로 위치 계산
  - `Screens.title(hasSave: boolean): Promise<'continue' | 'new'>` — "새로 시작"은 저장이 있을 때 `confirm` 대신 화면 안 확인 단계("저장된 진행을 지우고 새로 시작할까요?" + 예/아니요)
  - `Screens.chapterEnd(clues: ClueDef[]): Promise<'roam' | 'restart'>`
- 배치: 대사창은 화면 아래 가운데 `min(640px, 100vw-24px)`; `body.touch`에서는 조이스틱·버튼 위(`bottom: 190px` 이상). 제목·끝 화면은 전체 화면 반투명 패널, HUD 위.

- [ ] **Step 1: 마크업·스타일·Dialogue·Screens·Hud 추가**
- [ ] **Step 2: 타입·테스트** — Run: `npx tsc --noEmit && npx vitest run` / Expected: 오류 없음, PASS
- [ ] **Step 3: 브라우저 확인(콘솔에서 직접 호출)** — `Dialogue.play`에 3줄+선택지 1개: 자동 넘김, 클릭 넘김, `Enter`, 숫자키 선택·reply 표시, onDone 호출 확인. `F` 눌러도 넘어가지 않음. `Screens.title(true)`→새로 시작→확인 단계. 375×812(`?touch=1`)에서 대사창이 조이스틱·버튼과 겹치지 않음(스크린샷). 나침반 목표 표시가 방위에 맞게 움직임.

---

### Task 4: 이야기 소품·유나·상자 들기

**Files:**
- Create: `src/story/StoryProps.ts`
- Modify: `src/entities/Player.ts`, `src/assets/manifest.ts`, `src/assets/materials.ts`

**Interfaces:**
- Consumes: Task 1 `PointDef`, `PropKind`; `world.terrain`
- Produces:
  - `recolor(root: THREE.Object3D, map: Partial<Record<MaterialId, MaterialId>>): void` (materials.ts) — 공유 머티리얼이 `getMaterial(from)`인 메시를 `getMaterial(to)`로 교체
  - manifest 새 id: `armorYuna`(청록 계열 흰 장갑), `suitYunaAccent`, `crateBody`, `crateTrim`, `terminalScreen`(발광), `beacon`은 쓰지 않고 빛기둥은 자체 가산 셰이더 머티리얼 1개
  - `Player.setCarrying(on: boolean): void` — 가슴 앞에 상자 메시 표시, 팔을 앞으로
  - `Player.faceTowards(x: number, z: number, dt: number): void` — 유나 대기용(제자리 숨쉬기 애니메이션은 `update` 없이도 돌도록 `idle(dt)` 추가)
  - `class StoryProps { readonly group: THREE.Group; sync(points: PointDef[], target: PointDef | null): void; update(dt: number, t: number, playerPos: THREE.Vector3): void; dispose(): void }` — `sync`는 지점 id 기준으로 소품을 더하고 뺀다(지면 높이 `world.terrain.ground`). 빛기둥은 `target` 지점에만(높이 60m, 펄스). 지오메트리는 종류별 한 번 만들어 공유, 유나(`Player` + recolor)는 한 번 만들어 붙였다 뗀다. `dispose`는 공유 지오메트리·빛기둥 머티리얼 정리.

- [ ] **Step 1: manifest·recolor·Player 확장**
- [ ] **Step 2: StoryProps 구현**
- [ ] **Step 3: 타입·테스트** — Run: `npx tsc --noEmit && npx vitest run` / Expected: 오류 없음, PASS
- [ ] **Step 4: 브라우저 확인(콘솔)** — 벨라-3에 상자·놓는 곳·중계기·단말기, 글라시아에 유나를 `sync`로 띄워 스크린샷: 지면에 붙어 있고 빛기둥이 블룸으로 검게 깨지지 않음. `setCarrying(true)` 모습. `sync([])` 20회 반복 후 `renderer.info.memory` 동일.

---

### Task 5: 게임 연결과 1장 플레이

**Files:**
- Modify: `src/game/Game.ts`, `src/map/StarMap.ts`

**Interfaces:**
- Consumes: Task 1 `ScenarioRunner`, `loadSave`/`writeSave`/`clearSave`, Task 2 `CHAPTER1`, Task 3 `Dialogue`/`Screens`/`Hud.setObjective`/`Hud.setTarget`, Task 4 `StoryProps`/`Player.setCarrying`
- Produces:
  - `StarMap.open(currentId, builtIds, info: (id: string) => { clue?: string; newEvent?: boolean })` — 이름표 작은 줄에 "새 사건"(current보다 뒤, `--warn`), 정보 띠 단서 줄 `단서: ${clue ?? '미획득'}`
  - `Game.screen`에 `'title'` 추가
- 동작:
  - 시작: 행성 로드 후 `screen='title'`, `Screens.title(!!loadSave(localStorage))`. 이어하기 → 저장 행성 `loadPlanet(planet)`(착륙·도보), `new ScenarioRunner(CHAPTER1, save)`. 새로 시작 → `clearSave`, `?planet=` 또는 vela3, 새 runner. 기존 생성자의 도착 toast 제거. `title` 동안 게임 입력·업데이트 없음(렌더만).
  - 1장 완료 저장(`done`)으로 이어하기 → 벨라-3, runner는 출력 없음, 목표 줄 비움.
  - 출력 처리: `say` → `dialogue.play(lines, () => apply(runner.handle({type:'dialogueDone'})))`; `objective` → 목표 줄; `clue` → toast `단서 획득: <이름>`; `radio` → `dialogue.radio`; `save` → `runner.setPlanet(현재)` 후 `writeSave`; `end` → `Screens.chapterEnd(얻은 단서)` → roam이면 그대로, restart면 `clearSave` 후 `location.reload()`.
  - 매 프레임(planet 화면): `props.sync(runner.activePoints(현재 행성), 목표 지점)` — 지점 목록이 바뀔 때만 실제 갱신. 도보일 때 활성 지점 반경 안이면 `reached` 한 번(들어갈 때), interact/carry 지점이면 `<kbd>F</kbd> ${prompt}` 안내를 우주선 탑승 안내보다 먼저 보여 주고 `F` → `interacted`. `player.setCarrying(runner.carrying)`.
  - 착륙 완료(`ship.state`가 landed로 바뀌는 순간, 하선 직전) → `landed {planet, x, z}`.
  - 목표 줄: `objectiveText()` + 목표 행성이 다르면 접미("— 지도(M)에서 <행성 이름>로 이동"), 같은 행성이면 거리(m). `Hud.setTarget`은 목표가 같은 행성일 때 그 방위.
  - 유나: `yuna-aboard` 플래그가 서면 `i-yuna` 지점이 비활성이 되어 사라진다(탑승 연출은 toast "유나가 탑승했습니다").
  - 행성 전환(`loadPlanet`) 때 `props.sync([], null)` 후 새 행성 기준으로 다시 sync, `runner.setPlanet`.
  - `dialogue.update(dt)`는 title을 뺀 모든 화면에서 호출(지도·워프 중에도 무전은 흐름).

- [ ] **Step 1: StarMap info 연결**
- [ ] **Step 2: Game 연결**
- [ ] **Step 3: 타입·테스트·빌드** — Run: `npx tsc --noEmit && npx vitest run && npm run build` / Expected: 오류 없음, PASS, built
- [ ] **Step 4: 브라우저 플레이(패널을 띄운 상태)**
  - 새로 시작 → 1장 끝까지 직접 진행(필요하면 콘솔로 우주선 위치만 옮겨 비행 시간을 줄이되, 이벤트는 실제 경로로 발생). 단서 2개, 끝 화면, 계속 둘러보기 후 자유 비행.
  - 상자 하나를 든 채 새로고침 → 이어하기: 손 비었고 (0/2) — Review Focus 1.
  - 대사 흐르는 중 `F`로 탑승·상호작용: 대사 안 넘어감 — Review Focus 2.
  - 벨라-3 계약 중 글라시아 착륙: "이곳엔 아직 계약이 없습니다" 한 번, 목표 그대로 — Review Focus 3.
  - 유나 앞에서 `F`: 유나 탑승(우주선 탑승 아님) — Review Focus 4.
  - 글라시아 발전기 뒤 새로고침 → 이어하기가 안테나 목표에서.
  - 지도에서 벨라-3 "단서: 블랙박스 좌표", 글라시아 "새 사건".
  - 375×812 `?touch=1`: 대사창·목표 줄·상황 버튼 겹침 없음(스크린샷).
  - 누수: 소품이 있는 상태에서 워프 10회 왕복 후 `renderer.info.memory` 동일 — Review Focus 5.
  - 콘솔 에러 없음.
