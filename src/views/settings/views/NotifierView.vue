<template>
  <section class="card">
    <header class="card-head">
      <div>
        <p class="eyebrow">Notifier</p>
        <h2>通知设置</h2>
        <p class="muted">故障、恢复与告警统一通过以下渠道推送；留空的渠道不启用。</p>
      </div>
      <div class="toolbar">
        <button class="btn ghost sm" @click="test">测试发送</button>
        <button class="btn accent sm" @click="save">保存设置</button>
      </div>
    </header>

    <div class="form-grid">
      <label class="check-line">
        <input v-model="form.enabled" type="checkbox" />
        启用通知
      </label>
      <label class="check-line">
        <input v-model="form.notifyRecovery" type="checkbox" />
        恢复时通知
      </label>
      <label class="field">
        <span>最小通知间隔（秒）</span>
        <input
          v-model.number="form.minIntervalSeconds"
          type="number"
          class="input"
          min="0"
          step="30"
        />
      </label>
    </div>

    <div class="bullet">
      <h3>Webhook 渠道</h3>
      <div class="form-grid">
        <label class="field">
          <span>飞书 Webhook</span>
          <input
            v-model="form.feishuWebhook"
            class="input"
            placeholder="https://open.feishu.cn/..."
          />
        </label>
        <label class="field">
          <span>钉钉 Webhook</span>
          <input
            v-model="form.dingtalkWebhook"
            class="input"
            placeholder="https://oapi.dingtalk.com/..."
          />
        </label>
        <label class="field">
          <span>企业微信 Webhook</span>
          <input
            v-model="form.wecomWebhook"
            class="input"
            placeholder="https://qyapi.weixin.qq.com/..."
          />
        </label>
        <label class="field">
          <span>Server酱 SendKey</span>
          <input v-model="form.serverchanSendKey" class="input" />
        </label>
        <label class="field">
          <span>Bark 服务地址</span>
          <input v-model="form.barkServer" class="input" placeholder="https://api.day.app" />
        </label>
        <label class="field">
          <span>Bark Device Key</span>
          <input v-model="form.barkDeviceKey" class="input" />
        </label>
      </div>
    </div>

    <div class="bullet">
      <h3>邮件（SMTP）</h3>
      <div class="form-grid">
        <label class="field">
          <span>SMTP 主机</span>
          <input v-model="form.smtpHost" class="input" placeholder="smtp.example.com" />
        </label>
        <label class="field">
          <span>端口</span>
          <input v-model.number="form.smtpPort" type="number" class="input" />
        </label>
        <label class="check-line">
          <input v-model="form.smtpSecure" type="checkbox" />
          使用 TLS
        </label>
        <label class="field">
          <span>用户名</span>
          <input v-model="form.smtpUser" class="input" />
        </label>
        <label class="field">
          <span>密码</span>
          <input v-model="form.smtpPass" type="password" class="input" />
        </label>
        <label class="field">
          <span>发件人地址</span>
          <input v-model="form.smtpFrom" class="input" placeholder="noreply@example.com" />
        </label>
        <label class="field">
          <span>发件人名称</span>
          <input v-model="form.smtpFromName" class="input" />
        </label>
        <label class="field">
          <span>收件人（逗号分隔）</span>
          <input v-model="form.smtpTo" class="input" />
        </label>
        <label class="check-line">
          <input v-model="form.smtpInsecure" type="checkbox" />
          跳过证书校验（不建议）
        </label>
      </div>
    </div>

    <p v-if="message" class="notice" :class="messageTone">{{ message }}</p>
  </section>
</template>

<script setup lang="ts">
import { reactive, ref, watch } from 'vue'
import { useQueryClient } from '@tanstack/vue-query'

import { saveNotifier, testNotifier } from '@/api/endpoints'
import type { NotifierConfig, SettingsView } from '@/api/types'

const props = defineProps<{ view: SettingsView }>()
const emit = defineEmits<{ saved: [] }>()
const queryClient = useQueryClient()

const message = ref('')
const messageTone = ref<'ok' | 'warn' | 'bad'>('ok')
const form = reactive<NotifierConfig>({
  enabled: false,
  minIntervalSeconds: 300,
  notifyRecovery: true,
  feishuWebhook: '',
  dingtalkWebhook: '',
  wecomWebhook: '',
  serverchanSendKey: '',
  barkServer: '',
  barkDeviceKey: '',
  smtpHost: '',
  smtpPort: 465,
  smtpSecure: true,
  smtpUser: '',
  smtpPass: '',
  smtpFrom: '',
  smtpFromName: '',
  smtpTo: '',
  smtpInsecure: false,
})

watch(
  () => props.view,
  (view) => {
    const notifier = view.notifier ?? (view as Record<string, unknown>).notifier
    if (notifier) Object.assign(form, notifier as NotifierConfig)
  },
  { immediate: true, deep: true },
)

async function save(): Promise<void> {
  try {
    await saveNotifier({ ...form })
    message.value = '通知设置已保存'
    messageTone.value = 'ok'
    await queryClient.invalidateQueries({ queryKey: ['settings'] })
    emit('saved')
  } catch (err) {
    message.value = (err as Error).message || '保存失败'
    messageTone.value = 'bad'
  }
}

async function test(): Promise<void> {
  try {
    const result = await testNotifier({ ...form })
    message.value = result.ok
      ? `测试通知已发送${result.message ? `：${result.message}` : ''}`
      : `发送失败：${result.message ?? '未知错误'}`
    messageTone.value = result.ok ? 'ok' : 'bad'
  } catch (err) {
    message.value = (err as Error).message || '发送失败'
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
.form-grid {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 12px;
}
.check-line {
  display: flex;
  gap: 6px;
  align-items: center;
  font-size: 13px;
  color: var(--dim);
}
</style>
