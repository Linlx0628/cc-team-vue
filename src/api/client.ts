/**
 * 统一 HTTP 客户端。
 *
 * 约定：
 * - 所有请求走同源相对路径（Vite dev 由 proxy 转发到 Go 后端）；
 * - Cookie 会话（tm_token HttpOnly）+ 写请求自动带 X-CSRF-Token（来自 tm_csrf cookie）；
 * - 401 通知应用跳转登录页（成员面 Bearer Key 的 401 不触发跳转）；
 * - 开发环境后端未就绪时自动回退到本地 mock（见 src/api/mock），便于前端独立开发：
 *   - VITE_USE_MOCK=1 强制 mock；VITE_USE_MOCK=0 禁用；未设置时仅 dev 自动回退。
 *   - 生产构建绝不自动回退：后端不可达必须暴露错误，避免把演示数据当成真实统计。
 */

import { ref } from 'vue'

import { mockBackend } from './mock'

export interface Health {
  status: string
  role?: string
  version?: string
  uptime_seconds?: number
}

export class ApiError extends Error {
  readonly status: number
  readonly code: string

  constructor(status: number, code: string, message: string) {
    super(message)
    this.name = 'ApiError'
    this.status = status
    this.code = code
  }
}

type MockMode = 'auto' | 'on' | 'off'

function mockMode(): MockMode {
  const flag = import.meta.env.VITE_USE_MOCK
  if (flag === '0') return 'off'
  if (flag === '1') return 'on'
  // 自动回退只允许出现在开发环境；生产必须显式 VITE_USE_MOCK=1 才能演示。
  return import.meta.env.DEV ? 'auto' : 'off'
}

const mockActive = ref(mockMode() === 'on')
let memberKey: string | null = null
let onUnauthorized: (() => void) | null = null

export function isMockActive(): boolean {
  return mockActive.value
}

export function enableMock(): void {
  mockActive.value = true
}

export function setMemberKey(key: string | null): void {
  if (memberKey !== key) invalidateApiCache()
  memberKey = key
}

export function getMemberKey(): string | null {
  return memberKey
}

export function setUnauthorizedHandler(handler: (() => void) | null): void {
  onUnauthorized = handler
}

function csrfToken(): string | undefined {
  const match = document.cookie.match(/(?:^|; )tm_csrf=([^;]+)/)
  return match ? decodeURIComponent(match[1]) : undefined
}

interface RawResponse {
  status: number
  contentType: string
  body: unknown
  etag?: string
}

interface CacheEntry {
  etag: string
  body: unknown
}

/**
 * GET 响应 ETag 缓存。控制面 JSON 多为 30s 轮询的快照，后端已支持
 * If-None-Match→304；命中时只付 ~200B 响应头，避免每次几十~几百 KB 出网。
 * 任何写请求、切换成员 Key、登出都会整体失效（写多读少的后台足够简单可靠）。
 */
const getCache = new Map<string, CacheEntry>()

export function invalidateApiCache(): void {
  getCache.clear()
}

function cacheKey(path: string): string {
  return (memberKey ? `k:${memberKey}|` : '|') + path
}

function mockDelay(): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, 60 + Math.random() * 160))
}

async function callMock(
  method: string,
  path: string,
  body: unknown,
  headers: Headers,
): Promise<RawResponse> {
  await mockDelay()
  const record: Record<string, string> = {}
  headers.forEach((value, key) => {
    record[key] = value
  })
  if (memberKey && !record.authorization) record.authorization = `Bearer ${memberKey}`
  const result = mockBackend.handle(method, path, body, record)
  return {
    status: result.status,
    contentType: result.contentType ?? 'application/json',
    body: result.body,
  }
}

async function callFetch(
  method: string,
  path: string,
  body: unknown,
  headers: Headers,
): Promise<RawResponse> {
  const response = await fetch(path, {
    method,
    credentials: 'include',
    headers,
    body: body === undefined ? undefined : JSON.stringify(body),
  })
  const contentType = response.headers.get('content-type') ?? ''
  let parsed: unknown = undefined
  if (response.status !== 204 && response.status !== 304) {
    if (contentType.includes('application/json')) {
      parsed = await response.json().catch(() => undefined)
    } else {
      parsed = await response.text()
    }
  }
  return {
    status: response.status,
    contentType,
    body: parsed,
    etag: response.headers.get('etag') ?? undefined,
  }
}

function errorFrom(response: RawResponse): ApiError {
  let code = `http_${response.status}`
  let message = `请求失败（${response.status}）`
  const body: unknown = response.body
  if (body && typeof body === 'object') {
    const record = body as {
      error?: { code?: string; message?: string } | string
      code?: string
      message?: string
    }
    const err = record.error
    if (err && typeof err === 'object') {
      code = err.code ?? code
      message = err.message ?? message
    } else if (typeof err === 'string') {
      message = err
    } else {
      code = record.code ?? code
      message = record.message ?? message
    }
  } else if (typeof body === 'string' && body.trim()) {
    message = body.trim().slice(0, 300)
  }
  return new ApiError(response.status, code, message)
}

/** 成员面路径：/api/my-*、签到、加量申请、排行榜。 */
function isMemberPath(path: string): boolean {
  return (
    path.startsWith('/api/my') ||
    path === '/api/checkin' ||
    path.startsWith('/api/checkin/') ||
    path.startsWith('/api/quota-request') ||
    path.startsWith('/api/leaderboard') ||
    path.startsWith('/api/production/me')
  )
}

async function request<T>(
  method: string,
  path: string,
  body?: unknown,
  extraHeaders?: Record<string, string>,
  options: { quiet?: boolean } = {},
): Promise<T> {
  const headers = new Headers(extraHeaders)
  headers.set('Accept', 'application/json')
  if (body !== undefined) headers.set('Content-Type', 'application/json')
  // 成员面接口用虚拟 Key 走 Bearer 鉴权（管理员面继续用 HttpOnly cookie）。
  if (memberKey && !headers.has('Authorization') && isMemberPath(path)) {
    headers.set('Authorization', `Bearer ${memberKey}`)
  }
  if (method !== 'GET' && method !== 'HEAD') {
    const token = csrfToken()
    if (token) headers.set('X-CSRF-Token', token)
  }

  let response: RawResponse
  const cacheable = method === 'GET' && !mockActive.value
  const key = cacheKey(path)
  if (cacheable) {
    const hit = getCache.get(key)
    if (hit) headers.set('If-None-Match', hit.etag)
  }
  if (mockActive.value) {
    response = await callMock(method, path, body, headers)
  } else {
    try {
      response = await callFetch(method, path, body, headers)
    } catch (error) {
      if (mockMode() === 'off') throw error
      // 真实后端不可达（网络错误 / dev proxy 502）：回退 mock，并在控制台提示一次。
      if (!mockActive.value) {
        mockActive.value = true
        console.info('[cc-team] 后端不可达，已切换到本地演示数据（mock）。')
      }
      response = await callMock(method, path, body, headers)
    }
  }

  if (response.status === 304 && cacheable) {
    const hit = getCache.get(key)
    if (hit) {
      response = { status: 200, contentType: 'application/json', body: hit.body }
    }
  }
  if (cacheable && response.status === 200) {
    if (response.etag) getCache.set(key, { etag: response.etag, body: response.body })
    else getCache.delete(key)
  }
  if (method !== 'GET' && method !== 'HEAD') invalidateApiCache()
  if (response.status === 401) {
    if (
      !options.quiet &&
      !isMemberPath(path) &&
      path !== '/api/login' &&
      !path.startsWith('/api/setup')
    ) {
      onUnauthorized?.()
    }
  }
  if (response.status < 200 || response.status >= 300) throw errorFrom(response)
  if (response.status === 204) return undefined as T
  return response.body as T
}

export function apiGet<T>(path: string): Promise<T> {
  return request<T>('GET', path)
}

/** GET 但 401 不触发全局跳登录（用于会话探针 / 公共页）。 */
export function apiGetQuiet<T>(path: string): Promise<T> {
  return request<T>('GET', path, undefined, undefined, { quiet: true })
}

export function apiPost<T>(path: string, body?: unknown): Promise<T> {
  return request<T>('POST', path, body)
}

export function apiPut<T>(path: string, body?: unknown): Promise<T> {
  return request<T>('PUT', path, body)
}

export function apiDelete<T>(path: string): Promise<T> {
  return request<T>('DELETE', path)
}

export function apiText(path: string): Promise<string> {
  return request<string>('GET', path)
}

/** 兼容旧版：以表单（_csrf 字段）提交设置。新后端同时接受 JSON，这里统一用 JSON。 */
/**
 * postMultipart 上传文件类表单（如旧版数据迁移）。复用 CSRF、错误体解析与
 * 401 处理，但由浏览器自行设置 multipart boundary，因此不经过 JSON 通道。
 */
export async function postMultipart<T>(path: string, form: FormData): Promise<T> {
  const headers = new Headers({ Accept: 'application/json' })
  const token = csrfToken()
  if (token) headers.set('X-CSRF-Token', token)
  let response: RawResponse
  try {
    const res = await fetch(path, {
      method: 'POST',
      credentials: 'include',
      headers,
      body: form,
    })
    const contentType = res.headers.get('content-type') ?? ''
    let body: unknown
    if (res.status !== 204) {
      body = contentType.includes('application/json')
        ? await res.json().catch(() => undefined)
        : await res.text()
    }
    response = { status: res.status, contentType, body }
  } catch (error) {
    throw error
  }
  if (response.status === 401) onUnauthorized?.()
  if (response.status < 200 || response.status >= 300) throw errorFrom(response)
  invalidateApiCache()
  return response.body as T
}

export function postForm<T>(path: string, values: Record<string, string>): Promise<T> {
  return apiPost<T>(path, values)
}

export function getHealth(): Promise<Health> {
  return apiGet<Health>('/health')
}
