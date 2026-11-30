<template>
  <section class="section">
    <article class="card">
      <header class="card-head">
        <div>
          <h2 class="card-title">接入 AI 编码客户端</h2>
          <p class="card-hint">使用你的虚拟 Key 接入 Claude Code、Codex 或 MCP 客户端</p>
        </div>
        <div class="card-tools">
          <button class="btn btn-ghost btn-sm" @click="copyKey">复制 Key</button>
        </div>
      </header>
      <div class="key-line">
        <span class="muted">虚拟 Key</span>
        <code class="mono">{{ maskKey(vk) }}</code>
        <span v-if="username" class="badge plain">{{ username }}</span>
      </div>
      <p class="notice notice-accent">
        Key 等同于访问凭证，请勿提交到代码仓库或公开分享；泄露后请联系管理员在「用户管理」中重置。
      </p>

      <div class="tabs">
        <button
          v-for="tab in tabs"
          :key="tab.key"
          :class="{ on: activeTab === tab.key }"
          @click="activeTab = tab.key"
        >
          {{ tab.label }}
        </button>
      </div>

      <template v-if="activeTab !== 'mcp'">
        <div class="action-row">
          <div class="seg">
            <button :class="{ on: !win }" @click="win = false">macOS / Linux</button>
            <button :class="{ on: win }" @click="win = true">Windows</button>
          </div>
          <button
            class="btn btn-ghost btn-sm"
            @click="loadScript"
            :disabled="scriptQuery.isFetching.value"
          >
            {{ scriptQuery.isFetching.value ? '生成中…' : '生成安装脚本' }}
          </button>
          <button v-if="script" class="btn btn-ghost btn-sm" @click="copyScript">复制脚本</button>
          <button v-if="script" class="btn btn-ghost btn-sm" @click="downloadScript">
            下载脚本
          </button>
        </div>
        <p v-if="scriptQuery.isError.value" class="notice notice-bad">
          {{ (scriptQuery.error.value as Error)?.message }}
        </p>
        <pre v-if="script" class="code-block">{{ script }}</pre>
        <p v-else class="muted">
          脚本会把本机 Claude Code / Codex 的代理地址指向 CC Team 并写入虚拟
          Key，执行前可先阅读内容。
        </p>
        <div class="divider" />
        <h3 class="sub-title">手动配置</h3>
        <pre class="code-block">{{ manualConfig }}</pre>
        <div class="action-row">
          <button class="btn btn-ghost btn-sm" @click="copyText(manualConfig)">复制手动配置</button>
          <RouterLink to="/setup" class="btn btn-ghost btn-sm">完整接入指南 →</RouterLink>
        </div>
      </template>

      <template v-else>
        <p class="muted">
          把以下 JSON 合并到 MCP 客户端配置中（Claude Code 也可直接用命令行添加）：URL 与 Key
          按实际部署调整。
        </p>
        <pre class="code-block">{{ mcpConfig }}</pre>
        <div class="action-row">
          <button class="btn btn-ghost btn-sm" @click="copyText(mcpConfig)">复制配置</button>
          <button class="btn btn-ghost btn-sm" @click="copyText(mcpAddCommand)">复制命令行</button>
        </div>
        <h3 class="sub-title">命令行添加（Claude Code）</h3>
        <pre class="code-block">{{ mcpAddCommand }}</pre>

        <div class="divider" />
        <h3 class="sub-title">可用工具（按 Key 权限展示，最多 9 个）</h3>
        <ul class="mcp-tools">
          <li v-for="tool in mcpTools" :key="tool.name">
            <code class="mono">{{ tool.name }}</code>
            <span class="muted small">{{ tool.description }}</span>
          </li>
        </ul>
        <p class="notice notice-accent">
          MCP 工具以你的虚拟 Key
          鉴权，可读写配额与发起评审；请勿把配置分享给他人。评审触发类工具仅对获授权的 Key 可见，每
          Key 60 秒只能触发一次。
        </p>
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
import { todayBJ } from '@/utils/time'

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

const baseUrl = computed(() =>
  typeof window !== 'undefined' ? window.location.origin : 'http://127.0.0.1:6789',
)

const mcpConfig = computed(() =>
  JSON.stringify(
    {
      mcpServers: {
        'cc-team': {
          type: 'http',
          url: `${baseUrl.value}/mcp`,
          headers: { Authorization: `Bearer ${props.vk}` },
        },
      },
    },
    null,
    2,
  ),
)

const mcpAddCommand = computed(
  () =>
    `claude mcp add --transport http cc-team ${baseUrl.value}/mcp \\\n  --header "Authorization: Bearer ${props.vk}"`,
)

const mcpTools = [
  { name: 'my_quota', description: '查询各额度池余额、今日用量、签到状态与加量申请余额' },
  { name: 'price_list', description: '查询当前时段模型倍率价目表（rate 越低越便宜）' },
  { name: 'check_in', description: '每日签到，随机领取 Token 奖励（每天一次）' },
  { name: 'request_quota', description: '向管理员提交加量申请（写操作，理由 ≤200 字）' },
  { name: 'my_usage', description: '查询个人 Token 用量明细、模型分布与 24h 请求分布' },
  { name: 'leaderboard', description: '团队排行榜（请求/用量/缓存率/输出等维度）' },
  { name: 'code_review_list', description: '查看代码评审仓库与最近运行状态（仅授权 Key）' },
  { name: 'code_review_trigger', description: '触发一次代码评审（写操作，消耗 Token）' },
  { name: 'code_review_findings', description: '查询代码评审发现的具体问题（文件/行号/建议）' },
]

const manualConfig = computed(() => {
  if (activeTab.value === 'claude') {
    return [
      '// ~/.claude/settings.json',
      '{',
      '  "env": {',
      `    "ANTHROPIC_BASE_URL": "${baseUrl.value}/v1",`,
      `    "ANTHROPIC_AUTH_TOKEN": "${props.vk}"`,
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
    '',
    `# export CC_TEAM_KEY="${props.vk}"`,
  ].join('\n')
})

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
  const kind = activeTab.value === 'codex' ? 'codex' : 'claude'
  const suffix = win.value ? 'ps1' : 'sh'
  downloadText(`cc-team-${kind}-setup-${todayBJ()}.${suffix}`, script.value)
}
</script>

<style scoped>
.key-line {
  display: flex;
  align-items: center;
  gap: 10px;
  margin: 12px 0;
}
.action-row {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
  margin: 10px 0;
}
.sub-title {
  margin: 14px 0 8px;
  font-size: 12.5px;
  font-weight: 650;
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
.mcp-tools {
  margin: 8px 0;
  padding-left: 18px;
  display: flex;
  flex-direction: column;
  gap: 6px;
}
.mcp-tools li {
  display: flex;
  gap: 8px;
  align-items: baseline;
  flex-wrap: wrap;
}
@media (max-width: 760px) {
  .key-line {
    flex-wrap: wrap;
  }
  .key-line code {
    width: 100%;
    overflow-wrap: anywhere;
  }
}
</style>
