import { createPinia } from 'pinia'
import { createApp } from 'vue'

import App from './App.vue'
import { setupQuery } from './app/query'
import { router } from './app/router'
import { useSessionStore } from './stores/session'
import './styles/main.css'

const app = createApp(App)
app.use(createPinia())
app.use(router)
setupQuery(app)

useSessionStore().registerUnauthorizedHandler()

app.mount('#app')
