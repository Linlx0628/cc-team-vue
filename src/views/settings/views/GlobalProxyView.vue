<template>
  <div class="page">
    <header class="page-head">
      <div>
        <h1>全局代理</h1>
        <p class="page-sub">
          对所有方案生效的请求超时、重试、限流、上传预算，以及签到、加量申请与自动配额调整。
        </p>
      </div>
      <div class="card-tools">
        <span class="badge badge-plain">保存后以服务端回读值为准</span>
      </div>
    </header>

    <section class="card">
      <header class="card-head">
        <div>
          <div class="card-title">超时与重试</div>
          <div class="card-hint">
            超时含首包等待；流式空闲超时只在上游持续无数据时触发。熔断在连续失败达到阈值后暂停该上游。
          </div>
        </div>
      </header>
      <div class="form-grid three">
        <label class="field">
          <span class="label">JSON 请求超时（ms）</span>
          <input
            v-model.number="form.timeout"
            class="input num"
            type="number"
            min="10000"
            max="600000"
            step="1000"
          />
        </label>
        <label class="field">
          <span class="label">流式请求超时（ms）</span>
          <input
            v-model.number="form.streamTimeout"
            class="input num"
            type="number"
            min="60000"
            max="1800000"
            step="1000"
          />
        </label>
        <label class="field">
          <span class="label">流式空闲超时（ms）</span>
          <input
            v-model.number="form.streamIdleTimeout"
            class="input num"
            type="number"
            min="1000"
            max="600000"
            step="1000"
          />
        </label>
        <label class="field">
          <span class="label">最大重试次数</span>
          <input
            v-model.number="form.maxRetries"
            class="input num"
            type="number"
            min="0"
            max="10"
          />
        </label>
        <label class="field">
          <span class="label">重试基础延迟（ms）</span>
          <input
            v-model.number="form.retryDelay"
            class="input num"
            type="number"
            min="100"
            max="30000"
            step="100"
          />
        </label>
        <label class="field">
          <span class="label">可重试状态码</span>
          <input
            v-model="form.retryableStatusCodes"
            class="input mono-sm"
            placeholder="429,502,503,504"
          />
        </label>
        <label class="field">
          <span class="label">熔断失败阈值</span>
          <input
            v-model.number="form.circuitBreakerFailures"
            class="input num"
            type="number"
            min="1"
            max="50"
          />
        </label>
        <label class="field">
          <span class="label">熔断冷却（ms）</span>
          <input
            v-model.number="form.circuitBreakerCooldown"
            class="input num"
            type="number"
            min="1000"
            max="300000"
            step="1000"
          />
        </label>
        <label class="field">
          <span class="label">限流回落（秒）</span>
          <input
            v-model.number="form.rateLimitFallbackSeconds"
            class="input num"
            type="number"
            min="1"
            max="3600"
          />
        </label>
        <label class="field">
          <span class="label">粘性会话 TTL（秒）</span>
          <input
            v-model.number="form.stickySessionTtlSeconds"
            class="input num"
            type="number"
            min="0"
            max="86400"
          />
        </label>
        <label class="field">
          <span class="label">请求体上限（MB）</span>
          <input
            v-model.number="form.maxRequestBodyMb"
            class="input num"
            type="number"
            min="0"
            step="1"
          />
          <span class="field-hint">0 = 不限制；保存时换算为字节。</span>
        </label>
      </div>
    </section>

    <section class="card">
      <header class="card-head">
        <div>
          <div class="card-title">流量控制</div>
          <div class="card-hint">
            按用户与来源 IP 限速；0 表示对应维度不限制（每用户并发至少为 1）。
          </div>
        </div>
      </header>
      <div class="form-grid three">
        <label class="field">
          <span class="label">每用户最大并发数</span>
          <input
            v-model.number="form.maxConcurrentPerUser"
            class="input num"
            type="number"
            min="1"
            max="50"
          />
        </label>
        <label class="field">
          <span class="label">每用户每分钟请求数</span>
          <input
            v-model.number="form.rateLimitPerMinute"
            class="input num"
            type="number"
            min="1"
            max="600"
          />
        </label>
        <label class="field">
          <span class="label">每 IP 每分钟请求数</span>
          <input
            v-model.number="form.ipRateLimitPerMinute"
            class="input num"
            type="number"
            min="0"
            max="100000"
          />
        </label>
      </div>
    </section>

    <section class="card">
      <header class="card-head">
        <div>
          <div class="card-title">大请求上传预算</div>
          <div class="card-hint">
            请求体超过最小字节时，允许按倍数逐次扩大超时/重试预算；尝试次数为 0 表示关闭预算。
          </div>
        </div>
      </header>
      <div class="form-grid three">
        <label class="field">
          <span class="label">预算尝试次数</span>
          <input
            v-model.number="form.uploadBudgetAttempts"
            class="input num"
            type="number"
            min="0"
            max="100"
          />
        </label>
        <label class="field">
          <span class="label">每次扩大倍数</span>
          <input
            v-model.number="form.uploadBudgetBytesMult"
            class="input num"
            type="number"
            min="1"
            max="1000"
            step="1"
          />
        </label>
        <label class="field">
          <span class="label">触发预算的最小请求体（MB）</span>
          <input
            v-model.number="form.uploadBudgetMinMb"
            class="input num"
            type="number"
            min="0"
            step="1"
          />
        </label>
      </div>
    </section>

    <section class="card">
      <header class="card-head">
        <div>
          <div class="card-title">图片识别桥接</div>
          <div class="card-hint">
            指定后所有方案的图片转述请求固定走该方案的上游与密钥；订阅制编码端点可能以 405
            拒绝普通转述请求。
          </div>
        </div>
      </header>
      <div class="form-grid two">
        <label class="field">
          <span class="label">图片识别专用方案</span>
          <select v-model="form.imageBridgeProfile" class="select">
            <option value="">不指定（跟随成员所在方案）</option>
            <option v-for="profile in profileOptions" :key="profile.name" :value="profile.name">
              {{ profile.name }}{{ profile.protocol === 'responses' ? ' · OpenAI' : '' }}
            </option>
          </select>
        </label>
      </div>
    </section>

    <section class="card">
      <header class="card-head">
        <div>
          <div class="card-title">自动配额调整</div>
          <div class="card-hint">
            每日评估一次；命中条件时按增长率自动上调，受单次增幅与配额上限约束。
          </div>
        </div>
      </header>
      <label class="check">
        <input v-model="form.aqEnabled" type="checkbox" />
        启用自动调整（每日评估一次，符合条件自动上调配额）
      </label>
      <div class="form-grid three" :class="{ 'is-muted': !form.aqEnabled }">
        <label class="field">
          <span class="label">评估周期（天）</span>
          <input v-model.number="form.aqPeriod" class="input num" type="number" min="1" max="90" />
        </label>
        <label class="field">
          <span class="label">命中阈值（%）</span>
          <input
            v-model.number="form.aqHitThresholdPct"
            class="input num"
            type="number"
            min="50"
            max="100"
            step="5"
          />
          <span class="field-hint">用量达到配额的多少算命中。</span>
        </label>
        <label class="field">
          <span class="label">触发命中率（%）</span>
          <input
            v-model.number="form.aqTriggerRatePct"
            class="input num"
            type="number"
            min="30"
            max="100"
            step="10"
          />
          <span class="field-hint">命中天数占评估周期多少才触发。</span>
        </label>
        <label class="field">
          <span class="label">增长率（%）</span>
          <input
            v-model.number="form.aqIncreasePct"
            class="input num"
            type="number"
            min="0"
            max="900"
            step="5"
          />
          <span class="field-hint">每次上调比例，15 = ×1.15。</span>
        </label>
        <label class="field">
          <span class="label">安全系数（%）</span>
          <input
            v-model.number="form.aqSafetyPct"
            class="input num"
            type="number"
            min="0"
            max="1000"
            step="5"
          />
          <span class="field-hint">按均值计算时的余量，130 = ×1.3。</span>
        </label>
        <label class="field">
          <span class="label">单次最大增幅（倍）</span>
          <input
            v-model.number="form.aqMaxIncrease"
            class="input num"
            type="number"
            min="1"
            max="10"
            step="0.1"
          />
        </label>
        <label class="field">
          <span class="label">配额上限（token）</span>
          <input
            v-model.number="form.aqMaxQuota"
            class="input num"
            type="number"
            min="0"
            step="100000"
          />
        </label>
        <label class="field">
          <span class="label">冷却天数</span>
          <input
            v-model.number="form.aqCooldown"
            class="input num"
            type="number"
            min="0"
            max="365"
          />
          <span class="field-hint">两次调整的最小间隔。</span>
        </label>
      </div>
    </section>

    <section class="card">
      <header class="card-head">
        <div>
          <div class="card-title">每日签到</div>
          <div class="card-hint">
            Token 奖励加入当日临时加量（次日失效）；点数奖励直接加入本期点数预算。
          </div>
        </div>
      </header>
      <label class="check">
        <input v-model="form.checkInEnabled" type="checkbox" />
        启用每日签到
      </label>
      <div class="form-grid two">
        <label class="field">
          <span class="label">Token 奖励最小</span>
          <input
            v-model.number="form.checkInMin"
            class="input num"
            type="number"
            min="0"
            step="1000"
          />
        </label>
        <label class="field">
          <span class="label">Token 奖励最大</span>
          <input
            v-model.number="form.checkInMax"
            class="input num"
            type="number"
            min="0"
            step="1000"
          />
        </label>
        <label class="field">
          <span class="label">点数奖励最小</span>
          <input
            v-model.number="form.checkInPointMin"
            class="input num"
            type="number"
            min="0"
            step="1"
          />
        </label>
        <label class="field">
          <span class="label">点数奖励最大</span>
          <input
            v-model.number="form.checkInPointMax"
            class="input num"
            type="number"
            min="0"
            step="1"
          />
        </label>
      </div>
    </section>

    <section class="card">
      <header class="card-head">
        <div>
          <div class="card-title">加量申请</div>
          <div class="card-hint">成员可申请提高额度；管理员处理后计入每周上限，周一刷新。</div>
        </div>
      </header>
      <label class="check">
        <input v-model="form.quotaRequestEnabled" type="checkbox" />
        启用加量申请
      </label>
      <div class="form-grid two">
        <label class="field">
          <span class="label">每人每周处理上限（次）</span>
          <input
            v-model.number="form.quotaRequestWeeklyLimit"
            class="input num"
            type="number"
            min="0"
            max="1000"
          />
          <span class="field-hint">管理员处理后计入，周一刷新；0 相当于关闭。</span>
        </label>
      </div>
    </section>

    <p v-if="message" class="notice notice-bad">{{ message }}</p>

    <div class="form-actions save-bar">
      <span class="hint-line">保存后以服务端回读值为准（越界值会被后端夹取）。</span>
      <button class="btn btn-primary" :disabled="saving" @click="save">
        {{ saving ? '保存中…' : '保存全局配置' }}
      </button>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, reactive, ref, watch } from 'vue'
import { useQueryClient } from '@tanstack/vue-query'

import { getSettings, saveSettings } from '@/api/endpoints'
import { DEFAULT_PROXY } from '@/api/settings-model'
import type { ProxyConfig, SettingsUpdateRequest, SettingsView } from '@/api/types'
import { useUiStore } from '@/stores/ui'

const props = defineProps<{ view: SettingsView }>()
const emit = defineEmits<{ saved: [] }>()

const queryClient = useQueryClient()
const ui = useUiStore()

interface GlobalForm {
  timeout: number
  streamTimeout: number
  maxRetries: number
  retryDelay: number
  retryableStatusCodes: string
  circuitBreakerFailures: number
  circuitBreakerCooldown: number
  rateLimitFallbackSeconds: number
  streamIdleTimeout: number
  stickySessionTtlSeconds: number
  maxRequestBodyMb: number
  maxConcurrentPerUser: number
  rateLimitPerMinute: number
  ipRateLimitPerMinute: number
  uploadBudgetAttempts: number
  uploadBudgetBytesMult: number
  uploadBudgetMinMb: number
  imageBridgeProfile: string
  aqEnabled: boolean
  aqPeriod: number
  aqHitThresholdPct: number
  aqTriggerRatePct: number
  aqIncreasePct: number
  aqSafetyPct: number
  aqMaxIncrease: number
  aqMaxQuota: number
  aqCooldown: number
  checkInEnabled: boolean
  checkInMin: number
  checkInMax: number
  checkInPointMin: number
  checkInPointMax: number
  quotaRequestEnabled: boolean
  quotaRequestWeeklyLimit: number
}

const form = reactive<GlobalForm>(blankForm())
const saving = ref(false)
const message = ref('')

const profileOptions = computed(() => props.view.profiles ?? [])

function positive(value: unknown, fallback: number): number {
  const num = Number(value)
  return Number.isFinite(num) && num > 0 ? num : fallback
}

function blankForm(): GlobalForm {
  return {
    timeout: DEFAULT_PROXY.timeout,
    streamTimeout: DEFAULT_PROXY.streamTimeout,
    maxRetries: DEFAULT_PROXY.maxRetries,
    retryDelay: DEFAULT_PROXY.retryDelay,
    retryableStatusCodes: DEFAULT_PROXY.retryableStatusCodes.join(','),
    circuitBreakerFailures: DEFAULT_PROXY.circuitBreakerFailures,
    circuitBreakerCooldown: DEFAULT_PROXY.circuitBreakerCooldown,
    rateLimitFallbackSeconds: DEFAULT_PROXY.rateLimitFallbackSeconds,
    streamIdleTimeout: DEFAULT_PROXY.streamIdleTimeout,
    stickySessionTtlSeconds: DEFAULT_PROXY.stickySessionTtlSeconds,
    maxRequestBodyMb: 0,
    maxConcurrentPerUser: DEFAULT_PROXY.maxConcurrentPerUser,
    rateLimitPerMinute: DEFAULT_PROXY.rateLimitPerMinute,
    ipRateLimitPerMinute: DEFAULT_PROXY.ipRateLimitPerMinute,
    uploadBudgetAttempts: DEFAULT_PROXY.uploadBudgetAttempts,
    uploadBudgetBytesMult: DEFAULT_PROXY.uploadBudgetBytesMult,
    uploadBudgetMinMb: Math.round(DEFAULT_PROXY.uploadBudgetMinBytes / (1024 * 1024)),
    imageBridgeProfile: '',
    aqEnabled: false,
    aqPeriod: 5,
    aqHitThresholdPct: 90,
    aqTriggerRatePct: 90,
    aqIncreasePct: 15,
    aqSafetyPct: 130,
    aqMaxIncrease: 2,
    aqMaxQuota: 10_000_000,
    aqCooldown: 3,
    checkInEnabled: true,
    checkInMin: 10_000,
    checkInMax: 100_000,
    checkInPointMin: 10,
    checkInPointMax: 50,
    quotaRequestEnabled: true,
    quotaRequestWeeklyLimit: 3,
  }
}

function apply(view: SettingsView): void {
  const proxy: Partial<ProxyConfig> = { ...DEFAULT_PROXY, ...(view.proxy ?? {}) }
  form.timeout = positive(proxy.timeout, DEFAULT_PROXY.timeout)
  form.streamTimeout = positive(proxy.streamTimeout, DEFAULT_PROXY.streamTimeout)
  form.maxRetries = Number(proxy.maxRetries ?? DEFAULT_PROXY.maxRetries)
  form.retryDelay = positive(proxy.retryDelay, DEFAULT_PROXY.retryDelay)
  form.retryableStatusCodes = (
    proxy.retryableStatusCodes ?? DEFAULT_PROXY.retryableStatusCodes
  ).join(',')
  form.circuitBreakerFailures = positive(
    proxy.circuitBreakerFailures,
    DEFAULT_PROXY.circuitBreakerFailures,
  )
  form.circuitBreakerCooldown = positive(
    proxy.circuitBreakerCooldown,
    DEFAULT_PROXY.circuitBreakerCooldown,
  )
  form.rateLimitFallbackSeconds = positive(
    proxy.rateLimitFallbackSeconds,
    DEFAULT_PROXY.rateLimitFallbackSeconds,
  )
  form.streamIdleTimeout = positive(proxy.streamIdleTimeout, DEFAULT_PROXY.streamIdleTimeout)
  form.stickySessionTtlSeconds = Number(
    proxy.stickySessionTtlSeconds ?? DEFAULT_PROXY.stickySessionTtlSeconds,
  )
  form.maxRequestBodyMb = Math.round(Number(proxy.maxRequestBodyBytes ?? 0) / (1024 * 1024))
  form.maxConcurrentPerUser = positive(
    proxy.maxConcurrentPerUser,
    DEFAULT_PROXY.maxConcurrentPerUser,
  )
  form.rateLimitPerMinute = positive(proxy.rateLimitPerMinute, DEFAULT_PROXY.rateLimitPerMinute)
  form.ipRateLimitPerMinute = Number(
    proxy.ipRateLimitPerMinute ?? DEFAULT_PROXY.ipRateLimitPerMinute,
  )
  form.uploadBudgetAttempts = Number(
    proxy.uploadBudgetAttempts ?? DEFAULT_PROXY.uploadBudgetAttempts,
  )
  form.uploadBudgetBytesMult = positive(
    proxy.uploadBudgetBytesMult,
    DEFAULT_PROXY.uploadBudgetBytesMult,
  )
  form.uploadBudgetMinMb = Math.round(
    Number(proxy.uploadBudgetMinBytes ?? DEFAULT_PROXY.uploadBudgetMinBytes) / (1024 * 1024),
  )
  form.imageBridgeProfile = view.imageBridgeProfile ?? ''

  const quota = view.autoQuotaAdjust
  form.aqEnabled = Boolean(quota?.enabled)
  form.aqPeriod = Number(quota?.evaluationPeriodDays) || 5
  form.aqHitThresholdPct = Math.round(positive(quota?.hitThreshold, 0.9) * 100)
  form.aqTriggerRatePct = Math.round(positive(quota?.triggerRate, 0.9) * 100)
  form.aqIncreasePct = Math.round((positive(quota?.increaseFactor, 1.15) - 1) * 100)
  form.aqSafetyPct = Math.round(positive(quota?.safetyFactor, 1.3) * 100)
  form.aqMaxIncrease = positive(quota?.maxIncreaseFactor, 2)
  form.aqMaxQuota = Number(quota?.maxAutoQuota ?? 10_000_000)
  form.aqCooldown = Number(quota?.cooldownDays ?? 3)

  form.checkInEnabled = view.checkIn?.enabled !== false
  form.checkInMin = Number(view.checkIn?.minTokens ?? 10_000)
  form.checkInMax = Number(view.checkIn?.maxTokens ?? 100_000)
  form.checkInPointMin = Number(view.checkIn?.pointMinPoints ?? 10)
  form.checkInPointMax = Number(view.checkIn?.pointMaxPoints ?? 50)

  form.quotaRequestEnabled = view.quotaRequest?.enabled !== false
  form.quotaRequestWeeklyLimit = Number(view.quotaRequest?.weeklyLimit ?? 3)
}

watch(() => props.view, apply, { immediate: true, deep: false })

function intValue(value: unknown, fallback: number): number {
  const num = Number(value)
  return Number.isFinite(num) ? Math.trunc(num) : fallback
}

function parseCodes(text: string): number[] {
  const codes: number[] = []
  for (const part of text.split(/[,，\s]+/)) {
    const code = Number(part.trim())
    if (Number.isInteger(code) && code >= 100 && code <= 599 && !codes.includes(code)) {
      codes.push(code)
    }
  }
  return codes
}

function proxyPayload(): ProxyConfig {
  return {
    timeout: intValue(form.timeout, DEFAULT_PROXY.timeout),
    streamTimeout: intValue(form.streamTimeout, DEFAULT_PROXY.streamTimeout),
    maxRetries: intValue(form.maxRetries, DEFAULT_PROXY.maxRetries),
    retryDelay: intValue(form.retryDelay, DEFAULT_PROXY.retryDelay),
    retryableStatusCodes: parseCodes(form.retryableStatusCodes),
    maxConcurrentPerUser: intValue(form.maxConcurrentPerUser, DEFAULT_PROXY.maxConcurrentPerUser),
    rateLimitPerMinute: intValue(form.rateLimitPerMinute, DEFAULT_PROXY.rateLimitPerMinute),
    circuitBreakerFailures: intValue(
      form.circuitBreakerFailures,
      DEFAULT_PROXY.circuitBreakerFailures,
    ),
    circuitBreakerCooldown: intValue(
      form.circuitBreakerCooldown,
      DEFAULT_PROXY.circuitBreakerCooldown,
    ),
    rateLimitFallbackSeconds: intValue(
      form.rateLimitFallbackSeconds,
      DEFAULT_PROXY.rateLimitFallbackSeconds,
    ),
    streamIdleTimeout: intValue(form.streamIdleTimeout, DEFAULT_PROXY.streamIdleTimeout),
    stickySessionTtlSeconds: intValue(
      form.stickySessionTtlSeconds,
      DEFAULT_PROXY.stickySessionTtlSeconds,
    ),
    ipRateLimitPerMinute: intValue(form.ipRateLimitPerMinute, DEFAULT_PROXY.ipRateLimitPerMinute),
    maxRequestBodyBytes: Math.max(0, intValue(form.maxRequestBodyMb, 0)) * 1024 * 1024,
    uploadBudgetAttempts: intValue(form.uploadBudgetAttempts, DEFAULT_PROXY.uploadBudgetAttempts),
    uploadBudgetBytesMult: intValue(
      form.uploadBudgetBytesMult,
      DEFAULT_PROXY.uploadBudgetBytesMult,
    ),
    uploadBudgetMinBytes: Math.max(0, intValue(form.uploadBudgetMinMb, 0)) * 1024 * 1024,
  }
}

async function save(): Promise<void> {
  saving.value = true
  message.value = ''
  try {
    const payload: SettingsUpdateRequest = {
      proxy: proxyPayload(),
      imageBridge: { profile: form.imageBridgeProfile },
      autoQuotaAdjust: {
        enabled: form.aqEnabled,
        evaluationPeriodDays: intValue(form.aqPeriod, 5),
        hitThreshold: intValue(form.aqHitThresholdPct, 90) / 100,
        triggerRate: intValue(form.aqTriggerRatePct, 90) / 100,
        increaseFactor: 1 + intValue(form.aqIncreasePct, 15) / 100,
        safetyFactor: intValue(form.aqSafetyPct, 130) / 100,
        maxIncreaseFactor: Number(form.aqMaxIncrease) || 2,
        maxAutoQuota: intValue(form.aqMaxQuota, 10_000_000),
        cooldownDays: intValue(form.aqCooldown, 3),
      },
      checkIn: {
        enabled: form.checkInEnabled,
        minTokens: intValue(form.checkInMin, 10_000),
        maxTokens: intValue(form.checkInMax, 100_000),
        pointMinPoints: intValue(form.checkInPointMin, 10),
        pointMaxPoints: intValue(form.checkInPointMax, 50),
      },
      quotaRequest: {
        enabled: form.quotaRequestEnabled,
        weeklyLimit: intValue(form.quotaRequestWeeklyLimit, 3),
      },
    }
    await saveSettings(payload)
    const fresh = await getSettings()
    queryClient.setQueryData(['settings'], fresh)
    apply(fresh)
    ui.toast('全局配置已保存')
    emit('saved')
  } catch (err) {
    message.value = (err as Error).message || '保存失败'
    ui.toast(message.value, 'error')
  } finally {
    saving.value = false
  }
}
</script>

<style scoped>
.form-grid.three {
  grid-template-columns: repeat(3, minmax(0, 1fr));
}

.form-grid.two {
  grid-template-columns: repeat(2, minmax(0, 1fr));
}

.field-hint {
  font-size: 11.5px;
  color: var(--dim2);
  line-height: 1.45;
}

.check {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  font-size: 12.5px;
  color: var(--dim);
}

.card .check {
  margin-bottom: 12px;
}

.is-muted {
  opacity: 0.6;
}

.hint-line {
  font-size: 12px;
  color: var(--dim2);
}

.form-actions {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  padding-top: 4px;
}

.form-actions.save-bar {
  position: sticky;
  bottom: 0;
  z-index: 4;
  padding: 10px 12px;
  border: 1px solid var(--border);
  border-radius: 10px;
  background: var(--surface);
  box-shadow: 0 6px 18px rgb(23 33 28 / 8%);
}

@media (width < 1024px) {
  .form-grid.three,
  .form-grid.two {
    grid-template-columns: minmax(0, 1fr);
  }
}
</style>
