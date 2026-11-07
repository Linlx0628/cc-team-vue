<template>
  <section class="card">
    <header class="card-head">
      <div>
        <p class="eyebrow">Schedule</p>
        <h2>方案组调度</h2>
        <p class="muted">按时间窗口把成员路由到方案组；未命中规则时回落基础组，手动覆盖优先。</p>
      </div>
      <div class="seg">
        <button
          class="seg-item"
          :class="{ 'is-active': localProtocol === 'anthropic' }"
          @click="localProtocol = 'anthropic'"
        >
          Anthropic
        </button>
        <button
          class="seg-item"
          :class="{ 'is-active': localProtocol === 'responses' }"
          @click="localProtocol = 'responses'"
        >
          OpenAI
        </button>
      </div>
    </header>

    <div v-if="activeGroup || overrideGroup" class="notice">
      当前生效：{{ activeGroup || '基础组' }}
      <span v-if="overrideGroup"> · 手动覆盖 {{ overrideGroup }}</span>
    </div>

    <div class="bullet">
      <h3>方案组</h3>
      <table class="table">
        <thead>
          <tr>
            <th>组名</th>
            <th>成员方案（顺序即 failover）</th>
            <th />
          </tr>
        </thead>
        <tbody>
          <tr v-for="(group, name) in groups" :key="name">
            <td>{{ name }}</td>
            <td>
              <div class="pill-list">
                <span v-for="member in group.members" :key="member" class="pill">
                  {{ member }}
                  <button class="pill-x" @click="removeMember(name, member)">×</button>
                </span>
              </div>
              <select
                class="select sm"
                @change="addMember(name, ($event.target as HTMLSelectElement).value)"
              >
                <option value="">＋ 加入方案</option>
                <option
                  v-for="profile in protocolProfiles"
                  :key="profile.name"
                  :value="profile.name"
                >
                  {{ profile.name }}
                </option>
              </select>
            </td>
            <td>
              <div class="toolbar">
                <button class="btn ghost xs" @click="renameGroup(name)">重命名</button>
                <button class="btn danger xs" @click="removeGroup(name)">删除</button>
              </div>
            </td>
          </tr>
        </tbody>
      </table>
      <div class="row-inline">
        <input v-model="newGroupName" class="input sm" placeholder="新方案组名称" />
        <button class="btn accent sm" @click="addGroup">＋ 新建方案组</button>
        <button class="btn ghost sm" @click="saveGroups">保存方案组</button>
      </div>
    </div>

    <div class="bullet">
      <h3>时间规则</h3>
      <table class="table">
        <thead>
          <tr>
            <th>星期</th>
            <th>开始</th>
            <th>结束</th>
            <th>方案组</th>
            <th>说明</th>
            <th>启用</th>
            <th />
          </tr>
        </thead>
        <tbody>
          <tr v-for="(rule, index) in rules" :key="index">
            <td>
              <div class="days">
                <label v-for="(label, dayIndex) in DAY_LABELS" :key="dayIndex" class="day">
                  <input v-model="rule.days" type="checkbox" :value="dayIndex + 1" />
                  {{ label }}
                </label>
              </div>
            </td>
            <td><input v-model="rule.start" class="input sm" placeholder="09:00" /></td>
            <td><input v-model="rule.end" class="input sm" placeholder="13:00" /></td>
            <td>
              <select v-model="rule.group" class="select sm">
                <option value="">选择组</option>
                <option v-for="(_, name) in groups" :key="name" :value="name">{{ name }}</option>
              </select>
            </td>
            <td><input v-model="rule.note" class="input sm" maxlength="40" /></td>
            <td><input v-model="rule.enabled" type="checkbox" /></td>
            <td><button class="btn ghost xs" @click="rules.splice(index, 1)">删除</button></td>
          </tr>
        </tbody>
      </table>
      <div class="toolbar">
        <button class="btn ghost sm" @click="addRule">＋ 添加规则</button>
        <button class="btn accent sm" @click="saveRules">保存规则</button>
      </div>
    </div>

    <div class="bullet">
      <h3>手动覆盖</h3>
      <div class="row-inline">
        <select v-model="overrideSelect" class="select sm">
          <option value="">选择方案组</option>
          <option v-for="(_, name) in groups" :key="name" :value="name">{{ name }}</option>
        </select>
        <button class="btn accent sm" :disabled="!overrideSelect" @click="setOverride">
          强制使用该组
        </button>
        <button class="btn ghost sm" @click="clearOverride">取消覆盖</button>
      </div>
    </div>

    <p v-if="message" class="notice" :class="messageTone">{{ message }}</p>
  </section>
</template>

<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useQuery, useQueryClient } from '@tanstack/vue-query'

import {
  deleteScheduleGroup,
  getSchedule,
  renameScheduleGroup,
  saveScheduleGroups,
  saveScheduleOverride,
  saveScheduleRules,
} from '@/api/endpoints'
import type { Protocol, ScheduleRule, SettingsView } from '@/api/types'
import { useUiStore } from '@/stores/ui'

const props = defineProps<{ view: SettingsView; protocol: Protocol }>()
const emit = defineEmits<{ saved: [] }>()
const queryClient = useQueryClient()
const ui = useUiStore()

const DAY_LABELS = ['一', '二', '三', '四', '五', '六', '日']
const localProtocol = ref<Protocol>(props.protocol)
const groups = ref<Record<string, { members: string[] }>>({})
const rules = ref<ScheduleRule[]>([])
const newGroupName = ref('')
const overrideSelect = ref('')
const message = ref('')
const messageTone = ref<'ok' | 'warn' | 'bad'>('ok')

const scheduleQuery = useQuery({ queryKey: ['schedule'], queryFn: getSchedule })
const activeGroup = computed(() => readProtocolState()?.activeGroup as string | undefined)
const overrideGroup = computed(() => readProtocolState()?.override?.group as string | undefined)
const protocolProfiles = computed(() =>
  (props.view.profiles ?? []).filter(
    (profile) => (profile.protocol ?? 'anthropic') === localProtocol.value,
  ),
)

watch(
  () => [scheduleQuery.data.value, localProtocol.value, props.view] as const,
  () => reset(),
  { immediate: true },
)

function readProtocolState(): ScheduleViewStateLike | undefined {
  const data = scheduleQuery.data.value
  const protocols = data?.protocols as Record<string, ScheduleViewStateLike> | undefined
  return protocols?.[localProtocol.value]
}

interface ScheduleViewStateLike {
  groups?: Record<string, { members?: string[] }>
  rules?: ScheduleRule[]
  override?: { group?: string } | null
  activeGroup?: string
  inPeak?: boolean
}

function reset(): void {
  const state = readProtocolState()
  const next: Record<string, { members: string[] }> = {}
  for (const [name, group] of Object.entries(state?.groups ?? {})) {
    next[name] = { members: [...(group.members ?? [])] }
  }
  groups.value = next
  rules.value = (state?.rules ?? []).map((rule) => ({
    ...rule,
    days: [...(rule.days ?? [])],
    enabled: rule.enabled !== false,
  }))
  overrideSelect.value = (state?.override?.group as string | undefined) ?? ''
}

function addGroup(): void {
  const name = newGroupName.value.trim()
  if (!name || groups.value[name]) return
  groups.value[name] = { members: [] }
  newGroupName.value = ''
}

function renameGroup(name: string): void {
  const next = window.prompt('新的组名', name)
  if (!next || next === name) return
  void renameScheduleGroup(localProtocol.value, name, next)
    .then(async () => {
      ui.toast('方案组已重命名')
      await invalidate()
    })
    .catch((err: Error) => ui.toast(err.message || '重命名失败', 'error'))
}

function removeGroup(name: string): void {
  if (!window.confirm(`确认删除方案组「${name}」？`)) return
  void deleteScheduleGroup(localProtocol.value, name)
    .then(async () => {
      ui.toast('方案组已删除')
      await invalidate()
    })
    .catch((err: Error) => ui.toast(err.message || '删除失败', 'error'))
}

function addMember(group: string, profile: string): void {
  if (!profile) return
  const target = groups.value[group]
  if (target && !target.members.includes(profile)) target.members.push(profile)
}

function removeMember(group: string, profile: string): void {
  const target = groups.value[group]
  if (target) target.members = target.members.filter((item) => item !== profile)
}

async function saveGroups(): Promise<void> {
  try {
    const payload = Object.fromEntries(
      Object.entries(groups.value).map(([name, group]) => [
        name,
        { protocol: localProtocol.value, members: group.members },
      ]),
    )
    await saveScheduleGroups(payload, localProtocol.value)
    ui.toast('方案组已保存')
    await invalidate()
    emit('saved')
  } catch (err) {
    message.value = (err as Error).message || '保存失败'
    messageTone.value = 'bad'
  }
}

function addRule(): void {
  rules.value.push({
    days: [1, 2, 3, 4, 5],
    start: '09:00',
    end: '18:00',
    group: Object.keys(groups.value)[0] ?? '',
    enabled: true,
    note: '',
  })
}

async function saveRules(): Promise<void> {
  try {
    await saveScheduleRules(
      localProtocol.value,
      rules.value.map((rule) => ({ ...rule, protocol: localProtocol.value })),
    )
    ui.toast('调度规则已保存')
    await invalidate()
    emit('saved')
  } catch (err) {
    message.value = (err as Error).message || '保存失败'
    messageTone.value = 'bad'
  }
}

async function setOverride(): Promise<void> {
  try {
    await saveScheduleOverride(localProtocol.value, 'set', overrideSelect.value)
    ui.toast('已设置手动覆盖')
    await invalidate()
  } catch (err) {
    message.value = (err as Error).message || '设置失败'
    messageTone.value = 'bad'
  }
}

async function clearOverride(): Promise<void> {
  try {
    await saveScheduleOverride(localProtocol.value, 'clear')
    ui.toast('已取消覆盖')
    await invalidate()
  } catch (err) {
    message.value = (err as Error).message || '取消失败'
    messageTone.value = 'bad'
  }
}

async function invalidate(): Promise<void> {
  await queryClient.invalidateQueries({ queryKey: ['schedule'] })
  await queryClient.invalidateQueries({ queryKey: ['settings'] })
}
</script>

<style scoped>
.card-head {
  display: flex;
  justify-content: space-between;
  gap: 12px;
  flex-wrap: wrap;
  align-items: flex-start;
}
.card-head h2 {
  margin: 2px 0 4px;
  font-size: 22px;
}
.bullet {
  border-top: 1px solid var(--border);
  padding-top: 14px;
  margin-top: 16px;
  display: flex;
  flex-direction: column;
  gap: 10px;
}
.bullet h3 {
  margin: 0;
  font-size: 14px;
}
.pill-list {
  display: flex;
  flex-wrap: wrap;
  gap: 4px;
  margin-bottom: 6px;
}
.pill {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  padding: 2px 8px;
  border-radius: 999px;
  background: var(--accent-soft);
  color: var(--text);
  font-size: 12px;
}
.pill-x {
  border: 0;
  background: transparent;
  color: var(--dim);
  cursor: pointer;
}
.days {
  display: flex;
  flex-wrap: wrap;
  gap: 4px;
}
.day {
  display: inline-flex;
  align-items: center;
  gap: 2px;
  font-size: 11px;
  color: var(--dim);
}
.row-inline {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}
</style>
