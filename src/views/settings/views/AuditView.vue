<template>
  <section class="card">
    <header class="card-head">
      <div>
        <p class="eyebrow">Audit Log</p>
        <h2>操作日志</h2>
        <p class="muted">管理员敏感操作审计，最多保留 3000 条。</p>
      </div>
      <div class="toolbar">
        <input v-model="actor" class="input sm" placeholder="操作人" />
        <select v-model="category" class="select sm">
          <option value="">全部分类</option>
          <option value="auth">登录</option>
          <option value="admin">管理</option>
          <option value="system">系统</option>
          <option value="checkin">签到</option>
          <option value="request">请求</option>
        </select>
        <button class="btn ghost sm" @click="reload">查询</button>
      </div>
    </header>

    <table class="table">
      <thead>
        <tr>
          <th>时间</th>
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
          <td>{{ row.time ? bjClock(row.time) : '—' }}</td>
          <td>{{ row.actor ?? '—' }}</td>
          <td>
            <span class="badge plain">{{ categoryLabel(row.category) }}</span>
          </td>
          <td>{{ row.action ?? '—' }}</td>
          <td>{{ row.target ?? '—' }}</td>
          <td class="detail-cell" :title="row.detail">{{ row.detail ?? '—' }}</td>
          <td class="mono">{{ row.ip ?? '—' }}</td>
        </tr>
      </tbody>
    </table>
    <p v-if="rows.length === 0 && !query.isPending.value" class="muted">暂无日志。</p>
    <p class="muted">共 {{ total }} 条 · 当前显示最近 {{ rows.length }} 条</p>
  </section>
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
  }
  return value ? (map[value] ?? value) : '—'
}

async function reload(): Promise<void> {
  await query.refetch()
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
.detail-cell {
  max-width: 320px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.mono {
  font-family: var(--font-mono);
  font-size: 12px;
}
</style>
