<script setup lang="ts">
import { computed, ref } from 'vue'
import {
  getSmartRouting,
  saveSmartRouting,
  type RouteSignal,
  type SmartRoutingSettings,
} from '@/api/endpoints'
import { useUiStore } from '@/stores/ui'

const ui = useUiStore()
const loading = ref(true)
const saving = ref(false)
const config = ref<SmartRoutingSettings>({
  mode: 'observe',
  windowSeconds: 30,
  weightLatency: 1,
  weightErrors: 300,
})
const signals = ref<RouteSignal[]>([])
const updatedAt = ref(0)
const error = ref('')

const ranked = computed(() =>
  [...signals.value].filter((s) => s.score > 0).sort((a, b) => a.score - b.score),
)

const MODE_DESC: Record<string, string> = {
  off: '关闭：完全按方案组静态顺序转发。',
  observe: '观察：只计算并展示评分，不改变路由顺序（推荐先观察几天）。',
  active: '启用：按评分（延迟 + 错误惩罚）重排方案组内候选，每组第一个优先。',
}

async function load() {
  loading.value = true
  error.value = ''
  try {
    const data = await getSmartRouting()
    config.value = data.config
    signals.value = data.signals ?? []
    updatedAt.value = data.updatedAt ?? 0
  } catch (e) {
    error.value = e instanceof Error ? e.message : String(e)
  } finally {
    loading.value = false
  }
}

async function save(extra?: Partial<SmartRoutingSettings>) {
  if (saving.value) return
  saving.value = true
  try {
    const payload = { ...config.value, ...extra }
    const res = await saveSmartRouting(payload)
    config.value = res.config
    ui.toast('智能路由设置已保存')
    await load()
  } catch (e) {
    ui.toast(e instanceof Error ? e.message : String(e), 'error')
  } finally {
    saving.value = false
  }
}

function fmtUpdated(ts: number) {
  return ts > 0 ? new Date(ts).toLocaleString('zh-CN', { hour12: false }) : '尚未计算'
}

load()
</script>

<template>
  <section class="card">
    <header class="card-head">
      <div>
        <div class="card-title">智能路由 v2</div>
        <div class="card-hint">
          按最近窗口的延迟与错误率给方案打分，仅影响方案组内顺序；不改协议、额度与失败切换语义。
        </div>
      </div>
      <div class="card-tools">
        <button class="btn btn-sm" type="button" :disabled="loading" @click="load">刷新</button>
      </div>
    </header>

    <div v-if="error" class="notice warn">{{ error }}</div>

    <div class="form-grid">
      <label class="field">
        <span>运行模式</span>
        <select v-model="config.mode" class="select" @change="save({ mode: config.mode })">
          <option value="off">关闭（静态顺序）</option>
          <option value="observe">观察（只评分，不切换）</option>
          <option value="active">启用（按评分重排组内候选）</option>
        </select>
      </label>
      <label class="field">
        <span>统计窗口（秒）</span>
        <input
          v-model.number="config.windowSeconds"
          class="input"
          type="number"
          min="10"
          max="3600"
        />
      </label>
      <label class="field">
        <span>延迟权重</span>
        <input
          v-model.number="config.weightLatency"
          class="input"
          type="number"
          step="0.1"
          min="0.1"
        />
        <span class="field-hint"
          >评分 = 延迟(ms) × 权重 + 错误率 × 1000 × 错误权重；分数越低越优先。</span
        >
      </label>
      <label class="field">
        <span>错误权重</span>
        <input v-model.number="config.weightErrors" class="input" type="number" step="10" min="1" />
      </label>
    </div>

    <div class="mode-desc">{{ MODE_DESC[config.mode] }}</div>

    <footer class="card-actions">
      <button class="btn btn-primary" type="button" :disabled="saving" @click="save()">
        保存设置
      </button>
      <span class="dim">最近计算：{{ fmtUpdated(updatedAt) }}</span>
    </footer>
  </section>

  <section class="card">
    <header class="card-head">
      <div>
        <div class="card-title">当前窗口评分</div>
        <div class="card-hint">分数越低越优先；没有样本的方案不参与重排（保留静态位置）。</div>
      </div>
      <span class="chip">{{ signals.length }} 个方案有样本</span>
    </header>

    <div class="table-wrap">
      <table class="table">
        <colgroup>
          <col />
          <col style="width: 84px" />
          <col style="width: 84px" />
          <col style="width: 96px" />
          <col style="width: 110px" />
          <col style="width: 90px" />
        </colgroup>
        <thead>
          <tr>
            <th>方案后缀</th>
            <th>成功</th>
            <th>失败</th>
            <th>错误率</th>
            <th>平均延迟</th>
            <th>评分</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="row in ranked" :key="row.suffix">
            <td class="mono">{{ row.suffix }}</td>
            <td>{{ row.success }}</td>
            <td>{{ row.failure }}</td>
            <td>{{ (row.errorRate * 100).toFixed(1) }}%</td>
            <td>{{ row.latencyMs.toFixed(0) }} ms</td>
            <td>
              <strong>{{ row.score.toFixed(1) }}</strong>
            </td>
          </tr>
          <tr v-if="signals.length === 0">
            <td colspan="6" class="table-empty">
              当前窗口没有上游调用样本。观察模式需要先有真实流量才会出分。
            </td>
          </tr>
        </tbody>
      </table>
    </div>

    <div class="notice info">
      建议先以「观察」模式运行 1–3
      天，确认评分与直觉一致后再切「启用」。启用后仍保留失败切换与熔断；各方案组只在组内重排，不跨组跳转。
    </div>
  </section>
</template>

<style scoped>
.form-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 14px;
}
.mode-desc {
  margin-top: 12px;
  color: var(--ink-2);
  font-size: 12.5px;
  background: var(--surface-2);
  border-radius: 8px;
  padding: 10px 12px;
}
.card-actions {
  display: flex;
  align-items: center;
  gap: 14px;
  margin-top: 16px;
}
.table-wrap {
  overflow-x: auto;
}
.mono {
  font-family: var(--mono);
  font-size: 12px;
}
.notice {
  margin-top: 12px;
}
</style>
