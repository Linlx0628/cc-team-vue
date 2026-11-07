<script setup lang="ts">
import { ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'

import { useSessionStore } from '@/stores/session'

const route = useRoute()
const router = useRouter()
const session = useSessionStore()

const password = ref('')
const error = ref('')

function submit(): void {
  // P0 骨架：真实鉴权在 P1 接入 /api/login（httpOnly cookie + CSRF）。
  if (!password.value.trim()) {
    error.value = '请输入管理员口令'
    return
  }
  error.value = ''
  session.signIn('admin')
  const redirect = typeof route.query.redirect === 'string' ? route.query.redirect : '/dashboard'
  void router.push(redirect)
}
</script>

<template>
  <main class="page-centered">
    <section class="card login-card">
      <p class="eyebrow">CC Team</p>
      <h1>管理后台</h1>
      <p class="muted">P0 骨架：鉴权接口将在 P1 接入后端 `/api/login`。</p>
      <form class="stack" @submit.prevent="submit">
        <label class="field">
          <span>管理员口令</span>
          <input
            v-model="password"
            type="password"
            autocomplete="current-password"
            placeholder="••••••••"
          />
        </label>
        <p v-if="error" class="error-text">{{ error }}</p>
        <button class="button-primary" type="submit">登录</button>
      </form>
    </section>
  </main>
</template>

<style scoped>
.login-card {
  width: min(380px, 100%);
}
</style>
