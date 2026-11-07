import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'

import { useSessionStore } from '@/stores/session'

function jsonResponse(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json' },
  })
}

describe('session store', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
  })

  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('starts signed out', () => {
    const store = useSessionStore()
    expect(store.status).toBe('unknown')
    expect(store.authenticated).toBe(false)
    expect(store.username).toBe('')
  })

  it('signs in and out', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => jsonResponse(200, { ok: true })),
    )
    const store = useSessionStore()
    await store.signIn('admin')
    expect(store.authenticated).toBe(true)
    expect(store.username).toBe('admin')

    await store.signOut()
    expect(store.authenticated).toBe(false)
    expect(store.username).toBe('')
  })

  it('keeps the error message when the password is rejected', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () =>
        jsonResponse(401, { error: { code: 'invalid_password', message: '密码错误，请重试' } }),
      ),
    )
    const store = useSessionStore()
    await expect(store.signIn('bad')).rejects.toBeTruthy()
    expect(store.authenticated).toBe(false)
    expect(store.error).toContain('密码错误')
  })

  it('bootstrap marks anonymous on 401', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => jsonResponse(401, { error: 'unauthorized' })),
    )
    const store = useSessionStore()
    await store.bootstrap()
    expect(store.status).toBe('anonymous')
  })
})
