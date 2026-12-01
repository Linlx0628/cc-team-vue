<template>
  <div class="settings-page">
    <aside class="settings-side">
      <div class="settings-side-head">
        <h2>设置</h2>
        <p class="muted">方案、额度与通知</p>
      </div>

      <div class="seg seg-block">
        <button
          v-for="item in protocolTabs"
          :key="item.value"
          class="seg-item proto-tab"
          :class="{ 'is-active': protocol === item.value }"
          @click="selectProtocol(item.value)"
        >
          <span class="proto-name">{{ item.name }}</span>
          <span class="proto-path">{{ item.path }}</span>
        </button>
      </div>

      <div class="settings-profiles">
        <label class="field">
          <span>当前方案</span>
          <select
            class="select"
            :value="creating ? '__new' : selectedName"
            @change="onProfilePick(($event.target as HTMLSelectElement).value)"
          >
            <option v-for="profile in protocolProfiles" :key="profile.name" :value="profile.name">
              {{ profile.name }} /{{ profile.suffix }}{{ profile.isDefault ? ' · 默认' : '' }}
            </option>
            <option value="__new">＋ 新建方案…</option>
          </select>
        </label>
        <button class="btn btn-block" type="button" @click="importOpen = true">导入方案</button>
      </div>

      <details class="settings-group" :open="scheduleActive">
        <summary>
          <span>默认方案组</span>
          <small class="muted"
            >{{ protocol === 'responses' ? 'OpenAI' : 'Anthropic' }} ·
            {{ groupDraft.length }} 个</small
          >
        </summary>
        <p class="muted small">顺序即故障转移优先级，第 1 个为默认入口。</p>
        <ol v-if="groupDraft.length">
          <li v-for="(name, index) in groupDraft" :key="name">
            <span class="group-name">{{ index + 1 }}. {{ name }}</span>
            <span class="group-actions">
              <button
                class="btn ghost xs"
                type="button"
                title="上移"
                :disabled="index === 0"
                @click="moveGroup(index, -1)"
              >
                ↑
              </button>
              <button
                class="btn ghost xs"
                type="button"
                title="下移"
                :disabled="index === groupDraft.length - 1"
                @click="moveGroup(index, 1)"
              >
                ↓
              </button>
              <button
                class="btn ghost xs"
                type="button"
                title="移出默认组"
                @click="removeFromGroup(index)"
              >
                移出
              </button>
            </span>
          </li>
        </ol>
        <p v-else class="muted small">
          组为空{{
            protocol === 'anthropic'
              ? '（Anthropic 默认组至少保留一个方案）'
              : '，按自定义调度规则执行'
          }}。
        </p>
        <div class="group-add">
          <select v-model="groupToAdd" class="select sm">
            <option value="">选择要加入的方案…</option>
            <option
              v-for="profile in addableGroupProfiles"
              :key="profile.name"
              :value="profile.name"
            >
              {{ profile.name }}
            </option>
          </select>
          <button class="btn ghost sm" type="button" :disabled="!groupToAdd" @click="addToGroup">
            ＋ 加入
          </button>
        </div>
        <div class="group-save">
          <button
            class="btn accent sm"
            type="button"
            :disabled="savingGroup || !groupDirty"
            @click="saveGroup"
          >
            {{ savingGroup ? '保存中…' : '保存顺序' }}
          </button>
          <span v-if="groupDirty" class="muted small">未保存</span>
        </div>
        <label class="check-line">
          <input
            type="checkbox"
            :checked="restrictSuffix"
            :disabled="scheduleActive"
            @change="toggleRestrict(($event.target as HTMLInputElement).checked)"
          />
          限制直连（未指定方案时按组顺序）
        </label>
        <RouterLink :to="`/settings/schedule?protocol=${protocol}`" class="link"
          >编辑调度 →</RouterLink
        >
      </details>

      <nav class="settings-nav">
        <div
          v-for="group in NAV_GROUPS"
          :key="group.title"
          class="nav-group"
          :class="groupArea(group.title)"
        >
          <div class="nav-group-title">{{ group.title }}</div>
          <RouterLink
            v-for="item in group.items"
            :key="item.key"
            :to="`/settings/${item.key}`"
            class="settings-nav-item"
            :class="{ 'is-active': view === item.key }"
          >
            <span class="nav-ico" aria-hidden="true">
              <svg
                class="nav-icon"
                viewBox="0 0 20 20"
                fill="none"
                stroke="currentColor"
                stroke-width="1.5"
              >
                <path
                  :d="NAV_ICONS[item.key] ?? NAV_ICONS.profiles"
                  stroke-linecap="round"
                  stroke-linejoin="round"
                />
              </svg>
            </span>
            <span class="settings-nav-label">{{ item.label }}</span>
            <small class="muted">{{ item.hint }}</small>
          </RouterLink>
        </div>
      </nav>
    </aside>

    <main class="settings-main">
      <header class="settings-head">
        <div class="toolbar settings-head-tools">
          <span v-if="updatedAt" class="muted">更新于 {{ updatedAt }}</span>
          <button class="btn ghost sm" :disabled="settingsQuery.isFetching.value" @click="reload">
            刷新配置
          </button>
          <RouterLink to="/dashboard/overview" class="btn ghost sm">返回总览</RouterLink>
        </div>
      </header>

      <div v-if="settingsQuery.isPending.value" class="skeleton-block" />
      <div v-else-if="settingsQuery.isError.value" class="notice bad">
        读取设置失败：{{ (settingsQuery.error.value as Error)?.message ?? '未知错误' }}
      </div>

      <template v-else-if="data">
        <ProfileFormView
          v-if="view === 'profiles'"
          :view="data"
          :profile-name="creating ? '' : selectedName"
          :creating="creating"
          @saved="onSaved"
          @cancel="creating = false"
          @select="onSaved"
        />
        <QuotaPoolsView v-else-if="view === 'quota-pools'" :view="data" @saved="onSaved" />
        <PointBudgetsView v-else-if="view === 'point-budgets'" :view="data" @saved="onSaved" />
        <GlobalProxyView v-else-if="view === 'global-proxy'" :view="data" @saved="onSaved" />
        <ScheduleView
          v-else-if="view === 'schedule'"
          :view="data"
          :protocol="protocol"
          @saved="onSaved"
        />
        <ReviewView v-else-if="view === 'review'" />
        <UsersView v-else-if="view === 'users'" :view="data" @saved="onSaved" />
        <NotificationsView v-else-if="view === 'notifications'" />
        <NotifierView v-else-if="view === 'notifier'" :view="data" @saved="onSaved" />
        <UpstreamView v-else-if="view === 'upstream'" />
        <DataView v-else-if="view === 'data'" />
        <AuditView v-else-if="view === 'audit'" />
        <QuotaRequestsView v-else-if="view === 'quota-requests'" />
        <DiagnosticsView v-else-if="view === 'diagnostics'" />
        <MigrationView v-else-if="view === 'migration'" />
        <BudgetAlertsView v-else-if="view === 'budget-alerts'" />
        <ReviewQualityView v-else-if="view === 'review-quality'" />
        <SmartRoutingView v-else-if="view === 'smart-routing'" />
        <CostAttributionView v-else-if="view === 'cost-attribution'" />
        <CacheInsightsView v-else-if="view === 'cache-insights'" />
        <ReportSettingsView v-else-if="view === 'report-settings'" />
        <section v-else class="card">
          <h2>未知视图</h2>
          <p class="muted">请从左侧选择设置视图。</p>
        </section>
      </template>
    </main>

    <AppDialog
      :open="importOpen"
      title="导入方案（分享码）"
      width="560px"
      @close="importOpen = false"
    >
      <div class="stack">
        <p class="small muted">
          粘贴旧版 / 其他实例导出的方案分享码；导入后会新增一个方案，名称留空则沿用分享码里的名称。
        </p>
        <label class="field">
          <span>分享码</span>
          <textarea
            v-model="importCode"
            class="textarea"
            rows="5"
            placeholder="cc-team-profile 分享码"
          />
        </label>
        <label class="field">
          <span>方案名（可选）</span>
          <input v-model="importName" class="input" placeholder="留空则使用分享码中的方案名" />
        </label>
        <div class="toolbar">
          <button
            class="btn accent sm"
            :disabled="importing || !importCode.trim()"
            @click="submitImport"
          >
            {{ importing ? '导入中…' : '导入' }}
          </button>
          <button class="btn ghost sm" @click="importOpen = false">取消</button>
        </div>
      </div>
    </AppDialog>
  </div>
</template>

<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useQuery, useQueryClient } from '@tanstack/vue-query'

import {
  getSettings,
  importProfile,
  saveRestrictGroupSuffix,
  setDefaultProfileGroup,
} from '@/api/endpoints'
import { activeProfile } from '@/api/settings-model'
import type { Protocol } from '@/api/types'
import { bjClock } from '@/utils/time'
import { useUiStore } from '@/stores/ui'

import AppDialog from '@/components/ui/AppDialog.vue'
import { NAV_GROUPS, SETTINGS_NAV } from './helpers'
import ProfileFormView from './views/ProfileFormView.vue'
import QuotaPoolsView from './views/QuotaPoolsView.vue'
import PointBudgetsView from './views/PointBudgetsView.vue'
import GlobalProxyView from './views/GlobalProxyView.vue'
import ScheduleView from './views/ScheduleView.vue'
import ReviewView from './views/ReviewView.vue'
import UsersView from './views/UsersView.vue'
import NotificationsView from './views/NotificationsView.vue'
import NotifierView from './views/NotifierView.vue'
import UpstreamView from './views/UpstreamView.vue'
import DataView from './views/DataView.vue'
import AuditView from './views/AuditView.vue'
import QuotaRequestsView from './views/QuotaRequestsView.vue'
import DiagnosticsView from './views/DiagnosticsView.vue'
import MigrationView from './views/MigrationView.vue'
import BudgetAlertsView from './views/BudgetAlertsView.vue'
import ReviewQualityView from './views/ReviewQualityView.vue'
import SmartRoutingView from './views/SmartRoutingView.vue'
import CostAttributionView from './views/CostAttributionView.vue'
import CacheInsightsView from './views/CacheInsightsView.vue'
import ReportSettingsView from './views/ReportSettingsView.vue'

const route = useRoute()
const router = useRouter()
const queryClient = useQueryClient()
const ui = useUiStore()

const protocolTabs: { value: Protocol; name: string; path: string }[] = [
  { value: 'anthropic', name: 'Anthropic', path: '/v1' },
  { value: 'responses', name: 'OpenAI', path: '/v1/responses' },
]

/** 设置导航图标（20x20 线性图标路径，按视觉语义分组内保持一致）。 */
const NAV_ICONS: Record<string, string> = {
  profiles: 'M4 6h12M4 10h8M4 14h10M15 9.5l2 2 2.5-3',
  'quota-pools': 'M3.5 7.5h13v8h-13zM3.5 7.5l2-3h9l2 3M8 11h4',
  'point-budgets': 'M10 2.8l6.2 3.6v7.2L10 17.2 3.8 13.6V6.4zM10 7.2v4.4M8 9.6h4',
  schedule: 'M4 5h12v11H4zM4 8.5h12M7 3v3M13 3v3M7.5 12h2M11.5 12h1.5',
  'global-proxy':
    'M10 3a7 7 0 100 14 7 7 0 000-14zM3.5 10h13M10 3c2 2.2 2.8 4.6 2.8 7s-.8 4.8-2.8 7c-2-2.2-2.8-4.6-2.8-7S8 5.2 10 3z',
  review: 'M4 4.5h8.5L16 8v7.5H4zM12 4.5V8h3.5M6.5 11h7M6.5 13.5h5',
  users:
    'M7.5 8.2a2.7 2.7 0 100-5.4 2.7 2.7 0 000 5.4zM2.8 16.5c.6-2.7 2.4-4.1 4.7-4.1s4.1 1.4 4.7 4.1M13.5 8.5a2.2 2.2 0 100-4.4M13.2 12.6c1.8.3 3 1.6 3.5 3.9',
  notifications: 'M10 3.5a4 4 0 014 4v3l1.5 2.5h-11L6 10.5v-3a4 4 0 014-4zM8.5 15.5h3',
  notifier: 'M4.5 13.5V7a5.5 5.5 0 0111 0v6.5M4.5 13.5l-1.5 2h14l-1.5-2M10 3v2.5',
  upstream: 'M10 3.5v9M10 3.5l-3 3M10 3.5l3 3M4 12v4.5h12V12',
  data: 'M10 3.5c3 0 5 1 5 2.2S13 8 10 8 5 7 5 5.7 7 3.5 10 3.5zM5 5.7v8.6C5 15.5 7 16.5 10 16.5s5-1 5-2.2V5.7',
  audit:
    'M6 3.5h8a1 1 0 011 1v12l-2.5-1.6L10 16.5l-2.5-1.6L5 16.5v-12a1 1 0 011-1zM7.8 7.5h4.4M7.8 10h4.4M7.8 12.5h3',
  'quota-requests': 'M10 3v10M10 13l-3-3M10 13l3-3M4 16.5h12',
  diagnostics: 'M10 3.5l6 3.2v6.6L10 16.5l-6-3.2V6.7zM10 8.5v4M8 10.5h4',
  migration: 'M4 10h11M11 6l4 4-4 4M4 5.5h3M4 10h3M4 14.5h3',
}

/** 设置导航分组的区域配色：方案额度=青绿、成员通知=蓝、系统运维=紫。 */
function groupArea(title: string): string {
  if (title.includes('方案')) return 'area-teal'
  if (title.includes('成员')) return 'area-blue'
  return 'area-purple'
}

const protocol = ref<Protocol>('anthropic')
const creating = ref(false)
const selectedName = ref('')
const updatedAt = ref('')

const settingsQuery = useQuery({ queryKey: ['settings'], queryFn: getSettings, staleTime: 15_000 })
const data = computed(() => settingsQuery.data.value)
watch(
  () => settingsQuery.dataUpdatedAt.value,
  (value) => {
    if (value) updatedAt.value = bjClock(new Date(value))
  },
  { immediate: true },
)

const view = computed(() => {
  const name = String(route.params.view ?? 'profiles')
  return SETTINGS_NAV.some((item) => item.key === name) ? name : 'profiles'
})

const protocolProfiles = computed(() =>
  (data.value?.profiles ?? []).filter((item) => (item.protocol ?? 'anthropic') === protocol.value),
)

const groupNames = computed(() => {
  if (!data.value) return []
  return (
    (protocol.value === 'responses'
      ? data.value.responsesProfileGroup
      : data.value.defaultProfileGroup) ?? []
  )
})

const restrictSuffix = computed(() => Boolean(data.value?.restrictGroupSuffix))
const scheduleActive = ref(false)

/** 默认方案组的本地编辑副本：顺序即 failover 优先级。 */
const groupDraft = ref<string[]>([])
const groupToAdd = ref('')
const savingGroup = ref(false)
const addableGroupProfiles = computed(() =>
  protocolProfiles.value.filter((item) => !groupDraft.value.includes(item.name)),
)
const groupDirty = computed(() => groupNames.value.join('\n') !== groupDraft.value.join('\n'))

watch(
  [protocol, groupNames],
  () => {
    groupDraft.value = [...groupNames.value]
    groupToAdd.value = ''
  },
  { immediate: true },
)

function moveGroup(index: number, delta: number): void {
  const next = [...groupDraft.value]
  const [item] = next.splice(index, 1)
  if (item === undefined) return
  next.splice(index + delta, 0, item)
  groupDraft.value = next
}

function removeFromGroup(index: number): void {
  groupDraft.value = groupDraft.value.filter((_, itemIndex) => itemIndex !== index)
}

function addToGroup(): void {
  const name = groupToAdd.value
  if (!name || groupDraft.value.includes(name)) return
  groupDraft.value = [...groupDraft.value, name]
  groupToAdd.value = ''
}

async function saveGroup(): Promise<void> {
  if (protocol.value === 'anthropic' && groupDraft.value.length === 0) {
    ui.toast('Anthropic 默认组至少保留一个方案', 'error')
    return
  }
  savingGroup.value = true
  try {
    await setDefaultProfileGroup([...groupDraft.value], protocol.value)
    ui.toast('默认方案组已保存')
    await queryClient.invalidateQueries({ queryKey: ['settings'] })
  } catch (err) {
    ui.toast((err as Error).message || '保存失败', 'error')
  } finally {
    savingGroup.value = false
  }
}

function profileNames(): string[] {
  return protocolProfiles.value.map((item) => item.name)
}

function selectProtocol(next: Protocol): void {
  protocol.value = next
  creating.value = false
  const names = (data.value?.profiles ?? [])
    .filter((item) => (item.protocol ?? 'anthropic') === next)
    .map((item) => item.name)
  if (!names.includes(selectedName.value)) selectedName.value = names[0] ?? ''
  if (view.value === 'profiles') router.replace(`/settings/profiles?protocol=${next}`)
}

function selectProfile(name: string): void {
  creating.value = false
  selectedName.value = name
  if (view.value !== 'profiles') router.push('/settings/profiles')
}

function startCreate(): void {
  creating.value = true
  router.push('/settings/profiles')
}

function onProfilePick(value: string): void {
  if (value === '__new') {
    startCreate()
    return
  }
  selectProfile(value)
}

const importOpen = ref(false)
const importCode = ref('')
const importName = ref('')
const importing = ref(false)

async function submitImport(): Promise<void> {
  const code = importCode.value.trim()
  if (!code) return
  importing.value = true
  try {
    await importProfile({ code, name: importName.value.trim() || undefined })
    ui.toast('方案已导入')
    importOpen.value = false
    importCode.value = ''
    importName.value = ''
    await queryClient.invalidateQueries({ queryKey: ['settings'] })
  } catch (error) {
    ui.toast(error instanceof Error ? error.message : '导入失败', 'error')
  } finally {
    importing.value = false
  }
}

async function toggleRestrict(on: boolean): Promise<void> {
  try {
    await saveRestrictGroupSuffix(on)
    ui.toast(on ? '已开启限制直连' : '已关闭限制直连')
    await queryClient.invalidateQueries({ queryKey: ['settings'] })
  } catch (err) {
    ui.toast((err as Error).message || '保存失败', 'error')
  }
}

async function reload(): Promise<void> {
  await queryClient.invalidateQueries({ queryKey: ['settings'] })
}

function onSaved(): void {
  creating.value = false
  void reload()
}

watch(
  data,
  (value) => {
    if (!value) return
    const profile = activeProfile(value)
    if (profile?.protocol === 'responses') protocol.value = 'responses'
    if (!selectedName.value) {
      selectedName.value = profile?.name ?? profileNames()[0] ?? ''
    }
    if (selectedName.value && !profileNames().includes(selectedName.value)) {
      selectedName.value = profileNames()[0] ?? ''
    }
  },
  { immediate: true },
)

watch(
  () => route.query.protocol,
  (value) => {
    if (value === 'responses' || value === 'anthropic') protocol.value = value
  },
  { immediate: true },
)
</script>

<style scoped>
.settings-page {
  display: grid;
  grid-template-columns: 280px minmax(0, 1fr);
  gap: 20px;
  padding: 20px;
  align-items: start;
}
.settings-side {
  position: sticky;
  top: 72px;
  display: flex;
  flex-direction: column;
  gap: 14px;
  max-height: calc(100vh - 88px);
  padding: 16px;
  background: var(--surface);
  border: 1px solid var(--border);
  border-radius: 10px;
  overflow-y: auto;
  overscroll-behavior: contain;
}
.settings-side-head h2 {
  margin: 4px 0 2px;
  font-size: 20px;
}
.settings-side-head p {
  margin: 0;
  font-size: 12px;
}
.seg-block {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  flex: none;
}
.seg-block .seg-item {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  justify-content: center;
  gap: 1px;
  min-height: 40px;
  padding: 5px 9px;
  white-space: normal;
  line-height: 1.15;
  text-align: left;
}
.proto-name {
  font-size: 12px;
  font-weight: 600;
}
.proto-path {
  font-family: var(--font-mono);
  font-size: 10.5px;
  opacity: 0.78;
}
.settings-profiles {
  display: flex;
  flex-direction: column;
  gap: 8px;
}
.profile-chip {
  display: flex;
  align-items: center;
  gap: 6px;
  padding: 7px 9px;
  border: 1px solid var(--border);
  border-radius: 8px;
  background: var(--surface);
  text-align: left;
  font-size: 13px;
  color: var(--text);
  cursor: pointer;
}
.profile-chip:hover {
  background: var(--surface-hover);
}
.profile-chip.is-active {
  border-color: var(--accent);
  background: var(--accent-soft);
}
.profile-chip-name {
  font-weight: 600;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.settings-group > summary {
  display: flex;
  align-items: center;
  justify-content: flex-start;
  gap: 8px;
  padding: 7px 8px;
  border-radius: 7px;
  cursor: pointer;
  font-size: 12.5px;
  font-weight: 600;
  color: var(--dim);
  list-style: none;
}
.settings-group > summary::-webkit-details-marker {
  display: none;
}
.settings-group > summary::before {
  content: '▸';
  margin-right: 6px;
  color: var(--dim2);
  font-size: 10px;
}
.settings-group[open] > summary::before {
  content: '▾';
}
.settings-group > summary:hover {
  background: var(--surface-hover);
  color: var(--text);
}
.settings-group > summary small {
  margin-left: auto;
}
.settings-group[open] > summary {
  margin-bottom: 6px;
  color: var(--text);
}
.settings-group ol {
  margin: 0 0 8px;
  padding-left: 0;
  list-style: none;
  font-size: 12px;
  color: var(--dim);
  display: grid;
  gap: 2px;
}
.settings-group li {
  display: grid;
  grid-template-columns: minmax(0, 1fr) auto;
  align-items: center;
  gap: 8px;
  min-width: 0;
}
.settings-group h3 .muted {
  margin-left: 4px;
  font-size: 10px;
  letter-spacing: 0;
  text-transform: none;
}
.group-name {
  min-width: 0;
  overflow-wrap: anywhere;
  line-height: 1.35;
}
.group-actions {
  display: flex;
  align-items: center;
  flex: none;
  gap: 2px;
}
.group-actions .btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  height: 28px;
  min-width: 28px;
  padding: 0 6px;
  font-size: 11px;
}
.group-add,
.group-save {
  display: flex;
  align-items: center;
  gap: 6px;
  margin: 6px 0;
}
.group-add .select {
  min-width: 0;
  flex: 1;
}
.check-line {
  display: flex;
  gap: 6px;
  align-items: center;
  font-size: 12px;
  color: var(--dim);
}
.settings-nav {
  display: flex;
  flex-direction: column;
  gap: 8px;
  border-top: 1px solid var(--border);
  padding-top: 10px;
}
.nav-group {
  display: flex;
  flex-direction: column;
  gap: 2px;
}
.nav-group-title {
  padding: 2px 8px;
  font-size: 11px;
  letter-spacing: 0.08em;
  text-transform: uppercase;
  color: var(--dim);
}
.settings-nav-item {
  display: flex;
  justify-content: space-between;
  gap: 8px;
  padding: 7px 8px;
  border-radius: 6px;
  color: var(--text);
  font-size: 13px;
  text-decoration: none;
}
.settings-nav-item small {
  font-size: 11px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.settings-nav-item:hover {
  background: var(--surface-hover);
}
.settings-nav-item.is-active {
  background: var(--accent-soft);
  color: var(--accent);
  font-weight: 600;
}
.settings-side-foot {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  border-top: 1px solid var(--border);
  padding-top: 10px;
  font-size: 12px;
}
.settings-main {
  display: flex;
  flex-direction: column;
  gap: 16px;
  min-width: 0;
}
.settings-head {
  display: flex;
  align-items: center;
  justify-content: flex-end;
  gap: 16px;
  min-height: 32px;
}
.settings-head h1 {
  margin: 2px 0 0;
  font-size: 26px;
}
.skeleton-block {
  height: 280px;
  border-radius: 10px;
  background: linear-gradient(90deg, var(--surface-subtle), var(--surface), var(--surface-subtle));
  background-size: 200% 100%;
  animation: shimmer 1.2s linear infinite;
}
@keyframes shimmer {
  from {
    background-position: 200% 0;
  }
  to {
    background-position: -200% 0;
  }
}
@media (max-width: 1280px) {
  .settings-page {
    grid-template-columns: 240px minmax(0, 1fr);
  }
}
@media (max-width: 1080px) {
  .settings-page {
    grid-template-columns: 1fr;
  }
  .settings-side {
    position: static;
  }
}
</style>
