import { build } from 'esbuild';
import { copyFileSync, mkdirSync, rmSync } from 'node:fs';
import { execSync } from 'node:child_process';

execSync('npx vite build -c android-web/vite.config.ts', { stdio: 'inherit' });
rmSync('android-web/web-dist/assets/www/assets/aistudio', { recursive: true, force: true }); // unused design references

const common = { bundle: true, format: 'iife', minify: true, target: 'chrome103', logLevel: 'warning' };
await build({ ...common, entryPoints: ['android-web/web/bridge.ts'], outfile: 'android-web/web-dist/assets/www/np-bridge.js' });
await build({
  ...common,
  entryPoints: ['android-web/web/worker.ts'],
  outfile: 'android-web/web-dist/assets/www/np-server.js',
  define: {
    'process.env.NODE_ENV': '"production"', 'process.env.PORT': '""', 'process.env.YOUTUBE_API_KEY': '""',
    'import.meta.url': '"/server.ts"',
  },
  plugins: [{
    name: 'server-in-app',
    setup(b) {
      const at = (f) => new URL(`./web/${f}`, import.meta.url).pathname;
      b.onResolve({ filter: /^express$/ }, () => ({ path: at('express-shim.ts') }));
      b.onResolve({ filter: /^(path|url)$/ }, () => ({ path: at('node-shim.ts') }));
      b.onLoad({ filter: /\/server\.ts$/ }, async (a) => {
        const { readFile } = await import('node:fs/promises');
        return { loader: 'ts', contents: (await readFile(a.path, 'utf8')).replace(/\bfetch\(/g, '__npUpstream(') };
      });
    },
  }],
});

// Launcher icons come from the web app's own icons.
const icon = (from, dir, name) => {
  mkdirSync(`android-web/web-dist/res/${dir}`, { recursive: true });
  copyFileSync(`public/${from}`, `android-web/web-dist/res/${dir}/${name}.png`);
};
icon('pwa-maskable-512x512.png', 'drawable-nodpi', 'ic_foreground');
icon('pwa-512x512.png', 'mipmap-xxxhdpi', 'ic_launcher');
