<template>
  <section class="section">
    <div v-if="!usage" class="card"><span class="skeleton" style="height: 120px" /></div>
    <template v-else>
      <div class="metrics">
        <MetricCard label="本期已用点数" :value="fmtPoints(points?.usedPoints ?? 0)" />
        <MetricCard label="本期预算" :value="fmtPoints(points?.budgetPoints ?? 0)" />
        <MetricCard
          label="剩余点数"
          :value="fmtPoints(Math.max(0, (points?.budgetPoints ?? 0) - (points?.usedPoints ?? 0)))"
          :tone="points?.exhausted ? 'bad' : 'ok'"
        />
        <MetricCard
          label="兑换比例"
          :value="`1 点 = ${fmtNum(points?.unitTokens ?? 10000)} token`"
          sub="按计费 token 折算"
        />
      </div>

      <div v-if="points?.enabled" class="card">
        <header class="card-head">
          <div>
            <h2>点数周期</h2>
            <p class="muted">
              {{ points.periodStart }} ~ {{ points.periodEnd }} · 缓存读系数
              {{ points.cacheReadFactor }} / 写系数 {{ points.cacheWriteFactor }}
            </p>
          </div>
          <span class="badge" :class="points.exhausted ? 'bad' : 'ok'">{{
            points.exhausted ? '已耗尽' : '可用'
          }}</span>
        </header>
        <QuotaBar :pct="pointsPct" :width="320" />
        <p class="muted">
          点数 = round((新鲜输入 + 缓存读×{{ points.cacheReadFactor }} + 缓存写×{{
            points.cacheWriteFactor
          }}
          + 输出) ÷ {{ fmtNum(points.unitTokens) }} × 倍率)。
          <template v-if="(points.overPoints ?? 0) > 0"
            >超出预算 {{ fmtPoints(points.overPoints ?? 0) }} 点。</template
          >
        </p>
      </div>

      <div class="grid-2">
        <article class="card">
          <header class="card-head">
            <div>
              <h2>今日点数消耗</h2>
              <p class="muted">半小时粒度</p>
            </div>
          </header>
          <ChartCanvas
            v-if="hourlyData"
            type="bar"
            :data="hourlyData"
            :options="chartOptions"
            height="200px"
            aria-label="今日点数消耗"
          />
          <EmptyState v-else title="暂无点数消耗" hint="今天还没有产生点数的请求" />
        </article>
        <article class="card">
          <header class="card-head">
            <div>
              <h2>按模型 / 方案分布</h2>
              <p class="muted">按点数统计</p>
            </div>
          </header>
          <div class="grid-2">
            <table class="table">
              <thead>
                <tr>
                  <th>模型</th>
                  <th>点数</th>
                </tr>
              </thead>
              <tbody>
                <tr v-for="[model, value] in pointStats.byModel" :key="model">
                  <td class="mono">{{ model }}</td>
                  <td>{{ fmtPoints(value) }}</td>
                </tr>
                <tr v-if="pointStats.byModel.length === 0">
                  <td colspan="2" class="muted">暂无</td>
                </tr>
              </tbody>
            </table>
            <table class="table">
              <thead>
                <tr>
                  <th>方案</th>
                  <th>点数</th>
                </tr>
              </thead>
              <tbody>
                <tr v-for="[profile, value] in pointStats.byProfile" :key="profile">
                  <td>{{ profile }}</td>
                  <td>{{ fmtPoints(value) }}</td>
                </tr>
                <tr v-if="pointStats.byProfile.length === 0">
                  <td colspan="2" class="muted">暂无</td>
                </tr>
              </tbody>
            </table>
          </div>
        </article>
      </div>

      <div class="grid-2">
        <article class="card">
          <header class="card-head">
            <div>
              <h2>{{ checkinPointsMode ? '点数签到' : '额度签到' }}</h2>
              <p class="muted">
                {{
                  checkinPointsMode ? '签到获得的点数计入本期预算' : '签到获得的额度计入当日额度'
                }}
              </p>
            </div>
            <span v-if="checkin?.checkedInToday" class="badge ok">今日已签到</span>
          </header>
          <template v-if="checkin">
            <div class="metrics small-metrics">
              <MetricCard label="连续签到" :value="`${checkin.streak} 天`" />
              <MetricCard label="累计签到" :value="`${checkin.totalCheckIns} 次`" />
              <MetricCard
                label="累计获得"
                :value="
                  checkinPointsMode
                    ? `${fmtPoints(checkin.totalPoints ?? 0)} 点`
                    : fmtCompact(checkin.totalTokens)
                "
              />
            </div>
            <p class="muted">
              <template v-if="checkinPointsMode">
                每次随机 {{ fmtPoints(checkin.minPoints ?? 0) }} ~
                {{ fmtPoints(checkin.maxPoints ?? 0) }} 点，1 点 =
                {{ fmtNum(points?.unitTokens ?? 10000) }} token。
              </template>
              <template v-else>
                每次随机 {{ fmtCompact(checkin.minTokens) }} ~
                {{ fmtCompact(checkin.maxTokens) }} token，直接计入当日额度。
              </template>
            </p>
            <button
              class="btn accent"
              :disabled="!checkin.available || checkin.checkedInToday || busy"
              @click="doCheckin"
            >
              {{ checkin.checkedInToday ? '今日已签到' : '立即签到' }}
            </button>
          </template>
          <p v-else class="muted">签到功能未开启或当前 Key 暂无可签到方案。</p>
        </article>

        <article class="card">
          <header class="card-head">
            <div>
              <h2>申请加量</h2>
              <p class="muted">管理员审批后生效</p>
            </div>
            <span class="badge plain"
              >今日已提交 {{ quotaRequest?.todaySubmitted ? '1' : '0' }} / 每天 1 次</span
            >
          </header>
          <template v-if="quotaRequest">
            <label class="field">
              <span>额度池</span>
              <select v-model="requestForm.pool" class="select">
                <option value="">请选择额度池</option>
                <option v-for="pool in quotaRequest.pools" :key="pool.name" :value="pool.name">
                  {{ pool.label }}{{ pool.limited ? '（有日限额）' : '' }}
                </option>
              </select>
            </label>
            <label class="field">
              <span>申请理由（≤200 字）</span>
              <textarea
                v-model.trim="requestForm.reason"
                class="textarea"
                rows="3"
                maxlength="200"
              />
            </label>
            <button
              class="btn primary"
              :disabled="busy || quotaRequest.todaySubmitted"
              @click="submitRequest"
            >
              提交申请
            </button>
            <p v-if="quotaRequest.myRecent?.length" class="muted">
              最近申请：
              <span v-for="(item, index) in quotaRequest.myRecent.slice(0, 3)" :key="index">
                {{ statusText(item.status) }}（{{ bjClock(item.createdAt) }}）{{
                  index < 2 ? ' · ' : ''
                }}
              </span>
            </p>
          </template>
          <p v-else class="muted">当前为点数模式，无需申请额度。</p>
        </article>
      </div>

      <article v-if="preferred?.selfSelect" class="card">
        <header class="card-head">
          <div>
            <h2>偏好方案</h2>
            <p class="muted">请求未指定 suffix 时优先使用偏好方案</p>
          </div>
        </header>
        <div class="grid-2">
          <label v-for="protocol in protocols" :key="protocol" class="field">
            <span>{{
              protocol === 'anthropic' ? 'Anthropic（Claude Code）' : 'OpenAI（Codex）'
            }}</span>
            <div class="pref-row">
              <select v-model="preferredForm[protocol]" class="select">
                <option value="">自动（按方案组调度）</option>
                <option
                  v-for="plan in preferred?.plans?.[protocol] ?? []"
                  :key="plan.suffix"
                  :value="plan.suffix"
                >
                  {{ plan.name }}（{{ plan.suffix }}）
                </option>
              </select>
              <button class="btn ghost sm" :disabled="busy" @click="savePreferred(protocol)">
                保存
              </button>
            </div>
          </label>
        </div>
        <p v-if="message" class="notice" :class="messageTone">{{ message }}</p>
      </article>
    </template>
  </section>
</template>

<script setup lang="ts">
import { computed, reactive, ref } from 'vue'
import { useQueryClient } from '@tanstack/vue-query'

import type { MyUsageResponse } from '@/api/types'
import { checkIn, setMyPreferredProfile, submitQuotaRequest } from '@/api/endpoints'
import { fmtCompact, fmtNum, fmtPoints } from '@/utils/format'
import { HALF_HOUR_LABELS, bjClock } from '@/utils/time'
import MetricCard from '@/components/ui/MetricCard.vue'
import QuotaBar from '@/components/ui/QuotaBar.vue'
import EmptyState from '@/components/ui/EmptyState.vue'
import ChartCanvas from '@/components/charts/ChartCanvas.vue'
import { quotaPct } from '../helpers'

const props = defineProps<{ usage?: MyUsageResponse }>()
const emit = defineEmits<{ refresh: [] }>()
const queryClient = useQueryClient()

const points = computed(() => props.usage?.points)
const pointsPct = computed(() =>
  points.value ? quotaPct(points.value.usedPoints, points.value.budgetPoints) : 0,
)
const checkin = computed(() => props.usage?.checkin)
/** 点数模式下签到发点数，额度模式下签到发额度。 */
const checkinPointsMode = computed(
  () =>
    checkin.value?.mode === 'points' ||
    Boolean(points.value?.enabled) ||
    checkin.value?.minPoints !== undefined,
)
const quotaRequest = computed(() => props.usage?.quotaRequest)
const preferred = computed(() => props.usage?.preferredProfiles)
const protocols = ['anthropic', 'responses'] as const

const pointStats = computed(() => ({
  byModel: Object.entries(props.usage?.pointStats?.byModel ?? {}).slice(0, 8),
  byProfile: Object.entries(props.usage?.pointStats?.byProfile ?? {}).slice(0, 8),
}))

const hourlyData = computed(() => {
  const hourly = props.usage?.pointHourly ?? {}
  if (Object.keys(hourly).length === 0) return null
  const labels = HALF_HOUR_LABELS.filter((slot) => slot in hourly)
  if (labels.length === 0) return null
  return {
    labels,
    datasets: [
      {
        label: '点数',
        data: labels.map((slot) => hourly[slot] ?? 0),
        backgroundColor: '#4a6fa5',
        borderRadius: 3,
        maxBarThickness: 8,
      },
    ],
  }
})

const chartOptions = {
  responsive: true,
  maintainAspectRatio: false,
  plugins: { legend: { display: false } },
  scales: {
    x: { grid: { display: false }, ticks: { maxTicksLimit: 12 } },
    y: { beginAtZero: true },
  },
}

const requestForm = reactive({ pool: '', reason: '' })
const preferredForm = reactive<Record<'anthropic' | 'responses', string>>({
  anthropic: props.usage?.preferredProfiles?.anthropic?.suffix ?? '',
  responses: props.usage?.preferredProfiles?.responses?.suffix ?? '',
})
const busy = ref(false)
const message = ref('')
const messageTone = ref<'ok' | 'warn' | 'bad'>('ok')

function statusText(status: string): string {
  if (status === 'pending') return '待处理'
  if (status === 'handled') return '已通过'
  if (status === 'rejected') return '已驳回'
  return status
}

async function refresh(): Promise<void> {
  emit('refresh')
  await queryClient.invalidateQueries({ queryKey: ['my-usage'] })
}

async function doCheckin(): Promise<void> {
  busy.value = true
  try {
    const result = await checkIn()
    if (result.mode === 'points' || checkinPointsMode.value) {
      message.value = `签到成功！获得 ${fmtPoints(result.amount)} 点，已计入本期预算。`
    } else {
      message.value = `签到成功！获得 ${fmtCompact(result.amount)} token，已计入当日额度。`
    }
    messageTone.value = 'ok'
    await refresh()
  } catch (err) {
    message.value = (err as Error).message
    messageTone.value = 'bad'
  } finally {
    busy.value = false
  }
}

async function submitRequest(): Promise<void> {
  if (!requestForm.pool) {
    message.value = '请选择额度池'
    messageTone.value = 'bad'
    return
  }
  if (!requestForm.reason) {
    message.value = '请填写申请理由'
    messageTone.value = 'bad'
    return
  }
  busy.value = true
  try {
    await submitQuotaRequest(requestForm.reason, requestForm.pool)
    message.value = '加量申请已提交，等待管理员审批'
    messageTone.value = 'ok'
    requestForm.reason = ''
    await refresh()
  } catch (err) {
    message.value = (err as Error).message
    messageTone.value = 'bad'
  } finally {
    busy.value = false
  }
}

async function savePreferred(protocol: 'anthropic' | 'responses'): Promise<void> {
  busy.value = true
  try {
    await setMyPreferredProfile(protocol, preferredForm[protocol])
    message.value = '偏好方案已更新'
    messageTone.value = 'ok'
    await refresh()
  } catch (err) {
    message.value = (err as Error).message
    messageTone.value = 'bad'
  } finally {
    busy.value = false
  }
}
</script>

<style scoped>
.small-metrics {
  grid-template-columns: repeat(3, minmax(0, 1fr));
  margin: 10px 0;
}
.pref-row {
  display: flex;
  gap: 8px;
}
.pref-row .select {
  flex: 1;
}
</style>
