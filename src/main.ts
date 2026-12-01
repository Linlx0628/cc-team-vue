import { createPinia } from 'pinia'
import { createApp } from 'vue'

import App from './App.vue'
import { useThemeStore } from './stores/theme'
import { setupQuery } from './app/query'
import { router } from './app/router'
import { useSessionStore } from './stores/session'
import './styles/main.css'

const app = createApp(App)
const pinia = createPinia()
app.use(pinia)
useThemeStore(pinia)
app.use(router)
setupQuery(app)

useSessionStore().registerUnauthorizedHandler()

app.mount('#app')
