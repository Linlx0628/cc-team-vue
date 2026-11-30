<template>
  <div class="page">
    <header class="page-head">
      <div>
        <h1>方案组调度</h1>
        <p class="page-sub">按时间窗口把成员路由到方案组；未命中规则时回落基础组，手动覆盖优先。</p>
      </div>
      <div class="card-tools">
        <div class="seg">
          <button
            type="button"
            :class="{ on: localProtocol === 'anthropic' }"
            @click="localProtocol = 'anthropic'"
          >
            Anthropic
          </button>
          <button
            type="button"
            :class="{ on: localProtocol === 'responses' }"
            @click="localProtocol = 'responses'"
          >
            OpenAI
          </button>
        </div>
        <span class="badge" :class="overrideGroup ? 'badge-warn' : 'badge-ok'">
          生效：{{ activeGroup || '基础组' }}
        </span>
      </div>
    </header>

    <p v-if="overrideGroup" class="notice notice-warn">
      已手动覆盖到方案组「{{ overrideGroup }}」，时间规则暂不生效；可在「手动覆盖」中取消。
    </p>

    <section class="card">
      <header class="card-head">
        <div>
          <div class="card-title">方案组</div>
          <div class="card-hint">
            顺序即 failover 优先级：排第一的方案优先承载流量，失败后按顺序切换。
          </div>
        </div>
        <div class="card-tools">
          <span class="badge badge-plain">{{ groupCount }} 个组</span>
          <button class="btn btn-sm" type="button" @click="saveGroups">保存方案组</button>
        </div>
      </header>

      <div class="table-wrap">
        <table class="table schedule-groups">
          <thead>
            <tr>
              <th class="sg-name">组名</th>
              <th>成员方案</th>
              <th class="sg-actions">操作</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="(group, name) in groups" :key="name">
              <td class="sg-name">
                <span class="sg-group-name">{{ name }}</span>
                <span class="mono-sm sg-count">{{ group.members.length }} 个成员</span>
              </td>
              <td>
                <ol v-if="group.members.length" class="member-list">
                  <li
                    v-for="(member, index) in group.members"
                    :key="member"
                    class="member-row"
                    draggable="true"
                    @dragstart="startDrag(name, index)"
                    @dragover.prevent
                    @drop="dropMember(name, index)"
                    @dragend="endDrag"
                  >
                    <span class="drag-handle" title="拖拽调整顺序">⋮⋮</span>
                    <span class="member-rank" :class="{ 'is-head': index === 0 }">
                      {{ index + 1 }}
                    </span>
                    <span class="member-name">{{ member }}</span>
                    <span v-if="index === 0" class="head-tag">首选</span>
                    <span class="member-actions">
                      <button
                        class="btn btn-ghost btn-xs"
                        type="button"
                        title="上移（提高优先级）"
                        :disabled="index === 0"
                        @click="moveMember(name, index, -1)"
                      >
                        ↑
                      </button>
                      <button
                        class="btn btn-ghost btn-xs"
                        type="button"
                        title="下移（降低优先级）"
                        :disabled="index === group.members.length - 1"
                        @click="moveMember(name, index, 1)"
                      >
                        ↓
                      </button>
                      <button
                        class="btn btn-ghost btn-xs"
                        type="button"
                        title="移出方案组"
                        @click="removeMember(name, member)"
                      >
                        ×
                      </button>
                    </span>
                  </li>
                </ol>
                <p v-else class="sg-empty">尚未加入方案，先从下方选择添加。</p>
                <select
                  class="select select-sm sg-add"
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
              <td class="sg-actions">
                <div class="row-actions">
                  <button class="btn btn-ghost btn-sm" type="button" @click="renameGroup(name)">
                    重命名
                  </button>
                  <button class="btn btn-danger btn-sm" type="button" @click="removeGroup(name)">
                    删除
                  </button>
                </div>
              </td>
            </tr>
            <tr v-if="groupCount === 0">
              <td colspan="3" class="table-empty">
                当前协议还没有方案组。在下方输入组名并点击「新建方案组」创建第一个组。
              </td>
            </tr>
          </tbody>
        </table>
      </div>

      <div class="form-actions sg-create">
        <input v-model="newGroupName" class="input sg-create-input" placeholder="新方案组名称" />
        <button class="btn btn-primary btn-sm" type="button" @click="addGroup">新建方案组</button>
      </div>
    </section>

    <section class="card">
      <header class="card-head">
        <div>
          <div class="card-title">时间规则</div>
          <div class="card-hint">
            按顺序匹配（从上到下，第一条命中的规则生效）；开始/结束都留空表示全天，只填一个会保存失败。
          </div>
        </div>
        <div class="card-tools">
          <button class="btn btn-ghost btn-sm" type="button" @click="addRule">添加规则</button>
          <button class="btn btn-sm" type="button" @click="saveRules">保存规则</button>
        </div>
      </header>

      <div class="table-wrap">
        <table class="table rules-table">
          <thead>
            <tr>
              <th>星期</th>
              <th class="rule-clock">开始</th>
              <th class="rule-clock">结束</th>
              <th class="rule-group">方案组</th>
              <th class="rule-actions">操作</th>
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
                <p v-if="rule.days.length === 0" class="rule-hint">未勾选 = 每天生效</p>
              </td>
              <td class="rule-clock">
                <input
                  v-model="rule.start"
                  class="input input-sm rule-cell"
                  placeholder="09:00"
                  aria-label="开始时间"
                />
              </td>
              <td class="rule-clock">
                <input
                  v-model="rule.end"
                  class="input input-sm rule-cell"
                  placeholder="13:00"
                  aria-label="结束时间"
                />
              </td>
              <td class="rule-group">
                <select v-model="rule.group" class="select select-sm rule-cell">
                  <option value="">选择组</option>
                  <option v-for="(_, name) in groups" :key="name" :value="name">{{ name }}</option>
                </select>
              </td>
              <td class="rule-actions">
                <span class="rule-order">
                  <button
                    class="btn btn-ghost btn-xs"
                    type="button"
                    title="上移（更优先）"
                    :disabled="index === 0"
                    @click="moveRule(index, -1)"
                  >
                    ↑
                  </button>
                  <button
                    class="btn btn-ghost btn-xs"
                    type="button"
                    title="下移"
                    :disabled="index === rules.length - 1"
                    @click="moveRule(index, 1)"
                  >
                    ↓
                  </button>
                  <button
                    class="btn btn-ghost btn-sm"
                    type="button"
                    @click="rules.splice(index, 1)"
                  >
                    删除
                  </button>
                </span>
              </td>
            </tr>
            <tr v-if="rules.length === 0">
              <td colspan="5" class="table-empty">
                还没有时间规则，当前所有流量都走基础组。点击右上角「添加规则」创建。
              </td>
            </tr>
          </tbody>
        </table>
      </div>
    </section>

    <section class="card">
      <header class="card-head">
        <div>
          <div class="card-title">手动覆盖</div>
          <div class="card-hint">强制让该协议的全部流量使用指定方案组，直到取消覆盖。</div>
        </div>
      </header>

      <div class="form-grid two">
        <label class="field">
          <span>目标方案组</span>
          <select v-model="overrideSelect" class="select">
            <option value="">选择方案组</option>
            <option v-for="(_, name) in groups" :key="name" :value="name">{{ name }}</option>
          </select>
        </label>
      </div>

      <div class="form-actions">
        <button
          class="btn btn-ghost btn-sm"
          type="button"
          :disabled="!overrideGroup"
          @click="clearOverride"
        >
          取消覆盖
        </button>
        <button
          class="btn btn-primary"
          type="button"
          :disabled="!overrideSelect"
          @click="setOverride"
        >
          强制使用该组
        </button>
      </div>
    </section>

    <p v-if="message" class="notice" :class="noticeClass">{{ message }}</p>
  </div>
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
const noticeClass = computed(() =>
  messageTone.value === 'bad'
    ? 'notice-bad'
    : messageTone.value === 'warn'
      ? 'notice-warn'
      : 'notice-accent',
)
const groupCount = computed(() => Object.keys(groups.value).length)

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
    days: [...(rule.days ?? [])],
    start: rule.start ?? '',
    end: rule.end ?? '',
    group: rule.group ?? '',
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

function moveRule(index: number, delta: number): void {
  const to = index + delta
  if (to < 0 || to >= rules.value.length) return
  const list = [...rules.value]
  const [moved] = list.splice(index, 1)
  list.splice(to, 0, moved)
  rules.value = list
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

const dragState = ref<{ group: string; index: number } | null>(null)

function startDrag(group: string, index: number): void {
  dragState.value = { group, index }
}

function endDrag(): void {
  dragState.value = null
}

/** 拖拽落点：把被拖成员插入到目标成员所在位置。 */
function dropMember(group: string, index: number): void {
  const drag = dragState.value
  dragState.value = null
  const target = groups.value[group]
  if (!drag || drag.group !== group || drag.index === index || !target) return
  reorderMember(group, drag.index, index)
}

/** 上移/下移：顺序即 failover 优先级。 */
function moveMember(group: string, index: number, delta: number): void {
  const target = groups.value[group]
  if (!target) return
  const next = index + delta
  if (next < 0 || next >= target.members.length) return
  reorderMember(group, index, next)
}

function reorderMember(group: string, from: number, to: number): void {
  const target = groups.value[group]
  if (!target) return
  const members = [...target.members]
  if (from < 0 || from >= members.length || to < 0 || to >= members.length) return
  const [moved] = members.splice(from, 1)
  members.splice(to, 0, moved)
  target.members = members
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
  })
}

const CLOCK_RE = /^([01]\d|2[0-3]):[0-5]\d$/

/**
 * 与 Go 的 applyScheduleRules 对齐：开始/结束必须同时为空或同时为 HH:mm 且不相等，
 * 方案组必须存在且非空。规则不支持的 enabled/note 字段不再提交。
 */
function validateRules(): string | null {
  for (const [index, rule] of rules.value.entries()) {
    const label = `第 ${index + 1} 条规则`
    const start = rule.start.trim()
    const end = rule.end.trim()
    if (!start && !end) continue
    if (!start || !end) return `${label}：开始与结束必须同时填写，或都留空表示全天`
    if (!CLOCK_RE.test(start) || !CLOCK_RE.test(end))
      return `${label}：开始/结束必须是 HH:mm（24 小时制）`
    if (start === end) return `${label}：开始与结束不能相同`
    if (!rule.group) return `${label}：请选择方案组`
    if (!(rule.group in groups.value)) return `${label}：方案组「${rule.group}」不存在`
    if ((groups.value[rule.group].members ?? []).length === 0)
      return `${label}：方案组「${rule.group}」还没有成员`
  }
  return null
}

async function saveRules(): Promise<void> {
  const error = validateRules()
  if (error) {
    message.value = error
    messageTone.value = 'bad'
    return
  }
  try {
    await saveScheduleRules(
      localProtocol.value,
      rules.value.map((rule) => ({
        days: [...rule.days],
        start: rule.start.trim(),
        end: rule.end.trim(),
        group: rule.group,
        protocol: localProtocol.value,
      })),
    )
    ui.toast('调度规则已保存')
    message.value = ''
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
.schedule-groups {
  table-layout: fixed;
}

.sg-name {
  width: 180px;
  vertical-align: top;
  padding-top: 14px;
}

.sg-group-name {
  display: block;
  font-weight: 600;
}

.sg-count {
  color: var(--dim2);
}

.sg-actions {
  width: 132px;
  vertical-align: top;
  padding-top: 12px;
}

.sg-empty {
  margin: 0 0 6px;
  font-size: 12px;
  color: var(--dim2);
}

.sg-add {
  width: 160px;
}

.sg-create {
  margin-top: 14px;
  padding-top: 14px;
  border-top: 1px dashed var(--border);
}

.sg-create-input {
  width: 220px;
}

.member-list {
  display: flex;
  flex-direction: column;
  gap: 4px;
  margin: 0 0 8px;
  padding: 0;
  list-style: none;
}

.member-row {
  display: flex;
  align-items: center;
  gap: 6px;
  padding: 4px 6px;
  border: 1px solid var(--border);
  border-radius: 7px;
  background: var(--surface-subtle);
  cursor: grab;
}

.member-row:active {
  cursor: grabbing;
}

.drag-handle {
  color: var(--dim2);
  font-size: 11px;
  letter-spacing: -2px;
  user-select: none;
}

.member-rank {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-width: 18px;
  height: 18px;
  border-radius: 5px;
  background: var(--accent-soft);
  color: var(--dim);
  font-size: 11px;
}

.member-rank.is-head {
  background: var(--accent);
  color: #fff;
}

.member-name {
  flex: 1;
  overflow: hidden;
  font-size: 12.5px;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.head-tag {
  padding: 0 6px;
  border-radius: 999px;
  background: var(--accent-soft);
  color: var(--accent-ink);
  font-size: 11px;
}

.member-actions {
  display: inline-flex;
  gap: 2px;
}

.member-actions .btn:disabled {
  opacity: 0.35;
}

.rule-order {
  display: inline-flex;
  align-items: center;
  gap: 2px;
}

.rules-table {
  table-layout: fixed;
}

.rule-clock {
  width: 104px;
}

.rule-group {
  width: 180px;
}

.rule-actions {
  width: 76px;
  text-align: right;
}

.rule-cell {
  width: 100%;
}

.rule-hint {
  margin: 4px 0 0;
  font-size: 11.5px;
  color: var(--dim2);
}

.days {
  display: flex;
  flex-wrap: wrap;
  gap: 4px 8px;
}

.day {
  display: inline-flex;
  align-items: center;
  gap: 3px;
  font-size: 11.5px;
  color: var(--dim);
}

.day input {
  accent-color: var(--accent);
}

.row-actions {
  display: flex;
  gap: 6px;
  justify-content: flex-end;
}

@media (width < 1024px) {
  .form-grid.two {
    grid-template-columns: minmax(0, 1fr);
  }

  .sg-create-input,
  .sg-add {
    width: 100%;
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
