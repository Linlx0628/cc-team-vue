<script setup lang="ts">
import { computed, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'

import { isMockActive } from '@/api/client'
import BrandMark from '@/components/brand/BrandMark.vue'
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
    <section class="login-hero">
      <div>
        <div class="hero-brand">
          <BrandMark :size="36" inverse />
          <span class="hero-brand-text">
            <b>CC-Team</b>
            <small>AI网关系统</small>
          </span>
        </div>
        <p class="eyebrow">AI GATEWAY · CONTROL PLANE</p>
        <h1>一个网关，<br />管好团队的 AI 编码用量。</h1>
        <p>
          Claude Code 与 Codex 共用同一套虚拟
          Key、配额与点数体系；峰值调度、失败切换、缓存对齐与代码评审 都在这里完成，上游真实 Key
          永远不出机器。
        </p>
        <div class="hero-tags">
          <span>双协议代理</span>
          <span>峰谷配额</span>
          <span>点数预算</span>
          <span>代码评审</span>
          <span>用量看板</span>
        </div>
      </div>
      <div class="hero-foot">北京时间 · UTC+8 ｜ 单管理员控制面 ｜ 数据本地留存</div>
    </section>

    <div class="login-form-wrap">
      <section class="login-card">
        <div class="login-brand">
          <p class="eyebrow">管理员登录</p>
          <h1>欢迎回来</h1>
          <p class="login-lead">输入管理员口令进入控制面。</p>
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
            {{ session.loading ? '正在登录…' : '登录控制面' }}
          </button>
        </form>

        <div class="notice notice-accent small" style="margin-top: 16px" v-if="mock">
          演示模式：后端未连接，任意非空口令即可登录，所有数据为本地模拟数据。
        </div>

        <div class="login-meta">
          <span>成员不在这里登录</span>
          <button class="link" type="button" @click="backToUsage">进入我的用量 →</button>
        </div>
      </section>
    </div>
  </main>
</template>
