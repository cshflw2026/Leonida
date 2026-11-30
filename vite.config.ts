import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import fs from 'fs';
import path from 'path';
import {defineConfig} from 'vite';

export default defineConfig(() => {
  return {
    plugins: [
      react(),
      tailwindcss(),
      // Copies src/assets into dist/ so root-relative URLs like
      // "/src/assets/images/..." (e.g. generate_image output) still resolve
      // in production builds. Do not remove.
      {
        name: 'copy-unbundled-src-assets',
        apply: 'build',
        closeBundle(error?: Error): void {
          if (error) {
            return;
          }
          const distDir = path.resolve(__dirname, 'dist');
          for (const rel of ['src/assets', 'icons', 'css', 'js']) {
            const srcPath = path.resolve(__dirname, rel);
            const dstPath = path.resolve(distDir, rel);
            if (fs.existsSync(distDir) && fs.existsSync(srcPath)) {
              fs.cpSync(srcPath, dstPath, {recursive: true, force: true});
            }
          }
          for (const f of ['sw.js', 'manifest.webmanifest']) {
            const srcFile = path.resolve(__dirname, f);
            const dstFile = path.resolve(distDir, f);
            if (fs.existsSync(distDir) && fs.existsSync(srcFile)) {
              if (f === 'sw.js') {
                const swContent = fs
                  .readFileSync(srcFile, 'utf8')
                  .replace('__SW_VERSION__', Date.now().toString(36));
                fs.writeFileSync(dstFile, swContent);
              } else {
                fs.copyFileSync(srcFile, dstFile);
              }
            }
          }
        },
      },
    ],
    resolve: {
      alias: {
        '@': path.resolve(__dirname, '.'),
      },
    },
    server: {
      // HMR is disabled in AI Studio via DISABLE_HMR env var.
      // Do not modify—file watching is disabled to prevent flickering during agent edits.
      hmr: process.env.DISABLE_HMR !== 'true',
      // Disable file watching when DISABLE_HMR is true to save CPU during agent edits.
      watch: process.env.DISABLE_HMR === 'true' ? null : {},
    },
  };
});
