/// <reference types="vitest/config" />
import { defineConfig } from 'vite'
import { fileURLToPath } from 'url'
import vue from '@vitejs/plugin-vue'
import vueGlobalComponent  from "unplugin-vue-components/vite"
import Unocss from 'unocss/vite'
import { presetWind, presetUno } from 'unocss'
import presetWebFonts from '@unocss/preset-web-fonts'
import { VitePWA } from 'vite-plugin-pwa'

export default defineConfig({
  resolve: {
    alias: {
      '@': fileURLToPath(new URL('./src', import.meta.url))
    },
  },
  plugins: [
    vue(),
    VitePWA({
      // a new build activates on its own and the page reloads (src/main.ts)
      registerType: 'autoUpdate',
      // everything in public/ (icons, textures) is precached for offline play
      includeAssets: ['**/*'],
      manifest: {
        name: 'History',
        short_name: 'History',
        description: 'Jogo de estratégia 4X por turnos em hexágonos',
        lang: 'pt-BR',
        theme_color: '#1b1b1b',
        background_color: '#1b1b1b',
        display: 'fullscreen',
        orientation: 'landscape',
        icons: [
          {
            src: '/favicon.svg',
            sizes: 'any',
            type: 'image/svg+xml',
            purpose: 'any',
          },
        ],
      },
      workbox: {
        // the build output only: public/ comes in through includeAssets
        globPatterns: ['*.{js,css,html}', 'assets/**/*'],
        // the menu background (bg.jpg) is about 1 MB
        maximumFileSizeToCacheInBytes: 3 * 1024 * 1024,
        cleanupOutdatedCaches: true,
      },
    }),
    vueGlobalComponent({
      dirs: ['src/ui'],
      dts: true
    }),
    Unocss({
      presets: [
        presetUno(),
        presetWind(),
        presetWebFonts({
          provider: 'google',
          fonts: {
            poppins: 'Poppins',
            raleway: 'Raleway',
          },
        }) as any,
      ],
      rules: [
        ['bg-blur', { 'backdrop-filter': 'blur(10px)', 'background-color': 'rgba(0, 0, 0, 0.3)' }],
        ['bg-blur-button', { 'backdrop-filter': 'blur(10px)', 'background-color': 'rgba(0, 0, 0, 0.5)' }],
      ],
      shortcuts: {
        'history-line-item': 'p-2 rounded-lg bg-dark-300 shadow-lg flex gap-1 items-center justify-between h-12 w-12 select-none',
        'history-line-item-empty': 'p-2 rounded-lg bg-none border-3 border-dark-100 shadow-lg flex gap-1 items-center justify-between h-12 w-12 select-none',
        'history-line-icon': 'w-7 h-7 text-white'
      }
    }),
  ],
  test: {
    environment: 'happy-dom',
    include: ['src/**/*.test.ts'],
    setupFiles: ['src/__tests__/setup.ts'],
    // one happy-dom per worker instead of one per file; each test file keeps
    // its own VM context, so nothing leaks between files
    pool: 'vmThreads',
  },
  build: {
    emptyOutDir: true,
    rolldownOptions: {
      output: {
        // Vue and the small libraries in their own cached chunks. Pixi keeps
        // its default chunking: it registers its extensions as side effects in
        // module order, and splitting it into groups breaks that at runtime.
        codeSplitting: {
          groups: [
            { name: 'vue', test: /node_modules[\\/](@vue|vue|pinia|vue-.*)[\\/]/ },
            {
              name: 'vendor',
              test: (id: string) =>
                id.includes('node_modules') &&
                !/[\\/](pixi\.js|@pixi|pixi-viewport)[\\/]/.test(id),
            },
          ],
        },
      },
    },
  },
})
