<script setup lang="ts">
import { useQuery } from '@tanstack/vue-query'
import { computed, ref } from 'vue'
import { useRoute } from 'vue-router'

import { getSetupScript } from '@/api/endpoints'
import { useUiStore } from '@/stores/ui'
import { copyText, downloadText } from '@/utils/browser'

const route = useRoute()
const ui = useUiStore()

type Kind = 'claude' | 'codex'

const kind = ref<Kind>('claude')
const win = ref(false)
const vkInput = ref(typeof route.params.vk === 'string' ? route.params.vk : '')
const requested = ref(Boolean(vkInput.value))

const query = useQuery({
  queryKey: computed(() => ['setup-script', kind.value, win.value, vkInput.value]),
  queryFn: () => getSetupScript(kind.value, win.value, vkInput.value),
  enabled: computed(() => requested.value && vkInput.value.trim().length > 0),
  staleTime: 60_000,
})

const script = computed(() => query.data.value ?? '')
const baseUrl = computed(() => (typeof window === 'undefined' ? '' : window.location.origin))

const tabs = [
  { key: 'claude' as const, label: 'Claude Code', hint: 'Anthropic Messages 协议 · /v1' },
  { key: 'codex' as const, label: 'Codex', hint: 'OpenAI Responses 协议 · /v1/responses' },
]

const title = computed(() => (kind.value === 'claude' ? 'Claude Code 接入' : 'Codex 接入'))

const manualConfig = computed(() => {
  if (kind.value === 'claude') {
    return [
      '# ~/.claude/settings.json',
      '{',
      '  "env": {',
      `    "ANTHROPIC_BASE_URL": "${baseUrl.value}/v1",`,
      '    "ANTHROPIC_AUTH_TOKEN": "<你的虚拟 Key>"',
      '  }',
      '}',
    ].join('\n')
  }
  return [
    '# ~/.codex/config.toml',
    'model_provider = "cc-team"',
    '',
    '[model_providers.cc-team]',
    `base_url = "${baseUrl.value}/v1"`,
    'wire_api = "responses"',
    'env_key = "CC_TEAM_KEY"',
  ].join('\n')
})

const oneClickUrl = computed(() => (vkInput.value ? `${baseUrl.value}/setup/${vkInput.value}` : ''))

async function copy(text: string): Promise<void> {
  const ok = await copyText(text)
  ui.toast(ok ? '已复制到剪贴板' : '复制失败，请手动选择复制', ok ? 'ok' : 'error')
}

function requestScript(): void {
  if (!vkInput.value.trim()) {
    ui.toast('请先填写虚拟 Key', 'error')
    return
  }
  requested.value = true
  void query.refetch()
}

function download(): void {
  if (!script.value) return
  downloadText(`cc-team-${kind.value}-setup.${win.value ? 'ps1' : 'sh'}`, script.value)
}
</script>

<template>
  <div class="public-page">
    <header class="public-head">
      <div>
        <p class="brand-line">CC TEAM · CONTROL</p>
        <h1>接入指南</h1>
        <p class="muted">把 Claude Code 或 Codex 指向 CC Team 网关，使用团队虚拟 Key 与配额。</p>
      </div>
      <RouterLink class="btn btn-sm" to="/my-usage/overview">我的用量</RouterLink>
    </header>

    <section class="card">
      <div class="tabs" role="tablist">
        <button
          v-for="tab in tabs"
          :key="tab.key"
          type="button"
          class="tab"
          :class="{ 'is-active': kind === tab.key }"
          role="tab"
          :aria-selected="kind === tab.key"
          @click="kind = tab.key"
        >
          {{ tab.label }}
          <small>{{ tab.hint }}</small>
        </button>
      </div>

      <div class="stack" style="margin-top: 16px">
        <div class="row" style="gap: 10px; flex-wrap: wrap; align-items: flex-end">
          <label class="field" style="flex: 1; min-width: 260px">
            <span>虚拟 Key</span>
            <input
              v-model="vkInput"
              class="input mono-sm"
              placeholder="jx-xxxxxxxx（在管理后台「用户管理 / 方案成员」中获取）"
            />
          </label>
          <div class="row" style="gap: 6px">
            <div class="seg">
              <button
                type="button"
                class="seg-item"
                :class="{ 'is-active': !win }"
                @click="win = false"
              >
                macOS / Linux
              </button>
              <button
                type="button"
                class="seg-item"
                :class="{ 'is-active': win }"
                @click="win = true"
              >
                Windows
              </button>
            </div>
            <button
              class="btn btn-sm btn-primary"
              type="button"
              :disabled="query.isFetching.value"
              @click="requestScript"
            >
              {{ query.isFetching.value ? '生成中…' : '生成安装脚本' }}
            </button>
          </div>
        </div>

        <div v-if="oneClickUrl" class="notice accent">
          一键接入地址：<RouterLink :to="`/setup/${vkInput}`" class="mono-sm">{{
            oneClickUrl
          }}</RouterLink>
          · 该地址无需登录，可分享给成员。
        </div>

        <div v-if="query.isError.value" class="notice bad">
          脚本生成失败：{{ query.error.value?.message }}
        </div>
        <div
          v-if="requested && !script && query.isPending.value"
          class="skeleton"
          style="height: 180px"
        />

        <template v-if="script">
          <div class="row-between">
            <h2 style="margin: 0">{{ title }} · 一键脚本</h2>
            <div class="row" style="gap: 6px">
              <button class="btn btn-xs" type="button" @click="copy(script)">复制脚本</button>
              <button class="btn btn-xs" type="button" @click="download">下载脚本</button>
            </div>
          </div>
          <pre class="code-block">{{ script }}</pre>
          <p class="small muted">
            脚本会写入对应客户端的配置并自动备份原文件；安装前请确认 Key 未过期。执行方式：
            <code>{{ win ? 'PowerShell 中运行 .ps1' : 'bash 脚本' }}</code>
          </p>
        </template>

        <template v-else>
          <h2 style="margin: 8px 0 0">手动配置</h2>
          <p class="small muted">填写虚拟 Key 后点击「生成安装脚本」，或按以下方式手动配置。</p>
          <pre class="code-block">{{ manualConfig }}</pre>
        </template>

        <div class="divider" />

        <h2 style="margin: 0">接入说明</h2>
        <ul class="small muted" style="line-height: 1.9; padding-left: 18px">
          <li>
            Claude Code 使用 Anthropic Messages 协议：网关路径 <code>/v1</code>，请求最终转发到
            <code>/v1/messages</code>。
          </li>
          <li>
            Codex 使用 OpenAI Responses 协议：网关路径 <code>/v1</code>，请求最终转发到
            <code>/v1/responses</code>。
          </li>
          <li>
            虚拟 Key 由管理员在「设置 → 用户管理 / 方案成员」中分配，按方案配额、点数与倍率计费。
          </li>
          <li>
            用量实时计入「我的用量」，配额或点数用尽后请求会被拒绝（429），可申请加量或联系管理员。
          </li>
          <li>全部时间口径为北京时间（UTC+8）。</li>
        </ul>
      </div>
    </section>

    <footer class="public-foot small muted">
      CC Team · AI 编码网关与管理后台
      <RouterLink to="/login">管理员登录</RouterLink>
    </footer>
  </div>
</template>

<style scoped>
.public-page {
  max-width: 980px;
  margin: 0 auto;
  padding: 40px 24px 64px;
  display: flex;
  flex-direction: column;
  gap: 20px;
}
.public-head {
  display: flex;
  justify-content: space-between;
  align-items: flex-start;
  gap: 16px;
}
.public-head h1 {
  margin: 4px 0 6px;
  font-size: 26px;
  letter-spacing: -0.01em;
}
.brand-line {
  margin: 0;
  font-size: 11px;
  letter-spacing: 0.18em;
  color: var(--dim);
}
.tabs {
  display: flex;
  gap: 8px;
  flex-wrap: wrap;
}
.tab {
  display: flex;
  flex-direction: column;
  gap: 2px;
  padding: 10px 16px;
  border: 1px solid var(--border);
  background: var(--surface);
  color: var(--text);
  cursor: pointer;
  border-radius: 8px;
  font-size: 14px;
  text-align: left;
}
.tab small {
  color: var(--dim);
  font-size: 11px;
}
.tab.is-active {
  border-color: var(--accent);
  background: var(--accent-soft);
}
.code-block {
  margin: 0;
  padding: 14px 16px;
  background: #17171a;
  color: #e8e8e3;
  border-radius: 8px;
  font-family: var(--font-mono);
  font-size: 12px;
  line-height: 1.7;
  white-space: pre-wrap;
  word-break: break-all;
  max-height: 340px;
  overflow: auto;
}
.public-foot {
  display: flex;
  justify-content: space-between;
  border-top: 1px solid var(--border);
  padding-top: 14px;
}
</style>
