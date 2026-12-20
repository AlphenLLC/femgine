import { createApp } from 'vue'
import { createPinia } from 'pinia'
import App from './App.vue'
import router from './router'
import './styles/main.scss'

// GitHub Pages 404.html yönlendirmesini yakala
const spaRedirect = sessionStorage.getItem('medab_spa_redirect')
if (spaRedirect) {
  sessionStorage.removeItem('medab_spa_redirect')
  window.history.replaceState(null, '', spaRedirect)
}

const app = createApp(App)
const pinia = createPinia()

app.use(pinia)
app.use(router)
app.mount('#app')
