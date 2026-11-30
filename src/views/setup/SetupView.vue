<template>
  <div class="public-page">
    <header class="public-head">
      <div>
        <p class="brand-line">CC TEAM · CONTROL</p>
        <h1>接入指南</h1>
        <p class="muted">
          把 Claude Code、Codex 或支持 MCP 的客户端指向 CC Team 网关，使用团队虚拟 Key 与配额。
        </p>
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
        <div class="fields-row">
          <label class="field" style="flex: 1; min-width: 220px">
            <span>网关地址（Host）</span>
            <input
              v-model="hostInput"
              class="input mono-sm"
              placeholder="https://cc-team.example.com"
              @change="commitHost"
            />
          </label>
          <label class="field" style="flex: 1; min-width: 220px">
            <span>虚拟 Key</span>
            <input
              v-model="vkInput"
              class="input mono-sm"
              placeholder="jx-xxxxxxxx（在管理后台「用户管理 / 方案成员」中获取）"
              @keyup.enter="requestScripts"
            />
          </label>
          <button
            class="btn btn-sm btn-primary"
            type="button"
            :disabled="shQuery.isFetching.value || psQuery.isFetching.value"
            @click="requestScripts"
          >
            {{ generating ? '生成中…' : '生成安装脚本' }}
          </button>
        </div>
        <p class="small muted">
          网关地址用于展示手动配置与一键接入链接；安装脚本由当前访问的 CC Team 服务生成。
        </p>

        <p v-if="hostError" class="notice bad">{{ hostError }}</p>

        <div v-if="stateBanner" class="notice" :class="stateBanner.tone">
          <strong>{{ stateBanner.title }}</strong>
          <span>{{ stateBanner.detail }}</span>
        </div>

        <div v-if="oneClickUrl" class="notice accent">
          一键接入地址：<RouterLink :to="`/setup/${vkInput.trim()}`" class="mono-sm">{{
            oneClickUrl
          }}</RouterLink>
          · 该地址无需登录，可直接分享给成员。
        </div>

        <template v-if="hasAnyScript">
          <div class="seg" style="align-self: flex-start">
            <button
              v-for="mode in scriptModes"
              :key="mode.key"
              class="seg-btn"
              :class="{ 'is-active': scriptMode === mode.key }"
              @click="scriptMode = mode.key"
            >
              {{ mode.label }}
            </button>
          </div>

          <div v-if="scriptMode === 'script'" class="grid-2">
            <article class="script-card">
              <header class="row-between">
                <h2>macOS / Linux</h2>
                <div class="row" style="gap: 6px">
                  <button class="btn btn-xs" type="button" @click="copy(shScript)">复制</button>
                  <button class="btn btn-xs" type="button" @click="download(shScript, 'sh')">
                    下载 .sh
                  </button>
                </div>
              </header>
              <pre class="code-block">{{ shScript }}</pre>
            </article>
            <article class="script-card">
              <header class="row-between">
                <h2>Windows（PowerShell）</h2>
                <div class="row" style="gap: 6px">
                  <button class="btn btn-xs" type="button" @click="copy(psScript)">复制</button>
                  <button class="btn btn-xs" type="button" @click="download(psScript, 'ps1')">
                    下载 .ps1
                  </button>
                </div>
              </header>
              <pre class="code-block">{{ psScript }}</pre>
            </article>
          </div>

          <div v-else-if="scriptMode === 'manual'" class="stack">
            <h2 style="margin: 8px 0 0">手动配置</h2>
            <p class="small muted">
              不运行脚本时，可手动写入以下配置；把 Key 换成自己的虚拟 Key 即可。
            </p>
            <pre class="code-block">{{ manualCliConfig }}</pre>
            <pre class="code-block">{{ manualFileConfig }}</pre>
            <div class="toolbar">
              <button class="btn ghost sm" type="button" @click="copy(manualFileConfig)">
                复制配置文件内容
              </button>
              <RouterLink to="/my-usage/agent" class="btn ghost sm"
                >在「我的用量 → Agent」中获取 →</RouterLink
              >
            </div>
          </div>

          <div v-else class="stack">
            <h2 style="margin: 8px 0 0">cc-switch 导入</h2>
            <p class="small muted">
              使用 cc-switch 管理多套配置时，可导入以下配置。保存后在 cc-switch 中切换到 「CC
              Team」即可。
            </p>
            <pre class="code-block">{{ ccSwitchConfig }}</pre>
            <div class="toolbar">
              <button class="btn ghost sm" type="button" @click="copy(ccSwitchConfig)">
                复制 cc-switch 配置
              </button>
            </div>
            <p class="small muted">
              如果 cc-switch 版本不支持导入，可手动新增供应商：API 地址填
              <code class="mono-sm">{{ baseUrl }}/v1</code>，密钥填虚拟 Key。
            </p>
          </div>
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

<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useQuery } from '@tanstack/vue-query'
import { useRoute } from 'vue-router'

import { getSetupScript } from '@/api/endpoints'
import { ApiError } from '@/api/client'
import { useUiStore } from '@/stores/ui'
import { copyText, downloadText } from '@/utils/browser'
import { todayBJ } from '@/utils/time'

const route = useRoute()
const ui = useUiStore()

type Kind = 'claude' | 'codex'
type ScriptMode = 'script' | 'manual' | 'cc-switch'

const kind = ref<Kind>('claude')
const scriptMode = ref<ScriptMode>('script')
const vkInput = ref(typeof route.params.vk === 'string' ? route.params.vk : '')

const HOST_KEY = 'cc-team-setup-host'
const hostInput = ref(readHost())
const hostError = ref('')
const baseUrl = computed(() => normalizeHost(hostInput.value) || defaultOrigin())

const tabs = [
  { key: 'claude' as const, label: 'Claude Code', hint: 'Anthropic Messages 协议 · /v1' },
  { key: 'codex' as const, label: 'Codex', hint: 'OpenAI Responses 协议 · /v1/responses' },
]

const scriptModes: { key: ScriptMode; label: string }[] = [
  { key: 'script', label: '一键脚本' },
  { key: 'manual', label: '手动配置' },
  { key: 'cc-switch', label: 'cc-switch' },
]

const requested = ref(false)

const queryCommon = {
  enabled: computed(() => requested.value && vkInput.value.trim().length > 0),
  staleTime: 60_000,
  retry: false,
}

const shQuery = useQuery({
  queryKey: computed(() => ['setup-script', kind.value, false, vkInput.value]),
  queryFn: () => getSetupScript(kind.value, false, vkInput.value.trim()),
  ...queryCommon,
})
const psQuery = useQuery({
  queryKey: computed(() => ['setup-script', kind.value, true, vkInput.value]),
  queryFn: () => getSetupScript(kind.value, true, vkInput.value.trim()),
  ...queryCommon,
})

const shScript = computed(() => (typeof shQuery.data.value === 'string' ? shQuery.data.value : ''))
const psScript = computed(() => (typeof psQuery.data.value === 'string' ? psQuery.data.value : ''))
const hasAnyScript = computed(() => Boolean(shScript.value || psScript.value))
const generating = computed(() => shQuery.isFetching.value || psQuery.isFetching.value)

/** 两态横幅：Key 无效 / Key 有效但尚未分配方案（或生成失败）。 */
const stateBanner = computed<{ tone: string; title: string; detail: string } | null>(() => {
  const errors = [shQuery.error.value, psQuery.error.value].filter(Boolean) as unknown[]
  if (errors.length === 0) return null
  const first = errors[0]
  const status = first instanceof ApiError ? first.status : 0
  const message = first instanceof Error ? first.message : String(first)
  if (status === 401 || status === 403) {
    return {
      tone: 'bad',
      title: '虚拟 Key 无效',
      detail: '请确认 Key 未过期、未被禁用；如刚被重置，请使用新的 Key。',
    }
  }
  if (status === 404) {
    return {
      tone: 'warn',
      title: '该 Key 尚未分配方案',
      detail: message || '请联系管理员在「用户管理 / 方案成员」中为该 Key 分配方案后再试。',
    }
  }
  return { tone: 'bad', title: '脚本生成失败', detail: message }
})

const manualCliConfig = computed(() => {
  if (kind.value === 'claude') {
    return `# 方式一：环境变量（写入 ~/.zshrc 或 ~/.bashrc）\nexport ANTHROPIC_BASE_URL="${baseUrl.value}/v1"\nexport ANTHROPIC_AUTH_TOKEN="${vkInput.value}"`
  }
  return `# 方式一：环境变量（写入 ~/.zshrc 或 ~/.bashrc）\nexport CC_TEAM_KEY="${vkInput.value}"\n# Codex 使用 ~/.codex/config.toml 指向 ${baseUrl.value}/v1（见下方配置）`
})

const manualFileConfig = computed(() => {
  if (kind.value === 'claude') {
    return [
      '// ~/.claude/settings.json',
      '{',
      '  "env": {',
      `    "ANTHROPIC_BASE_URL": "${baseUrl.value}/v1",`,
      `    "ANTHROPIC_AUTH_TOKEN": "${vkInput.value}"`,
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

const ccSwitchConfig = computed(() =>
  JSON.stringify(
    {
      providers: [
        {
          name: 'CC Team · Claude Code',
          type: 'claude',
          apiBaseUrl: `${baseUrl.value}/v1`,
          apiKey: vkInput.value,
        },
        {
          name: 'CC Team · Codex',
          type: 'codex',
          apiBaseUrl: `${baseUrl.value}/v1`,
          apiKey: vkInput.value,
        },
      ],
      active: 'CC Team · Claude Code',
    },
    null,
    2,
  ),
)

const oneClickUrl = computed(() =>
  vkInput.value.trim() ? `${baseUrl.value}/setup/${vkInput.value.trim()}` : '',
)

function readHost(): string {
  if (typeof window === 'undefined') return ''
  const saved = localStorage.getItem(HOST_KEY)
  if (saved) return saved
  return defaultOrigin()
}

function defaultOrigin(): string {
  return typeof window === 'undefined' ? 'http://127.0.0.1:6789' : window.location.origin
}

function normalizeHost(value: string): string {
  const trimmed = (value || '').trim()
  if (!trimmed) return ''
  try {
    const url = new URL(trimmed)
    if (!/^https?:$/.test(url.protocol)) return ''
    return url.origin + url.pathname.replace(/\/$/, '')
  } catch {
    return ''
  }
}

function commitHost(): void {
  const normalized = normalizeHost(hostInput.value)
  if (!normalized) {
    hostError.value = '网关地址需为 http(s):// 开头的合法地址'
    return
  }
  hostError.value = ''
  hostInput.value = normalized
  if (typeof window !== 'undefined') localStorage.setItem(HOST_KEY, normalized)
}

function requestScripts(): void {
  if (!vkInput.value.trim()) {
    ui.toast('请先填写虚拟 Key', 'error')
    return
  }
  const hostCheck = normalizeHost(hostInput.value)
  if (!hostCheck) {
    hostError.value = '网关地址需为 http(s):// 开头的合法地址'
    return
  }
  commitHost()
  requested.value = true
  void shQuery.refetch()
  void psQuery.refetch()
}

async function copy(text: string): Promise<void> {
  if (!text) return
  const ok = await copyText(text)
  ui.toast(ok ? '已复制到剪贴板' : '复制失败，请手动选择复制', ok ? 'ok' : 'error')
}

function download(content: string, suffix: 'sh' | 'ps1'): void {
  if (!content) return
  downloadText(`cc-team-${kind.value}-setup-${todayBJ()}.${suffix}`, content)
}

// 首次进入 /setup/:vk 自动生成一次。
watch(
  () => route.params.vk,
  (value) => {
    if (typeof value === 'string' && value) {
      vkInput.value = value
      requestScripts()
    }
  },
  { immediate: true },
)

// 兼容旧数据：host 记录为空则回填当前 origin。
if (!readHost()) {
  hostInput.value = defaultOrigin()
}
</script>

<style scoped>
.public-page {
  max-width: 1080px;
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
.fields-row {
  display: flex;
  gap: 10px;
  flex-wrap: wrap;
  align-items: flex-end;
}
.grid-2 {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 14px;
}
@media (max-width: 900px) {
  .grid-2 {
    grid-template-columns: minmax(0, 1fr);
  }
}
.script-card {
  border: 1px solid var(--border);
  border-radius: 10px;
  padding: 12px;
  background: var(--surface);
  display: flex;
  flex-direction: column;
  gap: 8px;
}
.script-card h2 {
  margin: 0;
  font-size: 14px;
}
.code-block {
  background: var(--surface-subtle);
  border: 1px solid var(--border);
  border-radius: 8px;
  padding: 14px;
  overflow: auto;
  max-height: 360px;
  font-family: var(--font-mono);
  font-size: 12px;
  line-height: 1.55;
  white-space: pre-wrap;
  word-break: break-all;
  margin: 0;
}
.public-foot {
  display: flex;
  justify-content: space-between;
  gap: 12px;
}
.mono-sm {
  font-family: var(--font-mono);
  font-size: 12px;
}
</style>
