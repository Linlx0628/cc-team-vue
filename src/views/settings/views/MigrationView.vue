<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'

import {
  analyzeLegacyMigration,
  getLegacyMigrationInfo,
  importLegacyConfig,
  importLegacyMigration,
  type LegacyConfigImportResult,
  type LegacyMigrationInfo,
  type LegacyMigrationReport,
} from '@/api/endpoints'
import { ApiError } from '@/api/client'

const info = ref<LegacyMigrationInfo | null>(null)
const loadingInfo = ref(false)
const dataFile = ref<File | null>(null)
const configFile = ref<File | null>(null)
const importConfig = ref(false)
const preview = ref<LegacyMigrationReport | null>(null)
const imported = ref<LegacyMigrationReport | null>(null)
const analyzing = ref(false)
const importing = ref(false)
const error = ref('')
const backupConfirmed = ref(false)
const confirmText = ref('')
const dragOver = ref(false)
const configOnlyFile = ref<File | null>(null)
const configOnlyImporting = ref(false)
const configOnlyResult = ref<LegacyConfigImportResult | null>(null)
const configOnlyError = ref('')

const canPreview = computed(() => !!dataFile.value && !analyzing.value && !importing.value)
const canImport = computed(
  () =>
    !!dataFile.value &&
    !!preview.value &&
    backupConfirmed.value &&
    confirmText.value.trim() === 'MIGRATE' &&
    !importing.value,
)
const maxMB = computed(() => info.value?.maxUploadMB ?? 512)

function fmt(n: number | undefined): string {
  if (n === undefined || n === null) return '—'
  return n.toLocaleString('zh-CN')
}

function bytes(n: number): string {
  if (!n) return '0 B'
  const units = ['B', 'KB', 'MB', 'GB']
  let value = n
  let idx = 0
  while (value >= 1024 && idx < units.length - 1) {
    value /= 1024
    idx++
  }
  return `${value.toFixed(value >= 10 || idx === 0 ? 0 : 1)} ${units[idx]}`
}

function pickFile(event: Event) {
  const input = event.target as HTMLInputElement
  const file = input.files?.[0]
  if (file) {
    dataFile.value = file
    preview.value = null
    imported.value = null
    error.value = ''
  }
  input.value = ''
}

function pickConfig(event: Event) {
  const input = event.target as HTMLInputElement
  const file = input.files?.[0]
  if (file) configFile.value = file
  input.value = ''
}

function pickConfigOnly(event: Event) {
  const input = event.target as HTMLInputElement
  const file = input.files?.[0]
  if (file) {
    configOnlyFile.value = file
    configOnlyResult.value = null
    configOnlyError.value = ''
  }
  input.value = ''
}

async function runConfigOnlyImport() {
  if (!configOnlyFile.value || configOnlyImporting.value) return
  configOnlyImporting.value = true
  configOnlyError.value = ''
  try {
    configOnlyResult.value = await importLegacyConfig(configOnlyFile.value)
    await loadInfo()
  } catch (err) {
    configOnlyError.value = errorMessage(err)
  } finally {
    configOnlyImporting.value = false
  }
}

function onDrop(event: DragEvent) {
  dragOver.value = false
  const file = event.dataTransfer?.files?.[0]
  if (file) {
    dataFile.value = file
    preview.value = null
    imported.value = null
    error.value = ''
  }
}

function errorMessage(err: unknown): string {
  if (err instanceof ApiError) {
    return `${err.message}${err.code ? `（${err.code}）` : ''}`
  }
  return err instanceof Error ? err.message : String(err)
}

async function loadInfo() {
  loadingInfo.value = true
  try {
    info.value = await getLegacyMigrationInfo()
  } catch (err) {
    error.value = `读取迁移环境失败：${errorMessage(err)}`
  } finally {
    loadingInfo.value = false
  }
}

async function runPreview() {
  if (!dataFile.value) return
  analyzing.value = true
  error.value = ''
  imported.value = null
  try {
    preview.value = await analyzeLegacyMigration(dataFile.value)
    backupConfirmed.value = false
    confirmText.value = ''
  } catch (err) {
    error.value = `预检失败：${errorMessage(err)}`
  } finally {
    analyzing.value = false
  }
}

async function runImport() {
  if (!dataFile.value || !canImport.value) return
  importing.value = true
  error.value = ''
  try {
    imported.value = await importLegacyMigration(dataFile.value, {
      confirm: confirmText.value.trim(),
      backupConfirmed: backupConfirmed.value,
      configFile: importConfig.value ? configFile.value : null,
    })
    preview.value = null
    await loadInfo()
  } catch (err) {
    error.value = `迁移失败：${errorMessage(err)}`
  } finally {
    importing.value = false
  }
}

function reset() {
  dataFile.value = null
  configFile.value = null
  importConfig.value = false
  preview.value = null
  imported.value = null
  error.value = ''
  backupConfirmed.value = false
  confirmText.value = ''
}

onMounted(loadInfo)
</script>

<template>
  <div class="migration">
    <header class="page-lead">
      <div>
        <h2>数据迁移</h2>
        <p>把旧版 Node.js 网关的 data.db 迁到当前数据库；可选同时导入旧 config.json（方案、成员 Key、额度池等）。</p>
      </div>
      <button class="btn btn-sm" type="button" :disabled="loadingInfo" @click="loadInfo">刷新环境</button>
    </header>

    <section class="card">
      <header class="card-head">
        <div>
          <div class="card-title">迁移目标</div>
          <div class="card-hint">迁移直接写入当前正在运行的数据库；数据文件只读，不会修改你上传的旧库。</div>
        </div>
        <span v-if="info?.running" class="badge badge-amber">有迁移任务执行中</span>
      </header>
      <div v-if="info" class="target-grid">
        <div><span>目标数据库</span><b>{{ info.targetLabel }}</b></div>
        <div><span>连接（脱敏）</span><b class="mono">{{ info.dsnMasked || '—' }}</b></div>
        <div><span>支持迁移表</span><b>{{ info.tables }} 张</b></div>
        <div><span>单文件上限</span><b>{{ info.maxUploadMB }} MB</b></div>
        <div><span>当前方案数</span><b>{{ info.profiles ?? '—' }}</b></div>
        <div><span>当前成员数</span><b>{{ info.users ?? '—' }}</b></div>
        <div class="wide"><span>当前配置文件</span><b class="mono">{{ info.configPath || '内存配置（不会保存 config.json）' }}</b></div>
      </div>
      <p class="hint line">{{ info?.hint }}</p>
    </section>

    <section class="card">
      <header class="card-head">
        <div>
          <div class="card-title">第 1 步 · 上传旧库</div>
          <div class="card-hint">旧版服务器文件：token-monitor/data.db。不要上传 data.db-wal 或 data.db-shm；如经 Nginx 上传，请确保 client_max_body_size 不小于文件大小。</div>
        </div>
        <span class="badge">必填</span>
      </header>
      <label
        class="dropzone"
        :class="{ over: dragOver, filled: !!dataFile }"
        @dragover.prevent="dragOver = true"
        @dragleave.prevent="dragOver = false"
        @drop.prevent="onDrop"
      >
        <input type="file" accept=".db,.sqlite,.sqlite3" hidden @change="pickFile" />
        <template v-if="dataFile">
          <div class="dz-title">已选择：{{ dataFile.name }}</div>
          <div class="dz-sub">{{ bytes(dataFile.size) }} · 点击或拖入可替换</div>
        </template>
        <template v-else>
          <div class="dz-title">拖入 data.db，或点击选择文件</div>
          <div class="dz-sub">SQLite 格式 · 最大 {{ maxMB }} MB · 只读解析</div>
        </template>
      </label>
      <div class="step-actions">
        <button class="btn btn-accent" type="button" :disabled="!canPreview" @click="runPreview">
          {{ analyzing ? '预检中…' : '预检文件' }}
        </button>
        <span v-if="analyzing" class="muted">正在读取旧库并统计行数，大库可能需要几十秒。</span>
      </div>
    </section>

    <p v-if="error" class="alert alert-danger">{{ error }}</p>

    <section v-if="preview" class="card">
      <header class="card-head">
        <div>
          <div class="card-title">第 2 步 · 预检结果</div>
          <div class="card-hint">
            {{ preview.sourceName }} · 共 {{ fmt(preview.totalRead) }} 行待迁移 · 不写目标库
          </div>
        </div>
        <span class="badge badge-green">预检通过</span>
      </header>
      <p v-if="preview.warnings?.length" class="alert alert-warn">
        有 {{ preview.warnings.length }} 条提示（通常是旧库里本就没有某些表，会自动跳过）：
        {{ preview.warnings.slice(0, 3).join('；') }}
      </p>
      <div class="table-wrap">
        <table class="table migration-table">
          <colgroup>
            <col style="width: 240px" />
            <col style="width: 140px" />
            <col />
          </colgroup>
          <thead>
            <tr><th>表</th><th>源行数</th><th>说明</th></tr>
          </thead>
          <tbody>
            <tr v-for="row in preview.tables" :key="row.table">
              <td class="mono">{{ row.table }}</td>
              <td>{{ fmt(row.source) }}</td>
              <td class="muted">{{ row.note || '—' }}</td>
            </tr>
          </tbody>
        </table>
      </div>
      <p class="hint">
        预检成功后不会自动写入。确认当前数据库已备份，再填写下方确认并执行迁移。
      </p>
    </section>

    <section v-if="preview" class="card">
      <header class="card-head">
        <div>
          <div class="card-title">第 3 步 · 执行迁移</div>
          <div class="card-hint">
            写入当前 {{ info?.targetLabel }}；已存在的记录按主键跳过（不会覆盖新库已有数据）。
          </div>
        </div>
        <span class="badge badge-red">谨慎操作</span>
      </header>
      <div class="import-form">
        <label class="check-field">
          <input v-model="backupConfirmed" type="checkbox" />
          <span>我已备份当前数据库（PostgreSQL 用 pg_dump；SQLite 复制数据文件）</span>
        </label>
        <label class="check-field">
          <input v-model="importConfig" type="checkbox" />
          <span>同时导入旧 config.json（会覆盖当前方案/成员 Key/额度池/通知设置，导入前自动备份当前配置）</span>
        </label>
        <label v-if="importConfig" class="config-pick">
          <input type="file" accept=".json,application/json" @change="pickConfig" />
          <span class="muted">{{ configFile ? configFile.name : '选择旧版 config.json' }}</span>
        </label>
        <label class="confirm-field">
          <span>输入 <b>MIGRATE</b> 确认：</span>
          <input v-model="confirmText" class="input" placeholder="MIGRATE" autocomplete="off" />
        </label>
        <div class="step-actions">
          <button class="btn btn-danger" type="button" :disabled="!canImport" @click="runImport">
            {{ importing ? '迁移中…' : '开始迁移' }}
          </button>
          <button class="btn" type="button" :disabled="importing" @click="reset">重置</button>
          <span v-if="importing" class="muted">正在写入数据库并校验，请勿关闭页面；大库可能需要数分钟。</span>
        </div>
      </div>
    </section>

    <section v-if="imported" class="card">
      <header class="card-head">
        <div>
          <div class="card-title">迁移完成</div>
          <div class="card-hint">
            {{ imported.sourceName }} → {{ imported.driver }} · 耗时 {{ (imported.tookMs / 1000).toFixed(1) }} 秒
          </div>
        </div>
        <span class="badge badge-green">已完成</span>
      </header>
      <div class="result-grid">
        <div><span>读取行数</span><b>{{ fmt(imported.totalRead) }}</b></div>
        <div><span>写入行数</span><b>{{ fmt(imported.totalWrite) }}</b></div>
        <div><span>跳过行数</span><b>{{ fmt(imported.totalRead - imported.totalWrite) }}</b></div>
        <div><span>配置导入</span><b>{{ imported.configApplied ? '已应用' : '未导入' }}</b></div>
        <div v-if="imported.configBackup" class="wide">
          <span>原配置备份</span><b class="mono">{{ imported.configBackup }}</b>
        </div>
      </div>
      <p v-if="imported.mismatched?.length" class="alert alert-warn">
        以下表的目标行数少于源行数，请检查：{{ imported.mismatched.join('、') }}
      </p>
      <p v-if="imported.warnings?.length" class="alert alert-warn">
        {{ imported.warnings.join('；') }}
      </p>
      <div class="table-wrap">
        <table class="table migration-table">
          <colgroup>
            <col style="width: 240px" />
            <col style="width: 120px" />
            <col style="width: 120px" />
            <col />
          </colgroup>
          <thead>
            <tr><th>表</th><th>源行数</th><th>写入</th><th>说明</th></tr>
          </thead>
          <tbody>
            <tr v-for="row in imported.tables" :key="row.table">
              <td class="mono">{{ row.table }}</td>
              <td>{{ fmt(row.source) }}</td>
              <td>{{ fmt(row.inserted) }}</td>
              <td class="muted">{{ row.note || '—' }}</td>
            </tr>
          </tbody>
        </table>
      </div>
      <div class="step-actions">
        <button class="btn" type="button" @click="reset">再迁移一次</button>
        <router-link class="btn btn-accent" to="/dashboard/overview">去数据看板核对</router-link>
      </div>
    </section>

    <section class="card">
      <header class="card-head">
        <div>
          <div class="card-title">只恢复方案配置 · 导入旧 config.json</div>
          <div class="card-hint">
            数据已经在库里、只缺方案/成员/额度池时用它：不重跑 ETL，直接把旧 config.json 合并进当前配置文件（导入前自动备份当前配置，管理员口令与数据库连接保留）。
          </div>
        </div>
        <span class="badge">可选</span>
      </header>
      <div class="import-form">
        <label class="config-pick">
          <input type="file" accept=".json,application/json" @change="pickConfigOnly" />
          <span class="muted">{{ configOnlyFile ? configOnlyFile.name : '选择旧版 config.json' }}</span>
        </label>
        <div class="step-actions">
          <button class="btn btn-accent" type="button" :disabled="!configOnlyFile || configOnlyImporting" @click="runConfigOnlyImport">
            {{ configOnlyImporting ? '导入中…' : '仅导入配置' }}
          </button>
        </div>
        <p v-if="configOnlyError" class="alert alert-warn">{{ configOnlyError }}</p>
        <div v-if="configOnlyResult" class="result-grid">
          <div><span>导入结果</span><b>{{ configOnlyResult.applied ? '已应用' : '未应用' }}</b></div>
          <div><span>方案数</span><b>{{ configOnlyResult.profiles }}</b></div>
          <div><span>成员数</span><b>{{ configOnlyResult.users }}</b></div>
          <div v-if="configOnlyResult.backup" class="wide"><span>原配置备份</span><b class="mono">{{ configOnlyResult.backup }}</b></div>
        </div>
      </div>
    </section>

    <section class="card">
      <header class="card-head">
        <div class="card-title">迁移说明</div>
      </header>
      <ul class="notes">
        <li>数据迁移只插入、不覆盖：目标库已有的同主键记录会跳过，所以导入前建议先备份，必要时重建空库再导。</li>
        <li>旧 Node 管理员会话不会迁移；管理员口令保持当前系统的配置不变，迁移后用当前管理员口令重新登录。</li>
        <li>成员虚拟 Key 与方案在旧 config.json 里；不导入配置时，需要在「设置 → 方案配置 / 用户管理」补齐。</li>
        <li>正式切换建议在低峰期执行，并先停掉旧 Node 进程、对 data.db 做一次一致性快照（sqlite3 .backup）。</li>
        <li>迁移不会上传到外部；文件只写入服务器临时目录，处理完即删除。</li>
      </ul>
    </section>
  </div>
</template>

<style scoped>
.migration {
  display: flex;
  flex-direction: column;
  gap: 20px;
  max-width: 1080px;
}
.page-lead {
  display: flex;
  justify-content: space-between;
  align-items: flex-start;
  gap: 16px;
}
.page-lead h2 {
  margin: 0 0 6px;
  font-size: 22px;
}
.page-lead p {
  margin: 0;
  color: var(--dim);
  font-size: 13px;
}
.target-grid,
.result-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 12px 24px;
}
.target-grid > div,
.result-grid > div {
  display: flex;
  flex-direction: column;
  gap: 3px;
  padding: 10px 12px;
  border: 1px solid var(--border);
  border-radius: 8px;
  background: var(--surface-subtle);
}
.target-grid span,
.result-grid span {
  color: var(--dim);
  font-size: 12px;
}
.target-grid b,
.result-grid b {
  font-size: 14px;
  font-weight: 600;
}
.target-grid .wide,
.result-grid .wide {
  grid-column: 1 / -1;
}
.mono {
  font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
}
.hint.line {
  margin: 12px 0 0;
  color: var(--dim);
  font-size: 12px;
}
.dropzone {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 8px;
  min-height: 132px;
  border: 1.5px dashed var(--border-strong);
  border-radius: 12px;
  background: var(--surface-subtle);
  cursor: pointer;
  transition: border-color 0.15s, background 0.15s;
}
.dropzone:hover,
.dropzone.over {
  border-color: var(--accent);
  background: var(--accent-soft);
}
.dropzone.filled {
  border-style: solid;
  border-color: var(--accent);
}
.dz-title {
  font-weight: 600;
  font-size: 14px;
}
.dz-sub {
  color: var(--dim);
  font-size: 12px;
}
.step-actions {
  display: flex;
  align-items: center;
  gap: 12px;
  margin-top: 14px;
  flex-wrap: wrap;
}
.muted {
  color: var(--dim);
  font-size: 12px;
}
.alert {
  margin: 12px 0;
  padding: 10px 12px;
  border-radius: 8px;
  font-size: 13px;
  line-height: 1.6;
}
.alert-danger {
  border: 1px solid #f2c4c0;
  background: #fdf0ef;
  color: #8f1d16;
}
.alert-warn {
  border: 1px solid #ecd39d;
  background: #fdf7e8;
  color: #7a5400;
}
.migration-table td,
.migration-table th {
  padding: 8px 10px;
  font-size: 12.5px;
}
.import-form {
  display: flex;
  flex-direction: column;
  gap: 14px;
}
.check-field {
  display: flex;
  align-items: flex-start;
  gap: 10px;
  font-size: 13px;
  line-height: 1.5;
}
.check-field input {
  margin-top: 2px;
}
.config-pick {
  display: flex;
  align-items: center;
  gap: 10px;
  padding-left: 26px;
  font-size: 13px;
}
.confirm-field {
  display: flex;
  align-items: center;
  gap: 10px;
  font-size: 13px;
}
.confirm-field .input {
  max-width: 220px;
}
.notes {
  margin: 0;
  padding-left: 18px;
  color: var(--dim);
  font-size: 13px;
  line-height: 1.9;
}
@media (max-width: 900px) {
  .target-grid,
  .result-grid {
    grid-template-columns: 1fr;
  }
  .page-lead {
    flex-direction: column;
  }
}
</style>
