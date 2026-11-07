import { createApp } from 'vue'
import { createPinia } from 'pinia'

import App from './App.vue'
import { router } from './app/router'
import { setupQuery } from './app/query'
import './styles/main.css'

const app = createApp(App)

app.use(createPinia())
app.use(router)
setupQuery(app)

app.mount('#app')
