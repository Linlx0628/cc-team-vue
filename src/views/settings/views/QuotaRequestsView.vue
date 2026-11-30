<template>
  <section class="card">
    <header class="card-head">
      <div>
        <p class="eyebrow">Quota Requests</p>
        <h2>加量申请</h2>
        <p class="muted">成员提交的额度加量申请；批准后按申请的额度池当日生效。</p>
      </div>
      <div class="toolbar">
        <select v-model="status" class="select sm">
          <option value="pending">待处理</option>
          <option value="handled">已处理</option>
          <option value="rejected">已驳回</option>
          <option value="">全部</option>
        </select>
        <button class="btn ghost sm" @click="reload">刷新</button>
      </div>
    </header>

    <table class="table">
      <thead>
        <tr>
          <th>成员</th>
          <th>额度池</th>
          <th>理由</th>
          <th>状态</th>
          <th>提交时间</th>
          <th>处理时间</th>
          <th />
        </tr>
      </thead>
      <tbody>
        <tr v-for="item in rows" :key="item.id">
          <td>{{ item.username ?? item.user ?? item.userKey ?? '—' }}</td>
          <td>{{ item.poolLabel ?? item.pool ?? '—' }}</td>
          <td class="reason" :title="item.reason">{{ item.reason }}</td>
          <td>
            <span class="badge" :class="statusTone(item.status)">{{
              statusLabel(item.status)
            }}</span>
          </td>
          <td>{{ item.createdAt ? bjClock(item.createdAt) : '—' }}</td>
          <td>{{ item.handledAt ? bjClock(item.handledAt) : '—' }}</td>
          <td>
            <div v-if="item.status === 'pending'" class="toolbar">
              <input
                v-model.number="amounts[item.id]"
                type="number"
                class="input xs"
                placeholder="额度"
                min="0"
              />
              <button
                class="btn accent xs"
                :disabled="approving === item.id"
                @click="approve(item)"
              >
                {{ approving === item.id ? '批准中…' : '批准' }}
              </button>
              <button class="btn ghost xs" @click="reject(item)">驳回</button>
            </div>
            <span v-else class="muted">{{ item.adminNote ?? '' }}</span>
          </td>
        </tr>
      </tbody>
    </table>
    <p v-if="rows.length === 0 && !query.isPending.value" class="muted">没有符合条件的申请。</p>
    <p v-if="feedback" class="notice" :class="feedbackTone">{{ feedback }}</p>
  </section>
</template>

<script setup lang="ts">
import { computed, reactive, ref } from 'vue'
import { useQuery, useQueryClient } from '@tanstack/vue-query'

import { getQuotaRequests, grantQuotaRequest, handleQuotaRequest } from '@/api/endpoints'
import { ApiError } from '@/api/client'
import type { QuotaRequestItem } from '@/api/types'
import { bjClock } from '@/utils/time'

const queryClient = useQueryClient()
const status = ref<'pending' | 'handled' | 'rejected' | ''>('pending')
const amounts = reactive<Record<string, number>>({})
const approving = ref<number | string | null>(null)
const feedback = ref('')
const feedbackTone = ref<'ok' | 'warn' | 'bad'>('ok')

const query = useQuery({
  queryKey: ['quota-requests', status],
  queryFn: () => getQuotaRequests({ limit: 100, status: status.value || undefined }),
})
const rows = computed(() => query.data.value?.rows ?? [])

function statusTone(value: string): string {
  if (value === 'handled') return 'ok'
  if (value === 'rejected') return 'bad'
  return 'warn'
}
function statusLabel(value: string): string {
  if (value === 'handled') return '已处理'
  if (value === 'rejected') return '已驳回'
  return '待处理'
}

/**
 * 批准申请：Go 的 /api/quota-request/grant 会在发放当日额度后把申请标记为 handled，
 * 因此这里只调用一次。若仍收到 409（申请已被处理），刷新列表并按成功处理。
 */
async function approve(item: QuotaRequestItem): Promise<void> {
  if (approving.value === item.id) return
  approving.value = item.id
  feedback.value = ''
  try {
    await grantQuotaRequest({
      id: item.id,
      pool: item.pool,
      amount: amounts[String(item.id)] || item.amount || undefined,
    })
    feedback.value = '已批准并发放额度，申请已标记为已处理'
    feedbackTone.value = 'ok'
  } catch (err) {
    if (err instanceof ApiError && err.status === 409) {
      feedback.value = '该申请此前已处理（额度已发放），已按成功刷新列表'
      feedbackTone.value = 'warn'
    } else {
      feedback.value = (err as Error).message || '批准失败'
      feedbackTone.value = 'bad'
      window.alert(feedback.value)
      approving.value = null
      return
    }
  } finally {
    approving.value = null
  }
  await reload()
}

async function reject(item: QuotaRequestItem): Promise<void> {
  const note = window.prompt('驳回理由（可选）', '本周额度已用完')
  try {
    await handleQuotaRequest({ id: item.id, status: 'rejected', note: note ?? '' })
    await reload()
  } catch (err) {
    window.alert((err as Error).message || '操作失败')
  }
}

async function reload(): Promise<void> {
  await queryClient.invalidateQueries({ queryKey: ['quota-requests'] })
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
.reason {
  max-width: 260px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
</style>
