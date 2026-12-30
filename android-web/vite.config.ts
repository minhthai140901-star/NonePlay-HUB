import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

// The same web app as the AI Studio build, without the service worker (files are already inside the APK).
export default defineConfig({
  plugins: [
    react(),
    tailwindcss(),
    {
      name: 'noneplay-apk',
      resolveId: (id) => (id === 'virtual:pwa-register' ? '\0pwa' : null),
      load: (id) => (id === '\0pwa' ? 'export const registerSW = () => {};' : null),
      transformIndexHtml: () => [{ tag: 'script', attrs: { src: '/np-bridge.js' }, injectTo: 'head-prepend' }],
    },
  ],
  build: { outDir: 'android-web/web-dist/assets/www', emptyOutDir: true },
});
