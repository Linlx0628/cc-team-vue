<template>
  <section class="section">
    <div v-if="!usage" class="card"><span class="skeleton skeleton-block" /></div>
    <template v-else>
      <div class="card">
        <header class="card-head">
          <div>
            <h2 class="card-title">模型价目表</h2>
            <p class="card-hint">
              配额倍率按高峰/低谷分别计算；计权用量 = (输入 + 输出 + 缓存读×{{
                fmtRatio(usage.quota.cacheReadQuotaRate ?? 0)
              }}) × 倍率。
            </p>
          </div>
          <span class="badge" :class="usage.quota.inPeak ? 'badge-warn' : 'badge-ok'">
            当前{{ usage.quota.inPeak ? '高峰' : '低谷' }} · {{ fmtRatio(usage.quota.rate) }}
          </span>
        </header>
        <div class="table-wrap table-scroll">
          <table class="table">
            <thead>
              <tr>
                <th>模型</th>
                <th class="num">高峰倍率</th>
                <th class="num">低谷倍率</th>
                <th class="num">上下文</th>
                <th>多模态</th>
                <th>方案</th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="row in rateRows" :key="`${row.profile}-${row.model}`">
                <td class="mono">{{ row.model }}</td>
                <td class="num">{{ fmtRatio(row.peak) }}</td>
                <td class="num">{{ fmtRatio(row.offPeak) }}</td>
                <td class="num">{{ row.contextWindow ? fmtNum(row.contextWindow) : '—' }}</td>
                <td>
                  {{ row.multimodal === undefined ? '—' : row.multimodal ? '支持' : '不支持' }}
                </td>
                <td>{{ row.profile ?? '—' }}</td>
              </tr>
              <tr v-if="rateRows.length === 0">
                <td colspan="6" class="table-empty">暂无价目数据</td>
              </tr>
            </tbody>
          </table>
        </div>
        <p class="card-hint">
          未单独列出的模型按方案默认倍率（高峰 {{ fmtRatio(defaultPeak) }} / 低谷
          {{ fmtRatio(defaultOffPeak) }}）计算。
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
                <td><QuotaBar :pct="row.pct" :width="120" /></td>
                <td class="num">{{ fmtRatio(row.rate) }}</td>
                <td class="num">{{ fmtRatio(row.cacheReadQuotaRate ?? 0) }}</td>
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
import { fmtNum, fmtRatio } from '@/utils/format'
import QuotaBar from '@/components/ui/QuotaBar.vue'
import { fmtTokens } from '../helpers'

const props = defineProps<{ usage?: MyUsageResponse }>()

const rateRows = computed(() => props.usage?.rateCard ?? props.usage?.rateCards ?? [])
const defaultPeak = computed(() => rateRows.value[0]?.peak ?? 1)
const defaultOffPeak = computed(() => rateRows.value[0]?.offPeak ?? 1)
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
