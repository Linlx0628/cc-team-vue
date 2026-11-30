<template>
  <section class="card">
    <header class="card-head">
      <div>
        <p class="eyebrow">Data</p>
        <h2>数据管理</h2>
        <p class="muted">导入导出、统计清理与危险操作；所有写操作需要管理员身份。</p>
      </div>
      <a class="btn ghost sm" :href="exportDataUrl()" target="_blank" rel="noreferrer"
        >导出全部数据</a
      >
    </header>

    <div class="bullet">
      <h3>数据导入</h3>
      <textarea
        v-model="importText"
        class="textarea"
        rows="6"
        placeholder="粘贴导出的 JSON 数据"
        @input="resetPreview"
      />
      <div class="toolbar">
        <button class="btn ghost sm" @click="preview">预览导入</button>
        <select v-model="mode" class="select sm">
          <option value="merge">合并</option>
          <option value="replace">覆盖</option>
        </select>
        <input
          v-if="mode === 'replace'"
          v-model="password"
          type="password"
          class="input sm"
          placeholder="确认口令"
        />
        <button class="btn accent sm" :disabled="!canApply" @click="apply">应用导入</button>
      </div>
      <div v-if="previewResult" class="notice">
        <p>数据指纹：{{ sourceHash }}</p>
        <p v-for="(value, key) in previewResult.summary" :key="key">
          {{ key }}：{{ JSON.stringify(value) }}
        </p>
        <p v-for="warning in previewResult.warnings" :key="warning" class="warn-text">
          ⚠ {{ warning }}
        </p>
      </div>
      <div v-if="mappingRows.length" class="mapping">
        <h4>来源方案 → 目标方案</h4>
        <p class="small muted">
          导入的用量按来源方案归属到目标方案；未自动匹配的来源必须手动选择，或选择「跳过」不导入。
        </p>
        <table class="table">
          <thead>
            <tr>
              <th>来源方案</th>
              <th>目标方案</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="row in mappingRows" :key="row.source">
              <td>{{ row.source }}</td>
              <td>
                <select v-model="row.target" class="select sm">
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
        <p v-if="mappingError" class="warn-text">⚠ {{ mappingError }}</p>
        <p v-else-if="mappingWarning" class="warn-text">⚠ {{ mappingWarning }}</p>
      </div>
    </div>

    <div class="bullet">
      <h3>统计清理</h3>
      <table class="table">
        <thead>
          <tr>
            <th>用户 / 模型</th>
            <th>行数</th>
            <th>最早</th>
            <th>最新</th>
            <th />
          </tr>
        </thead>
        <tbody>
          <tr v-for="item in cleanupItems" :key="`${item.user ?? ''}-${item.model ?? ''}`">
            <td>{{ item.user_name ?? item.user ?? item.model ?? '—' }}</td>
            <td>{{ item.rows ?? '—' }}</td>
            <td>{{ item.tokens !== undefined ? item.tokens + ' token' : (item.oldest ?? '—') }}</td>
            <td>{{ item.newest ?? '—' }}</td>
            <td>
              <button v-if="item.user" class="btn danger xs" @click="removeUser(item.user)">
                删除用户统计
              </button>
              <button v-else-if="item.model" class="btn danger xs" @click="removeModel(item.model)">
                删除模型统计
              </button>
            </td>
          </tr>
        </tbody>
      </table>
      <p v-if="cleanupItems.length === 0" class="muted">暂无待清理数据。</p>
    </div>

    <div class="bullet">
      <h3>缓存与限流</h3>
      <div class="toolbar">
        <button class="btn ghost sm" @click="run('sticky')">清理会话粘滞</button>
        <button class="btn ghost sm" @click="run('rate')">清理限流计数</button>
        <button class="btn ghost sm" @click="run('image')">清理图片桥缓存</button>
        <button class="btn ghost sm" @click="run('breaker')">重置熔断器</button>
      </div>
    </div>

    <div class="bullet danger-zone">
      <h3>清空数据</h3>
      <p class="muted">
        会删除全部请求与用量统计，并清空所有方案、成员、额度池、调度与评审等业务配置；只保留服务、数据库、登录口令等基础设施设置。操作前会自动备份，但页面内无法撤销。
      </p>
      <div class="row-inline">
        <input
          v-model="clearPassword"
          type="password"
          class="input sm"
          placeholder="输入管理口令确认"
        />
        <button class="btn danger sm" :disabled="clearing" @click="clearAll">
          {{ clearing ? '清空中…' : '清空数据' }}
        </button>
      </div>
      <p class="small muted">服务端会在清空前写入一次备份（backupState: data-clear）。</p>
    </div>

    <p v-if="message" class="notice" :class="messageTone">{{ message }}</p>
  </section>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue'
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
const cleanupItems = ref<
  {
    user?: string
    user_name?: string
    model?: string
    rows?: number
    tokens?: number
    oldest?: string
    newest?: string
  }[]
>([])
void cleanupQuery
import { watchEffect } from 'vue'
watchEffect(() => {
  cleanupItems.value = cleanupQuery.data.value?.items ?? []
})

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
.row-inline {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}
.warn-text {
  color: var(--yellow);
}
.mapping {
  display: flex;
  flex-direction: column;
  gap: 8px;
  border: 1px solid var(--border);
  border-radius: 10px;
  padding: 12px;
}
.mapping h4 {
  margin: 0;
  font-size: 13px;
}
.danger-zone {
  border-color: var(--red);
}
</style>
