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
      <textarea v-model="importText" class="textarea" rows="6" placeholder="粘贴导出的 JSON 数据" />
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
        <button class="btn accent sm" :disabled="!sourceHash" @click="apply">应用导入</button>
      </div>
      <div v-if="previewResult" class="notice">
        <p>数据指纹：{{ sourceHash }}</p>
        <p v-for="(value, key) in previewResult.summary" :key="key">
          {{ key }}：{{ JSON.stringify(value) }}
        </p>
        <p v-if="previewResult.sourceProfiles?.length" class="small muted">
          来源方案：
          {{ previewResult.sourceProfiles.map((item) => item.suffix).join('、') }}
        </p>
        <p v-for="warning in previewResult.warnings" :key="warning" class="warn-text">
          ⚠ {{ warning }}
        </p>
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
      <p class="muted">清空用量统计（保留审计与配置），操作不可撤销。</p>
      <div class="row-inline">
        <input
          v-model="clearPassword"
          type="password"
          class="input sm"
          placeholder="输入管理口令确认"
        />
        <button class="btn danger sm" @click="clearAll">清空数据</button>
      </div>
    </div>

    <p v-if="message" class="notice" :class="messageTone">{{ message }}</p>
  </section>
</template>

<script setup lang="ts">
import { ref } from 'vue'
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
const sourceHash = ref('')
const previewResult = ref<DataImportPreview | null>(null)
const importData = ref<unknown>(null)
const message = ref('')
const messageTone = ref<'ok' | 'warn' | 'bad'>('ok')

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

async function preview(): Promise<void> {
  try {
    const data = JSON.parse(importText.value) as Record<string, unknown>
    importData.value = data
    previewResult.value = await previewImport({ data })
    sourceHash.value = previewResult.value.sourceHash ?? ''
    message.value = '预览完成，确认后可应用'
    messageTone.value = 'ok'
  } catch (err) {
    message.value = (err as Error).message || '预览失败（请检查 JSON 格式）'
    messageTone.value = 'bad'
  }
}

async function apply(): Promise<void> {
  try {
    await applyImport({
      data: importData.value,
      sourceHash: sourceHash.value,
      mode: mode.value,
      profileMap: {},
      password: password.value || undefined,
    })
    message.value = '数据导入已完成'
    messageTone.value = 'ok'
    previewResult.value = null
    sourceHash.value = ''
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
  if (!window.confirm('确认清空全部用量统计数据？此操作不可撤销。')) return
  try {
    await clearData(clearPassword.value)
    message.value = '统计数据已清空'
    messageTone.value = 'ok'
  } catch (err) {
    message.value = (err as Error).message || '清空失败'
    messageTone.value = 'bad'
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
.danger-zone {
  border-color: var(--red);
}
</style>
