<script setup lang="ts">
import { useQuery } from '@tanstack/vue-query'
import { computed, ref } from 'vue'

import { getProductionCosts } from '@/api/endpoints'
import { usePageVisible } from '@/app/usePageVisible'
import EmptyState from '@/components/ui/EmptyState.vue'
import MetricCard from '@/components/ui/MetricCard.vue'
import { fmtPercent, fmtUSD } from '@/utils/format'

defineProps<{ refreshTick: number }>()

const { pageVisible } = usePageVisible()

type RangeKey = 'today' | '7d' | '30d'
const range = ref<RangeKey>('7d')
const RANGE_LABELS: Record<RangeKey, string> = {
  today: '今天',
  '7d': '近 7 天',
  '30d': '近 30 天',
}
const RANGE_KEYS: RangeKey[] = ['today', '7d', '30d']

// 与产出质量一致：成本也按 range 查询（Go /api/production/costs 支持 ?range=）。
const query = useQuery({
  queryKey: computed(() => ['production-costs', range.value]),
  queryFn: () => getProductionCosts(range.value),
  refetchInterval: computed(() => (pageVisible.value ? 60_000 : false)),
})

const costs = computed(() => query.data.value)
const rows = computed(() => costs.value?.rows ?? [])
const totalModel = computed(() => rows.value.reduce((sum, row) => sum + (row.model_cost ?? 0), 0))
const totalCache = computed(() => rows.value.reduce((sum, row) => sum + (row.cache_cost ?? 0), 0))
const total = computed(() => rows.value.reduce((sum, row) => sum + (row.total_cost ?? 0), 0))
const peakProfiles = computed(() =>
  (costs.value?.peak?.profiles ?? []).filter((item) => item.inPeakNow),
)
const topRow = computed(
  () => [...rows.value].sort((a, b) => (b.total_cost ?? 0) - (a.total_cost ?? 0))[0],
)
const average = computed(() => (rows.value.length ? total.value / rows.value.length : 0))

function shareOf(row: { total_cost?: number }): string {
  if (total.value <= 0) return '—'
  return fmtPercent(((row.total_cost ?? 0) / total.value) * 100)
}
</script>

<template>
  <div class="stack ws">
    <section class="metrics">
      <MetricCard label="模型调用成本" :value="fmtUSD(totalModel)" sub="等值美元" />
      <MetricCard label="缓存成本" :value="fmtUSD(totalCache)" sub="读写缓存折算" />
      <MetricCard label="合计成本" :value="fmtUSD(total)" sub="所选周期 · 全部成员" />
      <MetricCard
        label="人均成本"
        :value="fmtUSD(average)"
        :sub="`${rows.length} 条成员 / 方案记录`"
      />
      <MetricCard
        label="成本最高"
        :value="topRow?.user_name ?? '—'"
        :sub="topRow ? `${fmtUSD(topRow.total_cost ?? 0)} · ${shareOf(topRow)}` : '暂无数据'"
      />
      <MetricCard
        label="当前高峰方案"
        :value="peakProfiles.length ? peakProfiles.map((item) => item.name).join('、') : '无'"
        sub="按峰谷规则实时判断"
      />
    </section>

    <section class="card">
      <header class="card-head">
        <div>
          <h2 class="card-title">等值成本</h2>
          <p class="card-hint">
            按参考牌价（USD / 1M
            tokens）折算，非实际账单；高峰时段按高峰价、其余按基础价，缓存部分按日表混合折算
          </p>
        </div>
        <div class="card-tools">
          <span v-if="peakProfiles.length" class="badge badge-warn">
            高峰生效中：{{ peakProfiles.map((item) => item.name).join('、') }}
          </span>
          <div class="seg" aria-label="成本周期">
            <button
              v-for="key in RANGE_KEYS"
              :key="key"
              type="button"
              :class="{ on: range === key }"
              @click="range = key"
            >
              {{ RANGE_LABELS[key] }}
            </button>
          </div>
          <button class="btn btn-sm" type="button" @click="query.refetch()">刷新</button>
        </div>
      </header>

      <div v-if="query.isPending.value" class="skeleton" style="height: 160px" />
      <div v-else-if="query.isError.value" class="notice notice-bad">
        成本数据加载失败，请检查产出追踪是否已开启后重试。
      </div>
      <template v-else-if="rows.length">
        <div class="table-wrap">
          <table class="table">
            <thead>
              <tr>
                <th>用户</th>
                <th>方案</th>
                <th class="num" title="按参考牌价折算的模型调用成本">模型成本</th>
                <th class="num" title="缓存读写按日表混合折算">缓存成本</th>
                <th class="num">合计</th>
                <th class="num" title="占所选周期全部成员合计成本的比例">占比</th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="(row, index) in rows" :key="`${row.user_name}-${index}`">
                <td>
                  <strong>{{ row.user_name }}</strong>
                </td>
                <td class="small" :title="row.profile">{{ row.profile || '—' }}</td>
                <td class="num mono-sm">{{ fmtUSD(row.model_cost ?? 0) }}</td>
                <td class="num mono-sm">{{ fmtUSD(row.cache_cost ?? 0) }}</td>
                <td class="num mono-sm">
                  <strong>{{ fmtUSD(row.total_cost ?? 0) }}</strong>
                </td>
                <td class="num mono-sm">{{ shareOf(row) }}</td>
              </tr>
            </tbody>
          </table>
        </div>
        <div v-if="costs?.unpriced?.length" class="unpriced-row">
          <span class="small muted">未配置价目、按 0 折算的模型：</span>
          <span v-for="model in costs.unpriced" :key="model" class="badge badge-plain">
            {{ model }}
          </span>
          <RouterLink to="/dashboard/production" class="small link">
            在产出质量页补充 costRates →
          </RouterLink>
        </div>
      </template>
      <EmptyState
        v-else
        text="所选周期暂无成本数据"
        hint="开启「设置 → 产出与成本 → 产出追踪」，并在产出质量页配置 costRates（USD / 1M tokens）后才有折算结果。"
      />
    </section>
  </div>
</template>

<style scoped>
.ws {
  gap: 16px;
}

.ws .card {
  min-width: 0;
}

.ws .card-head {
  flex-wrap: wrap;
}

.ws .metric-value {
  overflow-wrap: anywhere;
}

.unpriced-row {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 6px;
  margin-top: 10px;
}
</style>
