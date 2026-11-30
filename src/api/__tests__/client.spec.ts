import { afterEach, describe, expect, it, vi } from 'vitest'

afterEach(() => {
  vi.unstubAllGlobals()
  vi.resetModules()
})

function jsonResponse(body: unknown, headers: Record<string, string> = {}): Response {
  return new Response(JSON.stringify(body), {
    status: 200,
    headers: { 'content-type': 'application/json', ...headers },
  })
}

describe('GET ETag cache', () => {
  it('sends If-None-Match and reuses the cached body on 304', async () => {
    const calls: Array<Headers> = []
    const fetchMock = vi.fn(async (_url: string, init?: RequestInit) => {
      const headers = new Headers(init?.headers)
      calls.push(headers)
      if (headers.get('If-None-Match') === 'W/"abc"') {
        return new Response(null, { status: 304, headers: { etag: 'W/"abc"' } })
      }
      return jsonResponse({ value: 42 }, { etag: 'W/"abc"' })
    })
    vi.stubGlobal('fetch', fetchMock)
    const { apiGet } = await import('../client')

    await expect(apiGet('/api/stats')).resolves.toEqual({ value: 42 })
    await expect(apiGet('/api/stats')).resolves.toEqual({ value: 42 })

    expect(calls).toHaveLength(2)
    expect(calls[0].get('If-None-Match')).toBeNull()
    expect(calls[1].get('If-None-Match')).toBe('W/"abc"')
  })

  it('drops the cache after a write request', async () => {
    const calls: Array<Headers> = []
    vi.stubGlobal(
      'fetch',
      vi.fn(async (_url: string, init?: RequestInit) => {
        calls.push(new Headers(init?.headers))
        return jsonResponse({ ok: true }, { etag: 'W/"v1"' })
      }),
    )
    const { apiGet, apiPost } = await import('../client')
    await apiGet('/api/settings')
    await apiPost('/api/settings-save', {})
    await apiGet('/api/settings')
    expect(calls.at(-1)?.get('If-None-Match')).toBeNull()
  })
})
