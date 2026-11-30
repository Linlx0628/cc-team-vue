<template>
  <section class="section">
    <article class="card">
      <header class="card-head">
        <div>
          <h2 class="card-title">评审记录</h2>
          <p class="card-hint">评审由管理员配置的仓库自动触发，也可在管理后台手动发起</p>
        </div>
        <span v-if="data?.pending" class="badge badge-warn">待处理 {{ data.pending }}</span>
      </header>

      <p v-if="data?.emailGate" class="notice notice-accent">
        需要先在「通知」页填写邮箱后才能接收代码评审通知。
        <RouterLink class="link" to="/my-usage/notify">去填写 →</RouterLink>
      </p>
      <p v-if="query.isError.value" class="notice notice-bad">
        {{ (query.error.value as Error)?.message }}
      </p>

      <div class="table-wrap table-scroll">
        <table class="table">
          <thead>
            <tr>
              <th>时间</th>
              <th>仓库</th>
              <th>分支</th>
              <th>状态</th>
              <th class="num">意见</th>
              <th>已解决</th>
              <th>操作</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="run in runs" :key="run.id">
              <td class="mono">{{ fmtStamp(run.createdAt) }}</td>
              <td>{{ run.repoName ?? run.repo ?? '—' }}</td>
              <td class="mono">{{ run.branch ?? '—' }}</td>
              <td>
                <span class="badge" :class="`badge-${statusTone(run.status)}`">{{
                  run.statusLabel ?? run.status
                }}</span>
              </td>
              <td class="num">{{ run.commentsCount ?? run.comments ?? 0 }}</td>
              <td>
                <span class="badge" :class="run.resolved ? 'badge-ok' : 'badge-plain'">{{
                  run.resolved ? '已解决' : '未解决'
                }}</span>
              </td>
              <td>
                <div class="row-actions">
                  <button class="btn btn-ghost btn-xs" @click="openRun(run)">查看意见</button>
                  <button
                    class="btn btn-ghost btn-xs"
                    :disabled="resolvingRun"
                    @click="toggleRunResolved(run)"
                  >
                    {{ run.resolved ? '撤销已解决' : '标记已解决' }}
                  </button>
                </div>
              </td>
            </tr>
            <tr v-if="runs.length === 0">
              <td colspan="7" class="table-empty">暂无评审记录</td>
            </tr>
          </tbody>
        </table>
      </div>
    </article>

    <AppDialog
      :open="dialogOpen"
      :title="currentRun ? `评审意见 · ${currentRun.repoName ?? ''}` : '评审意见'"
      width="820px"
      @close="dialogOpen = false"
    >
      <template #sub>
        <p v-if="currentRun" class="muted">
          {{ currentRun.branch ? `分支 ${currentRun.branch} · ` : ''
          }}{{ currentRun.triggerLabel ?? currentRun.trigger ?? '' }}
          <template v-if="currentRun.filesReviewed">
            · 评审 {{ currentRun.filesReviewed }} 个文件
          </template>
          <template v-if="currentRun.resolvedBy">
            · 由 {{ currentRun.resolvedBy }} 标记解决</template
          >
        </p>
      </template>
      <template #tools>
        <button
          v-if="currentRun"
          class="btn btn-sm"
          :class="currentRun.resolved ? 'btn-ghost' : 'btn-primary'"
          :disabled="resolvingRun"
          @click="toggleRunResolved(currentRun)"
        >
          {{ currentRun.resolved ? '撤销已解决' : '标记本次评审已解决' }}
        </button>
      </template>

      <p v-if="runLoading" class="muted">加载中…</p>
      <template v-else>
        <article
          v-for="(comment, index) in comments"
          :key="comment.id ?? index"
          class="review-comment"
          :class="{ dismissed: comment.dismissed }"
        >
          <div class="comment-head">
            <span class="mono">
              {{ comment.path ?? comment.file ?? '（文件未知）'
              }}<template v-if="comment.startLine"
                >:{{ comment.startLine
                }}<template v-if="comment.endLine && comment.endLine !== comment.startLine"
                  >-{{ comment.endLine }}</template
                ></template
              >
            </span>
            <span v-if="comment.dismissed" class="badge badge-plain">已标记不用处理</span>
            <span v-else class="badge badge-info">待处理</span>
          </div>
          <p class="comment-body">{{ comment.content ?? comment.message ?? '' }}</p>
          <pre v-if="comment.existingCode" class="code-snippet">{{ comment.existingCode }}</pre>
          <p v-if="comment.suggestionCode" class="muted">建议写法：</p>
          <pre v-if="comment.suggestionCode" class="code-snippet">{{ comment.suggestionCode }}</pre>
          <p v-if="comment.dismissed && comment.dismissReason" class="muted">
            不用处理理由：{{ comment.dismissReason }}
            <template v-if="comment.dismissedBy">（{{ comment.dismissedBy }}）</template>
          </p>
          <p v-if="comment.truncated" class="muted">该段代码较长，展示已截断。</p>
          <div class="comment-actions">
            <button
              v-if="!comment.dismissed"
              class="btn btn-ghost btn-xs"
              @click="openDismissDialog(comment)"
            >
              不用处理
            </button>
            <button
              v-else
              class="btn btn-ghost btn-xs"
              :disabled="busyComment"
              @click="restoreComment(comment)"
            >
              撤销不用处理
            </button>
          </div>
        </article>
        <p v-if="comments.length === 0" class="muted">该次评审没有意见。</p>
      </template>
    </AppDialog>

    <AppDialog
      :open="dismissOpen"
      title="标记为不用处理"
      width="520px"
      @close="dismissOpen = false"
    >
      <p class="muted">请填写不处理的原因（必填，≤500 字），管理员可在评审记录中看到该说明。</p>
      <label class="field">
        <span>理由（{{ dismissReason.length }} / 500）</span>
        <textarea
          v-model="dismissReason"
          class="textarea"
          rows="4"
          maxlength="500"
          placeholder="例如：该写法是项目既有风格，按团队约定无需修改。"
        />
      </label>
      <p v-if="dismissMessage" class="notice notice-bad">{{ dismissMessage }}</p>
      <template #footer>
        <button class="btn btn-ghost btn-sm" type="button" @click="dismissOpen = false">
          取消
        </button>
        <button
          class="btn btn-primary btn-sm"
          type="button"
          :disabled="!dismissReason.trim() || busyComment"
          @click="submitDismiss"
        >
          确认不用处理
        </button>
      </template>
    </AppDialog>
  </section>
</template>

<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useQuery, useQueryClient } from '@tanstack/vue-query'

import type { MyReviewComment, MyReviewRun } from '@/api/types'
import {
  dismissMyReviewComment,
  getMyReview,
  getMyReviewRun,
  markMyReviewSeen,
  resolveMyReview,
} from '@/api/endpoints'
import { fmtStamp } from '../helpers'
import AppDialog from '@/components/ui/AppDialog.vue'
import { statusTone } from '../helpers'

const queryClient = useQueryClient()
const query = useQuery({ queryKey: ['my-review'], queryFn: () => getMyReview(20) })
const data = computed(() => query.data.value)
const runs = computed<MyReviewRun[]>(() => (data.value?.runs ?? []).filter(Boolean))

const dialogOpen = ref(false)
const runLoading = ref(false)
const currentRun = ref<MyReviewRun>()
const comments = ref<MyReviewComment[]>([])
const resolvingRun = ref(false)

const dismissOpen = ref(false)
const dismissReason = ref('')
const dismissMessage = ref('')
const busyComment = ref(false)
const pendingDismiss = ref<MyReviewComment>()

/** 首次加载后把评审未读标记为已读，同时刷新侧栏角标。 */
watch(
  () => data.value?.pending,
  async (pending, previous) => {
    if (!pending || pending === previous) return
    try {
      await markMyReviewSeen()
      await queryClient.invalidateQueries({ queryKey: ['my-review-pending'] })
    } catch {
      /* 标注失败不影响浏览 */
    }
  },
)

async function refreshAll(): Promise<void> {
  await queryClient.invalidateQueries({ queryKey: ['my-review'] })
  await queryClient.invalidateQueries({ queryKey: ['my-review-pending'] })
}

async function openRun(run: MyReviewRun): Promise<void> {
  currentRun.value = run
  dialogOpen.value = true
  runLoading.value = true
  comments.value = []
  try {
    const result = await getMyReviewRun(run.id)
    const payload = result as {
      item?: Partial<MyReviewRun>
      comments?: MyReviewComment[]
    }
    if (payload.item) currentRun.value = { ...run, ...payload.item } as MyReviewRun
    comments.value = payload.comments ?? []
  } finally {
    runLoading.value = false
  }
}

async function toggleRunResolved(run: MyReviewRun): Promise<void> {
  resolvingRun.value = true
  try {
    await resolveMyReview(run.id, !run.resolved)
    if (currentRun.value?.id === run.id) {
      currentRun.value = { ...currentRun.value, resolved: !run.resolved }
    }
    await refreshAll()
  } finally {
    resolvingRun.value = false
  }
}

function openDismissDialog(comment: MyReviewComment): void {
  pendingDismiss.value = comment
  dismissReason.value = comment.dismissReason ?? ''
  dismissMessage.value = ''
  dismissOpen.value = true
}

async function submitDismiss(): Promise<void> {
  const comment = pendingDismiss.value
  if (!comment || comment.id === undefined) return
  const reason = dismissReason.value.trim()
  if (!reason) {
    dismissMessage.value = '请填写不用处理的理由'
    return
  }
  busyComment.value = true
  dismissMessage.value = ''
  try {
    await dismissMyReviewComment(comment.id, true, reason)
    comment.dismissed = true
    comment.dismissReason = reason
    dismissOpen.value = false
    dismissReason.value = ''
    await refreshAll()
  } catch (err) {
    dismissMessage.value = (err as Error).message || '操作失败，请稍后重试'
  } finally {
    busyComment.value = false
  }
}

async function restoreComment(comment: MyReviewComment): Promise<void> {
  if (comment.id === undefined) return
  busyComment.value = true
  try {
    await dismissMyReviewComment(comment.id, false)
    comment.dismissed = false
    comment.dismissReason = undefined
    await refreshAll()
  } finally {
    busyComment.value = false
  }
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
.review-comment.dismissed {
  background: var(--surface-subtle);
  opacity: 0.9;
}
.comment-head {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}
.comment-body {
  white-space: pre-wrap;
  font-size: 13px;
  margin: 0;
}
.code-snippet {
  margin: 0;
  padding: 8px 10px;
  background: var(--surface-subtle);
  border: 1px solid var(--border);
  border-radius: 6px;
  font-family: var(--font-mono);
  font-size: 12px;
  overflow: auto;
  max-height: 220px;
}
.comment-actions {
  display: flex;
  gap: 8px;
  justify-content: flex-end;
}
.row-actions {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}
.table-wrap.table-scroll {
  margin-bottom: 4px;
}
</style>
