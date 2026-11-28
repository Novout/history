import { createApp } from 'vue'
import { createPinia } from 'pinia'
import { ProviderPlugin } from 'vue-directive-providers'
import Toast, { POSITION } from 'vue-toastification'
import 'uno.css'
import './reset.css'
import 'vue-toastification/dist/index.css'
import App from './App.vue'
import { registerSW } from 'virtual:pwa-register'

// autoUpdate: when a new version is deployed the service worker takes over
// and the page reloads by itself
registerSW({ immediate: true })

createApp(App)
  .use(createPinia())
  .use(ProviderPlugin)
  .use(Toast, {
    position: POSITION.TOP_CENTER,
    timeout: 5000,
  })
  .mount('#app')
