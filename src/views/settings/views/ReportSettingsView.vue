<template>
  <div class="page">
    <header class="page-head">
      <div>
        <h1>周报 / 月报</h1>
        <p class="page-sub">每周 / 每月自动推送用量与成本摘要到已启用的通知渠道，管理员无需登录即可查看。</p>
      </div>
      <div class="card-tools">
        <button class="btn btn-sm" type="button" :disabled="sending === 'weekly'" @click="send('weekly')">
          立即发周报
        </button>
        <button class="btn btn-sm" type="button" :disabled="sending === 'monthly'" @click="send('monthly')">
          立即发月报
        </button>
      </div>
    </header>
    <p v-if="notice" class="notice notice-ok">{{ notice }}</p>
    <p v-if="error" class="notice notice-bad">{{ error }}</p>

    <section class="card">
      <header class="card-head">
        <div>
          <div class="card-title">自动发送</div>
          <div class="card-hint">时间为北京时间；报告只读聚合数据，不经过请求链路。</div>
        </div>
        <button class="btn btn-sm btn-primary" type="button" :disabled="saving" @click="save">保存设置</button>
      </header>
      <div class="report-grid">
        <label class="field checkbox-field">
          <input v-model="form.enabled" type="checkbox" />
          <span>启用自动发送</span>
        </label>
        <label class="field">
          <span>周报发送星期</span>
          <select v-model.number="form.weeklyDay" class="select">
            <option v-for="(label, idx) in weekdays" :key="idx" :value="idx + 1">{{ label }}</option>
          </select>
        </label>
        <label class="field">
          <span>发送小时（北京时间）</span>
          <select v-model.number="form.weeklyHour" class="select">
            <option v-for="h in 24" :key="h" :value="h - 1">{{ String(h - 1).padStart(2, '0') }}:00</option>
          </select>
        </label>
        <label class="field">
          <span>月报发送日</span>
          <select v-model.number="form.monthlyDay" class="select">
            <option v-for="d in 28" :key="d" :value="d">每月 {{ d }} 日</option>
          </select>
        </label>
      </div>
      <p class="muted small">
        周报统计最近 7 天、月报统计最近 30 天（含当天）；同一周期只发一次，多个实例由共享状态去重。
      </p>
    </section>

    <section class="card">
      <header class="card-head"><div class="card-title">报告内容</div></header>
      <ul class="report-list">
        <li>请求数、加权 Token、缓存命中率</li>
        <li>成员 Top 5（加权 Token）</li>
        <li>模型 Top 5（加权 Token）</li>
        <li>错误数与未解决评审运行数</li>
      </ul>
      <p class="muted small">通知渠道与「通知设置」共用；未启用通知时报告不会发送。</p>
    </section>
  </div>
</template>

<script setup lang="ts">
import { onMounted, reactive, ref } from 'vue'

import { getReportSettings, runReport, saveReportSettings, type ReportConfig } from '@/api/endpoints'

const weekdays = ['周一', '周二', '周三', '周四', '周五', '周六', '周日']
const form = reactive<ReportConfig>({ enabled: false, weeklyDay: 1, weeklyHour: 9, monthlyDay: 1 })
const saving = ref(false)
const sending = ref<'' | 'weekly' | 'monthly'>('')
const notice = ref('')
const error = ref('')

onMounted(async () => {
  try {
    const data = await getReportSettings()
    Object.assign(form, data.reports)
  } catch (err) {
    error.value = (err as Error).message || '加载失败'
  }
})

async function save(): Promise<void> {
  saving.value = true
  error.value = ''
  notice.value = ''
  try {
    await saveReportSettings({ ...form })
    notice.value = '已保存；下次定时任务将在设定时间发送。'
  } catch (err) {
    error.value = (err as Error).message || '保存失败'
  } finally {
    saving.value = false
  }
}

async function send(kind: 'weekly' | 'monthly'): Promise<void> {
  sending.value = kind
  error.value = ''
  notice.value = ''
  try {
    const res = await runReport(kind)
    notice.value = res.sent ? `已发送${kind === 'weekly' ? '周报' : '月报'}。` : '通知渠道未启用，未发送。'
  } catch (err) {
    error.value = (err as Error).message || '发送失败'
  } finally {
    sending.value = ''
  }
}
</script>

<style scoped>
.report-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 14px; }
.field.checkbox-field { display: flex; flex-direction: row; align-items: center; gap: 10px; padding-top: 20px; }
.field > span { color: var(--ink-soft); font-size: 12px; font-weight: 600; }
.report-list { margin: 0; padding-left: 20px; display: grid; gap: 6px; font-size: 13px; }
@media (max-width: 900px) { .report-grid { grid-template-columns: 1fr; } }
</style>
