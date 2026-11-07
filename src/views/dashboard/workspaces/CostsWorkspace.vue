<script setup lang="ts">
import { useQuery } from '@tanstack/vue-query'
import { computed } from 'vue'

import { getProductionCosts } from '@/api/endpoints'
import { usePageVisible } from '@/app/usePageVisible'
import EmptyState from '@/components/ui/EmptyState.vue'
import MetricCard from '@/components/ui/MetricCard.vue'
import { fmtUSD } from '@/utils/format'

defineProps<{ refreshTick: number }>()

const { pageVisible } = usePageVisible()
const query = useQuery({
  queryKey: ['production-costs'],
  queryFn: getProductionCosts,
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
</script>

<template>
  <div class="stack">
    <section class="metrics">
      <MetricCard label="模型调用成本" :value="fmtUSD(totalModel)" sub="等值美元" />
      <MetricCard label="缓存成本" :value="fmtUSD(totalCache)" sub="读写缓存折算" />
      <MetricCard label="合计成本" :value="fmtUSD(total)" sub="全部成员" />
      <MetricCard
        label="当前高峰方案"
        :value="peakProfiles.length ? peakProfiles.map((item) => item.name).join('、') : '无'"
        sub="按峰谷规则实时判断"
      />
    </section>

    <section class="card">
      <header class="card-head">
        <div>
          <h2>等值成本</h2>
          <p class="card-sub">按公开价目表折算的等效成本，仅供容量规划参考，并非真实账单</p>
        </div>
        <button class="btn btn-sm" type="button" @click="query.refetch()">刷新</button>
      </header>

      <div v-if="query.isPending.value" class="skeleton" style="height: 160px" />
      <div v-else-if="query.isError.value" class="notice bad">成本数据加载失败</div>
      <div v-else class="table-wrap">
        <table class="table">
          <thead>
            <tr>
              <th>用户</th>
              <th>方案</th>
              <th class="num">模型成本</th>
              <th class="num">缓存成本</th>
              <th class="num">合计</th>
              <th class="num">占比</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="(row, index) in rows" :key="`${row.user_name}-${index}`">
              <td>{{ row.user_name }}</td>
              <td class="small">{{ row.profile ?? '—' }}</td>
              <td class="num mono-sm">{{ fmtUSD(row.model_cost ?? 0) }}</td>
              <td class="num mono-sm">{{ fmtUSD(row.cache_cost ?? 0) }}</td>
              <td class="num mono-sm">{{ fmtUSD(row.total_cost ?? 0) }}</td>
              <td class="num mono-sm">
                {{ total > 0 ? ((row.total_cost / total) * 100).toFixed(1) + '%' : '—' }}
              </td>
            </tr>
            <tr v-if="rows.length === 0">
              <td colspan="6" class="muted small">暂无成本数据</td>
            </tr>
          </tbody>
        </table>
      </div>
      <p v-if="costs?.unpriced?.length" class="small muted" style="margin-top: 8px">
        未配置价目、无法折算的模型：{{ costs.unpriced.join('、') }}
      </p>
      <EmptyState
        v-if="!query.isPending.value && rows.length === 0"
        text="暂无成本数据"
        hint="在「设置 → 产出与成本」配置 costRates 后才有折算结果。"
      />
    </section>
  </div>
</template>
