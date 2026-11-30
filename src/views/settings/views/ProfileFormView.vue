<template>
  <section class="card profile-form">
    <header class="card-head">
      <div>
        <p class="eyebrow">{{ creating ? 'New Profile' : 'Profile' }}</p>
        <h2>{{ creating ? '新建方案' : form.name || '未命名方案' }}</h2>
        <p class="muted">
          方案决定上游地址、模型别名与倍率；保存后立即对成员生效。
          <span v-if="form.configured === false" class="badge warn">未配置</span>
        </p>
      </div>
      <div class="toolbar">
        <button class="btn ghost sm" @click="emit('cancel')">取消</button>
        <button class="btn accent sm" :disabled="saving" @click="save(false)">
          {{ saving ? '保存中…' : '保存方案' }}
        </button>
        <button class="btn primary sm" :disabled="saving" @click="save(true)">
          保存并设为默认
        </button>
      </div>
    </header>

    <div class="form-section">
      <h3>基础信息</h3>
      <div class="form-grid">
        <label class="field">
          <span>方案名称</span>
          <input
            v-model="form.name"
            class="input"
            :disabled="!creating"
            placeholder="例如 Claude 官方"
          />
        </label>
        <label class="field">
          <span>URL 后缀</span>
          <input v-model="form.suffix" class="input" placeholder="claude" />
        </label>
        <label class="field">
          <span>协议</span>
          <select v-model="form.protocol" class="select">
            <option value="anthropic">Anthropic · Messages</option>
            <option value="responses">OpenAI · Responses</option>
          </select>
        </label>
        <label class="field">
          <span>计费类型</span>
          <select v-model="form.billingType" class="select">
            <option value="coding_plan">编程套餐</option>
            <option value="token_plan">Token 套餐</option>
            <option value="on_demand">按量付费</option>
          </select>
        </label>
        <label class="field field-wide">
          <span>上游地址</span>
          <input v-model="form.upstream" class="input" placeholder="https://api.anthropic.com" />
        </label>
        <label v-if="form.protocol === 'responses'" class="field">
          <span>Responses 出站路径</span>
          <input v-model="form.responsesPath" class="input" placeholder="/v1/responses" />
        </label>
        <label class="field">
          <span>额度池</span>
          <select v-model="form.quotaPool" class="select">
            <option value="">不加入额度池</option>
            <option v-for="pool in poolOptions" :key="pool.name" :value="pool.name">
              {{ pool.name }} · {{ pool.label }}
            </option>
          </select>
        </label>
        <label class="field">
          <span>默认上下文窗口</span>
          <input
            v-model.number="form.contextWindow"
            type="number"
            class="input"
            min="1000"
            step="1000"
          />
        </label>
        <label class="field">
          <span>图片桥辅助模型</span>
          <input v-model="imageBridgeModel" class="input" placeholder="留空 = 第一个多模态别名" />
        </label>
        <label class="check-line field-wide">
          <input v-model="pointsEligible" type="checkbox" />
          参与点数计费（关闭则只走额度池配额）
        </label>
      </div>
    </div>

    <div class="form-section">
      <h3>模型别名</h3>
      <p class="muted">成员请求使用的别名 → 上游真实模型；至少一行完整。</p>
      <table class="table">
        <thead>
          <tr>
            <th>别名</th>
            <th>真实模型</th>
            <th>上下文长度</th>
            <th>多模态</th>
            <th />
          </tr>
        </thead>
        <tbody>
          <tr v-for="(row, index) in aliasRows" :key="index">
            <td><input v-model="row.alias" class="input sm" placeholder="jx-opus" /></td>
            <td><input v-model="row.model" class="input sm" placeholder="claude-opus-4-1" /></td>
            <td>
              <input
                v-model.number="row.context"
                type="number"
                class="input sm"
                min="0"
                step="1000"
              />
            </td>
            <td><input v-model="row.multimodal" type="checkbox" /></td>
            <td><button class="btn ghost xs" @click="aliasRows.splice(index, 1)">删除</button></td>
          </tr>
        </tbody>
      </table>
      <button class="btn ghost sm" @click="addAlias">＋ 添加别名</button>
      <p class="muted">允许模型（自动）：{{ allowedModels.join('、') || '—' }}</p>
    </div>

    <div class="form-section">
      <h3>峰谷时段</h3>
      <p class="muted">北京时间；start &gt; end 表示跨午夜。峰时按配置倍率计权。</p>
      <div class="rows">
        <div v-for="(row, index) in peakHours" :key="index" class="row-inline">
          <input v-model="row.start" class="input sm" placeholder="14:00" />
          <span class="muted">→</span>
          <input v-model="row.end" class="input sm" placeholder="18:00" />
          <button class="btn ghost xs" @click="peakHours.splice(index, 1)">删除</button>
        </div>
      </div>
      <button class="btn ghost sm" @click="peakHours.push({ start: '14:00', end: '18:00' })">
        ＋ 添加时段
      </button>
    </div>

    <div class="form-section">
      <h3>配额倍率（加权 Token）</h3>
      <div class="form-grid">
        <label class="field">
          <span>峰时倍率</span>
          <input
            v-model.number="form.peakQuotaRate"
            type="number"
            class="input"
            min="0"
            step="0.05"
          />
        </label>
        <label class="field">
          <span>谷时倍率</span>
          <input
            v-model.number="form.offPeakQuotaRate"
            type="number"
            class="input"
            min="0"
            step="0.05"
          />
        </label>
        <label class="field">
          <span>缓存读取折算系数</span>
          <input
            v-model.number="form.cacheReadQuotaRate"
            type="number"
            class="input"
            min="0"
            max="1"
            step="0.05"
          />
        </label>
      </div>
      <table class="table">
        <thead>
          <tr>
            <th>模型</th>
            <th>峰时倍率</th>
            <th>谷时倍率</th>
            <th />
          </tr>
        </thead>
        <tbody>
          <tr v-for="(row, index) in quotaRateRows" :key="index">
            <td><input v-model="row.model" class="input sm" placeholder="claude-opus-4-1" /></td>
            <td><input v-model.number="row.peak" type="number" class="input sm" step="0.05" /></td>
            <td>
              <input v-model.number="row.offPeak" type="number" class="input sm" step="0.05" />
            </td>
            <td>
              <button class="btn ghost xs" @click="quotaRateRows.splice(index, 1)">删除</button>
            </td>
          </tr>
        </tbody>
      </table>
      <button class="btn ghost sm" @click="quotaRateRows.push({ model: '', peak: 1, offPeak: 1 })">
        ＋ 添加模型倍率
      </button>
    </div>

    <div class="form-section">
      <h3>点数计费</h3>
      <div class="form-grid">
        <label class="field">
          <span>峰时点数倍率</span>
          <input
            v-model="pointPeakRate"
            type="number"
            class="input"
            min="0"
            step="0.05"
            placeholder="留空 = 1"
          />
        </label>
        <label class="field">
          <span>谷时点数倍率</span>
          <input
            v-model="pointOffPeakRate"
            type="number"
            class="input"
            min="0"
            step="0.05"
            placeholder="留空 = 1"
          />
        </label>
        <label class="field">
          <span>计费系数</span>
          <input
            v-model.number="form.pointsBillingFactor"
            type="number"
            class="input"
            min="0.1"
            max="10"
            step="0.05"
          />
        </label>
        <label class="field field-wide">
          <span>点数标签（逗号分隔）</span>
          <input v-model="pointTagsText" class="input" placeholder="标准, 高端" />
        </label>
      </div>
      <table class="table">
        <thead>
          <tr>
            <th>模型</th>
            <th>峰时点数倍率</th>
            <th>谷时点数倍率</th>
            <th />
          </tr>
        </thead>
        <tbody>
          <tr v-for="(row, index) in pointModelRows" :key="index">
            <td><input v-model="row.model" class="input sm" placeholder="claude-opus-4-1" /></td>
            <td><input v-model.number="row.peak" type="number" class="input sm" step="0.05" /></td>
            <td>
              <input v-model.number="row.offPeak" type="number" class="input sm" step="0.05" />
            </td>
            <td>
              <button class="btn ghost xs" @click="pointModelRows.splice(index, 1)">删除</button>
            </td>
          </tr>
        </tbody>
      </table>
      <button class="btn ghost sm" @click="pointModelRows.push({ model: '', peak: 1, offPeak: 1 })">
        ＋ 添加模型点数倍率
      </button>
    </div>

    <div class="form-section">
      <h3>成员与真实 Key</h3>
      <p class="muted">成员用虚拟 Key 接入；这里配置该方案下可用的真实上游 Key。</p>
      <table class="table">
        <thead>
          <tr>
            <th>成员</th>
            <th>真实 Key</th>
            <th>每日 Token 上限</th>
            <th>禁用</th>
            <th />
          </tr>
        </thead>
        <tbody>
          <tr v-for="(row, index) in memberList" :key="index">
            <td>
              <select v-model="row.userKey" class="select sm">
                <option value="">选择成员</option>
                <option v-for="user in memberOptions" :key="user.key" :value="user.key">
                  {{ user.username }} · {{ user.key }}
                </option>
              </select>
            </td>
            <td><input v-model="row.key" class="input sm" placeholder="sk-..." /></td>
            <td>
              <input
                v-model.number="row.dailyTokenLimit"
                class="input sm"
                type="number"
                min="0"
                step="1000"
                placeholder="不限"
                title="0 或留空表示不限制"
              />
            </td>
            <td><input v-model="row.disabled" type="checkbox" /></td>
            <td><button class="btn ghost xs" @click="memberList.splice(index, 1)">删除</button></td>
          </tr>
        </tbody>
      </table>
      <p class="muted">每日 Token 上限只作用于本方案；0 或留空表示不限制，与额度池限额相互独立。</p>
      <button
        class="btn ghost sm"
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

    <footer class="form-foot">
      <div class="toolbar">
        <button class="btn accent" :disabled="saving" @click="save(false)">保存方案</button>
        <button class="btn ghost" :disabled="saving" @click="save(true)">保存并设为默认</button>
        <button class="btn ghost" @click="test">测试连通性</button>
      </div>
      <div class="toolbar" v-if="!creating">
        <button class="btn ghost sm" @click="clone">克隆</button>
        <button class="btn ghost sm" @click="rename">重命名</button>
        <button class="btn ghost sm" @click="exportProfile">导出</button>
        <button class="btn danger sm" @click="remove">删除</button>
      </div>
    </footer>

    <p v-if="message" class="notice" :class="messageTone">{{ message }}</p>
  </section>
</template>

<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useQueryClient } from '@tanstack/vue-query'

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
const peakHours = ref<PeakHour[]>([])
const memberList = ref<MemberEditRow[]>([])
const originalMemberKeys = ref<string[]>([])
const pointTagsText = ref('')
const imageBridgeModel = ref('')
const saving = ref(false)
const message = ref('')
const messageTone = ref<'ok' | 'warn' | 'bad'>('ok')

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

const pointsEligible = computed({
  get: () => form.value.pointsEligible !== false,
  set: (value: boolean) => {
    form.value.pointsEligible = value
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

watch(
  () => [props.profileName, props.creating, props.view] as const,
  () => reset(),
  { immediate: true },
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
    aliasRows.value.push({ alias: '', model: '', context: 128000, multimodal: false })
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
}

function addAlias(): void {
  aliasRows.value.push({ alias: '', model: '', context: 128000, multimodal: false })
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

async function exportProfile(): Promise<void> {
  if (!form.value.name) return
  try {
    const result = await exportProfileRequest(form.value.name)
    // cc-team-go 返回 {ok,code,name,suffix,protocol}；分享码优先，兼容旧的 profile 字段。
    await copyText(result.code ?? JSON.stringify(result.profile ?? result, null, 2))
    ui.toast(result.code ? '方案分享码已复制' : '方案配置已复制到剪贴板')
  } catch (err) {
    ui.toast((err as Error).message || '导出失败', 'error')
  }
}
</script>

<style scoped>
.profile-form {
  display: flex;
  flex-direction: column;
  gap: 18px;
  padding: 20px;
}
.card-head {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 16px;
  flex-wrap: wrap;
}
.card-head h2 {
  margin: 2px 0 4px;
  font-size: 22px;
}
.form-section {
  display: flex;
  flex-direction: column;
  gap: 10px;
  border-top: 1px solid var(--border);
  padding-top: 14px;
}
.form-section h3 {
  margin: 0;
  font-size: 14px;
}
.form-grid {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 12px;
}
.field-wide {
  grid-column: span 3;
}
.check-line {
  display: flex;
  gap: 6px;
  align-items: center;
  font-size: 13px;
  color: var(--dim);
}
.rows {
  display: flex;
  flex-direction: column;
  gap: 6px;
}
.row-inline {
  display: flex;
  align-items: center;
  gap: 8px;
}
.form-foot {
  display: flex;
  justify-content: space-between;
  gap: 12px;
  flex-wrap: wrap;
  border-top: 1px solid var(--border);
  padding-top: 14px;
}
@media (max-width: 1080px) {
  .form-grid {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
  .field-wide {
    grid-column: span 2;
  }
}
</style>
