import { describe, expect, it } from 'vitest'

import { adaptMyRequests } from '../adapters'

describe('adaptMyRequests', () => {
  it('keeps quota-mode rows, reasoning effort, and token summaries', () => {
    const out = adaptMyRequests({
      enabled: true,
      billingMode: 'quota',
      items: [
        {
          id: 7,
          at: '2026-12-17T02:00:00Z',
          profile: 'p1',
          profileName: '方案一',
          model: 'glm-5',
          protocol: 'anthropic',
          client: 'claude-cli',
          turnKind: 'main',
          pointsMode: false,
          reasoningEffort: 'xhigh',
          inputTokens: 1000,
          outputTokens: 200,
          cacheReadTokens: 50,
          cacheCreationTokens: 10,
          weightedTokens: 1210,
          durationMs: 900,
        },
      ],
      total: 1,
      hasMore: false,
      summary: { requests: 1, inputTokens: 1000, outputTokens: 200, points: 0 },
      retentionDays: 90,
    })

    expect(out.billingMode).toBe('quota')
    expect(out.enabled).toBe(true)
    expect(out.summary).toEqual({
      points: 0,
      billingWeightedTokens: 0,
      requests: 1,
      inputTokens: 1000,
      outputTokens: 200,
    })
    expect(out.items[0]).toMatchObject({
      reasoningEffort: 'xhigh',
      pointsMode: false,
      profileName: '方案一',
      inputTokens: 1000,
      outputTokens: 200,
    })
  })

  it('keeps point-mode effort and billing fields', () => {
    const out = adaptMyRequests({
      enabled: true,
      billingMode: 'points',
      items: [{ id: 1, at: '2026-12-17T02:00:00Z', pointsMode: true, reasoningEffort: 'max', points: 1.5 }],
      summary: { requests: 1, points: 1.5, billingWeightedTokens: 15000 },
    })
    expect(out.items[0].reasoningEffort).toBe('max')
    expect(out.items[0].pointsMode).toBe(true)
    expect(out.items[0].points).toBe(1.5)
  })
})
