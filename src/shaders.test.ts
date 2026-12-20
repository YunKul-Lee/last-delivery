import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { expect, test } from 'vitest';

// GLSL smoothstep(edge0, edge1, x)는 edge0 >= edge1이면 정의되지 않는다.
// 엄격한 드라이버에서 NaN → 블룸이 화면 전체를 검게 번지게 하므로 숫자 리터럴 인자를 검사한다.
function tsFiles(dir: string): string[] {
  return readdirSync(dir).flatMap((f) => {
    const p = join(dir, f);
    return statSync(p).isDirectory() ? tsFiles(p) : p.endsWith('.ts') && !p.endsWith('.test.ts') ? [p] : [];
  });
}

test('no reversed smoothstep edges in shaders', () => {
  const bad: string[] = [];
  for (const file of tsFiles('src')) {
    const src = readFileSync(file, 'utf8');
    for (const m of src.matchAll(/smoothstep\(\s*(-?\d*\.?\d+)\s*,\s*(-?\d*\.?\d+)\s*,/g)) {
      if (Number(m[1]) >= Number(m[2])) bad.push(`${file}: ${m[0]}`);
    }
  }
  expect(bad).toEqual([]);
});
