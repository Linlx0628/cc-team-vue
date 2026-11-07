import { defineStore } from 'pinia'
import { computed, ref } from 'vue'

import { ApiError, setUnauthorizedHandler } from '@/api/client'
import { getSessionProbe, login as loginRequest, logout as logoutRequest } from '@/api/endpoints'

export type SessionStatus = 'unknown' | 'authenticated' | 'anonymous'

export const useSessionStore = defineStore('session', () => {
  const status = ref<SessionStatus>('unknown')
  const username = ref('')
  const role = ref('')
  const loading = ref(false)
  const error = ref('')
  let bootstrapped = false

  const authenticated = computed(() => status.value === 'authenticated')

  async function bootstrap(force = false): Promise<void> {
    if (bootstrapped && !force) return
    try {
      // GET /api/session 始终 200：{authenticated,username,authDisabled}。
      const info = await getSessionProbe()
      status.value = info.authenticated === false ? 'anonymous' : 'authenticated'
      username.value = info.authenticated === false ? '' : info.username || 'admin'
      role.value = info.authenticated === false ? '' : 'admin'
    } catch (err) {
      // 401 即未登录；其他错误（网络/后端未就绪）按「已登录」处理，等受保护接口 401 再跳登录。
      if (err instanceof ApiError && err.status === 401) {
        status.value = 'anonymous'
        username.value = ''
      } else {
        status.value = 'authenticated'
      }
    } finally {
      bootstrapped = true
    }
  }

  async function signIn(password: string): Promise<void> {
    loading.value = true
    error.value = ''
    try {
      await loginRequest(password)
      status.value = 'authenticated'
      username.value = 'admin'
      role.value = 'admin'
      bootstrapped = true
    } catch (err) {
      if (err instanceof ApiError) {
        error.value =
          err.status === 429 ? '尝试次数过多，请稍后再试' : err.message || '密码错误，请重试'
      } else {
        error.value = '登录失败，请稍后重试'
      }
      status.value = 'anonymous'
      throw err
    } finally {
      loading.value = false
    }
  }

  async function signOut(): Promise<void> {
    try {
      await logoutRequest()
    } catch {
      // 忽略退出请求失败：本地状态照常清理
    }
    status.value = 'anonymous'
    username.value = ''
    error.value = ''
  }

  function markAnonymous(): void {
    status.value = 'anonymous'
  }

  function registerUnauthorizedHandler(): void {
    setUnauthorizedHandler(() => {
      markAnonymous()
      const current = `${location.pathname}${location.search}`
      if (!location.pathname.startsWith('/login')) {
        location.assign(`/login?redirect=${encodeURIComponent(current)}`)
      }
    })
  }

  return {
    status,
    username,
    role,
    loading,
    error,
    authenticated,
    bootstrap,
    signIn,
    signOut,
    markAnonymous,
    registerUnauthorizedHandler,
  }
})
