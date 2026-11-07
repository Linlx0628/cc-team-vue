<script setup lang="ts">
import {
  BarController,
  BarElement,
  CategoryScale,
  Chart,
  Filler,
  Legend,
  LineController,
  LineElement,
  LinearScale,
  PointElement,
  Tooltip,
} from 'chart.js'
import type { ChartData, ChartOptions, ChartType } from 'chart.js'
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'

Chart.register(
  BarController,
  BarElement,
  LineController,
  LineElement,
  PointElement,
  CategoryScale,
  LinearScale,
  Tooltip,
  Legend,
  Filler,
)

Chart.defaults.color = '#686863'
Chart.defaults.font.size = 11
Chart.defaults.font.family = getComputedStyle(document.body).fontFamily

const props = withDefaults(
  defineProps<{
    type: ChartType
    data: ChartData
    options?: Record<string, unknown>
    ariaLabel?: string
    height?: string
  }>(),
  { options: () => ({}), ariaLabel: '图表', height: '' },
)

const boxStyle = computed(() =>
  props.height.endsWith('px') ? { height: props.height } : undefined,
)
const boxClass = computed(() => (props.height.endsWith('px') ? '' : props.height))

const box = ref<HTMLDivElement | null>(null)
const canvas = ref<HTMLCanvasElement | null>(null)
let chart: Chart | null = null
let observer: ResizeObserver | null = null
let frame = 0
let lastWidth = 0
let dirty = false

function baseOptions(): ChartOptions {
  return {
    responsive: true,
    maintainAspectRatio: false,
    animation: false,
    interaction: { mode: 'index', intersect: false },
    plugins: { legend: { display: false } },
  } as ChartOptions
}

function render(): void {
  const element = canvas.value
  const container = box.value
  if (!element || !container) return
  if (container.clientWidth === 0) {
    // 面板隐藏时宽度为 0：标记 dirty，等回切可见再重建（与旧版 chartsDirty 行为一致）。
    dirty = true
    return
  }
  chart?.destroy()
  chart = new Chart(element, {
    type: props.type,
    data: props.data,
    options: { ...baseOptions(), ...(props.options as ChartOptions) },
  })
  lastWidth = container.clientWidth
  dirty = false
}

function scheduleResize(): void {
  if (frame) return
  frame = requestAnimationFrame(() => {
    frame = 0
    const container = box.value
    if (!container) return
    if (container.clientWidth === 0) {
      dirty = true
      return
    }
    if (!chart || dirty) {
      render()
      return
    }
    if (container.clientWidth !== lastWidth) {
      lastWidth = container.clientWidth
      chart.resize()
    }
  })
}

onMounted(() => {
  render()
  if (box.value && typeof ResizeObserver !== 'undefined') {
    observer = new ResizeObserver(() => scheduleResize())
    observer.observe(box.value)
  }
})

watch(
  () => props.data,
  () => render(),
)

watch(
  () => props.options,
  () => render(),
)

onBeforeUnmount(() => {
  if (frame) cancelAnimationFrame(frame)
  observer?.disconnect()
  observer = null
  chart?.destroy()
  chart = null
})

function resize(): void {
  scheduleResize()
}

defineExpose({ resize, render })
</script>

<template>
  <div
    ref="box"
    class="chart-box"
    :class="boxClass"
    :style="boxStyle"
    role="img"
    :aria-label="ariaLabel"
  >
    <canvas ref="canvas" />
  </div>
</template>
