<template>
  <div class="page">
    <header class="page-head">
      <div>
        <h1>加量申请</h1>
        <p class="page-sub">成员提交的额度加量申请；批准后按申请的额度池当日生效。</p>
      </div>
      <div class="card-tools">
        <div class="seg" role="group" aria-label="按状态筛选">
          <button
            v-for="option in STATUS_OPTIONS"
            :key="option.value"
            type="button"
            :class="{ on: status === option.value }"
            @click="status = option.value"
          >
            {{ option.label }}
          </button>
        </div>
        <button class="btn btn-sm" type="button" :disabled="query.isFetching.value" @click="reload">
          {{ query.isFetching.value ? '刷新中…' : '刷新' }}
        </button>
      </div>
    </header>

    <section class="card">
      <header class="card-head">
        <div>
          <div class="card-title">申请记录</div>
          <div class="card-hint">
            共 {{ rows.length }} 条 · 批准后当日临时额度立即写入成员额度池
          </div>
        </div>
      </header>

      <div class="table-wrap">
        <table class="table request-table">
          <thead>
            <tr>
              <th>成员</th>
              <th>额度池</th>
              <th class="num nowrap">申请额度</th>
              <th>理由</th>
              <th class="nowrap">状态</th>
              <th class="nowrap">提交时间</th>
              <th class="nowrap">处理时间</th>
              <th class="nowrap right">操作</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="item in rows" :key="item.id">
              <td class="nowrap">{{ item.username ?? item.user ?? item.userKey ?? '—' }}</td>
              <td class="nowrap">{{ item.poolLabel ?? item.pool ?? '—' }}</td>
              <td class="num mono-sm">
                {{ typeof item.amount === 'number' ? item.amount.toLocaleString() : '—' }}
              </td>
              <td class="reason" :title="item.reason">{{ item.reason || '—' }}</td>
              <td>
                <span class="badge" :class="statusTone(item.status)">{{
                  statusLabel(item.status)
                }}</span>
              </td>
              <td class="mono-sm nowrap">{{ item.createdAt ? bjClock(item.createdAt) : '—' }}</td>
              <td class="mono-sm nowrap">{{ item.handledAt ? bjClock(item.handledAt) : '—' }}</td>
              <td>
                <div v-if="item.status === 'pending'" class="row-actions">
                  <button
                    class="btn btn-sm"
                    type="button"
                    :disabled="approving === item.id"
                    @click="openApprove(item)"
                  >
                    批准
                  </button>
                  <button class="btn btn-danger btn-sm" type="button" @click="reject(item)">
                    驳回
                  </button>
                </div>
                <span v-else class="request-note" :title="item.adminNote">
                  {{ item.adminNote || '—' }}
                </span>
              </td>
            </tr>
            <tr v-if="query.isPending.value">
              <td colspan="8" class="table-empty">正在加载申请…</td>
            </tr>
            <tr v-else-if="rows.length === 0">
              <td colspan="8" class="table-empty">
                没有{{ statusLabel(status || 'pending') }}的申请。切换上方筛选可查看其他状态的记录。
              </td>
            </tr>
          </tbody>
        </table>
      </div>

      <p v-if="feedback" class="notice feedback" :class="feedbackClass">{{ feedback }}</p>
    </section>

    <AppDialog :open="!!approveTarget" title="批准加量申请" width="480px" @close="closeApprove">
      <div v-if="approveTarget" class="approve-form">
        <dl class="kv approve-kv">
          <dt>成员</dt>
          <dd>
            {{ approveTarget.username ?? approveTarget.user ?? approveTarget.userKey ?? '—' }}
          </dd>
          <dt>额度池</dt>
          <dd>{{ approveTarget.poolLabel ?? approveTarget.pool ?? '—' }}</dd>
          <dt>申请理由</dt>
          <dd>{{ approveTarget.reason || '—' }}</dd>
        </dl>
        <label class="field">
          <span>发放额度（Token）</span>
          <input
            v-model.number="approveAmount"
            type="number"
            class="input"
            min="0"
            step="1000"
            placeholder="留空则使用申请额度"
          />
          <small class="hint">留空时按申请的 {{ approveTarget.amount ?? 0 }} 发放。</small>
        </label>
      </div>
      <template #footer>
        <span class="grow" />
        <button class="btn" type="button" @click="closeApprove">取消</button>
        <button class="btn btn-primary" type="button" :disabled="!!approving" @click="approve">
          {{ approving ? '批准中…' : '确认批准' }}
        </button>
      </template>
    </AppDialog>
  </div>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue'
import { useQuery, useQueryClient } from '@tanstack/vue-query'

import { getQuotaRequests, grantQuotaRequest, handleQuotaRequest } from '@/api/endpoints'
import { ApiError } from '@/api/client'
import type { QuotaRequestItem } from '@/api/types'
import { bjClock } from '@/utils/time'
import AppDialog from '@/components/ui/AppDialog.vue'

const queryClient = useQueryClient()
const status = ref<'pending' | 'handled' | 'rejected' | ''>('pending')
const approveTarget = ref<QuotaRequestItem | null>(null)
const approveAmount = ref<number | ''>('')
const approving = ref<number | string | null>(null)
const feedback = ref('')
const feedbackTone = ref<'ok' | 'warn' | 'bad'>('ok')

const STATUS_OPTIONS: { value: 'pending' | 'handled' | 'rejected' | ''; label: string }[] = [
  { value: 'pending', label: '待处理' },
  { value: 'handled', label: '已处理' },
  { value: 'rejected', label: '已驳回' },
  { value: '', label: '全部' },
]

const feedbackClass = computed(() =>
  feedbackTone.value === 'bad'
    ? 'notice-bad'
    : feedbackTone.value === 'warn'
      ? 'notice-warn'
      : 'notice-accent',
)

function openApprove(item: QuotaRequestItem): void {
  approveTarget.value = item
  approveAmount.value = ''
}

function closeApprove(): void {
  if (approving.value) return
  approveTarget.value = null
  approveAmount.value = ''
}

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
async function approve(): Promise<void> {
  const item = approveTarget.value
  if (!item || approving.value) return
  approving.value = item.id
  feedback.value = ''
  try {
    await grantQuotaRequest({
      id: item.id,
      pool: item.pool,
      amount: Number(approveAmount.value) || item.amount || undefined,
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
      approving.value = null
      return
    }
  } finally {
    approving.value = null
  }
  approveTarget.value = null
  approveAmount.value = ''
  await reload()
}

async function reject(item: QuotaRequestItem): Promise<void> {
  const note = window.prompt('驳回理由（可选）', '本周额度已用完')
  try {
    await handleQuotaRequest({ id: item.id, status: 'rejected', note: note ?? '' })
    await reload()
  } catch (err) {
    feedback.value = (err as Error).message || '操作失败'
    feedbackTone.value = 'bad'
  }
}

async function reload(): Promise<void> {
  await queryClient.invalidateQueries({ queryKey: ['quota-requests'] })
}
</script>

<style scoped>
.request-table {
  min-width: 920px;
  table-layout: fixed;
}

.request-table th:nth-child(1),
.request-table th:nth-child(2) {
  width: 112px;
}

.request-table th:nth-child(3) {
  width: 92px;
}

.request-table th:nth-child(4) {
  width: 180px;
}

.request-table th:nth-child(5) {
  width: 96px;
}

.request-table th:nth-child(6),
.request-table th:nth-child(7) {
  width: 112px;
}

.request-table th:nth-child(8) {
  width: 116px;
}

.reason {
  max-width: 180px;
  overflow: hidden;
  color: var(--dim);
  text-overflow: ellipsis;
  white-space: nowrap;
}

.request-note {
  display: block;
  overflow: hidden;
  max-width: 140px;
  color: var(--dim2);
  font-size: 12px;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.row-actions {
  display: flex;
  justify-content: flex-end;
  gap: 6px;
}

.feedback {
  margin-top: 12px;
}

.approve-form {
  display: flex;
  flex-direction: column;
  gap: 14px;
}

.approve-kv {
  display: grid;
  grid-template-columns: 72px minmax(0, 1fr);
  gap: 6px 12px;
  margin: 0;
  font-size: 12.5px;
}

.approve-kv dt {
  color: var(--dim2);
}

.approve-kv dd {
  margin: 0;
  overflow-wrap: anywhere;
}
</style>
