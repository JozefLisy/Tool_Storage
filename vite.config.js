import { defineConfig } from 'vite';
import { VitePWA } from 'vite-plugin-pwa';

// GitHub Pages serves this repository below /Tool_Storage/.
const base = '/Tool_Storage/';

export default defineConfig({
  base,
  plugins: [
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['favicon.svg', 'apple-touch-icon.png'],
      manifest: {
        id: base,
        name: 'Tool Storage',
        short_name: 'Tool Storage',
        description: 'Hallenplan und Werkzeugliste auf Deutsch und Slowakisch.',
        lang: 'de',
        start_url: base,
        scope: base,
        display: 'standalone',
        theme_color: '#172d32',
        background_color: '#f4f7f8',
        icons: [
          { src: 'pwa-192x192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
          { src: 'pwa-512x512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
          { src: 'pwa-maskable-512x512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,svg,png,ico}'],
        cleanupOutdatedCaches: true,
        navigateFallback: 'index.html',
      },
      // Avoid caching source files while developing with hot reload.
      devOptions: { enabled: false },
    }),
  ],
});
