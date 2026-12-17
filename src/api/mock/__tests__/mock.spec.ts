import { beforeAll, describe, expect, it } from 'vitest'

import { mockBackend } from '..'

function call(method: string, path: string, body?: unknown, headers: Record<string, string> = {}) {
  return mockBackend.handle(method, path, body, headers)
}

const DEMO_KEY = 'cf0b2ff0ac004d58891d10f708bd3831.wxNI0u09Wihdefl4'

beforeAll(() => {
  sessionStorage.clear()
})

describe('mock 后端覆盖主要契约', () => {
  it('未登录访问管理接口返回 401，登录后可读取设置与统计', async () => {
    call('POST', '/api/logout')
    expect(call('GET', '/api/settings').status).toBe(401)
    const login = call('POST', '/api/login', { password: 'demo' })
    expect(login.status).toBe(200)

    const settings = call('GET', '/api/settings') as {
      status: number
      body: Record<string, unknown>
    }
    expect(settings.status).toBe(200)
    const view = settings.body as {
      activeProfile?: string
      profiles?: unknown[]
      globalUsers?: Record<string, unknown>
      proxy?: { timeout?: number }
    }
    expect(view.activeProfile).toBeTruthy()
    expect(Array.isArray(view.profiles)).toBe(true)
    expect(view.proxy?.timeout).toBe(180000)
    expect(Object.keys(view.globalUsers ?? {}).length).toBeGreaterThan(0)

    const stats = call('GET', '/api/stats?section=overview')
    expect(stats.status).toBe(200)
    const payload = stats.body as {
      users?: Record<string, unknown>
      daily?: Record<string, unknown>
    }
    expect(Object.keys(payload.users ?? {}).length).toBeGreaterThan(0)
    expect(Object.keys(payload.daily ?? {}).length).toBeGreaterThan(0)
  })

  it('成员页需要 Bearer Key，返回 my-usage 与请求明细', () => {
    expect(call('GET', '/api/my-usage').status).toBe(401)
    const usage = call('GET', '/api/my-usage', undefined, { authorization: `Bearer ${DEMO_KEY}` })
    expect(usage.status).toBe(200)
    const body = usage.body as {
      username?: string
      quota?: { limit: number }
      checkin?: { enabled: boolean }
      heatmap?: { days: unknown[] }
      availableProfiles?: unknown[]
    }
    expect(body.username).toBeTruthy()
    expect(body.quota?.limit).toBeGreaterThan(0)
    expect(body.heatmap?.days.length).toBe(371)
    expect(body.availableProfiles?.length).toBeGreaterThan(0)

    const requests = call('GET', '/api/my-usage/requests?limit=5', undefined, {
      authorization: `Bearer ${DEMO_KEY}`,
    })
    expect(requests.status).toBe(200)
    const requestBody = requests.body as {
      items: Array<{ reasoningEffort?: string }>
      enabled?: boolean
      billingMode?: string
      summary?: { requests?: number; inputTokens?: number; outputTokens?: number }
    }
    expect(requestBody.items.length).toBe(5)
    expect(requestBody.enabled).toBe(true)
    expect(['points', 'quota']).toContain(requestBody.billingMode)
    expect(requestBody.summary?.requests).toBeGreaterThan(0)
    expect(requestBody.summary?.inputTokens).toBeGreaterThan(0)
    expect(requestBody.items[0].reasoningEffort).toBeTruthy()

    const checkin = call('POST', '/api/checkin', undefined, { authorization: `Bearer ${DEMO_KEY}` })
    expect(checkin.status).toBe(200)
    expect((checkin.body as { amount: number }).amount).toBeGreaterThan(0)
  })

  it('导出、调度与通知端点返回 spec 形状', () => {
    call('POST', '/api/login', { password: 'demo' })
    const periods = call('GET', '/api/plan-export/periods?profile=Claude%20%E5%AE%98%E6%96%B9')
    expect(periods.status).toBe(200)
    expect(Array.isArray((periods.body as { periods: unknown[] }).periods)).toBe(true)

    const schedule = call('GET', '/api/schedule')
    expect(schedule.status).toBe(200)
    expect((schedule.body as { protocols?: unknown }).protocols).toBeTruthy()

    const notifications = call('GET', '/api/notifications')
    expect(notifications.status).toBe(200)
    expect(Array.isArray((notifications.body as { rows: unknown[] }).rows)).toBe(true)

    const audit = call('GET', '/api/audit-log?limit=10')
    expect(audit.status).toBe(200)
    expect(Array.isArray((audit.body as { rows: unknown[] }).rows)).toBe(true)
    expect(typeof (audit.body as { total: number }).total).toBe('number')
  })
})
