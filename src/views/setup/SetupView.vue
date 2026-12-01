<template>
  <div class="public-page">
    <header class="public-head">
      <div>
        <p class="brand-line">CC TEAM · CONTROL</p>
        <h1>接入指南</h1>
        <p class="page-sub">
          按三步把 Claude Code 或 Codex 指向 CC-Team AI网关系统：选择客户端、复制 Key
          与命令、发送测试请求。
        </p>
      </div>
      <RouterLink class="btn btn-sm" to="/my-usage/overview">查看我的用量</RouterLink>
    </header>

    <ol class="steps" aria-label="接入步骤">
      <li v-for="(step, index) in stepMeta" :key="step.title">
        <span class="step-no" aria-hidden="true">{{ index + 1 }}</span>
        <span class="step-copy">
          <strong>{{ step.title }}</strong>
          <span>{{ step.desc }}</span>
        </span>
      </li>
    </ol>

    <section class="card step-card" aria-labelledby="setup-step-1">
      <header class="step-head">
        <span class="step-no" aria-hidden="true">1</span>
        <div class="step-heading">
          <h2 id="setup-step-1">选择客户端</h2>
          <p class="card-hint">选择正在使用的客户端，后续命令会按对应协议生成。</p>
        </div>
        <span class="badge badge-plain">{{ activeClientLabel }}</span>
      </header>
      <div class="step-body">
        <div class="client-grid" role="radiogroup" aria-label="选择客户端">
          <button
            v-for="tab in tabs"
            :key="tab.key"
            type="button"
            class="client-option"
            :class="{ on: kind === tab.key }"
            role="radio"
            :aria-checked="kind === tab.key"
            @click="kind = tab.key"
          >
            <span class="client-name">{{ tab.label }}</span>
            <span class="client-hint">{{ tab.hint }}</span>
            <span class="client-protocol">{{ tab.protocol }}</span>
          </button>
        </div>
        <p class="card-hint">切换客户端不会清空已填写的 Key，重新生成命令即可。</p>
      </div>
    </section>

    <section class="card step-card" aria-labelledby="setup-step-2">
      <header class="step-head">
        <span class="step-no" aria-hidden="true">2</span>
        <div class="step-heading">
          <h2 id="setup-step-2">复制 Key 与命令</h2>
          <p class="card-hint">确认网关地址并填入虚拟 Key，生成安装脚本或手动配置。</p>
        </div>
      </header>
      <div class="step-body">
        <div class="cred-grid">
          <label class="field">
            <span>网关地址（Host）</span>
            <input
              v-model="hostInput"
              class="input mono-sm"
              placeholder="https://cc-team.example.com"
              @change="commitHost"
            />
          </label>
          <div class="field">
            <span>虚拟 Key</span>
            <div class="key-row">
              <input
                id="setup-vk"
                v-model="vkInput"
                class="input mono-sm"
                placeholder="jx-xxxxxxxx"
                aria-label="虚拟 Key"
                @keyup.enter="requestScripts"
              />
              <button
                class="btn btn-ghost"
                type="button"
                :disabled="!vkInput.trim()"
                @click="copy(vkInput.trim())"
              >
                复制
              </button>
            </div>
          </div>
        </div>

        <div class="action-row">
          <button
            class="btn btn-primary"
            type="button"
            :disabled="generating"
            @click="requestScripts"
          >
            {{ generating ? '生成中…' : '生成安装命令' }}
          </button>
          <span class="card-hint">
            网关地址用于生成手动配置与一键链接；脚本由当前 CC-Team AI网关系统生成，Key 不会上传。
          </span>
        </div>

        <p v-if="hostError" class="notice notice-bad">{{ hostError }}</p>

        <div v-if="stateBanner" class="notice" :class="stateBanner.tone">
          <strong>{{ stateBanner.title }}</strong>
          <span>{{ stateBanner.detail }}</span>
        </div>

        <div v-if="oneClickUrl" class="notice notice-accent one-click">
          <strong>一键接入地址</strong>
          <RouterLink :to="`/setup/${vkInput.trim()}`" class="mono-sm one-click-link">{{
            oneClickUrl
          }}</RouterLink>
          <span>该地址无需登录，可直接分享给成员。</span>
        </div>

        <template v-if="hasAnyScript">
          <div class="mode-bar">
            <div class="seg" role="group" aria-label="配置方式">
              <button
                v-for="mode in scriptModes"
                :key="mode.key"
                type="button"
                :class="{ on: scriptMode === mode.key }"
                @click="scriptMode = mode.key"
              >
                {{ mode.label }}
              </button>
            </div>
            <span class="card-hint">
              {{
                scriptMode === 'script'
                  ? '脚本会写入客户端配置，执行前可先阅读内容。'
                  : scriptMode === 'manual'
                    ? '不运行脚本时，可手动写入以下配置。'
                    : '使用 cc-switch 管理多套配置时可直接导入。'
              }}
            </span>
          </div>

          <div v-if="scriptMode === 'script'" class="script-grid">
            <article class="script-card">
              <header class="script-head">
                <h3>macOS / Linux</h3>
                <div class="script-actions">
                  <button class="btn btn-xs" type="button" @click="copy(shScript)">复制</button>
                  <button class="btn btn-xs" type="button" @click="download(shScript, 'sh')">
                    下载 .sh
                  </button>
                </div>
              </header>
              <pre class="code-block">{{ shScript }}</pre>
            </article>
            <article class="script-card">
              <header class="script-head">
                <h3>Windows（PowerShell）</h3>
                <div class="script-actions">
                  <button class="btn btn-xs" type="button" @click="copy(psScript)">复制</button>
                  <button class="btn btn-xs" type="button" @click="download(psScript, 'ps1')">
                    下载 .ps1
                  </button>
                </div>
              </header>
              <pre class="code-block">{{ psScript }}</pre>
            </article>
          </div>

          <div v-else-if="scriptMode === 'manual'" class="output-block">
            <div class="output-head">
              <h3>手动配置</h3>
              <span class="card-hint">把 Key 换成自己的虚拟 Key 后写入对应文件</span>
            </div>
            <p class="code-label">环境变量（~/.zshrc 或 ~/.bashrc）</p>
            <pre class="code-block">{{ manualCliConfig }}</pre>
            <p class="code-label">客户端配置文件</p>
            <pre class="code-block">{{ manualFileConfig }}</pre>
            <div class="action-row">
              <button class="btn btn-sm" type="button" @click="copy(manualFileConfig)">
                复制配置文件
              </button>
              <RouterLink to="/my-usage/agent" class="btn btn-ghost btn-sm">
                在「我的用量 · Agent」中获取 →
              </RouterLink>
            </div>
          </div>

          <div v-else class="output-block">
            <div class="output-head">
              <h3>cc-switch 导入</h3>
              <span class="card-hint">保存后在 cc-switch 中切换到「CC Team」</span>
            </div>
            <pre class="code-block">{{ ccSwitchConfig }}</pre>
            <div class="action-row">
              <button class="btn btn-sm" type="button" @click="copy(ccSwitchConfig)">
                复制 cc-switch 配置
              </button>
            </div>
            <p class="card-hint">
              如果 cc-switch 版本不支持导入，可手动新增供应商：API 地址填
              <code class="mono-sm">{{ baseUrl }}/v1</code>，密钥填虚拟 Key。
            </p>
          </div>
        </template>
      </div>
    </section>

    <section class="card step-card" aria-labelledby="setup-step-3">
      <header class="step-head">
        <span class="step-no" aria-hidden="true">3</span>
        <div class="step-heading">
          <h2 id="setup-step-3">验证接入</h2>
          <p class="card-hint">发送一条测试请求，并回到用量页确认请求与 Token 已计入。</p>
        </div>
      </header>
      <div class="step-body">
        <ol class="verify-list">
          <li>
            <div class="verify-copy">
              <strong>运行测试请求</strong>
              <p class="card-hint">{{ verifyHint }}</p>
            </div>
            <div class="verify-command">
              <pre class="code-block command-block">{{ verifyCommand }}</pre>
              <button class="btn btn-sm" type="button" @click="copy(verifyCommand)">复制</button>
            </div>
          </li>
          <li>
            <div class="verify-copy">
              <strong>确认计量</strong>
              <p class="card-hint">
                打开
                <RouterLink class="link" to="/my-usage/overview">我的用量 · 概览</RouterLink>
                查看今日请求数、Token 与缓存是否增长。
              </p>
            </div>
          </li>
          <li>
            <div class="verify-copy">
              <strong>排查常见错误</strong>
              <p class="card-hint">
                401 / 403 表示 Key 无效或被禁用，请重新复制；429
                表示额度或点数用尽，可签到或申请加量。
              </p>
            </div>
          </li>
        </ol>
      </div>
    </section>

    <section class="card notes-card">
      <header class="card-head">
        <div>
          <h2 class="card-title">接入说明</h2>
          <p class="card-hint">协议、计费与时间口径</p>
        </div>
      </header>
      <ul class="notes-list">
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
    </section>

    <footer class="public-foot">
      <span class="card-hint">CC-Team AI网关系统 · AI 编码网关与管理后台</span>
      <RouterLink class="link" to="/login">管理员登录</RouterLink>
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
  {
    key: 'claude' as const,
    label: 'Claude Code',
    hint: 'Anthropic Messages 协议，网关路径 /v1',
    protocol: 'ANTHROPIC_BASE_URL',
  },
  {
    key: 'codex' as const,
    label: 'Codex',
    hint: 'OpenAI Responses 协议，网关路径 /v1/responses',
    protocol: 'CC_TEAM_KEY',
  },
]

const scriptModes: { key: ScriptMode; label: string }[] = [
  { key: 'script', label: '一键脚本' },
  { key: 'manual', label: '手动配置' },
  { key: 'cc-switch', label: 'cc-switch' },
]

const stepMeta = [
  { title: '选择客户端', desc: 'Claude Code 或 Codex' },
  { title: '复制 Key 与命令', desc: '生成脚本或手动配置' },
  { title: '验证接入', desc: '发送测试请求并确认计量' },
]

const activeClientLabel = computed(
  () => tabs.find((tab) => tab.key === kind.value)?.label ?? 'Claude Code',
)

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
const stateBanner = computed<{
  tone: 'notice-bad' | 'notice-warn'
  title: string
  detail: string
} | null>(() => {
  const errors = [shQuery.error.value, psQuery.error.value].filter(Boolean) as unknown[]
  if (errors.length === 0) return null
  const first = errors[0]
  const status = first instanceof ApiError ? first.status : 0
  const message = first instanceof Error ? first.message : String(first)
  if (status === 401 || status === 403) {
    return {
      tone: 'notice-bad',
      title: '虚拟 Key 无效',
      detail: '请确认 Key 未过期、未被禁用；如刚被重置，请使用新的 Key。',
    }
  }
  if (status === 404) {
    return {
      tone: 'notice-warn',
      title: '该 Key 尚未分配方案',
      detail: message || '请联系管理员在「用户管理 / 方案成员」中为该 Key 分配方案后再试。',
    }
  }
  return { tone: 'notice-bad', title: '脚本生成失败', detail: message }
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

const verifyCommand = computed(() =>
  kind.value === 'claude'
    ? 'claude -p "用一句话说明 CC Team 的用途"'
    : 'codex exec "用一句话说明 CC Team 的用途"',
)
const verifyHint = computed(() =>
  kind.value === 'claude'
    ? '在终端执行以下命令；首次使用请确认已安装 Claude Code。'
    : '在终端执行以下命令；首次使用请确认已安装 Codex CLI。',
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
  max-width: 1000px;
  margin: 0 auto;
  padding: 36px 24px 56px;
  display: flex;
  flex-direction: column;
  gap: 18px;
}
.public-head {
  display: flex;
  justify-content: space-between;
  align-items: flex-start;
  gap: 16px;
}
.public-head h1 {
  margin: 4px 0 5px;
  font-size: 26px;
  letter-spacing: -0.01em;
}
.brand-line {
  margin: 0;
  font-size: 11px;
  letter-spacing: 0.18em;
  color: var(--dim);
}
.steps {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 10px;
  margin: 2px 0 0;
  padding: 0;
  list-style: none;
}
.steps li {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 11px 13px;
  border: 1px solid var(--border);
  border-radius: var(--radius-sm);
  background: var(--surface-subtle);
}
.step-no {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 24px;
  height: 24px;
  flex: none;
  border-radius: 50%;
  background: var(--text);
  color: #fff;
  font-size: 12px;
  font-weight: 650;
}
.step-copy {
  display: flex;
  flex-direction: column;
  gap: 1px;
  min-width: 0;
}
.step-copy strong {
  font-size: 12.5px;
}
.step-copy span {
  color: var(--dim);
  font-size: 11px;
}
.step-card {
  padding: 0;
  overflow: hidden;
}
.step-head {
  display: flex;
  align-items: flex-start;
  gap: 12px;
  padding: 15px 18px;
  border-bottom: 1px dashed var(--border);
  background: var(--surface-subtle);
}
.step-heading {
  flex: 1;
  min-width: 0;
}
.step-heading h2 {
  margin: 0;
  font-size: 15px;
  font-weight: 650;
}
.step-heading .card-hint {
  margin-top: 3px;
}
.step-head .step-no {
  margin-top: 1px;
}
.step-head .badge {
  margin-top: 2px;
}
.step-body {
  display: flex;
  flex-direction: column;
  gap: 14px;
  padding: 16px 18px 18px;
}
.client-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 10px;
}
.client-option {
  display: flex;
  flex-direction: column;
  gap: 3px;
  padding: 12px 14px;
  border: 1px solid var(--border);
  border-radius: var(--radius-sm);
  background: var(--surface);
  color: var(--text);
  text-align: left;
  cursor: pointer;
  transition:
    border-color var(--transition),
    background var(--transition);
}
.client-option:hover {
  background: var(--surface-subtle);
}
.client-option.on {
  border-color: var(--accent);
  background: var(--accent-soft);
}
.client-name {
  font-size: 13.5px;
  font-weight: 650;
}
.client-hint {
  color: var(--dim);
  font-size: 11.5px;
  line-height: 1.5;
}
.client-protocol {
  margin-top: 3px;
  color: var(--dim2);
  font-family: var(--font-mono);
  font-size: 10.5px;
}
.cred-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 12px;
}
.key-row {
  display: flex;
  gap: 8px;
  align-items: center;
}
.key-row .input {
  flex: 1;
  min-width: 0;
}
.key-row .btn {
  flex: none;
}
.action-row {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px 12px;
}
.action-row .card-hint {
  flex: 1 1 260px;
}
.notice strong {
  display: block;
  margin-bottom: 2px;
}
.notice span {
  display: inline;
}
.one-click {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 3px;
}
.one-click-link {
  display: block;
  overflow-wrap: anywhere;
}
.one-click span {
  display: block;
}
.mode-bar {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 8px 14px;
  padding-top: 2px;
}
.script-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 12px;
}
.script-card {
  display: flex;
  flex-direction: column;
  gap: 8px;
  min-width: 0;
  padding: 12px;
  border: 1px solid var(--border);
  border-radius: var(--radius-sm);
  background: var(--surface);
}
.script-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  flex-wrap: wrap;
}
.script-head h3 {
  margin: 0;
  font-size: 12.5px;
  font-weight: 650;
}
.script-actions {
  display: flex;
  gap: 6px;
}
.code-block {
  margin: 0;
  padding: 12px 14px;
  max-height: 360px;
  overflow: auto;
  border: 1px solid var(--border);
  border-radius: var(--radius-sm);
  background: var(--surface-subtle);
  font-family: var(--font-mono);
  font-size: 12px;
  line-height: 1.55;
  white-space: pre-wrap;
  word-break: break-all;
}
.output-block {
  display: flex;
  flex-direction: column;
  gap: 8px;
}
.output-head {
  display: flex;
  flex-wrap: wrap;
  align-items: baseline;
  justify-content: space-between;
  gap: 6px 12px;
}
.output-head h3 {
  margin: 0;
  font-size: 13.5px;
  font-weight: 650;
}
.code-label {
  margin: 4px 0 -2px;
  color: var(--dim);
  font-size: 11.5px;
}
.command-block {
  white-space: pre;
  word-break: normal;
  max-height: none;
}
.verify-list {
  display: flex;
  flex-direction: column;
  gap: 14px;
  margin: 0;
  padding: 0 0 0 20px;
}
.verify-list > li {
  padding-left: 4px;
}
.verify-list > li::marker {
  color: var(--dim2);
  font-size: 12px;
}
.verify-copy strong {
  font-size: 13px;
}
.verify-copy p {
  margin-top: 3px;
}
.verify-command {
  display: flex;
  align-items: flex-start;
  gap: 8px;
  margin-top: 8px;
}
.verify-command .code-block {
  flex: 1;
  min-width: 0;
}
.notes-card .notes-list {
  margin: 0;
  padding-left: 18px;
  display: flex;
  flex-direction: column;
  gap: 7px;
  color: var(--dim);
  font-size: 12.5px;
  line-height: 1.7;
}
.notes-list code {
  color: var(--text);
}
.public-foot {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 12px;
  padding-top: 2px;
}
.mono-sm {
  font-family: var(--font-mono);
  font-size: 12px;
}
@media (max-width: 860px) {
  .cred-grid {
    grid-template-columns: minmax(0, 1fr);
  }
  .script-grid {
    grid-template-columns: minmax(0, 1fr);
  }
}
@media (max-width: 760px) {
  .public-page {
    padding: 24px 14px 40px;
  }
  .public-head {
    flex-direction: column;
  }
  .steps {
    grid-template-columns: minmax(0, 1fr);
  }
  .client-grid {
    grid-template-columns: minmax(0, 1fr);
  }
  .step-head {
    padding: 14px;
  }
  .step-body {
    padding: 14px;
  }
  .verify-command {
    flex-direction: column;
  }
  .verify-command .btn {
    align-self: flex-end;
  }
}
</style>
