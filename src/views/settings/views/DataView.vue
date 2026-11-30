<template>
  <div class="page">
    <header class="page-head">
      <div>
        <h1>数据管理</h1>
        <p class="page-sub">导入导出、统计清理与危险操作；所有写操作需要管理员身份。</p>
      </div>
      <div class="card-tools">
        <a class="btn btn-sm" :href="exportDataUrl()" target="_blank" rel="noreferrer">
          导出全部数据
        </a>
      </div>
    </header>

    <section class="card">
      <header class="card-head">
        <div>
          <div class="card-title">数据导入</div>
          <div class="card-hint">
            先预览校验 JSON 与来源方案映射，再选择合并或覆盖应用；覆盖模式需要管理口令。
          </div>
        </div>
      </header>

      <div class="form-grid two">
        <label class="field import-field">
          <span>导入数据（JSON）</span>
          <textarea
            v-model="importText"
            class="textarea import-textarea"
            rows="6"
            placeholder="粘贴导出的 JSON 数据"
            @input="resetPreview"
          />
        </label>
        <label class="field">
          <span>导入方式</span>
          <select v-model="mode" class="select">
            <option value="merge">合并（保留现有数据）</option>
            <option value="replace">覆盖（替换同名对象）</option>
          </select>
        </label>
        <label v-if="mode === 'replace'" class="field">
          <span>确认口令</span>
          <input
            v-model="password"
            type="password"
            class="input"
            placeholder="输入管理口令"
            autocomplete="off"
          />
        </label>
      </div>

      <div class="form-actions">
        <button class="btn btn-sm" type="button" @click="preview">预览导入</button>
        <button class="btn btn-primary" type="button" :disabled="!canApply" @click="apply">
          应用导入
        </button>
      </div>

      <div v-if="previewResult" class="preview">
        <div class="preview-head">
          <span class="card-title">预览结果</span>
          <span class="mono-sm preview-hash">指纹 {{ sourceHash }}</span>
        </div>
        <div class="preview-grid">
          <div v-for="(value, key) in previewResult.summary" :key="key" class="preview-item">
            <span class="preview-key">{{ key }}</span>
            <span class="preview-value">{{ displayValue(value) }}</span>
          </div>
        </div>
        <p v-for="warning in previewResult.warnings" :key="warning" class="preview-warn">
          ⚠ {{ warning }}
        </p>
      </div>

      <div v-if="mappingRows.length" class="mapping">
        <div class="mapping-head">
          <span class="card-title">来源方案 → 目标方案</span>
          <span class="card-hint">{{ mappingRows.length }} 个来源待映射</span>
        </div>
        <p class="card-hint">
          导入的用量按来源方案归属到目标方案；未自动匹配的来源必须手动选择，或选择「跳过」不导入。
        </p>
        <div class="table-wrap">
          <table class="table mapping-table">
            <thead>
              <tr>
                <th>来源方案</th>
                <th class="map-target">目标方案</th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="row in mappingRows" :key="row.source">
                <td class="mono-sm">{{ row.source }}</td>
                <td class="map-target">
                  <select v-model="row.target" class="select select-sm map-cell">
                    <option value="">请选择目标方案</option>
                    <option
                      v-for="profile in targetProfiles"
                      :key="profile.suffix"
                      :value="profile.suffix"
                    >
                      {{ profile.name }} /{{ profile.suffix }}
                    </option>
                    <option value="skip">跳过（不导入该来源）</option>
                  </select>
                </td>
              </tr>
            </tbody>
          </table>
        </div>
        <p v-if="mappingError" class="preview-warn">⚠ {{ mappingError }}</p>
        <p v-else-if="mappingWarning" class="preview-warn">⚠ {{ mappingWarning }}</p>
      </div>
    </section>

    <section class="card">
      <header class="card-head">
        <div>
          <div class="card-title">统计清理</div>
          <div class="card-hint">按用户或模型删除历史统计，操作不可撤销。</div>
        </div>
        <div class="card-tools">
          <span class="badge badge-plain">{{ cleanupItems.length }} 项</span>
        </div>
      </header>

      <div class="table-wrap">
        <table class="table cleanup-table">
          <thead>
            <tr>
              <th>用户 / 模型</th>
              <th class="num clean-rows">行数</th>
              <th class="num clean-tokens">Token</th>
              <th class="clean-time">最早</th>
              <th class="clean-time">最新</th>
              <th class="clean-actions">操作</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="item in cleanupItems" :key="`${item.user ?? ''}-${item.model ?? ''}`">
              <td>{{ item.user_name ?? item.user ?? item.model ?? '—' }}</td>
              <td class="num">{{ item.rows ?? '—' }}</td>
              <td class="num">{{ item.tokens !== undefined ? item.tokens : '—' }}</td>
              <td class="clean-time nowrap">{{ item.oldest ? bjClock(item.oldest) : '—' }}</td>
              <td class="clean-time nowrap">{{ item.newest ? bjClock(item.newest) : '—' }}</td>
              <td class="clean-actions">
                <div class="row-actions">
                  <button
                    v-if="item.user"
                    class="btn btn-danger btn-sm"
                    type="button"
                    @click="removeUser(item.user)"
                  >
                    删除用户统计
                  </button>
                  <button
                    v-else-if="item.model"
                    class="btn btn-danger btn-sm"
                    type="button"
                    @click="removeModel(item.model)"
                  >
                    删除模型统计
                  </button>
                </div>
              </td>
            </tr>
            <tr v-if="cleanupQuery.isPending.value">
              <td colspan="6" class="table-empty">正在加载统计明细…</td>
            </tr>
            <tr v-else-if="cleanupQuery.isError.value">
              <td colspan="6" class="table-empty">
                统计明细加载失败，请稍后重试或执行一次新请求后刷新。
              </td>
            </tr>
            <tr v-else-if="cleanupItems.length === 0">
              <td colspan="6" class="table-empty">
                暂无待清理数据。统计随请求产生，导入数据后可在本表按用户或模型删除历史统计。
              </td>
            </tr>
          </tbody>
        </table>
      </div>
    </section>

    <section class="card">
      <header class="card-head">
        <div>
          <div class="card-title">缓存与限流</div>
          <div class="card-hint">
            清理后对应状态立即失效：会话粘滞、限流计数、图片桥缓存、熔断器。
          </div>
        </div>
      </header>

      <div class="form-actions">
        <button class="btn btn-ghost btn-sm" type="button" @click="run('sticky')">
          清理会话粘滞
        </button>
        <button class="btn btn-ghost btn-sm" type="button" @click="run('rate')">
          清理限流计数
        </button>
        <button class="btn btn-ghost btn-sm" type="button" @click="run('image')">
          清理图片桥缓存
        </button>
        <button class="btn btn-ghost btn-sm" type="button" @click="run('breaker')">
          重置熔断器
        </button>
      </div>
    </section>

    <section class="card danger-card">
      <header class="card-head">
        <div>
          <div class="card-title danger-title">清空数据</div>
          <div class="card-hint">
            删除全部请求与用量统计，并清空所有方案、成员、额度池、调度与评审等业务配置；只保留服务、数据库、登录口令等基础设施设置。
          </div>
        </div>
      </header>

      <p class="danger-note">操作前会自动备份（backupState: data-clear），但页面内无法撤销。</p>

      <div class="form-actions">
        <input
          v-model="clearPassword"
          type="password"
          class="input danger-password"
          placeholder="输入管理口令确认"
          autocomplete="off"
        />
        <button class="btn btn-danger" type="button" :disabled="clearing" @click="clearAll">
          {{ clearing ? '清空中…' : '清空数据' }}
        </button>
      </div>
    </section>

    <p v-if="message" class="notice" :class="noticeClass">{{ message }}</p>
  </div>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue'
import { bjClock } from '@/utils/time'
import { useQuery, useQueryClient } from '@tanstack/vue-query'

import {
  applyImport,
  clearData,
  clearImageBridgeCache,
  clearRateLimit,
  clearSticky,
  deleteStatsModel,
  deleteStatsUser,
  exportDataUrl,
  getSettings,
  getStatsCleanup,
  previewImport,
  resetCircuitBreaker,
} from '@/api/endpoints'
import type { DataImportPreview } from '@/api/types'

const queryClient = useQueryClient()
const importText = ref('')
const mode = ref<'merge' | 'replace'>('merge')
const password = ref('')
const clearPassword = ref('')
const clearing = ref(false)
const sourceHash = ref('')
const previewResult = ref<DataImportPreview | null>(null)
const importData = ref<unknown>(null)
const message = ref('')
const messageTone = ref<'ok' | 'warn' | 'bad'>('ok')
const noticeClass = computed(() =>
  messageTone.value === 'bad'
    ? 'notice-bad'
    : messageTone.value === 'warn'
      ? 'notice-warn'
      : 'notice-accent',
)
function displayValue(value: unknown): string {
  if (value === null || value === undefined) return '—'
  if (typeof value === 'object') {
    const text = JSON.stringify(value)
    return text.length > 80 ? `${text.slice(0, 80)}…` : text
  }
  return String(value)
}
const mappingRows = ref<{ source: string; target: string }[]>([])

/** 目标方案列表（与设置页共用同一份 ['settings'] 缓存）。 */
const settingsQuery = useQuery({
  queryKey: ['settings'],
  queryFn: getSettings,
  staleTime: 15_000,
})
const targetProfiles = computed(() =>
  (settingsQuery.data.value?.profiles ?? []).map((item) => ({
    name: item.name,
    suffix: item.suffix,
  })),
)

const mappingError = computed(() => {
  if (!mappingRows.value.length) return ''
  const unresolved = mappingRows.value.filter((row) => !row.target).map((row) => row.source)
  if (unresolved.length) return `请为来源方案 ${unresolved.join('、')} 选择目标方案或跳过`
  const targets = mappingRows.value.map((row) => row.target).filter((target) => target !== 'skip')
  if (!targets.length) return '至少需要导入一个来源方案'
  return ''
})

const mappingWarning = computed(() => {
  const targets = mappingRows.value
    .map((row) => row.target)
    .filter((target) => target && target !== 'skip')
  const duplicated = [
    ...new Set(targets.filter((target, index) => targets.indexOf(target) !== index)),
  ]
  return duplicated.length
    ? `多个来源会写入同一目标方案（${duplicated.join('、')}），同名对象的字段将被后写入的来源覆盖`
    : ''
})

const canApply = computed(
  () =>
    !!sourceHash.value &&
    mappingRows.value.length > 0 &&
    !mappingError.value &&
    !(mode.value === 'replace' && !!settingsQuery.data.value?.hasPassword && !password.value),
)

const cleanupQuery = useQuery({ queryKey: ['stats-cleanup'], queryFn: getStatsCleanup })
const cleanupItems = computed(() => cleanupQuery.data.value?.items ?? [])

function resetPreview(): void {
  previewResult.value = null
  sourceHash.value = ''
  importData.value = null
  mappingRows.value = []
  if (message.value) {
    message.value = ''
    messageTone.value = 'ok'
  }
}

/** 默认同名映射：预览已匹配到同名目标时直接选中，否则留空由管理员选择。 */
function defaultTarget(source: string, matched: string | null | undefined): string {
  if (matched) return matched
  return targetProfiles.value.some((profile) => profile.suffix === source) ? source : ''
}

async function preview(): Promise<void> {
  try {
    const data = JSON.parse(importText.value) as Record<string, unknown>
    importData.value = data
    const result = await previewImport({ data })
    previewResult.value = result
    sourceHash.value = result.sourceHash ?? ''
    mappingRows.value = (result.sourceProfiles ?? []).map((item) => ({
      source: item.suffix,
      target: defaultTarget(item.suffix, item.matchedTarget),
    }))
    message.value = mappingRows.value.length
      ? '预览完成，请确认来源方案映射后应用'
      : '预览完成，确认后可应用'
    messageTone.value = 'ok'
  } catch (err) {
    importData.value = null
    previewResult.value = null
    sourceHash.value = ''
    mappingRows.value = []
    message.value = (err as Error).message || '预览失败（请检查 JSON 格式）'
    messageTone.value = 'bad'
  }
}

async function apply(): Promise<void> {
  if (mappingError.value) {
    message.value = mappingError.value
    messageTone.value = 'bad'
    return
  }
  const profileMap: Record<string, string> = {}
  for (const row of mappingRows.value) {
    if (row.target) profileMap[row.source] = row.target
  }
  try {
    await applyImport({
      data: importData.value,
      sourceHash: sourceHash.value,
      mode: mode.value,
      profileMap,
      password: mode.value === 'replace' ? password.value || undefined : undefined,
    })
    message.value = '数据导入已完成'
    messageTone.value = 'ok'
    previewResult.value = null
    sourceHash.value = ''
    importData.value = null
    mappingRows.value = []
    await queryClient.invalidateQueries()
  } catch (err) {
    message.value = (err as Error).message || '导入失败'
    messageTone.value = 'bad'
  }
}

async function run(kind: 'sticky' | 'rate' | 'image' | 'breaker'): Promise<void> {
  try {
    if (kind === 'sticky') await clearSticky()
    else if (kind === 'rate') await clearRateLimit()
    else if (kind === 'image') await clearImageBridgeCache()
    else await resetCircuitBreaker()
    message.value = '操作已完成'
    messageTone.value = 'ok'
  } catch (err) {
    message.value = (err as Error).message || '操作失败'
    messageTone.value = 'bad'
  }
}

async function removeUser(user: string): Promise<void> {
  if (!window.confirm(`确认删除用户「${user}」的统计数据？`)) return
  await deleteStatsUser(user)
  await queryClient.invalidateQueries({ queryKey: ['stats-cleanup'] })
}

async function removeModel(model: string): Promise<void> {
  if (!window.confirm(`确认删除模型「${model}」的统计数据？`)) return
  await deleteStatsModel(model)
  await queryClient.invalidateQueries({ queryKey: ['stats-cleanup'] })
}

async function clearAll(): Promise<void> {
  if (!clearPassword.value) {
    message.value = '请输入管理口令'
    messageTone.value = 'warn'
    return
  }
  if (
    !window.confirm(
      '确认清空？将删除全部请求/用量数据，并清空所有方案、成员、额度池、调度与评审配置（服务端会先自动备份，但页面内无法撤销）。',
    )
  )
    return
  clearing.value = true
  try {
    await clearData(clearPassword.value)
    message.value = '数据已清空（已自动备份），请重新创建方案'
    messageTone.value = 'ok'
    clearPassword.value = ''
    await queryClient.invalidateQueries()
  } catch (err) {
    message.value = (err as Error).message || '清空失败'
    messageTone.value = 'bad'
  } finally {
    clearing.value = false
  }
}
</script>

<style scoped>
.form-grid.two {
  grid-template-columns: repeat(2, minmax(0, 1fr));
}

.import-field {
  grid-column: 1 / -1;
}

.import-textarea {
  width: 100%;
  min-height: 132px;
  font-family: var(--font-mono);
  font-size: 12px;
  line-height: 1.55;
  resize: vertical;
}

.preview {
  display: flex;
  flex-direction: column;
  gap: 10px;
  margin-top: 14px;
  padding: 14px;
  border: 1px solid var(--border);
  border-radius: var(--radius);
  background: var(--canvas);
}

.preview-head {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 12px;
}

.preview-hash {
  color: var(--dim2);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  max-width: 60%;
}

.preview-grid {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(180px, 1fr));
  gap: 8px 16px;
}

.preview-item {
  display: flex;
  flex-direction: column;
  gap: 2px;
  min-width: 0;
}

.preview-key {
  font-size: 11px;
  font-weight: 600;
  color: var(--dim2);
}

.preview-value {
  font-size: 12.5px;
  word-break: break-word;
}

.preview-warn {
  margin: 0;
  color: var(--yellow);
  font-size: 12px;
}

.mapping {
  display: flex;
  flex-direction: column;
  gap: 8px;
  margin-top: 16px;
  padding-top: 14px;
  border-top: 1px dashed var(--border);
}

.mapping-head {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 12px;
}

.mapping-table {
  table-layout: fixed;
}

.map-target {
  width: 320px;
}

.map-cell {
  width: 100%;
}

.cleanup-table {
  table-layout: fixed;
}

.clean-rows {
  width: 88px;
}

.clean-tokens {
  width: 110px;
}

.clean-time {
  width: 120px;
}

.clean-actions {
  width: 140px;
  text-align: right;
}

.row-actions {
  display: flex;
  justify-content: flex-end;
}

.danger-card {
  border-color: var(--red);
}

.danger-title {
  color: var(--red);
}

.danger-note {
  margin: 0 0 10px;
  font-size: 12px;
  color: var(--dim);
}

.danger-password {
  width: 240px;
}

@media (width < 1024px) {
  .form-grid.two {
    grid-template-columns: minmax(0, 1fr);
  }

  .map-target {
    width: 240px;
  }

  .danger-password {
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
