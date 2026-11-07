<script setup lang="ts">
import { computed, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'

import { isMockActive } from '@/api/client'
import { useSessionStore } from '@/stores/session'

const route = useRoute()
const router = useRouter()
const session = useSessionStore()

const password = ref('')
const error = ref('')

const mock = isMockActive()
const redirect = computed(() =>
  typeof route.query.redirect === 'string' ? route.query.redirect : '/dashboard/overview',
)

async function submit(): Promise<void> {
  if (!password.value) {
    error.value = '请输入管理员口令'
    return
  }
  error.value = ''
  try {
    await session.signIn(password.value)
    await router.replace(redirect.value)
  } catch {
    error.value = session.error || '密码错误，请重试'
  }
}

function backToUsage(): void {
  void router.push({ name: 'my-usage', params: { section: 'overview' } })
}
</script>

<template>
  <main class="login-page">
    <section class="login-card">
      <div class="login-brand">
        <p class="eyebrow">CC Team · CONTROL PLANE</p>
        <h1>管理后台</h1>
        <p class="login-lead">AI 编码网关 · 虚拟 Key · 配额与点数 · 用量统计</p>
      </div>

      <form class="stack-sm" @submit.prevent="submit">
        <label class="field">
          <span class="label">管理员口令</span>
          <input
            v-model="password"
            class="input"
            type="password"
            autocomplete="current-password"
            placeholder="请输入口令"
            :disabled="session.loading"
            autofocus
          />
        </label>
        <p v-if="error" class="error-text" role="alert">{{ error }}</p>
        <button
          class="btn btn-primary btn-block"
          type="submit"
          :disabled="session.loading"
          style="margin-top: 6px"
        >
          <span v-if="session.loading" class="spinner" aria-hidden="true" />
          {{ session.loading ? '正在登录…' : '登录' }}
        </button>
      </form>

      <div class="notice notice-accent small" style="margin-top: 16px" v-if="mock">
        演示模式：后端未连接，任意非空口令即可登录，所有数据为本地模拟数据。
      </div>

      <div class="row-between small muted" style="margin-top: 16px">
        <span>成员不在这里登录</span>
        <button class="link" type="button" @click="backToUsage">进入我的用量</button>
      </div>
    </section>
  </main>
</template>
