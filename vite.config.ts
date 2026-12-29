import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { VitePWA } from 'vite-plugin-pwa';

export default defineConfig(({ command, mode }) => {
  const isTauri = Boolean(process.env.TAURI_ENV_PLATFORM);
  const isCapacitor = process.env.CAPACITOR_BUILD === 'true' || mode === 'ios';
  const base = isTauri || isCapacitor
    ? '/'
    : (process.env.VITE_BASE_PATH || (command === 'build' || mode === 'production' ? '/shici/' : '/'));

  return {
    base,
    plugins: [
      react(),
      tailwindcss(),
      ...(!isCapacitor
        ? [
            VitePWA({
        registerType: 'autoUpdate',
        includeManifestIcons: false,
        manifest: {
          name: '拾词 · 高中英语与文言实词',
          short_name: '拾词',
          description: '聚焦高中英语与文言实词的本地优先间隔重复背词应用',
          start_url: `${base}#app`,
          scope: base,
          display: 'standalone',
          background_color: '#f5f4f2',
          theme_color: '#3d5f75',
          lang: 'zh-CN',
          icons: [
            {
              src: 'assets/icon-192.png',
              sizes: '192x192',
              type: 'image/png',
              purpose: 'any maskable'
            },
            {
              src: 'assets/icon-512.png',
              sizes: '512x512',
              type: 'image/png',
              purpose: 'any maskable'
            }
          ]
        },
        workbox: {
          clientsClaim: true,
          skipWaiting: true,
          globPatterns: ['**/*.{js,css,html,svg,png}'],
          runtimeCaching: [
            {
              urlPattern: /data\/(manifest\.json|wenyan-etymology\.json|gaokao-secondary-meanings\.json|vocab-bands\.json|exam-packs\.json|word-book-map\.json|shards\/.*\.json|search\/.*\.json)$/,
              handler: 'CacheFirst',
              options: {
                cacheName: 'shici-vocab-shards',
                expiration: {
                  maxEntries: 350,
                  maxAgeSeconds: 60 * 60 * 24 * 90
                }
              }
            }
          ]
        }
      })
          ]
        : [])
    ],
    build: {
      rollupOptions: {
        output: {
          manualChunks(id) {
            if (
              id.includes('node_modules/react/') ||
              id.includes('node_modules/react-dom/') ||
              id.includes('node_modules/scheduler/')
            ) {
              return 'react';
            }
            if (id.includes('node_modules/dexie/')) {
              return 'dexie';
            }
            if (id.includes('node_modules/@supabase/')) {
              return 'supabase';
            }
            return undefined;
          }
        }
      }
    },
    server: {
      port: 5173,
      strictPort: true
    },
    clearScreen: false
  };
});
