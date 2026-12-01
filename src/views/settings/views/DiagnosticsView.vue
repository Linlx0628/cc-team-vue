<template>
  <div class="page">
    <header class="page-head">
      <div>
        <h1>诊断工具</h1>
        <p class="page-sub">
          一键生成排障包：配置快照（已脱敏）、数据库/共享状态检查、上游 gzip
          探测结论、限流与熔断状态、最近错误与审计摘要。
        </p>
      </div>
      <div class="card-tools">
        <button class="btn btn-primary" type="button" :disabled="busy" @click="generate">
          {{ busy ? '正在生成…' : '生成诊断包' }}
        </button>
      </div>
    </header>

    <section class="card">
      <header class="card-head">
        <div>
          <div class="card-title">诊断包内容</div>
          <div class="card-hint">
            Key / 密码 / Token / Webhook 等敏感值一律掩码；不包含请求正文。
          </div>
        </div>
      </header>
      <ul class="diag-list">
        <li v-for="item in contents" :key="item.name">
          <code>{{ item.name }}</code>
          <span>{{ item.desc }}</span>
        </li>
      </ul>
      <p v-if="last" class="notice notice-accent diag-last">
        最近生成：{{ last.name }}（{{ last.size }} KB，{{ last.at }}）
      </p>
      <p v-if="error" class="notice notice-bad diag-last">{{ error }}</p>
    </section>

    <section class="card">
      <header class="card-head">
        <div>
          <div class="card-title">使用建议</div>
        </div>
      </header>
      <ol class="diag-tips">
        <li>先看 <code>checks.json</code>：DB/共享状态是否连通、迁移版本是否一致。</li>
        <li>
          再看 <code>errors.json</code> 最近错误与
          <code>metrics.json</code> 的数据面状态（熔断/限流/在途/gzip 结论）。
        </li>
        <li><code>config.json</code> 是脱敏后的运行配置，可直接贴给排障同事。</li>
        <li>排障完成后建议删除本地诊断包，避免配置细节外流。</li>
      </ol>
    </section>
  </div>
</template>

<script setup lang="ts">
import { ref } from 'vue'

import { downloadDiagnostics } from '@/api/endpoints'
import { bjClock } from '@/utils/time'

const busy = ref(false)
const error = ref('')
const last = ref<{ name: string; size: string; at: string } | null>(null)

const contents = [
  { name: 'meta.json', desc: '版本、Go 运行时、数据库/状态驱动、生成时间' },
  { name: 'config.json', desc: '脱敏配置快照（用户 Key 只保留数量）' },
  { name: 'checks.json', desc: 'DB/共享状态连通与延迟、迁移版本、核心表行数' },
  { name: 'errors.json', desc: '最近 100 条错误（Key/路径已掩码）' },
  { name: 'audit.json', desc: '最近 50 条管理员审计摘要' },
  { name: 'metrics.json', desc: '进程内存/协程/DB 连接池 + 数据面实时状态' },
  { name: 'problems.json', desc: '生成过程中失败的部件（为空表示全部成功）' },
]

async function generate(): Promise<void> {
  if (busy.value) return
  busy.value = true
  error.value = ''
  try {
    const { blob, filename } = await downloadDiagnostics()
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.download = filename
    document.body.appendChild(link)
    link.click()
    link.remove()
    URL.revokeObjectURL(url)
    last.value = {
      name: filename,
      size: (blob.size / 1024).toFixed(1),
      at: bjClock(new Date().toISOString()),
    }
  } catch (err) {
    error.value = (err as Error).message || '生成诊断包失败'
  } finally {
    busy.value = false
  }
}
</script>

<style scoped>
.diag-list {
  margin: 0;
  padding: 0;
  list-style: none;
  display: grid;
  gap: 8px;
}
.diag-list li {
  display: grid;
  grid-template-columns: 150px minmax(0, 1fr);
  gap: 12px;
  align-items: baseline;
  padding: 8px 10px;
  border-radius: var(--radius-sm);
  background: var(--surface-subtle);
  font-size: 13px;
}
.diag-list code {
  color: var(--accent-strong);
  font-weight: 600;
}
.diag-list span {
  color: var(--dim);
}
.diag-tips {
  margin: 0;
  padding-left: 18px;
  display: grid;
  gap: 8px;
  color: var(--dim);
  font-size: 13px;
}
.diag-tips code {
  color: var(--text);
}
.diag-last {
  margin-top: 12px;
}
</style>
