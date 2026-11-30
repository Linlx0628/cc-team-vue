<template>
  <div class="page">
    <header class="page-head">
      <div>
        <h1>上游额度</h1>
        <p class="page-sub">
          定时巡检上游平台与中转站的余额 / 套餐窗口，低于阈值时通过通知渠道告警。
        </p>
      </div>
      <div class="card-tools">
        <span class="badge" :class="form.enabled ? 'badge-ok' : 'badge-plain'">
          {{ form.enabled ? `巡检中 · ${enabledCount} 个平台` : '巡检已关闭' }}
        </span>
        <button class="btn btn-sm" type="button" :disabled="refreshing" @click="refresh">
          {{ refreshing ? '刷新中…' : '立即刷新' }}
        </button>
      </div>
    </header>

    <section v-if="configQuery.isPending.value" class="card">
      <div class="uq-skeleton uq-skeleton-sm" />
      <div class="uq-skeleton uq-skeleton-md" />
      <div class="uq-skeleton uq-skeleton-lg" />
    </section>

    <section v-else-if="configQuery.isError.value" class="card">
      <p class="notice notice-bad">配置加载失败：{{ errorText(configQuery.error.value) }}</p>
      <div class="form-actions">
        <button class="btn btn-sm" type="button" @click="configQuery.refetch()">重试</button>
      </div>
    </section>

    <template v-else>
      <section class="card">
        <header class="card-head">
          <div>
            <div class="card-title">巡检与告警</div>
            <div class="card-hint">
              影响巡检频率、快照缓存与告警阈值；0 值有各自的含义，见字段说明。
            </div>
          </div>
        </header>

        <div class="form-grid two">
          <label class="field">
            <span>自动刷新间隔（分钟）</span>
            <input
              v-model.number="form.autoRefreshMinutes"
              type="number"
              class="input"
              min="0"
              max="1440"
            />
            <small class="uq-help">默认 5；0 表示不自动刷新。</small>
          </label>
          <label class="field">
            <span>快照缓存（秒）</span>
            <input v-model.number="form.cacheSeconds" type="number" class="input" min="0" />
            <small class="uq-help">默认 60；0 表示每次请求都重新查询。</small>
          </label>
          <label class="field">
            <span>单次查询超时（毫秒）</span>
            <input v-model.number="form.timeoutMs" type="number" class="input" min="1000" />
            <small class="uq-help">默认 10000。</small>
          </label>
          <label class="field">
            <span>告警阈值（%）</span>
            <input
              v-model.number="form.alertPercent"
              type="number"
              class="input"
              min="0"
              max="100"
            />
            <small class="uq-help">用量达到该比例即告警；0 表示使用默认 20%。</small>
          </label>
          <label class="check uq-toggle">
            <input v-model="form.enabled" type="checkbox" />
            启用上游额度巡检
          </label>
        </div>
      </section>

      <section class="card">
        <header class="card-head">
          <div>
            <div class="card-title">站点</div>
            <div class="card-hint">
              Sub2API / NewAPI 中转站，每个站点一个配置面板（面板里按 kind=site 单独分区）。
            </div>
          </div>
          <div class="card-tools">
            <span class="badge badge-plain">{{ sites.length }} 个站点</span>
            <button class="btn btn-ghost btn-sm" type="button" @click="addSite('sub2api')">
              添加 Sub2API
            </button>
            <button class="btn btn-ghost btn-sm" type="button" @click="addSite('newapi')">
              添加 NewAPI
            </button>
          </div>
        </header>

        <div v-if="!sites.length" class="empty">
          <div class="empty-title">还没有站点</div>
          <p>站点型平台（Sub2API / NewAPI）只有在添加站点后才会出现在面板里。</p>
        </div>

        <div v-else class="uq-grid">
          <article v-for="(site, index) in sites" :key="index" class="uq-panel uq-site">
            <header class="uq-panel-head">
              <span class="dot" :class="liveForSite(site)?.led ?? 'plain'" />
              <div class="uq-panel-id">
                <div class="uq-panel-title">
                  {{ site.label || site.key || '未命名站点' }}
                  <span class="badge badge-info">{{
                    site.type === 'newapi' ? 'NewAPI' : 'Sub2API'
                  }}</span>
                </div>
                <div class="uq-panel-sub mono">{{ site.key || '未设置 key' }}</div>
              </div>
              <label class="check">
                <input v-model="site.enabled" type="checkbox" />
                启用
              </label>
              <button
                class="btn btn-danger btn-sm"
                type="button"
                :title="`删除站点 ${site.key}`"
                @click="removeSite(index)"
              >
                删除
              </button>
            </header>

            <div class="form-grid two uq-fields">
              <label class="field">
                <span>标识 key</span>
                <input
                  v-model="site.key"
                  class="input input-sm mono"
                  placeholder="唯一标识"
                  aria-label="站点标识"
                />
              </label>
              <label class="field">
                <span>类型</span>
                <select v-model="site.type" class="select select-sm">
                  <option value="sub2api">Sub2API</option>
                  <option value="newapi">NewAPI</option>
                </select>
              </label>
              <label class="field">
                <span>显示名</span>
                <input v-model="site.label" class="input input-sm" placeholder="留空则用 key" />
              </label>
              <label class="field">
                <span>Key 来源</span>
                <select v-model="site.keySource" class="select select-sm">
                  <option v-for="item in KEY_SOURCES" :key="item.value" :value="item.value">
                    {{ item.label }}
                  </option>
                </select>
              </label>
              <label v-if="site.keySource === 'inline'" class="field">
                <span>站点令牌</span>
                <input
                  v-model="site.apiKey"
                  class="input input-sm mono"
                  placeholder="sk-...（留空=未配置）"
                />
              </label>
              <label v-else-if="site.keySource === 'profile'" class="field">
                <span>方案后缀</span>
                <input
                  v-model="site.profileSuffix"
                  class="input input-sm mono"
                  placeholder="方案名"
                />
              </label>
              <label v-else-if="site.keySource === 'member'" class="field">
                <span>成员 Key</span>
                <input
                  v-model="site.memberKey"
                  class="input input-sm mono"
                  placeholder="成员 Key"
                />
              </label>
              <label class="field uq-wide">
                <span>接入点覆盖（baseUrl）</span>
                <input
                  v-model="site.baseUrl"
                  class="input input-sm mono"
                  placeholder="https://your-site.example.com"
                />
                <small class="uq-help">
                  NewAPI 站点必须填站点地址；Sub2API 留空时使用所选方案的接入点。
                </small>
              </label>
            </div>

            <details class="uq-more">
              <summary>附加变量（extra）</summary>
              <p class="uq-help">
                NewAPI 常用 <code>userId</code>（数字用户
                ID）、<code>quotaPerUnit</code>（额度单位换算）。
              </p>
              <div v-for="(row, rowIndex) in site.extra" :key="rowIndex" class="uq-extra-row">
                <input v-model="row.k" class="input input-sm mono" placeholder="键" />
                <input v-model="row.v" class="input input-sm mono" placeholder="值" />
                <button
                  class="btn btn-ghost btn-sm"
                  type="button"
                  title="删除该变量"
                  @click="site.extra.splice(rowIndex, 1)"
                >
                  ✕
                </button>
              </div>
              <button
                class="btn btn-ghost btn-sm"
                type="button"
                @click="site.extra.push({ k: '', v: '' })"
              >
                添加变量
              </button>
            </details>

            <div v-if="liveForSite(site)" class="uq-live">
              <span class="dot" :class="liveForSite(site)!.led" />
              <span class="uq-live-text">{{ liveForSite(site)!.text }}</span>
              <span v-if="liveForSite(site)!.detail" class="uq-live-detail">
                {{ liveForSite(site)!.detail }}
              </span>
              <span
                v-if="liveForSite(site)!.error"
                class="uq-live-error"
                :title="liveForSite(site)!.error"
              >
                {{ liveForSite(site)!.error }}
              </span>
            </div>
          </article>
        </div>
      </section>

      <section class="card">
        <header class="card-head">
          <div>
            <div class="card-title">平台</div>
            <div class="card-hint">
              内置 {{ catalog.length }} 个平台目录；已启用 {{ enabledCount }} 个。凭据按 Key
              来源解析。
            </div>
          </div>
          <div class="card-tools">
            <span class="badge badge-plain">{{ providers.length }} 个平台</span>
          </div>
        </header>

        <div v-if="!hasCatalog" class="empty">
          <div class="empty-title">平台目录为空</div>
          <p>后端未下发 catalog。保存后重新打开本页可刷新目录。</p>
        </div>

        <div v-else class="uq-grid uq-grid-platforms">
          <article
            v-for="provider in providers"
            :key="provider.id"
            class="uq-panel uq-platform"
            :class="{ 'is-off': !provider.enabled && !provider.manualOnly }"
          >
            <header class="uq-panel-head">
              <span class="dot" :class="liveForProvider(provider)?.led ?? 'plain'" />
              <div class="uq-panel-id">
                <div class="uq-panel-title">{{ provider.display }}</div>
                <div class="uq-panel-sub mono">{{ provider.id }}</div>
              </div>
              <label v-if="!provider.manualOnly" class="check">
                <input v-model="provider.enabled" type="checkbox" />
                启用
              </label>
              <span v-else class="badge badge-plain">仅控制台</span>
            </header>

            <div
              v-if="
                provider.bucket || provider.experimental || provider.siteType || provider.manualOnly
              "
              class="uq-tags"
            >
              <span v-if="provider.bucket === 'plan'" class="badge badge-info">套餐窗口</span>
              <span v-else-if="provider.bucket === 'balance'" class="badge badge-info">余额</span>
              <span v-if="provider.experimental" class="badge badge-plain">实验性</span>
              <span v-if="provider.siteType" class="badge badge-info">站点型</span>
              <span v-if="provider.manualOnly" class="badge badge-plain">无 API</span>
            </div>

            <p v-if="provider.note" class="uq-note">{{ provider.note }}</p>

            <div v-if="provider.siteType" class="notice notice-accent uq-mini">
              <span>站点型平台：额度按站点查询。</span>
              <button
                class="btn btn-ghost btn-sm"
                type="button"
                @click="addSite(provider.siteType)"
              >
                添加站点
              </button>
            </div>

            <template v-else-if="provider.manualOnly">
              <div class="uq-row">
                <button
                  class="btn btn-sm"
                  type="button"
                  :disabled="Boolean(consolePending[provider.id])"
                  @click="beginConsoleLogin(provider)"
                >
                  {{
                    consolePending[provider.id]
                      ? '等待控制台授权…'
                      : consoleTokenConfigured(provider)
                        ? '重新获取令牌'
                        : '一键获取令牌'
                  }}
                </button>
                <button
                  v-if="consoleTokenConfigured(provider)"
                  class="btn btn-sm btn-ghost"
                  type="button"
                  :disabled="Boolean(consolePending[provider.id])"
                  @click="clearToken(provider)"
                >
                  清除令牌
                </button>
                <span v-if="consoleHint[provider.id]" class="small muted">{{
                  consoleHint[provider.id]
                }}</span>
                <a
                  v-if="provider.consoleUrl"
                  class="uq-link"
                  :href="provider.consoleUrl"
                  target="_blank"
                  rel="noreferrer"
                >
                  打开控制台 ↗
                </a>
              </div>
            </template>

            <template v-else-if="provider.credential === 'accessKey'">
              <div class="uq-row">
                <input
                  :value="extraValue(provider, 'accessKeyId')"
                  class="input input-sm mono uq-cred"
                  placeholder="AccessKey ID（可选）"
                  @input="
                    setExtraValue(
                      provider,
                      'accessKeyId',
                      ($event.target as HTMLInputElement).value,
                    )
                  "
                />
                <input
                  :value="extraValue(provider, 'accessKeySecret')"
                  type="password"
                  class="input input-sm mono uq-cred"
                  placeholder="AccessKey Secret（可选）"
                  @input="
                    setExtraValue(
                      provider,
                      'accessKeySecret',
                      ($event.target as HTMLInputElement).value,
                    )
                  "
                />
              </div>
              <div class="uq-row">
                <button
                  class="btn btn-sm"
                  type="button"
                  :disabled="Boolean(consolePending[provider.id])"
                  @click="beginConsoleLogin(provider)"
                >
                  {{
                    consolePending[provider.id]
                      ? '等待控制台授权…'
                      : consoleTokenConfigured(provider)
                        ? '重新获取令牌'
                        : '一键获取令牌'
                  }}
                </button>
                <button
                  v-if="consoleTokenConfigured(provider)"
                  class="btn btn-sm btn-ghost"
                  type="button"
                  :disabled="Boolean(consolePending[provider.id])"
                  @click="clearToken(provider)"
                >
                  清除令牌
                </button>
                <a
                  v-if="provider.consoleUrl"
                  class="uq-link"
                  :href="provider.consoleUrl"
                  target="_blank"
                  rel="noreferrer"
                >
                  打开控制台 ↗
                </a>
              </div>
              <p class="uq-help">
                控制台型平台：优先用「一键获取令牌」（需回环地址访问本面板）；也可填
                AccessKey（自动换取控制台令牌，需
                <code>modelstudio:GenerateCLIAccessToken</code> 权限）。AK/SK
                留空时会复用其它阿里云平台的凭据。
              </p>
              <details class="uq-more">
                <summary>高级（接入点 / 显示名 / extra）</summary>
                <div class="uq-extra-row">
                  <input
                    v-model="provider.label"
                    class="input input-sm"
                    placeholder="显示名（留空用目录名）"
                  />
                  <span />
                </div>
                <div class="uq-extra-row">
                  <input
                    v-model="provider.baseUrl"
                    class="input input-sm mono"
                    placeholder="接入点覆盖 baseUrl（留空用默认）"
                  />
                  <span />
                </div>
                <div v-for="(row, rowIndex) in provider.extra" :key="rowIndex" class="uq-extra-row">
                  <input v-model="row.k" class="input input-sm mono" placeholder="键" />
                  <input v-model="row.v" class="input input-sm mono" placeholder="值" />
                  <button
                    class="btn btn-ghost btn-sm"
                    type="button"
                    title="删除该变量"
                    @click="provider.extra.splice(rowIndex, 1)"
                  >
                    ✕
                  </button>
                </div>
                <button
                  class="btn btn-ghost btn-sm"
                  type="button"
                  @click="provider.extra.push({ k: '', v: '' })"
                >
                  添加变量
                </button>
                <p class="uq-help">
                  控制台型平台用 <code>consoleToken</code>（按钮自动填写）/
                  <code>consoleRegion</code> / <code>consoleSite</code>；AccessKey 用
                  <code>accessKeyId</code> / <code>accessKeySecret</code>。
                </p>
              </details>
            </template>

            <template v-else>
              <div class="uq-row">
                <select v-model="provider.keySource" class="select select-sm uq-source">
                  <option v-for="item in KEY_SOURCES" :key="item.value" :value="item.value">
                    {{ item.label }}
                  </option>
                </select>
                <input
                  v-if="provider.keySource === 'inline'"
                  v-model="provider.apiKey"
                  class="input input-sm mono uq-cred"
                  placeholder="API Key（留空=未配置）"
                />
                <input
                  v-else-if="provider.keySource === 'profile'"
                  v-model="provider.profileSuffix"
                  class="input input-sm mono uq-cred"
                  placeholder="方案后缀"
                />
                <input
                  v-else-if="provider.keySource === 'member'"
                  v-model="provider.memberKey"
                  class="input input-sm mono uq-cred"
                  placeholder="成员 Key"
                />
                <span v-else class="uq-help">按平台默认规则自动选择凭据</span>
              </div>

              <details class="uq-more">
                <summary>高级（接入点 / 显示名 / extra）</summary>
                <div class="uq-extra-row">
                  <input
                    v-model="provider.label"
                    class="input input-sm"
                    placeholder="显示名（留空用目录名）"
                  />
                  <span />
                </div>
                <div class="uq-extra-row">
                  <input
                    v-model="provider.baseUrl"
                    class="input input-sm mono"
                    placeholder="接入点覆盖 baseUrl（留空用默认）"
                  />
                  <span />
                </div>
                <div v-for="(row, rowIndex) in provider.extra" :key="rowIndex" class="uq-extra-row">
                  <input v-model="row.k" class="input input-sm mono" placeholder="键" />
                  <input v-model="row.v" class="input input-sm mono" placeholder="值" />
                  <button
                    class="btn btn-ghost btn-sm"
                    type="button"
                    title="删除该变量"
                    @click="provider.extra.splice(rowIndex, 1)"
                  >
                    ✕
                  </button>
                </div>
                <button
                  class="btn btn-ghost btn-sm"
                  type="button"
                  @click="provider.extra.push({ k: '', v: '' })"
                >
                  添加变量
                </button>
                <p class="uq-help">
                  云厂商用 <code>accessKeyId</code> / <code>accessKeySecret</code>；控制台型平台用
                  <code>sessionToken</code> / <code>consoleCookie</code>。
                </p>
              </details>
            </template>

            <div v-if="liveForProvider(provider)" class="uq-live">
              <span class="dot" :class="liveForProvider(provider)!.led" />
              <span class="uq-live-text">{{ liveForProvider(provider)!.text }}</span>
              <span v-if="liveForProvider(provider)!.detail" class="uq-live-detail">
                {{ liveForProvider(provider)!.detail }}
              </span>
              <span
                v-if="liveForProvider(provider)!.error"
                class="uq-live-error"
                :title="liveForProvider(provider)!.error"
              >
                {{ liveForProvider(provider)!.error }}
              </span>
            </div>
          </article>
        </div>
      </section>

      <p v-if="saveError" class="notice notice-bad">{{ saveError }}</p>

      <div class="form-actions uq-actions">
        <span class="uq-help uq-foot">
          保存后 Go 服务端会立即失效快照缓存；凭据以掩码回显，未改动的掩码原样提交时会被还原。
        </span>
        <button class="btn btn-primary" type="button" :disabled="saving" @click="save">
          {{ saving ? '保存中…' : '保存配置' }}
        </button>
      </div>
    </template>
  </div>
</template>
<script setup lang="ts">
/**
 * 上游额度设置。
 *
 * 配置来自 GET /api/upstream-quota/config，保存走 POST /api/upstream-quota/save
 * （服务端白名单只接受 enabled / autoRefreshMinutes / cacheSeconds / timeoutMs /
 * alertPercent / providers / sites）。凭据回显为掩码，原样提交时服务端会还原。
 *
 * console-login 走服务端一次性 state 会话：发起后打开控制台授权页，轮询 saved
 * 状态即表示令牌已写入 provider.extra.consoleToken（凭据掩码回显）。
 */
import { useQuery, useQueryClient } from '@tanstack/vue-query'
import { computed, reactive, ref, watch } from 'vue'

import {
  clearConsoleToken,
  getUpstreamConfig,
  getUpstreamQuota,
  pollConsoleLogin,
  refreshUpstreamQuota,
  saveUpstreamConfig,
  startConsoleLogin,
} from '@/api/endpoints'
import type { UpstreamQuotaSaveRequest, UpstreamSite, UpstreamSiteConfig } from '@/api/types'
import { useUiStore } from '@/stores/ui'
import { ago } from '@/utils/time'

type KeySource = 'auto' | 'profile' | 'inline' | 'member'

interface ExtraRow {
  k: string
  v: string
}

interface ProviderForm {
  id: string
  exists: boolean
  enabled: boolean
  keySource: KeySource
  apiKey: string
  profileSuffix: string
  memberKey: string
  baseUrl: string
  label: string
  extra: ExtraRow[]
  display: string
  note: string
  manualOnly: boolean
  credential?: 'apiKey' | 'accessKey' | 'none'
  experimental: boolean
  bucket: string
  consoleUrl?: string
  docsUrl?: string
  siteType?: 'sub2api' | 'newapi'
}

interface SiteForm {
  key: string
  type: 'sub2api' | 'newapi'
  label: string
  enabled: boolean
  keySource: KeySource
  apiKey: string
  profileSuffix: string
  memberKey: string
  baseUrl: string
  extra: ExtraRow[]
}

interface LiveView {
  led: 'ok' | 'warn' | 'bad' | 'off' | 'plain'
  text: string
  detail: string
  error: string
}

const KEY_SOURCES: { value: KeySource; label: string }[] = [
  { value: 'auto', label: '自动' },
  { value: 'profile', label: '方案 Key' },
  { value: 'inline', label: '直接填写' },
  { value: 'member', label: '成员 Key' },
]

const ui = useUiStore()
const client = useQueryClient()
const saving = ref(false)
/** 控制台授权：provider.id → 进行中的 state；hint 展示「等待/成功/失败」文案。 */
const consolePending = reactive<Record<string, string>>({})
const consoleHint = reactive<Record<string, string>>({})
const consoleTimers = new Map<string, ReturnType<typeof setInterval>>()
const refreshing = ref(false)
const initialized = ref(false)
const catalog = ref<UpstreamSite[]>([])
const saveError = ref('')

const form = reactive({
  enabled: false,
  autoRefreshMinutes: 5,
  cacheSeconds: 60,
  timeoutMs: 10_000,
  alertPercent: 0,
})

const providers = reactive<ProviderForm[]>([])
const sites = reactive<SiteForm[]>([])

const configQuery = useQuery({
  queryKey: ['upstream-config'],
  queryFn: () => getUpstreamConfig(),
})

const snapshotQuery = useQuery({
  queryKey: ['upstream-quota'],
  queryFn: () => getUpstreamQuota(),
})

const statusMap = computed<Record<string, UpstreamSite>>(() => {
  const snapshot = snapshotQuery.data.value
  const map: Record<string, UpstreamSite> = {}
  if (!snapshot) return map
  for (const card of [...(snapshot.sites ?? []), ...Object.values(snapshot.providers ?? {})]) {
    if (card?.key) map[card.key] = card
  }
  return map
})

function toExtraRows(extra: unknown): ExtraRow[] {
  if (!extra || typeof extra !== 'object') return []
  return Object.entries(extra as Record<string, unknown>).map(([k, v]) => ({
    k,
    v: v === null || v === undefined ? '' : String(v),
  }))
}

function extraToRecord(rows: ExtraRow[]): Record<string, string> {
  const out: Record<string, string> = {}
  for (const row of rows) {
    const key = row.k.trim()
    if (key) out[key] = row.v
  }
  return out
}

function extraValue(provider: ProviderForm, key: string): string {
  return provider.extra.find((row) => row.k === key)?.v ?? ''
}

function setExtraValue(provider: ProviderForm, key: string, value: string): void {
  const row = provider.extra.find((item) => item.k === key)
  if (row) {
    row.v = value
    return
  }
  if (value !== '') provider.extra.push({ k: key, v: value })
}

function num(value: unknown, fallback: number): number {
  const parsed = Number(value)
  return Number.isFinite(parsed) ? parsed : fallback
}

function isKeySource(value: unknown): value is KeySource {
  return value === 'auto' || value === 'profile' || value === 'inline' || value === 'member'
}

function siteTypeOf(card: UpstreamSite): 'sub2api' | 'newapi' | undefined {
  const id = card.provider || card.key
  return id === 'sub2api' || id === 'newapi' ? id : undefined
}

function initFromData(): void {
  const data = configQuery.data.value
  if (!data?.config) return
  const config = data.config
  const raw = config as unknown as Record<string, unknown>

  form.enabled = Boolean(config.enabled ?? raw.enabled)
  form.autoRefreshMinutes = num(config.autoRefreshMinutes ?? raw.autoRefreshMinutes, 5)
  form.cacheSeconds = num(config.cacheSeconds ?? raw.cacheSeconds, 60)
  form.timeoutMs = num(config.timeoutMs ?? raw.timeoutMs, 10_000)
  form.alertPercent = num(config.alertPercent ?? raw.alertPercent, 0)

  const fromConfig = data.catalog
  const fromSnapshot = snapshotQuery.data.value?.catalog
  const entries =
    Array.isArray(fromConfig) && fromConfig.length
      ? fromConfig
      : Array.isArray(fromSnapshot)
        ? fromSnapshot
        : []
  catalog.value = entries.filter((entry) => entry.kind !== 'site')

  // 配置响应里的 providers 是掩码后的 DTO，按通用记录读取字段更直接。
  const configured = (config.providers ?? {}) as unknown as Record<string, Record<string, unknown>>
  const nextProviders: ProviderForm[] = []
  const seen = new Set<string>()

  for (const entry of catalog.value) {
    const id = entry.provider || entry.key
    if (!id) continue
    seen.add(id)
    const saved = configured[id]
    const siteType = siteTypeOf(entry)
    nextProviders.push({
      id,
      exists: Boolean(saved),
      enabled: Boolean(saved?.enabled),
      keySource: isKeySource(saved?.keySource) ? (saved?.keySource as KeySource) : 'auto',
      apiKey: String(saved?.apiKey ?? ''),
      profileSuffix: String(saved?.profileSuffix ?? ''),
      memberKey: String(saved?.memberKey ?? ''),
      baseUrl: String(saved?.baseUrl ?? ''),
      label: String(saved?.label ?? ''),
      extra: toExtraRows(saved?.extra),
      display: entry.label || id,
      note: entry.note ?? '',
      manualOnly: Boolean(entry.manualOnly),
      credential: entry.credential,
      experimental: Boolean(entry.experimental),
      bucket: entry.bucket ?? '',
      consoleUrl: entry.consoleUrl,
      docsUrl: entry.docsUrl,
      siteType,
    })
  }

  // 目录里没有但配置里存在的条目也要能编辑，避免保存时静默丢失。
  for (const [id, saved] of Object.entries(configured)) {
    if (seen.has(id) || !saved) continue
    nextProviders.push({
      id,
      exists: true,
      enabled: Boolean(saved.enabled),
      keySource: isKeySource(saved.keySource) ? (saved.keySource as KeySource) : 'auto',
      apiKey: String(saved.apiKey ?? ''),
      profileSuffix: String(saved.profileSuffix ?? ''),
      memberKey: String(saved.memberKey ?? ''),
      baseUrl: String(saved.baseUrl ?? ''),
      label: String(saved.label ?? ''),
      extra: toExtraRows(saved.extra),
      display: id,
      note: '',
      manualOnly: false,
      credential: undefined,
      experimental: false,
      bucket: '',
    })
  }

  providers.splice(0, providers.length, ...nextProviders)

  const nextSites: SiteForm[] = (Array.isArray(config.sites) ? config.sites : []).map((site) => ({
    key: String(site?.key ?? ''),
    type: site?.type === 'newapi' ? 'newapi' : 'sub2api',
    label: String(site?.label ?? ''),
    enabled: site?.enabled === undefined ? true : Boolean(site.enabled),
    keySource: isKeySource(site?.keySource) ? (site.keySource as KeySource) : 'auto',
    apiKey: String(site?.apiKey ?? ''),
    profileSuffix: String(site?.profileSuffix ?? ''),
    memberKey: String(site?.memberKey ?? ''),
    baseUrl: String(site?.baseUrl ?? ''),
    extra: toExtraRows(site?.extra),
  }))
  sites.splice(0, sites.length, ...nextSites)
}

watch(
  configQuery.data,
  (data) => {
    if (!data?.config || initialized.value) return
    initFromData()
    initialized.value = true
  },
  // 从别的页面返回时 query 缓存已有数据，watch 需要立刻初始化一次表单。
  { immediate: true },
)

function addSite(type: 'sub2api' | 'newapi'): void {
  const prefix = type === 'sub2api' ? 'sub' : 'new'
  let index = 1
  while (sites.some((site) => site.key === `${prefix}${index}`)) index += 1
  sites.push({
    key: `${prefix}${index}`,
    type,
    label: '',
    enabled: true,
    keySource: 'auto',
    apiKey: '',
    profileSuffix: '',
    memberKey: '',
    baseUrl: '',
    extra: [],
  })
}

function removeSite(index: number): void {
  sites.splice(index, 1)
}

function consoleTokenConfigured(provider: ProviderForm): boolean {
  return provider.extra.some((row) => row.k === 'consoleToken' && row.v.trim() !== '')
}

function stopConsolePolling(id: string): void {
  const timer = consoleTimers.get(id)
  if (timer) {
    clearInterval(timer)
    consoleTimers.delete(id)
  }
  delete consolePending[id]
}

async function refreshAfterConsoleLogin(): Promise<void> {
  await Promise.all([configQuery.refetch(), snapshotQuery.refetch()])
}

async function beginConsoleLogin(provider: ProviderForm): Promise<void> {
  if (consolePending[provider.id]) return
  try {
    const start = await startConsoleLogin(provider.id)
    consolePending[provider.id] = start.state
    consoleHint[provider.id] = start.loopback
      ? '已打开控制台授权页，完成后会自动写回令牌。'
      : `已打开控制台授权页；若控制台提示回调地址不可达，请把面板以回环地址（127.0.0.1/localhost）打开后重试（当前回调：${start.notice}）。`
    ui.toast('已打开百炼控制台授权页', 'ok')
    if (start.url) window.open(start.url, '_blank', 'noopener')
    const startedAt = Date.now()
    const timer = setInterval(async () => {
      if (!consolePending[provider.id]) return
      if (Date.now() - startedAt > 9 * 60 * 1000) {
        stopConsolePolling(provider.id)
        consoleHint[provider.id] = '授权超时，请重新获取令牌。'
        return
      }
      try {
        const res = await pollConsoleLogin(consolePending[provider.id]!)
        if (res.status === 'saved') {
          stopConsolePolling(provider.id)
          consoleHint[provider.id] = '令牌已保存。'
          ui.toast('百炼控制台令牌已保存', 'ok')
          await refreshAfterConsoleLogin()
        } else if (res.status === 'error' || res.status === 'expired') {
          stopConsolePolling(provider.id)
          consoleHint[provider.id] = res.error || '授权失败，请重试。'
          ui.toast(res.error || '控制台授权失败', 'error')
        }
      } catch {
        // 轮询之间网络抖动不终止会话，等待下一次。
      }
    }, 2500)
    consoleTimers.set(provider.id, timer)
  } catch (err) {
    consoleHint[provider.id] = errorText(err)
    ui.toast('无法发起控制台授权', 'error')
  }
}

async function clearToken(provider: ProviderForm): Promise<void> {
  try {
    const res = await clearConsoleToken(provider.id)
    consoleHint[provider.id] = res.cleared ? '已清除控制台令牌。' : '令牌本来就是空的。'
    await refreshAfterConsoleLogin()
  } catch (err) {
    ui.toast(errorText(err), 'error')
  }
}

function liveOf(keys: string[]): LiveView | undefined {
  const card = keys.map((key) => statusMap.value[key]).find(Boolean)
  if (!card) return undefined
  if (card.manualOnly) {
    return { led: 'plain', text: '仅控制台', detail: '无 API，需人工查看', error: '' }
  }
  if (card.enabled === false) return { led: 'off', text: '已关闭', detail: '', error: '' }
  if (card.error) {
    return { led: 'bad', text: '查询失败', detail: lastSeen(card), error: card.error }
  }
  if (card.stale)
    return { led: 'warn', text: '旧数据', detail: lastSeen(card), error: card.error ?? '' }
  if (card.configured === false) return { led: 'plain', text: '未配置', detail: '', error: '' }
  if (card.alert) {
    return { led: 'warn', text: '额度告警', detail: amountOf(card), error: '' }
  }
  return { led: 'ok', text: '正常', detail: amountOf(card), error: '' }
}

function amountOf(card: UpstreamSite): string {
  const bits: string[] = []
  if (card.plan) bits.push(`套餐 ${card.plan}`)
  if (typeof card.remaining === 'number') bits.push(`剩余 ${card.remaining}`)
  if (typeof card.percent === 'number') bits.push(`${card.percent.toFixed(1)}%`)
  if (typeof card.total === 'number' && typeof card.used === 'number') {
    bits.push(`${card.used} / ${card.total}`)
  }
  const reset = untilText(card.resetsAt)
  if (reset) bits.push(reset)
  const preview = itemPreview(card)
  if (preview) bits.push(preview)
  return bits.join(' · ')
}

/** 快照明细预览：最多 3 条，避免设置卡片撑得过长。 */
function itemPreview(card: UpstreamSite): string {
  const items = card.items ?? []
  if (!items.length) return ''
  return items
    .slice(0, 3)
    .map((item) => {
      const pct = typeof item.percent === 'number' ? ` ${item.percent.toFixed(0)}%` : ''
      return `${item.label}${pct}`
    })
    .join('；')
}

function untilText(iso?: string): string {
  if (!iso) return ''
  const time = new Date(iso).getTime()
  if (!Number.isFinite(time)) return ''
  const diff = time - Date.now()
  if (diff <= 0) return '已到期'
  const hours = diff / 3_600_000
  if (hours < 48) return `${Math.max(1, Math.round(hours))} 小时后重置`
  return `${Math.round(hours / 24)} 天后重置`
}

function lastSeen(card: UpstreamSite): string {
  const at = card.updatedAt ?? card.lastCheckedAt
  return at ? `更新于 ${ago(at)}` : ''
}

function liveForProvider(provider: ProviderForm): LiveView | undefined {
  return liveOf([provider.id])
}

function liveForSite(site: SiteForm): LiveView | undefined {
  return liveOf([`${site.type}:${site.key}`, site.key])
}

function buildPayload(): UpstreamQuotaSaveRequest | null {
  saveError.value = ''
  const seen = new Set<string>()
  for (const site of sites) {
    const key = site.key.trim()
    if (!key) {
      saveError.value = '站点标识 key 不能为空'
      return null
    }
    if (seen.has(key)) {
      saveError.value = `站点标识 key「${key}」重复`
      return null
    }
    seen.add(key)
  }

  const providerPayload: UpstreamQuotaSaveRequest['providers'] = {}
  for (const provider of providers) {
    const extra = extraToRecord(provider.extra)
    const hasContent =
      provider.enabled ||
      provider.apiKey.trim() !== '' ||
      provider.profileSuffix.trim() !== '' ||
      provider.memberKey.trim() !== '' ||
      provider.baseUrl.trim() !== '' ||
      provider.label.trim() !== '' ||
      Object.keys(extra).length > 0
    if (!provider.exists && !hasContent) continue
    providerPayload[provider.id] = {
      enabled: provider.enabled,
      keySource: provider.keySource,
      apiKey: provider.apiKey.trim(),
      profileSuffix: provider.profileSuffix.trim(),
      memberKey: provider.memberKey.trim(),
      baseUrl: provider.baseUrl.trim(),
      label: provider.label.trim(),
      extra,
    }
  }

  const sitePayload: UpstreamSiteConfig[] = sites.map((site) => ({
    key: site.key.trim(),
    type: site.type,
    label: site.label.trim(),
    enabled: site.enabled,
    keySource: site.keySource,
    apiKey: site.apiKey.trim(),
    profileSuffix: site.profileSuffix.trim(),
    memberKey: site.memberKey.trim(),
    baseUrl: site.baseUrl.trim(),
    extra: extraToRecord(site.extra),
  }))

  return {
    enabled: form.enabled,
    autoRefreshMinutes: Math.max(0, Math.round(form.autoRefreshMinutes || 0)),
    cacheSeconds: Math.max(0, Math.round(form.cacheSeconds || 0)),
    timeoutMs: Math.max(1_000, Math.round(form.timeoutMs || 10_000)),
    alertPercent: Math.min(100, Math.max(0, Math.round(form.alertPercent || 0))),
    providers: providerPayload,
    sites: sitePayload,
  }
}

function errorText(error: unknown): string {
  if (error instanceof Error) return error.message
  return String(error ?? '未知错误')
}

async function save(): Promise<void> {
  if (saving.value) return
  const payload = buildPayload()
  if (!payload) {
    ui.toast(saveError.value, 'error')
    return
  }
  saving.value = true
  try {
    await saveUpstreamConfig(payload)
    const fresh = await getUpstreamConfig()
    client.setQueryData(['upstream-config'], fresh)
    initialized.value = false
    initFromData()
    initialized.value = true
    await snapshotQuery.refetch()
    ui.toast('上游额度配置已保存')
  } catch (error) {
    saveError.value = errorText(error)
    ui.toast(`保存失败：${saveError.value}`, 'error')
  } finally {
    saving.value = false
  }
}

async function refresh(): Promise<void> {
  if (refreshing.value) return
  refreshing.value = true
  try {
    await refreshUpstreamQuota()
    await snapshotQuery.refetch()
    ui.toast('已触发上游额度刷新')
  } catch (error) {
    ui.toast(errorText(error), 'error')
  } finally {
    refreshing.value = false
  }
}

const enabledCount = computed(() => providers.filter((provider) => provider.enabled).length)
const hasCatalog = computed(() => catalog.value.length > 0)
</script>

<style scoped>
.uq-skeleton {
  border-radius: var(--radius);
  background: linear-gradient(
    90deg,
    var(--surface-subtle) 25%,
    var(--canvas) 37%,
    var(--surface-subtle) 63%
  );
  background-size: 400% 100%;
  animation: uq-shimmer 1.4s ease infinite;
}

.uq-skeleton + .uq-skeleton {
  margin-top: 10px;
}

.uq-skeleton-sm {
  height: 72px;
}

.uq-skeleton-md {
  height: 140px;
}

.uq-skeleton-lg {
  height: 200px;
}

@keyframes uq-shimmer {
  0% {
    background-position: 100% 50%;
  }
  100% {
    background-position: 0 50%;
  }
}

.uq-toggle {
  align-self: end;
  padding-bottom: 8px;
}

.uq-help {
  font-size: 11.5px;
  color: var(--dim2);
  line-height: 1.5;
}

.uq-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(360px, 1fr));
  gap: 12px;
}

.uq-panel {
  display: flex;
  flex-direction: column;
  gap: 8px;
  min-width: 0;
  padding: 12px;
  border: 1px solid var(--border);
  border-radius: var(--radius);
  background: var(--surface-subtle);
}

.uq-platform.is-off {
  opacity: 0.72;
}

.uq-panel-head {
  display: flex;
  align-items: flex-start;
  gap: 8px;
}

.uq-panel-id {
  flex: 1;
  min-width: 0;
}

.uq-panel-title {
  display: flex;
  align-items: center;
  gap: 6px;
  font-size: 13px;
  font-weight: 600;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.uq-panel-sub {
  color: var(--dim2);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.uq-tags {
  display: flex;
  flex-wrap: wrap;
  gap: 4px;
}

.uq-note {
  margin: 0;
  font-size: 12px;
  color: var(--dim);
  line-height: 1.5;
}

.uq-mini {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 6px 8px;
  padding: 8px 10px;
  font-size: 11.5px;
}

.uq-mini .btn {
  white-space: nowrap;
}

.uq-row {
  display: flex;
  align-items: center;
  gap: 6px;
  min-width: 0;
}

.uq-source {
  flex: 0 0 104px;
}

.uq-cred {
  flex: 1;
  min-width: 0;
}

.uq-link {
  font-size: 12px;
  color: var(--accent-ink);
  white-space: nowrap;
}

.uq-fields {
  gap: 8px 10px;
}

.uq-wide {
  grid-column: 1 / -1;
}

.uq-more {
  border-top: 1px dashed var(--border);
  padding-top: 8px;
}

.uq-more summary {
  cursor: pointer;
  font-size: 12px;
  color: var(--dim);
  user-select: none;
}

.uq-more summary:hover {
  color: var(--text);
}

.uq-more[open] summary {
  margin-bottom: 8px;
}

.uq-extra-row {
  display: grid;
  grid-template-columns: 1fr 1fr 30px;
  gap: 6px;
  align-items: center;
  margin-bottom: 6px;
}

.uq-extra-row:last-of-type {
  margin-bottom: 8px;
}

.uq-live {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 6px;
  padding-top: 8px;
  border-top: 1px dashed var(--border);
  font-size: 11.5px;
}

.uq-live-text {
  font-weight: 600;
}

.uq-live-detail {
  color: var(--dim2);
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.uq-live-error {
  flex: 1 1 100%;
  min-width: 0;
  color: var(--red);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.uq-actions {
  align-items: center;
  justify-content: space-between;
  gap: 16px;
}

.uq-foot {
  max-width: 720px;
}

@media (width >= 1280px) {
  .uq-grid-platforms {
    grid-template-columns: repeat(3, minmax(0, 1fr));
  }
}

@media (width < 1024px) {
  .form-grid.two {
    grid-template-columns: minmax(0, 1fr);
  }

  .uq-grid {
    grid-template-columns: 1fr;
  }

  .uq-row {
    flex-wrap: wrap;
  }

  .uq-source {
    flex: 1 1 100%;
  }

  .uq-actions {
    align-items: stretch;
    flex-direction: column;
  }
}
</style>
