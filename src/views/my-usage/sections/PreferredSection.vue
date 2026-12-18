<template>
  <section v-if="visible" class="card">
    <div class="card-head">
      <div>
        <h2 class="card-title">请求方案</h2>
        <p class="card-hint">选择后新请求优先走该方案；不选按方案组调度自动选择。</p>
      </div>
    </div>

    <div v-for="block in protocolBlocks" :key="block.protocol" class="pref-protocol">
      <div class="pref-protocol-head">
        <strong>{{ block.label }}</strong>
        <span class="small muted">{{ block.hint }}</span>
      </div>

      <div class="table-wrap">
        <table class="table">
          <thead>
            <tr>
              <th>方案</th>
              <th>后缀</th>
              <th>直连情况</th>
              <th>峰 / 谷倍率</th>
              <th>计费</th>
              <th>限额</th>
              <th>操作</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <td>
                <div class="pref-name">默认自动</div>
                <div class="small muted">{{ autoHint(block.protocol) }}</div>
                <span v-if="autoInfo(block.protocol)?.inPeak" class="badge badge-warn">高峰</span>
              </td>
              <td class="mono-sm">—</td>
              <td class="mono-sm">—</td>
              <td class="num">—</td>
              <td><span class="badge badge-plain">调度</span></td>
              <td class="num">—</td>
              <td class="table-actions">
                <button
                  v-if="!isAuto(block.protocol)"
                  class="btn btn-xs"
                  type="button"
                  :disabled="saving !== ''"
                  @click="choose(block.protocol, '')"
                >
                  选择
                </button>
                <span v-else class="badge badge-ok">已选</span>
              </td>
            </tr>

            <tr v-for="plan in plansOf(block.protocol)" :key="plan.suffix">
              <td>
                <div class="pref-name">
                  {{ plan.name || plan.suffix }}
                  <span v-if="plan.isDefault" class="badge badge-info">默认</span>
                  <span v-for="tag in plan.tags ?? []" :key="tag" class="badge badge-plain">
                    {{ tag }}
                  </span>
                  <span v-if="plan.inPeak" class="badge badge-warn">高峰</span>
                </div>
                <div v-if="plan.quotaPoolLabel && !pointsMode" class="small muted">
                  额度池：{{ plan.quotaPoolLabel }}
                </div>
                <div v-if="planBlocked(plan)" class="small muted">
                  {{ blockedReason(plan) }}
                </div>
              </td>
              <td class="mono-sm">{{ plan.suffix }}</td>
              <td>
                <button
                  v-if="directUsable(plan)"
                  class="pref-dc"
                  type="button"
                  :title="`点击复制完整直连入口：${directPath(block.protocol, plan.suffix)}`"
                  @click="copyDirect(block.protocol, plan.suffix)"
                >
                  {{ directPath(block.protocol, plan.suffix) }}
                </button>
                <span
                  v-else
                  class="pref-dc inactive"
                  :title="directHint(plan)"
                >
                  {{ directPath(block.protocol, plan.suffix) }}
                </span>
                <div class="small muted">
                  {{
                    copied[`${block.protocol}:${plan.suffix}`] ||
                    (plan.directConnect
                      ? '可直连'
                      : plan.inGroup === false
                        ? '可直连（组外）'
                        : '—')
                  }}
                </div>
              </td>
              <td class="num small">
                <template v-if="pointsMode">
                  <div v-for="line in pointRateLines(plan)" :key="line.model" class="pref-rate">
                    <span :class="line.model ? 'mono-sm' : 'muted'">{{ line.model || '其他模型' }}</span>
                    <span :class="{ 'pref-rate-now': plan.inPeak === true }">峰 ×{{ fmtRate(line.peak) }}</span>
                    <span :class="{ 'pref-rate-now': plan.inPeak === false }">谷 ×{{ fmtRate(line.off) }}</span>
                  </div>
                  <span v-if="pointRateLines(plan).length === 0" title="未设置点数倍率，按 ×1 计">—</span>
                </template>
                <template v-else>
                  <span>峰 ×{{ fmtRate(ratePair(plan).peak) }}</span>
                  <span class="muted"> · </span>
                  <span>谷 ×{{ fmtRate(ratePair(plan).off) }}</span>
                </template>
              </td>
              <td>
                <span :class="['badge', plan.pointsEligible ? 'badge-info' : 'badge-plain']">
                  {{ plan.pointsEligible ? '点数' : '额度池' }}
                </span>
              </td>
              <td class="num small">{{ limitLabel(plan) }}</td>
              <td class="table-actions">
                <span v-if="currentSuffix(block.protocol) === plan.suffix" class="badge badge-ok">
                  已选
                </span>
                <button
                  v-else
                  class="btn btn-xs btn-primary"
                  type="button"
                  :disabled="saving !== '' || planBlocked(plan)"
                  :title="planBlocked(plan) ? blockedReason(plan) : `将 ${plan.name || plan.suffix} 设为首选`"
                  @click="choose(block.protocol, plan.suffix)"
                >
                  {{ saving === block.protocol ? '保存中…' : '选择' }}
                </button>
              </td>
            </tr>

            <tr v-if="plansOf(block.protocol).length === 0">
              <td colspan="7" class="small muted">当前协议下暂无可用方案</td>
            </tr>
          </tbody>
        </table>
      </div>

      <p v-if="errors[block.protocol]" class="notice notice-bad">{{ errors[block.protocol] }}</p>
    </div>
  </section>
</template>

<script setup lang="ts">
import { computed, reactive, ref } from 'vue'

import { setMyPreferredProfile } from '@/api/endpoints'
import type { MyPreferredPlan, MyPreferredProfiles, Protocol } from '@/api/types'
import { useUiStore } from '@/stores/ui'
import { copyText } from '@/utils/browser'
import { periodLabel } from '@/views/settings/helpers'
import { fmtTokens } from '../helpers'

const props = defineProps<{
  preferred?: MyPreferredProfiles
  pointsMode: boolean
}>()

const emit = defineEmits<{ (e: 'saved'): void }>()

const ui = useUiStore()
const saving = ref<Protocol | ''>('')
const errors = reactive<Record<Protocol, string>>({ anthropic: '', responses: '' })
const copied = reactive<Record<string, string>>({})

const protocolBlocks: { protocol: Protocol; label: string; hint: string }[] = [
  {
    protocol: 'anthropic',
    label: 'Anthropic（Claude Code）',
    hint: '不选时按 Anthropic 方案组调度',
  },
  {
    protocol: 'responses',
    label: 'OpenAI（Codex / Responses）',
    hint: '不选时按 OpenAI 方案组调度',
  },
]

const visible = computed(() => {
  const preferred = props.preferred
  if (!preferred || preferred.selfSelect === false) return false
  return true
})

function plansOf(protocol: Protocol): MyPreferredPlan[] {
  return props.preferred?.plans?.[protocol] ?? []
}

function isAuto(protocol: Protocol): boolean {
  const info = props.preferred?.[protocol]
  return !info?.suffix
}

function currentSuffix(protocol: Protocol): string {
  return props.preferred?.[protocol]?.suffix ?? ''
}

function autoInfo(protocol: Protocol) {
  return props.preferred?.auto?.[protocol]
}

function autoHint(protocol: Protocol): string {
  const auto = autoInfo(protocol)
  if (!auto) return '按方案组调度自动选择'
  if (auto.available === false) return '当前调度组没有可用的点数计费方案'
  const parts: string[] = []
  if (auto.groupName) parts.push(`调度组：${auto.groupName}`)
  if (auto.headName) parts.push(`当前优先 ${auto.headName}`)
  return parts.length > 0 ? parts.join(' · ') : '按方案组调度自动选择'
}

function directUsable(plan: MyPreferredPlan): boolean {
  return plan.directConnect === true || plan.inGroup === false
}

function directPath(protocol: Protocol, suffix: string): string {
  const tail = protocol === 'responses' ? '/v1' : '/'
  return `/${suffix}${tail}`
}

function directHint(plan: MyPreferredPlan): string {
  if (plan.inGroup !== false) {
    return '组内方案未开放直连，仅 /v1 入口（走组调度 failover）'
  }
  return '后端未返回直连能力，当前仅 /v1 入口'
}

function ratePair(plan: MyPreferredPlan): { peak: number; off: number } {
  return {
    peak: Number(plan.peak ?? 1),
    off: Number(plan.offPeak ?? 1),
  }
}

/** 点数模式下要展示的倍率行：模型级优先（与计费口径一致），方案级默认只管未单独配置的模型。 */
function pointRateLines(plan: MyPreferredPlan): { model: string; peak: number; off: number }[] {
  const lines = (plan.modelRates ?? []).map((rate) => ({
    model: rate.model,
    peak: Number(rate.peak ?? 1),
    off: Number(rate.offPeak ?? 1),
  }))
  const def = plan.pointDefault
  if (def?.set) lines.push({ model: '', peak: Number(def.peak ?? 1), off: Number(def.offPeak ?? 1) })
  return lines
}

function fmtRate(value: number): string {
  const num = Number.isFinite(value) ? value : 1
  return (Math.round(num * 100) / 100).toFixed(2)
}

/**
 * 限额列。额度池模式沿用池 / 个人日限额；点数模式对成员不执行池限额，
 * 只展示对该成员真正生效的方案点数上限（个人上限优先于方案总上限）。
 */
function limitLabel(plan: MyPreferredPlan): string {
  if (props.pointsMode) {
    const cap = plan.pointCap
    if (cap && cap.points > 0) {
      const period = periodLabel(cap.period).replace(/^每/, '')
      return `${Math.round(cap.points)} 点/${period} · ${cap.scope === 'user' ? '个人' : '方案'}`
    }
    return '不限'
  }
  if (plan.userLimit && plan.userLimit > 0) return `${fmtTokens(plan.userLimit)}/天 · 个人`
  if (plan.limit && plan.limit > 0) return `${fmtTokens(plan.limit)}/天 · 池`
  return '不限'
}

function planBlocked(plan: MyPreferredPlan): boolean {
  if (plan.active === false) return true
  return props.pointsMode && plan.pointsEligible === false
}

function blockedReason(plan: MyPreferredPlan): string {
  if (plan.reason) return `不可选：${plan.reason}`
  if (props.pointsMode && plan.pointsEligible === false) {
    return '不可选：该方案未开放点数计费'
  }
  return '不可选：当前不可用'
}

async function copyDirect(protocol: Protocol, suffix: string): Promise<void> {
  const url = `${window.location.origin}${directPath(protocol, suffix)}`
  const key = `${protocol}:${suffix}`
  try {
    await copyText(url)
    copied[key] = '已复制'
    ui.toast(`已复制直连入口：${url}`, 'ok')
    window.setTimeout(() => {
      delete copied[key]
    }, 1500)
  } catch {
    ui.toast(`复制失败，请手动复制：${url}`, 'error')
  }
}

async function choose(protocol: Protocol, suffix: string): Promise<void> {
  if (saving.value !== '') return
  saving.value = protocol
  errors[protocol] = ''
  try {
    await setMyPreferredProfile(protocol, suffix)
    ui.toast(suffix ? '已切换首选方案' : '已恢复自动调度', 'ok')
    emit('saved')
  } catch (error) {
    const message = (error as Error)?.message || '保存失败，请稍后再试'
    errors[protocol] = message
    ui.toast(message, 'error')
  } finally {
    saving.value = ''
  }
}
</script>

<style scoped>
.pref-protocol {
  margin-top: 18px;
}

.pref-protocol:first-of-type {
  margin-top: 8px;
}

.pref-protocol-head {
  display: flex;
  align-items: baseline;
  gap: 10px;
  margin-bottom: 8px;
  flex-wrap: wrap;
}

.pref-name {
  display: flex;
  align-items: center;
  gap: 6px;
  flex-wrap: wrap;
  font-weight: 600;
}

.pref-dc {
  padding: 0;
  border: 0;
  background: none;
  color: var(--accent, #2f6e50);
  font-family: var(--font-mono, ui-monospace, monospace);
  font-size: 12px;
  cursor: pointer;
  overflow-wrap: anywhere;
  text-align: left;
}

.pref-dc:hover {
  text-decoration: underline;
}

.pref-dc.inactive {
  color: var(--muted, #6b7280);
  cursor: default;
  text-decoration: line-through;
}

.pref-rate {
  display: flex;
  align-items: baseline;
  gap: 8px;
  white-space: nowrap;
}

.pref-rate + .pref-rate {
  margin-top: 2px;
}

/* 当前所处时段（峰 / 谷）的那一侧加粗，另一侧弱化。 */
.pref-rate-now {
  color: var(--accent, #2f6e50);
  font-weight: 600;
}
</style>
