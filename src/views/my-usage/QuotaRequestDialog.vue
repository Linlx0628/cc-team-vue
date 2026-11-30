<script setup lang="ts">
import { computed, reactive, ref, watch } from 'vue'
import { useQueryClient } from '@tanstack/vue-query'

import type { MyQuotaRequestInfo } from '@/api/types'
import { submitQuotaRequest } from '@/api/endpoints'
import { fmtStamp } from './helpers'
import AppDialog from '@/components/ui/AppDialog.vue'

const props = defineProps<{ open: boolean; info?: MyQuotaRequestInfo }>()
const emit = defineEmits<{ close: []; submitted: [] }>()

const queryClient = useQueryClient()
const form = reactive({ pool: '', reason: '' })
const busy = ref(false)
const message = ref('')
const messageTone = ref<'ok' | 'warn' | 'bad'>('ok')

const pools = computed(() =>
  (props.info?.pools ?? []).map((pool) => ({
    ...pool,
    label: pool.label || pool.name,
  })),
)

const canSubmit = computed(() => Boolean(form.pool) && form.reason.trim().length > 0 && !busy.value)

const statusText = computed(() => {
  const info = props.info
  if (!info) return ''
  if (info.todaySubmitted) return '今天已提交过申请，请等待管理员处理。'
  if (!info.available) return '当前暂不可申请加量（功能未开启或本周已处理满额）。'
  return `本周已处理 ${info.handledThisWeek} / ${info.weeklyLimit} 次，今日可提交 1 次。`
})

watch(
  () => props.open,
  (open) => {
    if (!open) return
    message.value = ''
    form.reason = ''
    form.pool = pools.value.find((pool) => pool.limited)?.name ?? pools.value[0]?.name ?? ''
  },
  { immediate: true },
)

watch(
  () => props.info,
  () => {
    if (!form.pool && props.open) {
      form.pool = pools.value.find((pool) => pool.limited)?.name ?? pools.value[0]?.name ?? ''
    }
  },
)

async function submit(): Promise<void> {
  if (!canSubmit.value) return
  busy.value = true
  message.value = ''
  try {
    await submitQuotaRequest(form.reason.trim(), form.pool)
    message.value = '加量申请已提交，管理员处理后会出现在下方申请记录中。'
    messageTone.value = 'ok'
    await queryClient.invalidateQueries({ queryKey: ['my-quota-request'] })
    await queryClient.invalidateQueries({ queryKey: ['my-usage-points-extra'] })
    emit('submitted')
  } catch (err) {
    message.value = (err as Error).message || '提交失败，请稍后重试'
    messageTone.value = 'bad'
  } finally {
    busy.value = false
  }
}

function statusTone(status: string): string {
  if (status === 'handled') return 'ok'
  if (status === 'rejected') return 'bad'
  return 'warn'
}
</script>

<template>
  <AppDialog :open="open" title="申请加量" width="560px" @close="emit('close')">
    <template #sub>
      <p class="muted">向管理员申请临时额度或点数；理由请写明用途与预估量，便于快速审批。</p>
    </template>

    <p
      v-if="statusText"
      class="notice"
      :class="props.info?.available ? 'notice-accent' : 'notice-warn'"
    >
      {{ statusText }}
    </p>

    <label class="field">
      <span>申请额度池</span>
      <select v-model="form.pool" class="select">
        <option v-for="pool in pools" :key="pool.name" :value="pool.name">
          {{ pool.label }}{{ pool.limited ? '（有每日限额）' : '（不限量）' }}
        </option>
      </select>
    </label>

    <label class="field">
      <span>申请理由（{{ form.reason.length }} / 200）</span>
      <textarea
        v-model="form.reason"
        class="textarea"
        rows="4"
        maxlength="200"
        placeholder="例如：本周需完成大仓库重构，预计额外需要 300 万 Token；已用完本日额度。"
      />
    </label>

    <p v-if="message" class="notice" :class="messageTone === 'ok' ? '' : `notice-${messageTone}`">
      {{ message }}
    </p>

    <div v-if="info?.myRecent?.length" class="stack-sm">
      <p class="eyebrow recent-title">最近申请</p>
      <div class="table-wrap">
        <table class="table">
          <thead>
            <tr>
              <th>时间</th>
              <th>额度池</th>
              <th>理由</th>
              <th>状态</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="(item, index) in info.myRecent.slice(0, 5)" :key="index">
              <td class="mono">{{ fmtStamp(item.createdAt) }}</td>
              <td>{{ item.poolLabel ?? '—' }}</td>
              <td class="reason-cell">{{ item.reason }}</td>
              <td>
                <span class="badge" :class="`badge-${statusTone(item.status)}`">{{
                  item.status === 'handled'
                    ? '已处理'
                    : item.status === 'rejected'
                      ? '已驳回'
                      : '待处理'
                }}</span>
                <span v-if="item.adminNote" class="muted"> · {{ item.adminNote }}</span>
              </td>
            </tr>
          </tbody>
        </table>
      </div>
    </div>

    <template #footer>
      <button class="btn btn-ghost btn-sm" type="button" @click="emit('close')">取消</button>
      <button class="btn btn-primary btn-sm" type="button" :disabled="!canSubmit" @click="submit">
        {{ busy ? '提交中…' : '提交申请' }}
      </button>
    </template>
  </AppDialog>
</template>

<style scoped>
.recent-title {
  margin: 6px 0 0;
}
.reason-cell {
  max-width: 240px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
</style>
