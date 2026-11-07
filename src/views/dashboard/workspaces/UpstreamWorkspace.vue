<script setup lang="ts">
import { useQuery, useQueryClient } from '@tanstack/vue-query'
import { computed, ref } from 'vue'

import { getUpstreamQuota, refreshUpstreamQuota } from '@/api/endpoints'
import type { UpstreamSite } from '@/api/types'
import { usePageVisible } from '@/app/usePageVisible'
import EmptyState from '@/components/ui/EmptyState.vue'
import { useUiStore } from '@/stores/ui'
import { fmtNum, fmtPercent, fmtUSD, quotaTone } from '@/utils/format'
import { bjClock } from '@/utils/time'

defineProps<{ refreshTick: number }>()

const ui = useUiStore()
const client = useQueryClient()
const { pageVisible } = usePageVisible()
const showDisabled = ref(false)
const refreshing = ref(false)

const query = useQuery({
  queryKey: ['upstream-quota'],
  queryFn: () => getUpstreamQuota(),
  refetchInterval: computed(() => (pageVisible.value ? 60_000 : false)),
})

const sites = computed(() => {
  const data = query.data.value
  const list = data?.providers ? Object.values(data.providers) : (data?.sites ?? [])
  const typed = list as UpstreamSite[]
  return showDisabled.value ? typed : typed.filter((site) => site.enabled !== false)
})

const updatedAt = computed(() => query.data.value?.generatedAt ?? query.data.value?.updatedAt ?? '')

function statusBadge(site: UpstreamSite): { label: string; cls: string } {
  if (site.enabled === false) return { label: '已停用', cls: 'plain' }
  if (site.status === 'error') return { label: '异常', cls: 'bad' }
  if (site.status === 'warn') return { label: '告警', cls: 'warn' }
  if (site.status === 'ok') return { label: '正常', cls: 'ok' }
  return { label: '未检查', cls: 'plain' }
}

function percentOfSite(site: UpstreamSite): number {
  if (typeof site.percent === 'number') return site.percent
  if (typeof site.used === 'number' && typeof site.limit === 'number' && site.limit > 0) {
    return (site.used / site.limit) * 100
  }
  return 0
}

async function refresh(): Promise<void> {
  refreshing.value = true
  try {
    await refreshUpstreamQuota()
    await client.invalidateQueries({ queryKey: ['upstream-quota'] })
    ui.toast('已刷新上游额度')
  } catch (error) {
    ui.toast(error instanceof Error ? error.message : '刷新失败', 'error')
  } finally {
    refreshing.value = false
  }
}
</script>

<template>
  <div class="stack">
    <section class="card">
      <header class="card-head">
        <div>
          <h2>上游额度</h2>
          <p class="card-sub">
            各上游服务余额 / 限额检查结果 · 自动刷新间隔由「设置 → 上游额度」控制
            <span v-if="updatedAt"> · 更新于 {{ bjClock(updatedAt) }}</span>
          </p>
        </div>
        <div class="row" style="gap: 8px">
          <label class="check"
            ><input v-model="showDisabled" type="checkbox" /><span>显示已停用</span></label
          >
          <button class="btn btn-sm" type="button" :disabled="refreshing" @click="refresh">
            {{ refreshing ? '刷新中…' : '立即刷新' }}
          </button>
        </div>
      </header>

      <div v-if="query.isPending.value" class="grid-3">
        <div v-for="index in 3" :key="index" class="skeleton" style="height: 120px" />
      </div>
      <div v-else-if="query.isError.value" class="notice bad">上游额度加载失败</div>
      <div v-else class="grid-3">
        <article v-for="site in sites" :key="site.key" class="card site-card">
          <header class="row-between">
            <div>
              <h3 style="margin: 0">{{ site.label }}</h3>
              <p class="mono-xs muted">{{ site.provider }} · {{ site.key }}</p>
            </div>
            <span class="badge" :class="statusBadge(site).cls">{{ statusBadge(site).label }}</span>
          </header>

          <div class="kv">
            <span class="muted">余额</span>
            <span class="mono-sm">
              <template v-if="site.unlimited">不限量</template>
              <template v-else-if="typeof site.balance === 'number'">
                {{ site.currency === 'USD' ? fmtUSD(site.balance) : fmtNum(site.balance) }}
              </template>
              <template v-else>—</template>
            </span>
          </div>
          <div class="kv">
            <span class="muted">用量 / 限额</span>
            <span class="mono-sm">
              {{ typeof site.used === 'number' ? fmtNum(site.used) : '—' }} /
              {{ typeof site.limit === 'number' ? fmtNum(site.limit) : '—' }}
            </span>
          </div>

          <div v-if="percentOfSite(site) > 0 || site.windows?.length" class="stack-xs">
            <div v-for="window in site.windows ?? []" :key="window.key" class="stack-xs">
              <div class="row-between small">
                <span class="muted">{{ window.label ?? window.key }}</span>
                <span class="mono-sm">{{ fmtPercent(window.percent ?? 0) }}</span>
              </div>
              <span class="bar-track"
                ><span
                  class="bar-fill"
                  :class="quotaTone(window.percent ?? 0)"
                  :style="{ width: `${Math.min(100, window.percent ?? 0)}%` }"
              /></span>
            </div>
            <template v-if="!site.windows?.length">
              <div class="row-between small">
                <span class="muted">额度占比</span>
                <span class="mono-sm">{{ fmtPercent(percentOfSite(site)) }}</span>
              </div>
              <span class="bar-track"
                ><span
                  class="bar-fill"
                  :class="quotaTone(percentOfSite(site))"
                  :style="{ width: `${Math.min(100, percentOfSite(site))}%` }"
              /></span>
            </template>
          </div>

          <p v-if="site.detail" class="small muted">{{ site.detail }}</p>
          <p v-if="site.error" class="small" style="color: var(--red)">{{ site.error }}</p>
          <p class="mono-xs muted" style="margin-top: auto">
            {{ site.lastCheckedAt ? `检查于 ${bjClock(site.lastCheckedAt)}` : '尚未检查' }}
          </p>
        </article>
      </div>
      <EmptyState
        v-if="!query.isPending.value && sites.length === 0"
        text="暂无上游站点"
        hint="前往「设置 → 上游额度」启用并配置上游服务。"
      />
      <p v-if="query.data.value?.note" class="small muted" style="margin-top: 10px">
        {{ query.data.value.note }}
      </p>
    </section>
  </div>
</template>
