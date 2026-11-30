<template>
  <div class="page">
    <header class="page-head">
      <div>
        <h1>通知设置</h1>
        <p class="page-sub">故障、恢复与告警统一通过以下渠道推送；留空的渠道不启用。</p>
      </div>
      <div class="card-tools">
        <span class="badge" :class="form.enabled ? 'badge-ok' : 'badge-plain'">
          {{ form.enabled ? '通知已启用' : '通知已关闭' }}
        </span>
        <button class="btn btn-sm" type="button" :disabled="testing" @click="test">
          {{ testing ? '发送中…' : '测试发送' }}
        </button>
      </div>
    </header>

    <section class="card">
      <header class="card-head">
        <div>
          <div class="card-title">基础设置</div>
          <div class="card-hint">总开关与去抖；同一告警在最小间隔内只推送一次。</div>
        </div>
      </header>
      <div class="form-grid two">
        <label class="check">
          <input v-model="form.enabled" type="checkbox" />
          启用通知
        </label>
        <label class="check">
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
          <small class="hint">默认 300 秒；0 表示不去抖。</small>
        </label>
      </div>
    </section>

    <section class="card">
      <header class="card-head">
        <div>
          <div class="card-title">Webhook 渠道</div>
          <div class="card-hint">群机器人 / 推送服务的完整 URL 或 Key，留空即不启用该渠道。</div>
        </div>
      </header>
      <div class="form-grid two">
        <label class="field">
          <span>飞书 Webhook</span>
          <input
            v-model="form.feishuWebhook"
            class="input"
            placeholder="https://open.feishu.cn/open-apis/bot/v2/hook/..."
          />
        </label>
        <label class="field">
          <span>钉钉 Webhook</span>
          <input
            v-model="form.dingtalkWebhook"
            class="input"
            placeholder="https://oapi.dingtalk.com/robot/send?access_token=..."
          />
        </label>
        <label class="field">
          <span>企业微信 Webhook</span>
          <input
            v-model="form.wecomWebhook"
            class="input"
            placeholder="https://qyapi.weixin.qq.com/cgi-bin/webhook/send?key=..."
          />
        </label>
        <label class="field">
          <span>Server酱 SendKey</span>
          <input v-model="form.serverchanSendKey" class="input" placeholder="SCT..." />
        </label>
        <label class="field">
          <span>Bark 服务地址</span>
          <input v-model="form.barkServer" class="input" placeholder="https://api.day.app" />
        </label>
        <label class="field">
          <span>Bark Device Key</span>
          <input v-model="form.barkDeviceKey" class="input" placeholder="设备 Key" />
        </label>
      </div>
    </section>

    <section class="card">
      <header class="card-head">
        <div>
          <div class="card-title">邮件（SMTP）</div>
          <div class="card-hint">收件人可用英文逗号分隔多个地址；密码仅在保存时提交。</div>
        </div>
      </header>
      <div class="form-grid two">
        <label class="field">
          <span>SMTP 主机</span>
          <input v-model="form.smtpHost" class="input" placeholder="smtp.example.com" />
        </label>
        <label class="field">
          <span>端口</span>
          <input v-model.number="form.smtpPort" type="number" class="input" placeholder="465" />
        </label>
        <label class="field">
          <span>用户名</span>
          <input v-model="form.smtpUser" class="input" placeholder="noreply@example.com" />
        </label>
        <label class="field">
          <span>密码 / 授权码</span>
          <input
            v-model="form.smtpPass"
            type="password"
            class="input"
            autocomplete="new-password"
            placeholder="••••••"
          />
        </label>
        <label class="field">
          <span>发件人地址</span>
          <input v-model="form.smtpFrom" class="input" placeholder="noreply@example.com" />
        </label>
        <label class="field">
          <span>发件人名称</span>
          <input v-model="form.smtpFromName" class="input" placeholder="CC Team" />
        </label>
        <label class="field field-wide">
          <span>收件人（逗号分隔）</span>
          <input
            v-model="form.smtpTo"
            class="input"
            placeholder="ops@example.com, dev@example.com"
          />
        </label>
      </div>
      <div class="toggles">
        <label class="check">
          <input v-model="form.smtpSecure" type="checkbox" />
          使用 TLS
        </label>
        <label class="check">
          <input v-model="form.smtpInsecure" type="checkbox" />
          跳过证书校验（不建议）
        </label>
      </div>
    </section>

    <p v-if="message" class="notice" :class="noticeClass">{{ message }}</p>

    <div class="form-actions page-actions">
      <span class="hint">保存后立即生效；测试发送会使用当前表单内容。</span>
      <span class="grow" />
      <button class="btn btn-primary" type="button" :disabled="saving" @click="save">
        {{ saving ? '保存中…' : '保存设置' }}
      </button>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, reactive, ref, watch } from 'vue'
import { useQueryClient } from '@tanstack/vue-query'

import { saveNotifier, testNotifier } from '@/api/endpoints'
import type { NotifierConfig, SettingsView } from '@/api/types'

const props = defineProps<{ view: SettingsView }>()
const emit = defineEmits<{ saved: [] }>()
const queryClient = useQueryClient()

const message = ref('')
const messageTone = ref<'ok' | 'warn' | 'bad'>('ok')
const saving = ref(false)
const testing = ref(false)
const noticeClass = computed(() =>
  messageTone.value === 'bad'
    ? 'notice-bad'
    : messageTone.value === 'warn'
      ? 'notice-warn'
      : 'notice-accent',
)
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
  if (saving.value) return
  saving.value = true
  try {
    await saveNotifier({ ...form })
    message.value = '通知设置已保存'
    messageTone.value = 'ok'
    await queryClient.invalidateQueries({ queryKey: ['settings'] })
    emit('saved')
  } catch (err) {
    message.value = (err as Error).message || '保存失败'
    messageTone.value = 'bad'
  } finally {
    saving.value = false
  }
}

async function test(): Promise<void> {
  if (testing.value) return
  testing.value = true
  try {
    const result = await testNotifier({ ...form })
    message.value = result.ok
      ? `测试通知已发送${result.message ? `：${result.message}` : ''}`
      : `发送失败：${result.message ?? '未知错误'}`
    messageTone.value = result.ok ? 'ok' : 'bad'
  } catch (err) {
    message.value = (err as Error).message || '发送失败'
    messageTone.value = 'bad'
  } finally {
    testing.value = false
  }
}
</script>

<style scoped>
.field-wide {
  grid-column: 1 / -1;
}

.toggles {
  display: flex;
  flex-wrap: wrap;
  gap: 18px;
  margin-top: 14px;
  padding-top: 12px;
  border-top: 1px dashed var(--border);
}

.page-actions {
  padding-top: 4px;
}

@media (width < 1024px) {
  .form-grid.two {
    grid-template-columns: minmax(0, 1fr);
  }

  .field-wide {
    grid-column: auto;
  }
}
</style>
