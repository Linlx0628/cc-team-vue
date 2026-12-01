<template>
  <div class="page">
    <header class="page-head">
      <div>
        <h1>操作日志</h1>
        <p class="page-sub">
          管理员敏感操作审计，最多保留 3000 条；默认按时间倒序显示最近 200 条。
        </p>
      </div>
      <div class="card-tools">
        <button class="btn btn-sm" type="button" :disabled="query.isFetching.value" @click="reload">
          {{ query.isFetching.value ? '刷新中…' : '刷新' }}
        </button>
      </div>
    </header>

    <section class="card">
      <header class="card-head">
        <div>
          <div class="card-title">审计记录</div>
          <div class="card-hint">共 {{ total }} 条 · 当前显示 {{ rows.length }} 条</div>
        </div>
        <div class="card-tools">
          <input
            v-model="actor"
            class="input audit-actor"
            placeholder="按操作人筛选"
            aria-label="操作人"
            @keyup.enter="reload"
          />
          <select v-model="category" class="select audit-category" aria-label="分类">
            <option value="">全部分类</option>
            <option value="auth">登录</option>
            <option value="admin">管理</option>
            <option value="system">系统</option>
            <option value="checkin">签到</option>
            <option value="request">请求</option>
          </select>
          <button class="btn btn-sm" type="button" @click="reload">查询</button>
        </div>
      </header>

      <p v-if="query.isError.value" class="notice notice-bad audit-msg">
        日志加载失败：{{
          query.error.value instanceof Error ? query.error.value.message : '请稍后重试'
        }}
      </p>

      <div class="table-wrap audit-table">
        <table class="table">
          <thead>
            <tr>
              <th class="nowrap">时间</th>
              <th>操作人</th>
              <th>分类</th>
              <th>动作</th>
              <th>对象</th>
              <th>详情</th>
              <th>IP</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="row in rows" :key="row.id">
              <td class="mono-sm nowrap">{{ row.time ? bjClock(row.time) : '—' }}</td>
              <td>{{ row.actor ?? '—' }}</td>
              <td>
                <span class="badge badge-plain">{{ categoryLabel(row.category) }}</span>
              </td>
              <td>
                <span class="audit-action" :title="row.action ?? ''">
                  {{ actionLabel(row.action) }}
                </span>
              </td>
              <td class="audit-target">{{ row.target ?? '—' }}</td>
              <td class="audit-detail" :title="row.detail">{{ row.detail ?? '—' }}</td>
              <td class="mono-sm nowrap">{{ row.ip ?? '—' }}</td>
            </tr>
            <tr v-if="query.isPending.value">
              <td colspan="7" class="table-empty">正在加载审计记录…</td>
            </tr>
            <tr v-else-if="rows.length === 0">
              <td colspan="7" class="table-empty">
                没有匹配的审计记录。可清空筛选条件后点击「查询」查看全部记录。
              </td>
            </tr>
          </tbody>
        </table>
      </div>
    </section>
  </div>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue'
import { useQuery } from '@tanstack/vue-query'

import { getAuditLog } from '@/api/endpoints'
import { bjClock } from '@/utils/time'

const actor = ref('')
const category = ref('')

const query = useQuery({
  queryKey: ['audit-log', actor, category],
  queryFn: () =>
    getAuditLog({
      limit: 200,
      actor: actor.value || undefined,
      category: category.value || undefined,
    }),
})
const rows = computed(() => query.data.value?.rows ?? [])
const total = computed(() => query.data.value?.total ?? rows.value.length)

function categoryLabel(value?: string): string {
  const map: Record<string, string> = {
    auth: '登录',
    admin: '管理',
    system: '系统',
    checkin: '签到',
    request: '请求',
    member: '成员',
    review: '代码评审',
    billing: '计费',
    data: '数据',
    proxy: '代理',
    ratelimit: '限流',
  }
  return value ? (map[value] ?? value) : '—'
}
const ACTION_LABELS: Record<string, string> = {
  'auth.login': '管理员登录',
  'auth.logout': '退出登录',
  'admin.login': '管理员登录',
  'notification.create': '新建通知',
  'notification.update': '编辑通知',
  'notification.publish': '发布通知',
  'notification.unpublish': '下架通知',
  'notification.delete': '删除通知',
  'profile.save': '保存方案',
  'profile.test': '测试连通性',
  'profile.export': '导出方案',
  'profile.import': '导入方案',
  'profile.clone': '克隆方案',
  'profile.delete': '删除方案',
  'plan-export.create': '导出方案',
  'code-review.settings.save': '保存评审设置',
  'member.checkin': '成员签到',
  'rate-limit.override': '设置限额到期',
  'rate-limit.clear': '清理限额',
  'ratelimit.override': '设置限额到期',
  'ratelimit.clear': '清理限额',
  'data.import': '导入数据',
  'data.export': '导出数据',
  'data.clear': '清空数据',
  'upstreamQuota.save': '保存上游额度配置',
  'upstreamQuota.refresh': '刷新上游额度',
  'upstreamQuota.probe': '探测上游额度',
}

function actionLabel(value?: string | null): string {
  if (!value) return '—'
  if (ACTION_LABELS[value]) return ACTION_LABELS[value]
  if (value.startsWith('code-review.repo.')) return '评审仓库操作'
  if (value.startsWith('code-review.run')) return '代码评审运行'
  if (value.startsWith('quota.')) return '额度操作'
  if (value.startsWith('point')) return '点数操作'
  return value
}

async function reload(): Promise<void> {
  await query.refetch()
}
</script>

<style scoped>
.audit-actor {
  width: 180px;
}

.audit-category {
  width: 132px;
}

.audit-msg {
  margin-bottom: 12px;
}

.audit-table {
  max-width: 100%;
}

.audit-target {
  max-width: 220px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.audit-action {
  font-weight: 550;
}

.audit-detail {
  max-width: 340px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  color: var(--dim);
}

@media (width < 1024px) {
  .audit-actor,
  .audit-category {
    width: 100%;
  }
}
</style>
