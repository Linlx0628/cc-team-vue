<template>
  <section class="section">
    <div v-if="!usage" class="card"><span class="skeleton" style="height: 120px" /></div>
    <template v-else>
      <div class="card">
        <header class="card-head">
          <div>
            <h2>模型价目表</h2>
            <p class="muted">
              配额倍率按高峰/低谷分别计算；计权用量 = (输入 + 输出 + 缓存读×{{
                fmtRatio(usage.quota.cacheReadQuotaRate ?? 0)
              }}) × 倍率。
            </p>
          </div>
          <span class="badge" :class="usage.quota.inPeak ? 'warn' : 'ok'">
            当前{{ usage.quota.inPeak ? '高峰' : '低谷' }} · {{ fmtRatio(usage.quota.rate) }}
          </span>
        </header>
        <table class="table">
          <thead>
            <tr>
              <th>模型</th>
              <th>高峰倍率</th>
              <th>低谷倍率</th>
              <th>上下文</th>
              <th>多模态</th>
              <th>方案</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="row in rateRows" :key="`${row.profile}-${row.model}`">
              <td class="mono">{{ row.model }}</td>
              <td>{{ fmtRatio(row.peak) }}</td>
              <td>{{ fmtRatio(row.offPeak) }}</td>
              <td>{{ row.contextWindow ? fmtNum(row.contextWindow) : '—' }}</td>
              <td>{{ row.multimodal === undefined ? '—' : row.multimodal ? '支持' : '不支持' }}</td>
              <td>{{ row.profile ?? '—' }}</td>
            </tr>
            <tr v-if="rateRows.length === 0">
              <td colspan="6" class="muted">暂无价目数据</td>
            </tr>
          </tbody>
        </table>
        <p class="muted">
          未单独列出的模型按方案默认倍率（高峰 {{ fmtRatio(defaultPeak) }} / 低谷
          {{ fmtRatio(defaultOffPeak) }}）计算。
        </p>
      </div>

      <div class="card">
        <header class="card-head">
          <div>
            <h2>我的配额上限</h2>
            <p class="muted">方案直连配额与共享额度池会分别校验</p>
          </div>
        </header>
        <table class="table">
          <thead>
            <tr>
              <th>方案 / 池</th>
              <th>类型</th>
              <th>已用</th>
              <th>上限</th>
              <th>剩余</th>
              <th>占用</th>
              <th>当前倍率</th>
              <th>缓存读计入</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="row in usage.profileQuotas ?? []" :key="row.suffix ?? row.name">
              <td>{{ row.name ?? row.suffix }}</td>
              <td>{{ row.isPool ? '额度池' : (row.type ?? '方案') }}</td>
              <td>{{ fmtCompact(row.used) }}</td>
              <td>{{ fmtCompact(row.limit) }}</td>
              <td>{{ fmtCompact(row.remaining) }}</td>
              <td><QuotaBar :pct="row.pct" :width="120" /></td>
              <td>{{ fmtRatio(row.rate) }}</td>
              <td>{{ fmtRatio(row.cacheReadQuotaRate ?? 0) }}</td>
            </tr>
            <tr v-if="!usage.profileQuotas?.length">
              <td colspan="8" class="muted">暂无配额数据</td>
            </tr>
          </tbody>
        </table>
      </div>
    </template>
  </section>
</template>

<script setup lang="ts">
import { computed } from 'vue'

import type { MyUsageResponse } from '@/api/types'
import { fmtCompact, fmtNum, fmtRatio } from '@/utils/format'
import QuotaBar from '@/components/ui/QuotaBar.vue'

const props = defineProps<{ usage?: MyUsageResponse }>()

const rateRows = computed(() => props.usage?.rateCard ?? props.usage?.rateCards ?? [])
const defaultPeak = computed(() => rateRows.value[0]?.peak ?? 1)
const defaultOffPeak = computed(() => rateRows.value[0]?.offPeak ?? 1)
</script>
