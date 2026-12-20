# Space Opera — 첫 장면 프로토타입

Three.js + Vite + TypeScript. 행성 착륙장 · 3인칭 이동 · 우주선 탑승/비행 · 블룸 · 반사 바닥.

```bash
npm install
npm run dev      # http://localhost:5173  (모바일 UI 강제: ?touch=1)
npm run build    # dist/ → Cloudflare Pages 등 정적 호스팅 (base: './')
```

## 조작
| | PC | 모바일 |
|---|---|---|
| 이동 / 추력·선회 | WASD | 왼쪽 조이스틱 |
| 달리기 / 부스트 | Shift | ≫ |
| 점프 / 상승 | Space | ▲ |
| 하강 | C | ▼ |
| 탑승 / 착륙 | F | 상황 버튼 |
| 우주 지도 | M (닫기: M · Esc) | 오른쪽 위 ◎ 버튼 |
| 사격(교전 중, 비행) | R · 마우스 왼쪽 | 사격 버튼 |
| 무전 넘기기 · 선택 | Enter · 숫자 1~3 | 대사창 탭 · 선택 버튼 |
| 시점 | 드래그, 휠 줌 | 화면 드래그 |

## 구조
```
src/
  assets/manifest.ts   머티리얼 목록(색·PBR 값, 나중에 텍스처 경로)  ← 아트 교체는 여기만
  assets/materials.ts  getMaterial(id) / mesh(): 텍스처 있으면 로드, 없으면 기본 색
  core/Renderer.ts     WebGLRenderer + EffectComposer(RenderPass → UnrealBloom → OutputPass)
  core/FollowCamera.ts 3인칭 카메라(드래그·줌·비행 중 자동 정렬)
  world/terrain.ts     지형 높이 함수·착륙장 치수·충돌 원
  world/Planet.ts      하늘 셰이더·별·지형·바위·착륙장(Reflector)·시설물·조명
  entities/Player.ts   프리미티브 우주복 캐릭터 + 이동/점프/충돌/걷기 애니메이션
  entities/Ship.ts     프리미티브 우주선 + 상태(landed/takeoff/flying/landing)
  input/Input.ts       키보드·마우스·조이스틱·버튼 → move/vertical/boost/jump
  ui/Hud.ts            HTML 오버레이: 나침반·고도·속도·안내·토스트
  game/Game.ts         도보 ↔ 비행 모드 전환, 프레임 루프
```

## AI 텍스처로 교체하기
1. `public/assets/tex/<그룹>/<이름>_{albedo,normal,roughness,metalness}.webp` 생성 (규칙은 `public/assets/tex/README.md`)
2. `src/assets/manifest.ts`의 해당 항목에 `textures: { path: '<그룹>/<이름>', repeat: [x, y] }` 추가

모델 교체: `Player.build()` / `Ship.build()`가 각각 하나의 Group을 채우므로, 나중에 GLB를 로드해 같은 Group에 넣으면 이동·애니메이션 코드는 그대로 쓸 수 있다.
