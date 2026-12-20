# 텍스처 폴더

AI 이미지 생성(Nano Banana, Gemini 등)으로 만든 PBR 텍스처를 넣는 곳.

파일 이름 규칙: `<그룹>/<이름>_<맵>.webp`

| 맵 | 용도 | 색공간 |
|---|---|---|
| `_albedo` | 기본 색 | sRGB |
| `_normal` | 노멀(OpenGL, Y+) | linear |
| `_roughness` | 거칠기(흰색 = 거침) | linear |
| `_metalness` | 금속성(흰색 = 금속) | linear |
| `_emissive` | 발광(선택) | sRGB |

적용: `src/assets/manifest.ts`에서 해당 머티리얼에 `textures: { path: 'world/ground_rock', repeat: [40, 40] }` 추가.
타일링되는 텍스처는 이음새 없이(seamless) 생성할 것.
