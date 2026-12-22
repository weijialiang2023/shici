import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { VitePWA } from 'vite-plugin-pwa';

export default defineConfig(({ command, mode }) => {
  const isTauri = Boolean(process.env.TAURI_ENV_PLATFORM);
  const base = isTauri
    ? '/'
    : (process.env.VITE_BASE_PATH || (command === 'build' || mode === 'production' ? '/shici/' : '/'));

  return {
    base,
    plugins: [
      react(),
      tailwindcss(),
      VitePWA({
        registerType: 'autoUpdate',
        includeAssets: ['assets/favicon.svg', 'assets/apple-touch-icon.png', 'assets/icon-192.png', 'assets/icon-512.png'],
        manifest: {
          name: '拾词 · 高中英语与文言实词',
          short_name: '拾词',
          description: '聚焦高中英语与文言实词的本地优先间隔重复背词应用',
          start_url: base,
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
          globPatterns: ['**/*.{js,css,html,svg,png,webmanifest}'],
          runtimeCaching: [
            {
              urlPattern: /data\/(manifest\.json|wenyan-etymology\.json|gaokao-secondary-meanings\.json|vocab-bands\.json|shards\/.*\.json|search\/.*\.json)$/,
              handler: 'CacheFirst',
              options: {
                cacheName: 'shici-vocab-shards',
                expiration: {
                  maxEntries: 120,
                  maxAgeSeconds: 60 * 60 * 24 * 30
                }
              }
            }
          ]
        }
      })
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
