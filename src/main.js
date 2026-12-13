import { createApp } from 'vue'
import { createPinia } from 'pinia'
import '@fontsource/bodoni-moda/400.css'
import '@fontsource/bodoni-moda/500.css'
import '@fontsource/jost/400.css'
import '@fontsource/jost/500.css'
import '@fontsource/jost/600.css'
import './styles/base.css'
import App from './App.vue'
import router from './router'
import { setUnauthorizedHandler } from './api/http'
import { useAuthStore } from './stores/auth'

const app = createApp(App)
const pinia = createPinia()
app.use(pinia)
app.use(router)

// Cualquier 401 dentro de la aplicación significa que el token ya no sirve
setUnauthorizedHandler(() => {
  const current = router.currentRoute.value
  if (current.matched.length === 0 || current.meta.public) return
  useAuthStore(pinia).clear()
  router.push({ name: 'login', query: { motivo: 'expirada' } })
})

app.mount('#app')
