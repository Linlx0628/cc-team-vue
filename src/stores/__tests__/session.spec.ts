import { beforeEach, describe, expect, it } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'

import { useSessionStore } from '@/stores/session'

describe('session store', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
  })

  it('starts signed out', () => {
    const store = useSessionStore()
    expect(store.authenticated).toBe(false)
    expect(store.username).toBe('')
  })

  it('signs in and out', () => {
    const store = useSessionStore()
    store.signIn('admin')
    expect(store.authenticated).toBe(true)
    expect(store.username).toBe('admin')

    store.signOut()
    expect(store.authenticated).toBe(false)
    expect(store.username).toBe('')
  })
})
