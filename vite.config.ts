import { defineConfig } from 'vite';

// base './' → Cloudflare Pages 등 어떤 경로에 올려도 정적 파일이 상대 경로로 로드된다.
export default defineConfig({
  base: './',
  server: { host: true },
});
