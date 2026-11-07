import { defineStore } from 'pinia'
import { ref } from 'vue'

export const useSessionStore = defineStore('session', () => {
  const authenticated = ref(false)
  const username = ref('')

  function signIn(name: string): void {
    authenticated.value = true
    username.value = name
  }

  function signOut(): void {
    authenticated.value = false
    username.value = ''
  }

  return { authenticated, username, signIn, signOut }
})
