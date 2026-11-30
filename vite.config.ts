import { defineConfig } from 'vite'
import { nitro } from 'nitro/vite'
import vue from '@vitejs/plugin-vue'
import vueRouter from 'vue-router/vite'
import vueLayouts from 'vite-plugin-vue-layouts'
import vueDevtools from 'vite-plugin-vue-devtools'
import ui from '@nuxt/ui/vite'

// BotID's challenge and detection paths, the same ones `botid/nuxt` proxies. Vercel routes them itself, other hosts
// need the proxy or the protected requests fail when the challenge script 404s
const botIdPath = '/149e9513-01fa-4fb0-aad4-566afd725d1b/2d206a39-8ed7-437e-a3be-862e0f06eea3'

// https://vitejs.dev/config/
export default defineConfig({
  plugins: [
    vueRouter({
      dts: 'src/route-map.d.ts'
    }),
    vueLayouts(),
    vueDevtools(),
    vue(),
    ui({
      prose: true,
      ui: {
        colors: {
          primary: 'blue',
          neutral: 'zinc'
        }
      }
    }),
    nitro({
      serverDir: './server',
      routeRules: {
        [`${botIdPath}/a-4-a/c.js`]: { proxy: 'https://api.vercel.com/bot-protection/v1/challenge' },
        [`${botIdPath}/**`]: { proxy: 'https://api.vercel.com/bot-protection/v1/proxy/**', headers: { 'X-Frame-Options': 'SAMEORIGIN' } }
      }
    })
  ]
})
