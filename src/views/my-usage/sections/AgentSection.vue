<template>
  <section class="section">
    <article class="card">
      <header class="card-head">
        <div>
          <h2>接入 AI 编码客户端</h2>
          <p class="muted">使用你的虚拟 Key 接入 Claude Code、Codex 或 MCP 客户端</p>
        </div>
        <div class="toolbar">
          <button class="btn ghost sm" @click="copyKey">复制 Key</button>
        </div>
      </header>
      <div class="key-line">
        <span class="muted">虚拟 Key</span>
        <code class="mono">{{ maskKey(vk) }}</code>
        <span v-if="username" class="badge plain">{{ username }}</span>
      </div>
      <p class="notice accent">
        Key 等同于访问凭证，请勿提交到代码仓库或公开分享；泄露后请联系管理员在「用户管理」中重置。
      </p>

      <div class="tabs">
        <button
          v-for="tab in tabs"
          :key="tab.key"
          class="tab"
          :class="{ 'is-active': activeTab === tab.key }"
          @click="activeTab = tab.key"
        >
          {{ tab.label }}
        </button>
      </div>

      <template v-if="activeTab !== 'mcp'">
        <div class="toolbar">
          <div class="seg">
            <button class="seg-btn" :class="{ 'is-active': !win }" @click="win = false">
              macOS / Linux
            </button>
            <button class="seg-btn" :class="{ 'is-active': win }" @click="win = true">
              Windows
            </button>
          </div>
          <button class="btn ghost sm" @click="loadScript" :disabled="scriptQuery.isFetching.value">
            {{ scriptQuery.isFetching.value ? '生成中…' : '生成安装脚本' }}
          </button>
          <button v-if="script" class="btn ghost sm" @click="copyScript">复制脚本</button>
          <button v-if="script" class="btn ghost sm" @click="downloadScript">下载脚本</button>
        </div>
        <p v-if="scriptQuery.isError.value" class="notice bad">
          {{ (scriptQuery.error.value as Error)?.message }}
        </p>
        <pre v-if="script" class="code-block">{{ script }}</pre>
        <p v-else class="muted">
          脚本会把本机 Claude Code / Codex 的代理地址指向 CC Team 并写入虚拟
          Key，执行前可先阅读内容。
        </p>
      </template>

      <template v-else>
        <p class="muted">把以下 JSON 合并到 MCP 客户端配置中（URL 与 Key 按实际部署调整）：</p>
        <pre class="code-block">{{ mcpConfig }}</pre>
        <div class="toolbar">
          <button class="btn ghost sm" @click="copyText(mcpConfig)">复制配置</button>
        </div>
      </template>
    </article>
  </section>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue'
import { useQuery } from '@tanstack/vue-query'

import { getSetupScript } from '@/api/endpoints'
import { copyText, downloadText } from '@/utils/browser'
import { maskKey } from '@/utils/format'

const props = defineProps<{ vk: string; username?: string }>()

const tabs = [
  { key: 'claude', label: 'Claude Code' },
  { key: 'codex', label: 'Codex' },
  { key: 'mcp', label: 'MCP' },
] as const
const activeTab = ref<'claude' | 'codex' | 'mcp'>('claude')
const win = ref(false)
const scriptRequested = ref(false)

const scriptQuery = useQuery({
  queryKey: ['setup-script', activeTab, win, props.vk],
  queryFn: () =>
    getSetupScript(activeTab.value === 'codex' ? 'codex' : 'claude', win.value, props.vk),
  enabled: computed(() => scriptRequested.value && activeTab.value !== 'mcp'),
})

const script = computed(() =>
  scriptQuery.data.value && typeof scriptQuery.data.value === 'string'
    ? scriptQuery.data.value
    : '',
)

const mcpConfig = computed(() =>
  JSON.stringify(
    {
      mcpServers: {
        'cc-team': {
          url: `${typeof window !== 'undefined' ? window.location.origin : 'http://127.0.0.1:6789'}/mcp`,
          headers: { Authorization: `Bearer ${props.vk}` },
        },
      },
    },
    null,
    2,
  ),
)

function loadScript(): void {
  scriptRequested.value = true
  void scriptQuery.refetch()
}

async function copyKey(): Promise<void> {
  await copyText(props.vk)
}

async function copyScript(): Promise<void> {
  if (script.value) await copyText(script.value)
}

function downloadScript(): void {
  if (!script.value) return
  const name = activeTab.value === 'codex' ? 'codex-setup.sh' : 'claude-setup.sh'
  downloadText(name, script.value)
}
</script>

<style scoped>
.key-line {
  display: flex;
  align-items: center;
  gap: 10px;
  margin: 12px 0;
}
.code-block {
  background: var(--surface-subtle);
  border: 1px solid var(--border);
  border-radius: 8px;
  padding: 14px;
  overflow: auto;
  max-height: 420px;
  font-family: var(--font-mono);
  font-size: 12px;
  line-height: 1.55;
  white-space: pre-wrap;
  word-break: break-all;
}
</style>
