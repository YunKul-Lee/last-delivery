import { readFileSync } from 'node:fs';
import { defineConfig } from 'vite';

const { version } = JSON.parse(readFileSync(new URL('./package.json', import.meta.url), 'utf8')) as { version: string };

// base './' → Cloudflare Pages 등 어떤 경로에 올려도 정적 파일이 상대 경로로 로드된다.
export default defineConfig({
  base: './',
  server: { host: true },
  // 시작 화면 아래 버전 표시 — package.json의 version
  define: { __APP_VERSION__: JSON.stringify(version) },
});
