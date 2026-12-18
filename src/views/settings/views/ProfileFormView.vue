<template>
  <section class="card profile-form">
    <header class="card-head owner">
      <div>
        <div class="card-title">
          {{ creating ? '新建方案' : form.name || '未命名方案' }}
          <span v-if="form.configured === false" class="badge badge-warn">未配置</span>
          <span v-else-if="!creating" class="badge badge-plain">已保存</span>
        </div>
        <div class="card-hint">方案决定上游地址、模型别名与倍率；保存后立即对成员生效。</div>
      </div>
      <div class="card-tools">
        <button class="btn btn-sm btn-ghost" @click="emit('cancel')">取消</button>
      </div>
    </header>

    <section class="form-section">
      <header class="card-head">
        <div>
          <div class="card-title">基础信息</div>
          <div class="card-hint">名称与 URL 后缀共同决定成员的接入地址，保存后不可随意改动。</div>
        </div>
      </header>
      <div class="form-grid two">
        <label class="field">
          <span class="label">方案名称</span>
          <input
            v-model="form.name"
            class="input"
            :disabled="!creating"
            placeholder="例如 Claude 官方"
          />
        </label>
        <label class="field">
          <span class="label">URL 后缀</span>
          <input v-model="form.suffix" class="input" placeholder="claude" />
        </label>
        <label class="field">
          <span class="label">协议</span>
          <select v-model="form.protocol" class="select">
            <option value="anthropic">Anthropic · Messages</option>
            <option value="responses">OpenAI · Responses</option>
          </select>
        </label>
        <label class="field">
          <span class="label">计费类型</span>
          <select v-model="form.billingType" class="select">
            <option value="coding_plan">编程套餐</option>
            <option value="token_plan">Token 套餐</option>
            <option value="on_demand">按量付费</option>
          </select>
        </label>
        <label class="field span-2">
          <span class="label">上游地址</span>
          <input v-model="form.upstream" class="input" placeholder="https://api.anthropic.com" />
        </label>
        <label v-if="form.protocol === 'responses'" class="field">
          <span class="label">Responses 出站路径</span>
          <input v-model="form.responsesPath" class="input" placeholder="/v1/responses" />
        </label>
        <label class="field">
          <span class="label">额度池</span>
          <select v-model="form.quotaPool" class="select">
            <option value="">不加入额度池</option>
            <option v-for="pool in poolOptions" :key="pool.name" :value="pool.name">
              {{ pool.name }} · {{ pool.label }}
            </option>
          </select>
        </label>
        <label class="field">
          <span class="label">默认上下文窗口</span>
          <input
            v-model.number="form.contextWindow"
            type="number"
            class="input num"
            min="1000"
            step="1000"
          />
        </label>
        <label class="field">
          <span class="label">图片桥辅助模型</span>
          <input v-model="imageBridgeModel" class="input" placeholder="留空 = 第一个多模态别名" />
        </label>
        <label class="field">
          <span class="label">工具模式兼容</span>
          <select v-model="toolPatternCompat" class="input">
            <option value="auto">自动（仅第三方 Anthropic 上游剥离）</option>
            <option value="always">总是剥离不支持的正则特性</option>
            <option value="off">关闭（只保留 400 后自愈）</option>
          </select>
        </label>
        <label class="check span-2">
          <input v-model="pointsEligible" type="checkbox" />
          参与点数计费（关闭则只走额度池配额）
        </label>
        <label class="check span-2">
          <input v-model="allowDirectConnect" type="checkbox" />
          允许点数成员直连（/后缀/ 可绕过方案组调度）
        </label>
        <p class="card-hint span-2">
          仅对启用点数预算且已分配真实 Key 的成员生效；组内方案默认只走 /v1 组调度。
        </p>
      </div>
    </section>

    <section class="form-section">
      <header class="card-head">
        <div>
          <div class="card-title">模型别名</div>
          <div class="card-hint">成员请求使用的别名 → 上游真实模型；至少一行完整。</div>
        </div>
        <div class="card-tools alias-tools">
          <button class="btn btn-sm btn-ghost" @click="addAlias()">＋ 添加别名</button>
          <span v-if="missingQuickAliases.length" class="quick-label">快捷：</span>
          <button
            v-for="preset in missingQuickAliases"
            :key="preset"
            class="btn btn-xs btn-ghost"
            @click="addAlias(preset)"
          >
            {{ preset }}
          </button>
        </div>
      </header>
      <div class="table-wrap">
        <table class="table">
          <thead>
            <tr>
              <th class="col-alias">别名</th>
              <th>真实模型</th>
              <th class="col-ctx num">上下文长度</th>
              <th class="col-mm">多模态</th>
              <th class="col-actions" />
            </tr>
          </thead>
          <tbody>
            <tr v-for="(row, index) in aliasRows" :key="index">
              <td><input v-model="row.alias" class="input input-sm" placeholder="jx-opus" /></td>
              <td>
                <input v-model="row.model" class="input input-sm" placeholder="claude-opus-4-1" />
              </td>
              <td class="num">
                <input
                  v-model.number="row.context"
                  type="number"
                  class="input input-sm num"
                  min="0"
                  step="1000"
                  list="cw-options"
                />
              </td>
              <td class="col-mm"><input v-model="row.multimodal" type="checkbox" /></td>
              <td class="col-actions">
                <div class="row-actions">
                  <button class="btn btn-xs btn-ghost" @click="aliasRows.splice(index, 1)">
                    删除
                  </button>
                </div>
              </td>
            </tr>
          </tbody>
        </table>
      </div>
      <datalist id="cw-options">
        <option v-for="cw in contextWindowOptions" :key="cw.value" :value="cw.value">
          {{ cw.label }}
        </option>
      </datalist>
      <div class="readonly-block">
        <span class="readonly-label">允许模型（自动）</span>
        <div class="chip-row">
          <span v-for="model in allowedModels" :key="model" class="chip mono-sm">{{ model }}</span>
          <span v-if="!allowedModels.length" class="muted small">— 添加别名后自动生成</span>
        </div>
      </div>
    </section>

    <section class="form-section">
      <header class="card-head">
        <div>
          <div class="card-title">高峰别名覆盖</div>
          <div class="card-hint">峰时请求把别名指向另一个真实模型；留空表示峰时沿用普通别名。</div>
        </div>
        <div class="card-tools">
          <button
            class="btn btn-sm btn-ghost"
            @click="peakAliasRows.push({ alias: '', model: '' })"
          >
            ＋ 添加覆盖
          </button>
        </div>
      </header>
      <div class="table-wrap">
        <table class="table">
          <thead>
            <tr>
              <th>别名</th>
              <th>峰时真实模型</th>
              <th class="col-actions" />
            </tr>
          </thead>
          <tbody>
            <tr v-for="(row, index) in peakAliasRows" :key="index">
              <td>
                <input v-model="row.alias" class="input input-sm" placeholder="jx-opus" />
              </td>
              <td>
                <input v-model="row.model" class="input input-sm" placeholder="claude-opus-4-1" />
              </td>
              <td class="col-actions">
                <div class="row-actions">
                  <button class="btn btn-xs btn-ghost" @click="peakAliasRows.splice(index, 1)">
                    删除
                  </button>
                </div>
              </td>
            </tr>
            <tr v-if="!peakAliasRows.length">
              <td colspan="3" class="table-empty">未配置高峰覆盖，峰时沿用普通别名。</td>
            </tr>
          </tbody>
        </table>
      </div>
    </section>

    <section class="form-section">
      <header class="card-head">
        <div>
          <div class="card-title">峰谷时段</div>
          <div class="card-hint">北京时间；start &gt; end 表示跨午夜，峰时按倍率计权。</div>
        </div>
        <div class="card-tools">
          <button
            class="btn btn-sm btn-ghost"
            @click="peakHours.push({ start: '14:00', end: '18:00' })"
          >
            ＋ 添加时段
          </button>
        </div>
      </header>
      <div class="rows">
        <div v-for="(row, index) in peakHours" :key="index" class="row-inline">
          <input v-model="row.start" class="input input-sm time" placeholder="14:00" />
          <span class="arrow">→</span>
          <input v-model="row.end" class="input input-sm time" placeholder="18:00" />
          <button class="btn btn-xs btn-ghost" @click="peakHours.splice(index, 1)">删除</button>
        </div>
        <p v-if="!peakHours.length" class="hint-line">未配置峰谷时段，全天按谷时倍率计费。</p>
      </div>
    </section>

    <section class="form-section">
      <header class="card-head">
        <div>
          <div class="card-title">配额倍率（加权 Token）</div>
          <div class="card-hint">
            默认倍率作用于所有模型，模型级配置优先；缓存读取按折算系数计权。
          </div>
        </div>
        <div class="card-tools">
          <button
            class="btn btn-sm btn-ghost"
            @click="quotaRateRows.push({ model: '', peak: 1, offPeak: 1 })"
          >
            ＋ 添加模型倍率
          </button>
        </div>
      </header>
      <div class="form-grid three">
        <label class="field">
          <span class="label">峰时倍率</span>
          <input
            v-model.number="form.peakQuotaRate"
            type="number"
            class="input num"
            min="0"
            step="0.05"
          />
        </label>
        <label class="field">
          <span class="label">谷时倍率</span>
          <input
            v-model.number="form.offPeakQuotaRate"
            type="number"
            class="input num"
            min="0"
            step="0.05"
          />
        </label>
        <label class="field">
          <span class="label">缓存读取折算系数</span>
          <input
            v-model.number="form.cacheReadQuotaRate"
            type="number"
            class="input num"
            min="0"
            max="1"
            step="0.05"
          />
        </label>
      </div>
      <div class="table-wrap">
        <table class="table">
          <thead>
            <tr>
              <th>模型</th>
              <th class="col-rate num">峰时倍率</th>
              <th class="col-rate num">谷时倍率</th>
              <th class="col-actions" />
            </tr>
          </thead>
          <tbody>
            <tr v-for="(row, index) in quotaRateRows" :key="index">
              <td>
                <input v-model="row.model" class="input input-sm" placeholder="claude-opus-4-1" />
              </td>
              <td class="num">
                <input
                  v-model.number="row.peak"
                  type="number"
                  class="input input-sm num"
                  step="0.05"
                />
              </td>
              <td class="num">
                <input
                  v-model.number="row.offPeak"
                  type="number"
                  class="input input-sm num"
                  step="0.05"
                />
              </td>
              <td class="col-actions">
                <div class="row-actions">
                  <button class="btn btn-xs btn-ghost" @click="quotaRateRows.splice(index, 1)">
                    删除
                  </button>
                </div>
              </td>
            </tr>
            <tr v-if="!quotaRateRows.length">
              <td colspan="4" class="table-empty">暂无模型级倍率，全部沿用上面的默认倍率。</td>
            </tr>
          </tbody>
        </table>
      </div>
      <p class="hint-line">
        未单独定价的模型按默认倍率：峰 ×{{ form.peakQuotaRate || 1 }} / 谷 ×{{
          form.offPeakQuotaRate || 1
        }}
        <template v-if="unpricedModels.length">
          （{{ unpricedModels.length }} 个：{{ unpricedModels.join('、') }}）
        </template>
        <template v-else>（全部模型均已单独定价）</template>
      </p>
    </section>

    <section class="form-section">
      <header class="card-head">
        <div>
          <div class="card-title">点数计费</div>
          <div class="card-hint">按次扣点；留空倍率表示按 1 计算，模型级配置优先。</div>
        </div>
        <div class="card-tools">
          <button
            class="btn btn-sm btn-ghost"
            @click="pointModelRows.push({ model: '', peak: 1, offPeak: 1 })"
          >
            ＋ 添加模型点数倍率
          </button>
        </div>
      </header>
      <div class="form-grid two">
        <label class="field">
          <span class="label">峰时点数倍率</span>
          <input
            v-model="pointPeakRate"
            type="number"
            class="input num"
            min="0"
            step="0.05"
            placeholder="留空 = 1"
          />
        </label>
        <label class="field">
          <span class="label">谷时点数倍率</span>
          <input
            v-model="pointOffPeakRate"
            type="number"
            class="input num"
            min="0"
            step="0.05"
            placeholder="留空 = 1"
          />
        </label>
        <label class="field">
          <span class="label">计费系数</span>
          <input
            v-model.number="form.pointsBillingFactor"
            type="number"
            class="input num"
            min="0.1"
            max="10"
            step="0.05"
          />
        </label>
        <label class="field">
          <span class="label">点数标签（逗号分隔）</span>
          <input v-model="pointTagsText" class="input" placeholder="标准, 高端" />
        </label>
      </div>
      <div class="table-wrap">
        <table class="table">
          <thead>
            <tr>
              <th>模型</th>
              <th class="col-rate num">峰时点数倍率</th>
              <th class="col-rate num">谷时点数倍率</th>
              <th class="col-actions" />
            </tr>
          </thead>
          <tbody>
            <tr v-for="(row, index) in pointModelRows" :key="index">
              <td>
                <input v-model="row.model" class="input input-sm" placeholder="claude-opus-4-1" />
              </td>
              <td class="num">
                <input
                  v-model.number="row.peak"
                  type="number"
                  class="input input-sm num"
                  step="0.05"
                />
              </td>
              <td class="num">
                <input
                  v-model.number="row.offPeak"
                  type="number"
                  class="input input-sm num"
                  step="0.05"
                />
              </td>
              <td class="col-actions">
                <div class="row-actions">
                  <button class="btn btn-xs btn-ghost" @click="pointModelRows.splice(index, 1)">
                    删除
                  </button>
                </div>
              </td>
            </tr>
            <tr v-if="!pointModelRows.length">
              <td colspan="4" class="table-empty">暂无模型级点数倍率，全部沿用上面的默认倍率。</td>
            </tr>
          </tbody>
        </table>
      </div>
    </section>

    <section class="form-section">
      <header class="card-head">
        <div>
          <div class="card-title">成员与真实 Key</div>
          <div class="card-hint">
            成员用虚拟 Key 接入；每日 Token 上限只作用于本方案，0 或留空表示不限制。
          </div>
        </div>
        <div class="card-tools">
          <button
            class="btn btn-sm btn-ghost"
            @click="
              memberList.push({
                userKey: '',
                username: '',
                key: '',
                disabled: false,
                dailyTokenLimit: 0,
              })
            "
          >
            ＋ 添加成员
          </button>
        </div>
      </header>
      <div class="table-wrap">
        <table class="table">
          <thead>
            <tr>
              <th class="col-member">成员</th>
              <th>真实 Key</th>
              <th class="col-limit num">每日 Token 上限</th>
              <th class="col-flag">禁用</th>
              <th class="col-actions" />
            </tr>
          </thead>
          <tbody>
            <tr v-for="(row, index) in memberList" :key="index">
              <td>
                <select v-model="row.userKey" class="select input-sm member-select">
                  <option value="">选择成员</option>
                  <option v-for="user in memberOptions" :key="user.key" :value="user.key">
                    {{ user.username }} · {{ user.key }}
                  </option>
                </select>
              </td>
              <td><input v-model="row.key" class="input input-sm" placeholder="sk-..." /></td>
              <td class="num">
                <input
                  v-model.number="row.dailyTokenLimit"
                  class="input input-sm num"
                  type="number"
                  min="0"
                  step="1000"
                  placeholder="不限"
                  title="0 或留空表示不限制"
                />
              </td>
              <td class="col-flag"><input v-model="row.disabled" type="checkbox" /></td>
              <td class="col-actions">
                <div class="row-actions">
                  <button class="btn btn-xs btn-ghost" @click="memberList.splice(index, 1)">
                    删除
                  </button>
                </div>
              </td>
            </tr>
            <tr v-if="!memberList.length">
              <td colspan="5" class="table-empty">
                还没有成员，点右上角「添加成员」为成员配置真实 Key。
              </td>
            </tr>
          </tbody>
        </table>
      </div>
    </section>

    <div class="form-actions save-bar">
      <p v-if="message" class="notice" :class="noticeClass">{{ message }}</p>
      <div class="actions">
        <button class="btn btn-sm btn-ghost" :disabled="saving || creating" @click="test">
          测试连通性
        </button>
        <button class="btn btn-sm btn-ghost" @click="save(true)">保存并设为默认</button>
        <button class="btn btn-primary" :disabled="saving" @click="save(false)">
          {{ saving ? '保存中…' : '保存方案' }}
        </button>
      </div>
    </div>

    <div class="danger-zone">
      <div class="danger-copy">
        <span class="danger-title">方案管理</span>
        <span class="card-hint">克隆 / 重命名 / 导出不会影响成员；删除后该方案立即停止服务。</span>
      </div>
      <div class="card-tools">
        <button class="btn btn-sm btn-ghost" @click="clone">克隆</button>
        <button class="btn btn-sm btn-ghost" @click="rename">重命名</button>
        <button class="btn btn-sm btn-ghost" @click="exportProfile">导出</button>
        <button class="btn btn-sm btn-danger" @click="remove">删除</button>
      </div>
    </div>
  </section>

  <AppDialog :open="exportOpen" title="导出方案分享码" width="560px" @close="exportOpen = false">
    <p class="muted small">
      分享码用于在另一套环境重建同名方案；<strong>不含成员分配与额度池，也不含真实上游 Key</strong
      >，但仍请勿随意外发。
    </p>
    <textarea v-model="exportText" class="input code-area" readonly rows="8" spellcheck="false" />
    <template #footer>
      <button class="btn btn-sm btn-ghost" @click="exportOpen = false">关闭</button>
      <button class="btn btn-sm btn-primary" @click="copyExportCode">复制分享码</button>
    </template>
  </AppDialog>
</template>

<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useQueryClient } from '@tanstack/vue-query'

import AppDialog from '@/components/ui/AppDialog.vue'

import {
  cloneProfile as cloneProfileRequest,
  deleteProfile,
  exportProfile as exportProfileRequest,
  getSettings,
  renameProfile,
  saveGlobalUser,
  saveProfile,
  setDefaultProfile,
  testProfile,
} from '@/api/endpoints'
import {
  cloneProfile,
  findProfile,
  fromAliasRows,
  fromRateRows,
  globalUserOptions,
  memberRows,
  membersToProfileUsers,
  profileSavePayload,
  quotaPoolList,
  toAliasRows,
  toRateRows,
} from '@/api/settings-model'
import type { PeakHour, ProfileMember, SettingsProfileDetail, SettingsView } from '@/api/types'
import { copyText } from '@/utils/browser'
import { useUiStore } from '@/stores/ui'

const props = defineProps<{
  view: SettingsView
  profileName: string
  creating: boolean
}>()
const emit = defineEmits<{ saved: []; cancel: []; select: [name: string] }>()

const queryClient = useQueryClient()
const ui = useUiStore()

interface AliasEditRow {
  alias: string
  model: string
  context: number
  multimodal: boolean
}
interface RateEditRow {
  model: string
  peak: number
  offPeak: number
}
interface PointRateEditRow {
  model: string
  peak: number | null
  offPeak: number | null
}
interface MemberEditRow {
  userKey: string
  username: string
  key: string
  disabled: boolean
  dailyTokenLimit: number | null
}

const form = ref<SettingsProfileDetail>(emptyProfile())
const aliasRows = ref<AliasEditRow[]>([])
const quotaRateRows = ref<RateEditRow[]>([])
const pointModelRows = ref<PointRateEditRow[]>([])
const peakAliasRows = ref<Array<{ alias: string; model: string }>>([])
const peakHours = ref<PeakHour[]>([])
const memberList = ref<MemberEditRow[]>([])
const originalMemberKeys = ref<string[]>([])
const pointTagsText = ref('')
const imageBridgeModel = ref('')
const saving = ref(false)
const message = ref('')
const messageTone = ref<'ok' | 'warn' | 'bad'>('ok')
const noticeClass = computed(() => `notice-${messageTone.value}`)

function emptyProfile(): SettingsProfileDetail {
  return {
    name: '',
    suffix: '',
    protocol: 'anthropic',
    billingType: 'coding_plan',
    upstream: '',
    allowedModels: [],
    modelAliases: {},
    peakModelAliases: {},
    modelContextWindows: {},
    modelMultimodal: {},
    peakHours: [],
    peakQuotaRate: 1,
    offPeakQuotaRate: 1,
    modelQuotaRates: {},
    pointsEligible: true,
    allowDirectConnect: false,
    pointPeakRate: null,
    pointOffPeakRate: null,
    pointModelRates: {},
    pointsBillingFactor: 1,
    cacheReadQuotaRate: 0,
    pointTags: [],
    quotaPool: '',
    responsesPath: '/v1/responses',
    contextWindow: 128000,
  }
}

const toolPatternCompat = computed({
  get: () => form.value.toolPatternCompat || 'auto',
  set: (value: string) => {
    form.value.toolPatternCompat = value
  },
})

const pointsEligible = computed({
  get: () => form.value.pointsEligible !== false,
  set: (value: boolean) => {
    form.value.pointsEligible = value
  },
})
const allowDirectConnect = computed({
  get: () => form.value.allowDirectConnect === true,
  set: (value: boolean) => {
    form.value.allowDirectConnect = value
  },
})
const pointPeakRate = computed({
  get: () =>
    form.value.pointPeakRate === null || form.value.pointPeakRate === undefined
      ? ''
      : form.value.pointPeakRate,
  set: (value: string) => {
    form.value.pointPeakRate = value === '' ? null : Number(value)
  },
})
const pointOffPeakRate = computed({
  get: () =>
    form.value.pointOffPeakRate === null || form.value.pointOffPeakRate === undefined
      ? ''
      : form.value.pointOffPeakRate,
  set: (value: string) => {
    form.value.pointOffPeakRate = value === '' ? null : Number(value)
  },
})

const poolOptions = computed(() => quotaPoolList(props.view))
const memberOptions = computed(() => globalUserOptions(props.view))
const allowedModels = computed(() =>
  Array.from(new Set(aliasRows.value.map((row) => row.model.trim()).filter(Boolean))),
)
const unpricedModels = computed(() => {
  const priced = new Set(quotaRateRows.value.map((row) => row.model.trim()).filter(Boolean))
  return allowedModels.value.filter((model) => !priced.has(model))
})

// 表单快照：reset() 之后立刻记一份，用来判断用户有没有未保存的改动。
let baseline = ''
function snapshot(): string {
  try {
    return JSON.stringify(buildProfile())
  } catch {
    return ''
  }
}

watch(
  () => [props.profileName, props.creating] as const,
  () => reset(),
  { immediate: true },
)

// 设置数据刷新（保存后回读、窗口聚焦重拉、定时刷新）时：表单没动过就用新数据
// 覆盖；有未保存改动则保留用户正在编辑的内容，避免后台刷新把输入冲掉。
watch(
  () => props.view,
  () => {
    if (props.creating || snapshot() === baseline) {
      reset()
      return
    }
    // 正在编辑的方案已被删除/重命名：只能重置到新的选中项。
    if (!findProfile(props.view, props.profileName)) reset()
  },
)

function reset(): void {
  const source = props.creating ? null : findProfile(props.view, props.profileName)
  const next = source ? cloneProfile(source) : emptyProfile()
  if (next.name === '' && props.profileName) next.name = props.profileName
  if (!next.suffix && next.name) next.suffix = next.name
  form.value = next
  aliasRows.value = toAliasRows(next.modelAliases).map((row) => ({
    alias: row.alias,
    model: row.model,
    context: next.modelContextWindows?.[row.alias] ?? next.contextWindow ?? 128000,
    multimodal: Boolean(next.modelMultimodal?.[row.alias]),
  }))
  if (aliasRows.value.length === 0)
    aliasRows.value.push({ alias: '', model: '', context: 128000, multimodal: true })
  quotaRateRows.value = toRateRows(next.modelQuotaRates).map((row) => ({
    model: row.model,
    peak: row.peak,
    offPeak: row.offPeak,
  }))
  pointModelRows.value = Object.entries(next.pointModelRates ?? {}).map(([model, rate]) => ({
    model,
    peak: rate?.peak ?? null,
    offPeak: rate?.offPeak ?? null,
  }))
  peakAliasRows.value = Object.entries(next.peakModelAliases ?? {}).map(([alias, model]) => ({
    alias,
    model,
  }))
  peakHours.value = (next.peakHours ?? []).map((row) => ({ start: row.start, end: row.end }))
  imageBridgeModel.value = next.imageBridge?.model ?? ''
  pointTagsText.value = (next.pointTags ?? []).join(', ')
  memberList.value = (props.creating ? [] : memberRows(props.view, next.suffix)).map((row) => ({
    userKey: row.userKey,
    username: row.username,
    key: row.key,
    disabled: row.disabled,
    dailyTokenLimit: Number(row.dailyTokenLimit ?? 0) || 0,
  }))
  originalMemberKeys.value = memberList.value.map((row) => row.userKey.trim()).filter(Boolean)
  message.value = ''
  baseline = snapshot()
}

const quickAliases = ['jx-fable', 'jx-opus', 'jx-haiku', 'jx-sonnet']
const missingQuickAliases = computed(() =>
  quickAliases.filter((preset) => !aliasRows.value.some((row) => row.alias === preset)),
)
const contextWindowOptions = [
  { value: 32768, label: '32K（32,768）' },
  { value: 65536, label: '64K（65,536）' },
  { value: 128000, label: '128K（128,000）' },
  { value: 200000, label: '200K（200,000）' },
  { value: 262144, label: '256K（262,144）' },
  { value: 400000, label: '400K（400,000）' },
  { value: 1048576, label: '1M（1,048,576）' },
]

function addAlias(alias = ''): void {
  if (alias && aliasRows.value.some((row) => row.alias === alias)) return
  aliasRows.value.push({ alias, model: '', context: 128000, multimodal: true })
}

function buildProfile(): SettingsProfileDetail {
  const profile = cloneProfile(form.value)
  profile.modelAliases = fromAliasRows(
    aliasRows.value.map((row) => ({ alias: row.alias, model: row.model })),
  )
  profile.allowedModels = allowedModels.value
  profile.modelContextWindows = Object.fromEntries(
    aliasRows.value
      .filter((row) => row.alias && row.model)
      .map((row) => [row.alias, row.context || 128000]),
  )
  profile.modelMultimodal = Object.fromEntries(
    aliasRows.value
      .filter((row) => row.alias && row.model)
      .map((row) => [row.alias, row.multimodal]),
  )
  profile.peakModelAliases = fromAliasRows(
    peakAliasRows.value.map((row) => ({ alias: row.alias, model: row.model })),
  )
  profile.modelQuotaRates = fromRateRows(quotaRateRows.value.filter((row) => row.model.trim()))
  profile.pointModelRates = Object.fromEntries(
    pointModelRows.value
      .filter((row) => row.model.trim())
      .map((row) => [row.model, { peak: row.peak, offPeak: row.offPeak }]),
  )
  profile.peakHours = peakHours.value.filter((row) => row.start && row.end)
  profile.pointTags = pointTagsText.value
    .split(/[,，]/)
    .map((item) => item.trim())
    .filter(Boolean)
  profile.imageBridge = { enabled: Boolean(imageBridgeModel.value), model: imageBridgeModel.value }
  profile.users = membersToProfileUsers(
    memberList.value
      .filter((row) => row.userKey && row.key.trim())
      .map((row) => ({
        userKey: row.userKey,
        username: row.username,
        key: row.key,
        disabled: row.disabled,
        dailyTokenLimit: row.dailyTokenLimit,
      })),
  ) as Record<string, ProfileMember>
  return profile
}

/** 回读校验：只报有问题的成员键与字段，不把真实 Key 写进界面。 */
function memberMismatches(
  expected: Record<string, ProfileMember>,
  actual: Record<string, ProfileMember> | undefined,
): string[] {
  const problems: string[] = []
  const actualUsers = actual ?? {}
  const expectedKeys = Object.keys(expected).sort()
  const actualKeys = Object.keys(actualUsers).sort()
  if (expectedKeys.join(',') !== actualKeys.join(',')) problems.push('成员列表')
  for (const key of expectedKeys) {
    const want = expected[key]
    const got = actualUsers[key]
    if (!got) continue
    if (Boolean(want.disabled) !== Boolean(got.disabled)) problems.push(`${key}(禁用)`)
    if ((Number(want.dailyTokenLimit) || 0) !== (Number(got.dailyTokenLimit) || 0))
      problems.push(`${key}(每日上限)`)
    if ((want.key ?? '') !== (got.key ?? '')) problems.push(`${key}(真实 Key)`)
  }
  return problems
}

async function save(makeDefault: boolean): Promise<void> {
  if (!form.value.name.trim() || !form.value.suffix.trim()) {
    message.value = '方案名称与 URL 后缀不能为空'
    messageTone.value = 'warn'
    return
  }
  const incomplete = memberList.value.filter((row) => row.userKey.trim() && !row.key.trim())
  if (incomplete.length) {
    message.value = `成员「${incomplete[0].username || incomplete[0].userKey}」的真实 Key 不能为空；如需移除请点删除`
    messageTone.value = 'warn'
    return
  }
  if (!(form.value.upstream ?? '').trim()) {
    message.value = '上游地址不能为空'
    messageTone.value = 'warn'
    return
  }
  saving.value = true
  message.value = ''
  try {
    const profile = buildProfile()
    await saveProfile({ ...profileSavePayload(profile), profile: profile.name })
    // profile save 的 users 是深合并，删除成员必须走 global-user 的整表替换。
    const nextKeys = new Set(Object.keys(profile.users ?? {}))
    const removed = originalMemberKeys.value.filter((key) => !nextKeys.has(key))
    if (removed.length) {
      await saveGlobalUser({
        profileUsers: (profile.users ?? {}) as Record<string, unknown>,
        profileSuffix: profile.suffix,
      })
    }
    if (makeDefault && profile.protocol) {
      await setDefaultProfile(profile.name, profile.protocol)
    }
    // 回读验证：确认成员 Key / disabled / 每日上限真的落盘，而不是只在请求里。
    const fresh = await getSettings()
    const saved = findProfile(fresh, profile.name)
    const problems = saved
      ? memberMismatches(profile.users ?? {}, saved.users)
      : ['方案未出现在设置数据中']
    if (problems.length) {
      queryClient.setQueryData(['settings'], fresh)
      const text = `保存后回读校验未通过：${problems.slice(0, 4).join('、')}${problems.length > 4 ? ' 等' : ''}`
      message.value = text
      messageTone.value = 'bad'
      ui.toast(text, 'error')
      return
    }
    queryClient.setQueryData(['settings'], fresh)
    ui.toast(`方案「${profile.name}」已保存`)
    baseline = snapshot()
    emit('saved')
    emit('select', profile.name)
  } catch (err) {
    message.value = (err as Error).message || '保存失败'
    messageTone.value = 'bad'
  } finally {
    saving.value = false
  }
}

async function test(): Promise<void> {
  if (!form.value.name) return
  try {
    const result = await testProfile(form.value.name)
    message.value = result.ok
      ? `连通性正常${result.latencyMs ? ` · ${result.latencyMs}ms` : ''}${result.model ? ` · ${result.model}` : ''}`
      : `测试失败：${result.message ?? '未知错误'}`
    messageTone.value = result.ok ? 'ok' : 'bad'
  } catch (err) {
    message.value = (err as Error).message || '测试失败'
    messageTone.value = 'bad'
  }
}

async function clone(): Promise<void> {
  if (!form.value.name) return
  try {
    await cloneProfileRequest(form.value.name)
    ui.toast(`已克隆方案「${form.value.name}」`)
    await queryClient.invalidateQueries({ queryKey: ['settings'] })
  } catch (err) {
    ui.toast((err as Error).message || '克隆失败', 'error')
  }
}

async function rename(): Promise<void> {
  const next = window.prompt('新的方案名称', form.value.name)
  if (!next || next === form.value.name) return
  try {
    await renameProfile(form.value.name, next)
    ui.toast('方案已重命名')
    await queryClient.invalidateQueries({ queryKey: ['settings'] })
    emit('select', next)
  } catch (err) {
    ui.toast((err as Error).message || '重命名失败', 'error')
  }
}

async function remove(): Promise<void> {
  if (!form.value.name) return
  if (!window.confirm(`确认删除方案「${form.value.name}」？该操作不可撤销。`)) return
  try {
    await deleteProfile(form.value.name)
    ui.toast('方案已删除')
    emit('saved')
    emit('cancel')
  } catch (err) {
    ui.toast((err as Error).message || '删除失败', 'error')
  }
}

const exportOpen = ref(false)
const exportText = ref('')

async function exportProfile(): Promise<void> {
  if (!form.value.name) return
  try {
    const result = await exportProfileRequest(form.value.name)
    // cc-team-go 返回 {ok,code,name,suffix,protocol}；分享码优先，兼容旧的 profile 字段。
    exportText.value = result.code ?? JSON.stringify(result.profile ?? result, null, 2)
    exportOpen.value = true
  } catch (err) {
    ui.toast((err as Error).message || '导出失败', 'error')
  }
}

async function copyExportCode(): Promise<void> {
  try {
    await copyText(exportText.value)
    ui.toast('方案分享码已复制')
  } catch {
    ui.toast('复制失败，请手动全选复制', 'error')
  }
}
</script>

<style scoped>
.chip {
  display: inline-flex;
  align-items: center;
  padding: 2px 8px;
  border-radius: 999px;
  border: 1px solid var(--line);
  background: var(--panel, #fff);
  color: var(--ink-2, #444);
}

.readonly-block {
  display: flex;
  flex-direction: column;
  gap: 6px;
  padding-top: 4px;
}

.readonly-label {
  font-size: 12px;
  color: var(--muted);
}

.chip-row {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}

.code-area {
  margin-top: 10px;
  width: 100%;
  font-family: var(--mono, ui-monospace, SFMono-Regular, Menlo, monospace);
  font-size: 12px;
  line-height: 1.6;
  resize: vertical;
}

.alias-tools {
  flex-wrap: wrap;
  justify-content: flex-end;
  align-items: center;
  gap: 4px;
}

.quick-label {
  font-size: 12px;
  color: var(--muted);
}

.profile-form {
  display: flex;
  flex-direction: column;
  gap: 18px;
}

.card-head.owner {
  align-items: flex-start;
}

.card-title {
  display: flex;
  align-items: center;
  gap: 8px;
}

.form-section {
  display: flex;
  flex-direction: column;
  gap: 12px;
  padding-top: 16px;
  border-top: 1px dashed var(--border);
}

.form-section > .card-head {
  margin-bottom: 0;
  padding-bottom: 10px;
}

.form-grid.two {
  grid-template-columns: repeat(2, minmax(0, 1fr));
}

.form-grid.three {
  grid-template-columns: repeat(3, minmax(0, 1fr));
}

.span-2 {
  grid-column: span 2;
}

.field .input.num {
  text-align: right;
}

.check {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  font-size: 12.5px;
  color: var(--dim);
  padding-top: 4px;
}

.table-wrap .table {
  table-layout: fixed;
}

.table .input,
.table .select {
  width: 100%;
}

.col-alias {
  width: 180px;
}

.col-ctx {
  width: 140px;
}

.col-mm {
  width: 72px;
  text-align: center;
}

.col-rate {
  width: 132px;
}

.col-member {
  width: 240px;
}

.col-limit {
  width: 150px;
}

.col-flag {
  width: 64px;
  text-align: center;
}

.col-actions {
  width: 76px;
}

.row-actions {
  display: flex;
  justify-content: flex-end;
  gap: 6px;
}

.rows {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.row-inline {
  display: flex;
  align-items: center;
  gap: 8px;
}

.row-inline .time {
  width: 96px;
  text-align: center;
}

.arrow {
  color: var(--dim2);
  font-size: 12px;
}

.hint-line {
  margin: 0;
  font-size: 12px;
  color: var(--dim2);
}

.form-actions {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding-top: 16px;
  border-top: 1px solid var(--border);
}

.form-actions.save-bar {
  position: sticky;
  bottom: 0;
  z-index: 4;
  margin: 0 -20px -20px;
  padding: 12px 20px;
  border-top: 1px solid var(--border);
  background: var(--surface);
  border-radius: 0 0 12px 12px;
}

.form-actions .notice {
  margin: 0;
  flex: 1 1 260px;
}

.form-actions .actions {
  display: flex;
  align-items: center;
  gap: 8px;
  margin-left: auto;
}

.danger-zone {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  padding: 12px 14px;
  border: 1px solid var(--border);
  border-radius: var(--radius-sm);
  background: var(--surface-subtle);
}

.danger-copy {
  display: flex;
  flex-direction: column;
  gap: 2px;
}

.danger-title {
  font-size: 12.5px;
  font-weight: 650;
  color: var(--red);
}

@media (width < 1024px) {
  .form-grid.two,
  .form-grid.three {
    grid-template-columns: minmax(0, 1fr);
  }

  .span-2 {
    grid-column: auto;
  }
}

/* 操作行内控件统一高度，避免主/次按钮与输入框高低不齐 */
.form-actions .btn,
.form-actions .btn-sm,
.form-actions .input,
.form-actions .select {
  height: 34px;
  padding-block: 0;
}

.form-actions .input,
.form-actions .select {
  min-height: 34px;
}
</style>
