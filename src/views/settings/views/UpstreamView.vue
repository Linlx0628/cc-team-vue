<template>
  <section class="card">
    <header class="card-head">
      <div>
        <p class="eyebrow">Upstream Quota</p>
        <h2>上游额度</h2>
        <p class="muted">定时巡检上游站点余额与套餐用量，低于阈值时通过通知渠道告警。</p>
      </div>
      <div class="toolbar">
        <button class="btn ghost sm" @click="refresh">立即刷新</button>
        <button class="btn accent sm" @click="save">保存配置</button>
      </div>
    </header>

    <div class="form-grid">
      <label class="check-line">
        <input v-model="form.enabled" type="checkbox" />
        启用上游额度巡检
      </label>
      <label class="field">
        <span>自动刷新间隔（分钟，0=关闭）</span>
        <input
          v-model.number="form.autoRefreshMinutes"
          type="number"
          class="input"
          min="0"
          max="1440"
        />
      </label>
      <label class="field">
        <span>缓存时间（秒）</span>
        <input v-model.number="form.cacheSeconds" type="number" class="input" min="0" />
      </label>
      <label class="field">
        <span>请求超时（毫秒）</span>
        <input v-model.number="form.timeoutMs" type="number" class="input" min="1000" />
      </label>
      <label class="field">
        <span>告警阈值（%）</span>
        <input v-model.number="form.alertPercent" type="number" class="input" min="1" max="100" />
      </label>
    </div>

    <div class="bullet">
      <h3>巡检站点</h3>
      <table class="table">
        <thead>
          <tr>
            <th>站点</th>
            <th>启用</th>
            <th>Key 来源</th>
            <th>方案后缀 / 成员 Key</th>
            <th>备注</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="(provider, id) in form.providers" :key="id">
            <td>
              {{ provider.label ?? id }} <span class="muted mono">{{ id }}</span>
            </td>
            <td><input v-model="provider.enabled" type="checkbox" /></td>
            <td>
              <select v-model="provider.keySource" class="select sm">
                <option value="auto">自动</option>
                <option value="profile">方案 Key</option>
                <option value="inline">直接填写</option>
                <option value="member">成员 Key</option>
              </select>
            </td>
            <td>
              <input
                v-if="provider.keySource === 'profile'"
                v-model="provider.profileSuffix"
                class="input sm"
                placeholder="方案后缀"
              />
              <input
                v-else-if="provider.keySource === 'member'"
                v-model="provider.memberKey"
                class="input sm"
                placeholder="成员虚拟 Key"
              />
              <input
                v-else-if="provider.keySource === 'inline'"
                v-model="provider.apiKey"
                class="input sm"
                placeholder="API Key"
              />
              <span v-else class="muted">按方案自动匹配</span>
            </td>
            <td><input v-model="provider.label" class="input sm" /></td>
          </tr>
        </tbody>
      </table>
    </div>

    <div class="bullet">
      <h3>当前额度快照</h3>
      <div class="site-grid">
        <article v-for="site in sites" :key="site.id" class="site-card">
          <div class="site-head">
            <strong>{{ site.label }}</strong>
            <span class="badge" :class="statusTone(site.status)">{{ site.status ?? '未知' }}</span>
          </div>
          <p class="muted">
            余额 {{ site.remaining ?? site.balance ?? '—' }} {{ site.unit ?? '' }}
            <span v-if="site.percent !== undefined"> · 已用 {{ fmtPercent(site.percent) }}</span>
          </p>
          <QuotaBar v-if="site.percent !== undefined" :pct="Number(site.percent)" />
          <p v-if="site.error" class="notice bad">{{ site.error }}</p>
          <p v-if="site.updatedAt" class="muted">更新于 {{ bjClock(site.updatedAt) }}</p>
        </article>
      </div>
      <p v-if="sites.length === 0" class="muted">暂无快照，点击右上角「立即刷新」。</p>
    </div>

    <p v-if="message" class="notice" :class="messageTone">{{ message }}</p>
  </section>
</template>

<script setup lang="ts">
import { computed, reactive, ref, watchEffect } from 'vue'
import { useQuery, useQueryClient } from '@tanstack/vue-query'

import {
  getUpstreamConfig,
  getUpstreamQuota,
  refreshUpstreamQuota,
  saveUpstreamConfig,
} from '@/api/endpoints'
import type { UpstreamProviderConfig, UpstreamSite } from '@/api/types'
import { fmtPercent } from '@/utils/format'
import { bjClock } from '@/utils/time'
import QuotaBar from '@/components/ui/QuotaBar.vue'

const queryClient = useQueryClient()
const message = ref('')
const messageTone = ref<'ok' | 'warn' | 'bad'>('ok')

const configQuery = useQuery({ queryKey: ['upstream-config'], queryFn: getUpstreamConfig })
const snapshotQuery = useQuery({ queryKey: ['upstream-quota'], queryFn: () => getUpstreamQuota() })

const form = reactive({
  enabled: true,
  autoRefreshMinutes: 0,
  cacheSeconds: 300,
  timeoutMs: 10000,
  alertPercent: 90,
  providers: {} as Record<string, UpstreamProviderConfig>,
})

interface SiteCard {
  id: string
  label: string
  status?: string
  remaining?: number | string | null
  balance?: number | string | null
  unit?: string
  percent?: number | null
  error?: string
  updatedAt?: string
}

function toSiteCard(id: string, raw: UpstreamSite | Record<string, unknown>): SiteCard {
  const source = raw as Record<string, unknown>
  const pick = <T,>(key: string): T | undefined => source[key] as T | undefined
  return {
    id,
    label: pick<string>('label') ?? id,
    status: pick<string>('status'),
    remaining: pick<number | string | null>('remaining'),
    balance: pick<number | string | null>('balance'),
    unit: pick<string>('unit'),
    percent: pick<number | null>('percent'),
    error: pick<string>('error'),
    updatedAt: pick<string>('updatedAt') ?? pick<string>('lastCheckedAt'),
  }
}

const sites = computed<SiteCard[]>(() => {
  const data = snapshotQuery.data.value
  if (data?.providers) {
    return Object.entries(data.providers).map(([id, provider]) => toSiteCard(id, provider))
  }
  return (data?.sites ?? []).map((site) => toSiteCard(site.key, site))
})

watchEffect(() => {
  const config = configQuery.data.value?.config
  if (!config) return
  form.enabled = config.enabled
  form.autoRefreshMinutes = config.autoRefreshMinutes
  form.cacheSeconds = config.cacheSeconds
  form.timeoutMs = config.timeoutMs
  form.alertPercent = config.alertPercent
  form.providers = Object.fromEntries(
    Object.entries(config.providers ?? {}).map(([id, provider]) => [
      id,
      {
        ...provider,
        enabled: provider.enabled !== false,
        keySource: provider.keySource ?? 'auto',
        label: provider.label ?? id,
      },
    ]),
  )
})

function statusTone(status?: string): string {
  if (status === 'ok' || status === 'good') return 'ok'
  if (status === 'warn' || status === 'stale') return 'warn'
  if (status === 'error' || status === 'bad' || status === 'missing') return 'bad'
  return 'plain'
}

async function save(): Promise<void> {
  try {
    await saveUpstreamConfig({ ...form })
    message.value = '上游额度配置已保存'
    messageTone.value = 'ok'
    await queryClient.invalidateQueries({ queryKey: ['upstream-config'] })
  } catch (err) {
    message.value = (err as Error).message || '保存失败'
    messageTone.value = 'bad'
  }
}

async function refresh(): Promise<void> {
  try {
    await refreshUpstreamQuota()
    await queryClient.invalidateQueries({ queryKey: ['upstream-quota'] })
    message.value = '已触发刷新'
    messageTone.value = 'ok'
  } catch (err) {
    message.value = (err as Error).message || '刷新失败'
    messageTone.value = 'bad'
  }
}
</script>

<style scoped>
.card-head {
  display: flex;
  justify-content: space-between;
  gap: 12px;
  flex-wrap: wrap;
  align-items: flex-start;
}
.card-head h2 {
  margin: 2px 0 4px;
  font-size: 22px;
}
.bullet {
  border-top: 1px solid var(--border);
  padding-top: 14px;
  margin-top: 16px;
  display: flex;
  flex-direction: column;
  gap: 10px;
}
.bullet h3 {
  margin: 0;
  font-size: 14px;
}
.form-grid {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 12px;
  margin-top: 14px;
}
.check-line {
  display: flex;
  gap: 6px;
  align-items: center;
  font-size: 13px;
  color: var(--dim);
}
.site-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(240px, 1fr));
  gap: 12px;
}
.site-card {
  border: 1px solid var(--border);
  border-radius: 10px;
  padding: 12px;
  display: flex;
  flex-direction: column;
  gap: 6px;
  background: var(--surface-subtle);
}
.site-head {
  display: flex;
  justify-content: space-between;
  gap: 8px;
  align-items: center;
}
.mono {
  font-family: var(--font-mono);
  font-size: 11px;
}
</style>
