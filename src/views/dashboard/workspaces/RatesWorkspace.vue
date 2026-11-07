<script setup lang="ts">
import { useQuery } from '@tanstack/vue-query'
import { computed, ref } from 'vue'

import { getPlanModelAnalysis } from '@/api/endpoints'
import type { StatsPayload } from '@/api/types'
import EmptyState from '@/components/ui/EmptyState.vue'
import { fmtCompact, fmtNum, fmtRatio } from '@/utils/format'

import type { DashboardFilters } from '../helpers'

const props = defineProps<{
  stats?: StatsPayload
  filters: DashboardFilters
  mode: 'rates' | 'planrates'
}>()

const profileRates = computed(() => props.stats?.profileRates ?? [])
const modelBoard = computed(() => props.stats?.modelRateBoard ?? [])
const profiles = computed(() => props.stats?.profiles ?? [])

const selectedProfile = ref('')
const window = ref<'7d' | '30d' | 'month'>('30d')

const analysisQuery = useQuery({
  queryKey: computed(() => ['plan-model-analysis', selectedProfile.value, window.value]),
  queryFn: () => getPlanModelAnalysis(selectedProfile.value, window.value),
  enabled: computed(() => props.mode === 'planrates' && selectedProfile.value !== ''),
})

const analysisRows = computed(() => analysisQuery.data.value?.rows ?? [])

const modelBoardSorted = computed(() =>
  [...modelBoard.value].sort((a, b) => a.model.localeCompare(b.model)),
)

const flatProfileModels = computed(() => {
  const rows: { profile: string; model: string; peak: number; offPeak: number }[] = []
  for (const profile of profileRates.value) {
    for (const model of profile.models ?? []) {
      rows.push({
        profile: profile.name,
        model: model.model,
        peak: model.peak,
        offPeak: model.offPeak,
      })
    }
  }
  if (rows.length === 0) {
    for (const row of modelBoard.value) {
      rows.push({
        profile: (row.profiles ?? []).join('、') || '—',
        model: row.model,
        peak: row.peak,
        offPeak: row.offPeak,
      })
    }
  }
  return rows
})

function startAnalysis(suffix: string): void {
  selectedProfile.value = suffix
}
</script>

<template>
  <div class="stack">
    <section v-if="mode === 'rates'" class="grid-3">
      <article v-for="profile in profileRates" :key="profile.suffix" class="card">
        <header class="row-between">
          <div>
            <h3 style="margin: 0">{{ profile.name }}</h3>
            <p class="small muted mono-sm">{{ profile.suffix }}</p>
          </div>
          <span class="badge" :class="profile.inPeak ? 'warn' : 'plain'">{{
            profile.inPeak ? '高峰期' : '低谷期'
          }}</span>
        </header>
        <div class="kv">
          <span class="muted">配额倍率（峰 / 谷）</span>
          <span class="mono-sm"
            >{{ fmtRatio(profile.peakQuotaRate ?? 1) }} /
            {{ fmtRatio(profile.offPeakQuotaRate ?? 1) }}</span
          >
        </div>
        <div class="kv">
          <span class="muted">模型倍率覆盖</span>
          <span class="mono-sm">{{ profile.models?.length ?? 0 }} 个模型</span>
        </div>
      </article>
      <EmptyState v-if="profileRates.length === 0" text="暂无配额倍率配置" />
    </section>

    <section v-if="mode === 'rates'" class="card">
      <header class="card-head">
        <div>
          <h2>配额模型倍率</h2>
          <p class="card-sub">
            加权计费倍率（weighted_tokens = (输入 + 输出) × 倍率），峰谷时段按北京时间判定
          </p>
        </div>
        <span class="badge plain">{{ modelBoardSorted.length }} 个模型</span>
      </header>
      <div class="table-wrap">
        <table class="table">
          <thead>
            <tr>
              <th>模型</th>
              <th class="num">高峰倍率</th>
              <th class="num">低谷倍率</th>
              <th>涉及方案</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="row in modelBoardSorted" :key="row.model">
              <td class="mono-sm">{{ row.model }}</td>
              <td class="num mono-sm">{{ fmtRatio(row.peak) }}</td>
              <td class="num mono-sm">{{ fmtRatio(row.offPeak) }}</td>
              <td class="small muted">{{ (row.profiles ?? []).join('、') || '全局默认' }}</td>
            </tr>
            <tr v-if="modelBoardSorted.length === 0">
              <td colspan="4" class="muted small">暂无模型倍率配置</td>
            </tr>
          </tbody>
        </table>
      </div>
    </section>

    <template v-if="mode === 'planrates'">
      <section class="card">
        <header class="card-head">
          <div>
            <h2>方案模型倍率</h2>
            <p class="card-sub">逐方案、逐模型的配额倍率覆盖；未列出的模型使用方案级峰谷倍率</p>
          </div>
        </header>
        <div class="table-wrap">
          <table class="table">
            <thead>
              <tr>
                <th>方案</th>
                <th>模型</th>
                <th class="num">高峰倍率</th>
                <th class="num">低谷倍率</th>
              </tr>
            </thead>
            <tbody>
              <tr
                v-for="(row, index) in flatProfileModels"
                :key="`${row.profile}-${row.model}-${index}`"
              >
                <td>{{ row.profile }}</td>
                <td class="mono-sm">{{ row.model }}</td>
                <td class="num mono-sm">{{ fmtRatio(row.peak) }}</td>
                <td class="num mono-sm">{{ fmtRatio(row.offPeak) }}</td>
              </tr>
              <tr v-if="flatProfileModels.length === 0">
                <td colspan="4" class="muted small">暂无逐模型倍率配置</td>
              </tr>
            </tbody>
          </table>
        </div>
      </section>

      <section class="card">
        <header class="card-head">
          <div>
            <h2>方案模型分析</h2>
            <p class="card-sub">按方案查看模型用量与加权成本占比（窗口：{{ window }}）</p>
          </div>
          <div class="row" style="gap: 8px">
            <select v-model="selectedProfile" class="select">
              <option value="">选择方案</option>
              <option v-for="profile in profiles" :key="profile.suffix" :value="profile.suffix">
                {{ profile.name }}
              </option>
            </select>
            <select v-model="window" class="select">
              <option value="7d">近 7 天</option>
              <option value="30d">近 30 天</option>
              <option value="month">本月</option>
            </select>
            <button
              class="btn btn-sm"
              type="button"
              :disabled="!selectedProfile"
              @click="startAnalysis(selectedProfile)"
            >
              分析
            </button>
          </div>
        </header>
        <div v-if="!selectedProfile" class="empty">请选择方案后查看模型分析</div>
        <div v-else-if="analysisQuery.isPending.value" class="skeleton" style="height: 140px" />
        <div v-else-if="analysisQuery.isError.value" class="notice bad">模型分析加载失败</div>
        <div v-else class="table-wrap">
          <table class="table">
            <thead>
              <tr>
                <th>模型</th>
                <th class="num">请求数</th>
                <th class="num">输入</th>
                <th class="num">输出</th>
                <th class="num">加权 Token</th>
                <th class="num">成本</th>
                <th class="num">份额</th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="row in analysisRows" :key="row.model">
                <td class="mono-sm">{{ row.model }}</td>
                <td class="num mono-sm">{{ fmtNum(row.requests ?? 0) }}</td>
                <td class="num mono-sm">{{ fmtCompact(row.inputTokens ?? 0) }}</td>
                <td class="num mono-sm">{{ fmtCompact(row.outputTokens ?? 0) }}</td>
                <td class="num mono-sm">{{ fmtCompact(row.weighted ?? 0) }}</td>
                <td class="num mono-sm">{{ fmtCompact(row.cost ?? 0) }}</td>
                <td class="num mono-sm">{{ ((row.share ?? 0) * 100).toFixed(1) }}%</td>
              </tr>
              <tr v-if="analysisRows.length === 0">
                <td colspan="7" class="muted small">该方案在所选窗口内暂无模型用量</td>
              </tr>
            </tbody>
          </table>
        </div>
      </section>
    </template>
  </div>
</template>
