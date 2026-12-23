# 마지막 배송 (Last Delivery)

브라우저에서 도는 3D 우주 배송 어드벤처 프로토타입. Three.js + Vite + TypeScript.

**▶ 플레이: https://yunkul-lee.github.io/last-delivery/** (main에 푸시하면 자동 배포)

벨라-3 전초기지에 새로 배정된 쿠리어 조종사가 되어, 석 달 전 사라진 전임 조종사 **레아 칸**의 흔적을 행성마다 따라간다. 착륙장에 내려 걷고, 우주선을 타고 날고, 우주 지도로 다른 행성에 워프한다. 이야기 전체 구상은 [docs/story.md](docs/story.md).

## 지금 할 수 있는 것
| 행성 | 분위기 | 사건 |
|---|---|---|
| 벨라-3 전초기지 | 붉은 사막, 출발 거점 | 1장: 첫 계약, 블랙박스 |
| 글라시아 연구 위성 | 푸른 빙원, 오로라 | 1장: 고립된 연구소 구조, 이륙 직후 드론 매복 |
| 이그니스 채굴장 | 용암, 검은 하늘 | 채굴 노동자 파업 — 냉각 셀 운반, 펌프 재가동 |
| 베르단트 | 녹색 안개, 거대 식물 | 실종된 탐사대 수색 — 안개 속 흔적을 걸어서 따라가기 |
| 할로 정거장 | 고리 행성 아래 금속 선체, 네온 | 밀수와 현상금 — 현상금 사냥꾼을 피해 도킹 베이로, 갑판의 정보상 |
| 탈라사 | 폭풍 치는 바다, 기둥 위 수상 도시 | 침몰선 인양 — 돌풍 속에서 낮게 떠 버텨 컨테이너를 끌어올리고 도시로 |
| 두인 유적지 | 한낮의 모래언덕, 고대 유적, 쌍둥이 태양 | 발굴단 vs 도굴꾼 — 고대 항법 열쇠를 실은 운반차를 습격에서 지키며 착륙장까지 |
| 파편대 K-9 | 떠다니는 바위 섬, 저중력 | 해적 기지 잠입 — 탐조등을 피해 섬을 건너 레아를 구하고 은신처로 탈출 |
| 에코 | 지도에 없는 골짜기 마을, 밤 | 마지막 배송 — 보급품을 나르고 결말을 직접 골라 끝까지 간다(결말 셋) |

- 사건은 순서대로 열린다(1장 → 이그니스 → 베르단트 → 할로 정거장 → 탈라사 → 두인 유적지 → 파편대 K-9 → 에코). 끝나지 않은 다음 사건은 목표 줄과 지도에 `새 사건`으로 표시된다.
- 에코를 뺀 행성마다 단서를 하나 얻고, 고비마다 고른 선택이 표식으로 남아 에코의 대사와 엔딩 문구를 바꾼다. 결말은 에코에서 직접 고른다.
- 진행은 브라우저(localStorage)에 자동 저장되고, 시작 화면에서 이어할 수 있다.

## 실행
```bash
npm install
npm run dev      # http://localhost:5173
npm test         # vitest
npm run build    # 타입 검사 + dist/ (정적 호스팅용, base: './')
```

개발용 주소 옵션:
- `?planet=<id>` — 그 행성에서 시작 (`vela3`, `ice`, `volcano`, `jungle`, `station`, `ocean`, `desert`, `belt`, `echo`)
- `?touch=1` — 모바일 UI 강제

## 조작
| | PC | 모바일 |
|---|---|---|
| 이동 / 추력·선회 | WASD · 방향키 | 왼쪽 조이스틱 |
| 달리기 / 부스트 | Shift | ≫ |
| 점프 / 상승 | Space | ▲ |
| 하강 | C | ▼ |
| 탑승 · 착륙 · 상호작용 | F (또는 E) | 상황 버튼 |
| 우주 지도 | M (닫기: M · Esc) | 오른쪽 위 ◎ 버튼 |
| 사격 (교전 중, 비행) | R · 마우스 왼쪽 | 사격 버튼 |
| 무전 넘기기 · 선택 | Enter · 숫자 1~3 | 대사창 탭 · 선택 버튼 |
| 시점 | 드래그, 휠 줌 | 화면 드래그 |

착륙은 고도 14m 이하, 수평 속도 18m/s 이하에서. 워프는 우주선에 탄 상태에서만 된다.

## 구조
```
src/
  game/
    Game.ts              모드 전환(도보·비행·지도·워프), 프레임 루프, 이야기 연결
    chase.ts · salvage.ts · escort.ts · stealth.ts · follow.ts   추격 시작·인양·구간 호위·잠입·동행 규칙(순수 로직, 테스트 대상)
  core/                  렌더러(블룸 후처리), 3인칭 카메라
  entities/              우주복 캐릭터와 걷기 물리(walker.ts), 우주선(이륙·비행·착륙 상태), 호위하는 운반차
  input/Input.ts         키보드·마우스·터치 조이스틱·버튼
  world/
    planets/             행성 데이터(PlanetDef) — 새 행성 = 파일 하나(배치가 크면 beltLayout.ts처럼 좌표만 따로)
    extras/              행성 고유 요소(오로라, 용암, 정글, 정거장, 바다·수상 도시, 사막 유적, 소행성 섬·탐조등, 골짜기 마을·함대)
    PlanetScene.ts       PlanetDef로 하늘·지형·바위·착륙장·시설을 짓고 정리
    world.ts             지금 행성의 지형·충돌·위험 지대 창구
    islands.ts           허공 위 섬의 높이와 가장자리
  map/                   우주 지도, 워프 규칙, 워프 터널 연출
  story/
    types.ts             시나리오 형식(아크·단계·지점·단서·조건)
    runner.ts            시나리오 진행기(순수 로직, 테스트 대상)
    chapter1.ts · ignis.ts · verdant.ts · halo.ts · thalassa.ts · duin.ts · belt.ts · echo.ts   행성별 이야기 데이터
    ending.ts            엔딩 판정·되짚기·마지막 선택 되돌리기(순수 로직, 테스트 대상)
    save.ts              저장(판 3)
    StoryProps.ts        지점 소품·NPC·목표 빛기둥
  combat/                가벼운 비행 전투(드론, 조준, 실드)
  ui/                    HUD·나침반, 대사창, 화면(시작·장 끝·엔딩), 전투 HUD
  assets/                머티리얼 목록과 생성 — 아트 교체는 manifest.ts만
docs/
  story.md               스토리·행성·결말·로드맵
  superpowers/specs/     기능별 설계 문서
  superpowers/plans/     기능별 구현 계획
```

### 새 행성·이야기 더하기
1. `src/world/planets/<id>.ts`에 `PlanetDef`를 만들고 `planets/index.ts`의 `PLANETS`에 넣는다. 고유 요소가 있으면 `extras`.
2. `src/story/<이름>.ts`에 `Scenario`(아크·지점·단서)를 만들고 `story.ts`의 `mergeScenarios`에 잇는다. 아크의 `requires`로 열리는 순서를 정한다.
3. 지점이 충돌체와 겹치지 않는지, 대사 길이 등은 기존 `*.test.ts`처럼 테스트로 검사한다.

## AI 텍스처로 교체하기
1. `public/assets/tex/<그룹>/<이름>_{albedo,normal,roughness,metalness}.webp` 생성 (규칙은 `public/assets/tex/README.md`)
2. `src/assets/manifest.ts`의 해당 항목에 `textures: { path: '<그룹>/<이름>', repeat: [x, y] }` 추가

파일이 없으면 경고만 남기고 기본 색으로 그린다. 모델 교체: `Player`·`Ship`은 각각 하나의 Group을 채우므로, 나중에 GLB를 같은 Group에 넣으면 이동·애니메이션 코드는 그대로 쓸 수 있다.
