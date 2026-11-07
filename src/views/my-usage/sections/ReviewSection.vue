<template>
  <section class="section">
    <article class="card">
      <header class="card-head">
        <div>
          <h2>我的代码评审</h2>
          <p class="muted">评审由管理员配置的仓库自动触发，也可在管理后台手动发起</p>
        </div>
        <span v-if="data?.pending" class="badge warn">待处理 {{ data.pending }}</span>
      </header>

      <p v-if="data?.emailGate" class="notice accent">
        需要先在「通知」页填写邮箱后才能接收代码评审通知。
        <RouterLink class="link" to="/my-usage/notify">去填写 →</RouterLink>
      </p>
      <p v-if="query.isError.value" class="notice bad">
        {{ (query.error.value as Error)?.message }}
      </p>

      <table class="table">
        <thead>
          <tr>
            <th>时间</th>
            <th>仓库</th>
            <th>分支</th>
            <th>状态</th>
            <th>意见</th>
            <th>耗时</th>
            <th>操作</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="run in runs" :key="run.id">
            <td class="mono">{{ run.createdAt ? bjClock(run.createdAt) : '—' }}</td>
            <td>{{ run.repoName ?? run.repo ?? '—' }}</td>
            <td class="mono">{{ run.branch ?? '—' }}</td>
            <td>
              <span class="badge" :class="statusTone(run.status)">{{
                run.statusLabel ?? run.status
              }}</span>
            </td>
            <td>{{ run.commentsCount ?? run.comments ?? 0 }}</td>
            <td>{{ run.elapsedMs ? fmtDuration(run.elapsedMs) : '—' }}</td>
            <td><button class="btn ghost xs" @click="openRun(run)">查看意见</button></td>
          </tr>
          <tr v-if="runs.length === 0">
            <td colspan="7" class="muted">暂无评审记录</td>
          </tr>
        </tbody>
      </table>
    </article>

    <AppDialog :open="dialogOpen" title="评审意见" width="760px" @close="dialogOpen = false">
      <p v-if="runLoading" class="muted">加载中…</p>
      <template v-else>
        <p v-for="(comment, index) in comments" :key="index" class="review-comment">
          <span class="mono"
            >{{ comment.path ?? comment.file ?? ''
            }}{{ comment.line ? `:${comment.line}` : '' }}</span
          >
          <span class="badge" :class="comment.severity === 'error' ? 'bad' : 'plain'">{{
            comment.severity ?? '建议'
          }}</span>
          <span class="comment-body">{{ comment.body ?? comment.message ?? '' }}</span>
          <span class="comment-actions">
            <button class="btn ghost xs" @click="resolveComment(comment, true)">已解决</button>
            <button class="btn ghost xs" @click="resolveComment(comment, false)">忽略</button>
          </span>
        </p>
        <p v-if="comments.length === 0" class="muted">该次评审没有意见。</p>
      </template>
    </AppDialog>
  </section>
</template>

<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { useQuery, useQueryClient } from '@tanstack/vue-query'

import type { CodeReviewReport, MyReviewRun } from '@/api/types'
import {
  dismissMyReviewComment,
  getMyReview,
  getMyReviewRun,
  markMyReviewSeen,
  resolveMyReviewComment,
} from '@/api/endpoints'
import { fmtDuration } from '@/utils/format'
import { bjClock } from '@/utils/time'
import AppDialog from '@/components/ui/AppDialog.vue'
import { statusTone } from '../helpers'

const queryClient = useQueryClient()
const query = useQuery({ queryKey: ['my-review'], queryFn: () => getMyReview(20) })
const data = computed(() => query.data.value)
const runs = computed<MyReviewRun[]>(() => (data.value?.runs ?? []).filter(Boolean))

const dialogOpen = ref(false)
const runLoading = ref(false)
const comments = ref<CodeReviewReport['comments']>([])

onMounted(async () => {
  try {
    await markMyReviewSeen()
    await queryClient.invalidateQueries({ queryKey: ['my-review'] })
  } catch {
    /* 不影响主流程 */
  }
})

async function openRun(run: MyReviewRun): Promise<void> {
  dialogOpen.value = true
  runLoading.value = true
  comments.value = []
  try {
    const result = await getMyReviewRun(run.id)
    const payload = result as { comments?: CodeReviewReport['comments'] } | undefined
    comments.value = payload?.comments ?? []
  } finally {
    runLoading.value = false
  }
}

async function resolveComment(
  comment: CodeReviewReport['comments'][number],
  resolved: boolean,
): Promise<void> {
  const id = (comment as { id?: number | string }).id
  if (id === undefined) return
  if (resolved) await resolveMyReviewComment(id, true)
  else await dismissMyReviewComment(id, true, '成员忽略')
  await queryClient.invalidateQueries({ queryKey: ['my-review'] })
}
</script>

<style scoped>
.review-comment {
  border: 1px solid var(--border);
  border-radius: 8px;
  padding: 10px 12px;
  margin: 0 0 10px;
  display: flex;
  flex-direction: column;
  gap: 6px;
}
.comment-body {
  white-space: pre-wrap;
  font-size: 13px;
}
.comment-actions {
  display: flex;
  gap: 8px;
  justify-content: flex-end;
}
</style>
