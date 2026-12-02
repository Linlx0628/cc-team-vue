<template>
  <section class="section">
    <div v-if="!usage" class="card"><span class="skeleton skeleton-block" /></div>
    <template v-else>
      <div class="card">
        <header class="card-head">
          <div>
            <h2 class="card-title">{{ isPoints ? '点数价目' : '配额价目' }}</h2>
            <p class="card-hint">
              <template v-if="isPoints">
                点数按 (新鲜输入 + 缓存读×0.1 + 缓存写×0.01 + 输出) × 当前点数倍率 ÷ 10000
                计算；下表为当前时段的点数消耗（点 / 百万 Token，按 1 点 = 10000 Token 折算）。
              </template>
              <template v-else>
                配额倍率按高峰/低谷分别计算；计权用量 = (输入 + 输出 + 缓存读×{{
                  fmtMultiplier(usage.quota.cacheReadQuotaRate ?? 0)
                }}) × 倍率。
              </template>
            </p>
          </div>
          <span class="badge" :class="usage.quota.inPeak ? 'badge-warn' : 'badge-ok'">
            当前{{ usage.quota.inPeak ? '高峰' : '低谷' }} · {{ fmtMultiplier(usage.quota.rate) }}
          </span>
        </header>
        <div class="table-wrap table-scroll">
          <table class="table">
            <thead>
              <tr>
                <th>模型</th>
                <th class="num">{{ isPoints ? '高峰点数倍率' : '高峰倍率' }}</th>
                <th class="num">{{ isPoints ? '低谷点数倍率' : '低谷倍率' }}</th>
                <th v-if="isPoints" class="num">当前点数/百万</th>
                <th>方案</th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="row in rateRows" :key="`${row.profile}-${row.model}`">
                <td class="mono">{{ row.model }}</td>
                <td class="num">
                  {{ isPoints ? fmtMultiplier(row.pointPeak ?? row.peak) : fmtMultiplier(row.peak) }}
                </td>
                <td class="num">
                  {{ isPoints ? fmtMultiplier(row.pointOffPeak ?? row.offPeak) : fmtMultiplier(row.offPeak) }}
                </td>
                <td v-if="isPoints" class="num">
                  {{ row.pointRate ? fmtNum(Math.round(row.pointRate * 100)) : '—' }}
                </td>
                <td>{{ row.profile ?? '—' }}</td>
              </tr>
              <tr v-if="rateRows.length === 0">
                <td :colspan="isPoints ? 5 : 4" class="table-empty">暂无价目数据</td>
              </tr>
            </tbody>
          </table>
        </div>
        <p class="card-hint">
          未单独列出的模型按方案默认倍率（高峰 {{ fmtMultiplier(defaultPeak) }} / 低谷
          {{ fmtMultiplier(defaultOffPeak) }}）计算。
        </p>
      </div>

      <div class="card">
        <header class="card-head">
          <div>
            <h2 class="card-title">我的配额上限</h2>
            <p class="card-hint">方案直连配额与共享额度池会分别校验</p>
          </div>
        </header>
        <div class="table-wrap table-scroll">
          <table class="table">
            <thead>
              <tr>
                <th>方案 / 池</th>
                <th>类型</th>
                <th class="num">已用</th>
                <th class="num">上限</th>
                <th class="num">剩余</th>
                <th>占用</th>
                <th class="num">当前倍率</th>
                <th class="num">缓存读计入</th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="row in usage.profileQuotas ?? []" :key="row.suffix ?? row.name">
                <td>{{ row.name ?? row.suffix }}</td>
                <td>{{ row.isPool ? '额度池' : (row.type ?? '方案') }}</td>
                <td class="num">{{ fmtTokens(row.used) }}</td>
                <td class="num">{{ fmtTokens(row.limit) }}</td>
                <td class="num">{{ fmtTokens(row.remaining) }}</td>
                <td><QuotaBar
                  :pct="row.pct"
                  :width="120"
                  :detail="`已用 ${fmtTokens(row.used)} / ${fmtTokens(row.limit)}`"
                /></td>
                <td class="num">{{ fmtMultiplier(row.rate) }}</td>
                <td class="num">{{ fmtMultiplier(row.cacheReadQuotaRate ?? 0) }}</td>
              </tr>
              <tr v-if="!usage.profileQuotas?.length">
                <td colspan="8" class="table-empty">暂无配额数据</td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>
    </template>
  </section>
</template>

<script setup lang="ts">
import { computed } from 'vue'

import type { MyUsageResponse } from '@/api/types'
import { fmtMultiplier, fmtNum } from '@/utils/format'
import QuotaBar from '@/components/ui/QuotaBar.vue'
import { fmtTokens } from '../helpers'

const props = defineProps<{ usage?: MyUsageResponse }>()

const isPoints = computed(() => Boolean(props.usage?.points?.enabled))
const rateRows = computed(() => props.usage?.rateCard ?? props.usage?.rateCards ?? [])
const defaultPeak = computed(() =>
  isPoints.value ? (rateRows.value[0]?.pointPeak ?? 1) : (rateRows.value[0]?.peak ?? 1),
)
const defaultOffPeak = computed(() =>
  isPoints.value ? (rateRows.value[0]?.pointOffPeak ?? 0.5) : (rateRows.value[0]?.offPeak ?? 1),
)
</script>

<style scoped>
.skeleton-block {
  display: block;
  height: 120px;
}
.table-wrap.table-scroll {
  margin-bottom: 10px;
}
</style>
