/// <reference types="vitest/config" />
import { defineConfig } from 'vite'
import { fileURLToPath } from 'url'
import vue from '@vitejs/plugin-vue'
import vueGlobalComponent  from "unplugin-vue-components/vite"
import Unocss from 'unocss/vite'
import { presetWind, presetUno } from 'unocss'
import presetWebFonts from '@unocss/preset-web-fonts'

export default defineConfig({
  resolve: {
    alias: {
      '@': fileURLToPath(new URL('./src', import.meta.url))
    },
  },
  plugins: [
    vue(), 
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
