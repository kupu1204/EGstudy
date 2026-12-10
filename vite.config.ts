import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';

/**
 * 배포 경로(base)는 이 파일 한 곳에서만 결정한다.
 * GitHub Actions가 BASE_PATH='/<저장소이름>/'을 자동 주입하고, 없으면 './'(상대 경로)로 빌드한다.
 * 라우팅은 HashRouter를 사용하므로 새로고침 시 404가 발생하지 않는다.
 */
export default defineConfig(() => {
  const base = process.env.BASE_PATH || './';
  return {
    base,
    define: { __APP_VERSION__: JSON.stringify(process.env.npm_package_version ?? '1.0.0') },
    plugins: [
      react(),
      VitePWA({
        registerType: 'prompt',
        injectRegister: false,
        includeAssets: ['icons/*.png', 'icons/*.svg', 'favicon.svg'],
        manifest: {
          id: './',
          name: '영어Ⅱ 2차 시험 대비 학습',
          short_name: '영어Ⅱ 학습',
          description: '영영풀이·본문·문법·랜덤 문제·오답 노트를 오프라인으로 학습하는 앱',
          lang: 'ko',
          theme_color: '#7C3AED',
          background_color: '#F8F7FC',
          display: 'standalone',
          orientation: 'portrait',
          start_url: './',
          scope: './',
          icons: [
            { src: 'icons/icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
            { src: 'icons/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
            { src: 'icons/maskable-192.png', sizes: '192x192', type: 'image/png', purpose: 'maskable' },
            { src: 'icons/maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
          ],
        },
        workbox: {
          globPatterns: ['**/*.{js,css,html,png,svg,ico,json,webmanifest}'],
          cleanupOutdatedCaches: true,
          navigateFallback: 'index.html',
          maximumFileSizeToCacheInBytes: 6 * 1024 * 1024,
        },
        devOptions: { enabled: false },
      }),
    ],
    build: { outDir: 'dist', sourcemap: false, chunkSizeWarningLimit: 1500 },
  };
});
