import { mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { describe, expect, it } from 'vitest'

import { adaptMyUsage } from '@/api/adapters'
import type { MyPreferredProfiles } from '@/api/types'

import PreferredSection from '../sections/PreferredSection.vue'

const preferredPayload = {
  selfSelect: true,
  anthropic: { suffix: '', name: '', active: true },
  plans: {
    anthropic: [
      {
        suffix: 'p1',
        name: '方案一',
        protocol: 'anthropic',
        active: true,
        pointsEligible: true,
        inPeak: true,
        // 额度池字段仍会下发（额度池模式复用同一列表），但点数模式不应展示。
        limit: 1_000_000,
        userLimit: 0,
        quotaPoolLabel: '池A',
        pointPeak: 1.2,
        pointOffPeak: 0.6,
        pointDefault: { peak: 1.2, offPeak: 0.6, set: true },
        modelRates: [
          { model: 'claude-sonnet', peak: 1.5, offPeak: 0.8 },
          { model: 'glm-4.6', peak: 2, offPeak: 1 },
        ],
        pointCap: { scope: 'user', points: 500, period: 'week' },
      },
      {
        suffix: 'p2',
        name: '方案二',
        protocol: 'anthropic',
        active: true,
        pointsEligible: true,
        inPeak: false,
        limit: 1_000_000,
        userLimit: 0,
        pointDefault: { peak: 0, offPeak: 0, set: false },
      },
    ],
  },
}

function preferred(): MyPreferredProfiles {
  const usage = adaptMyUsage('points', {}, { preferred: preferredPayload })
  return usage.preferredProfiles as MyPreferredProfiles
}

function mountSection(pointsMode: boolean) {
  setActivePinia(createPinia())
  return mount(PreferredSection, { props: { preferred: preferred(), pointsMode } })
}

function rowText(wrapper: ReturnType<typeof mountSection>, suffix: string): string {
  const row = wrapper
    .findAll('tbody tr')
    .find((tr) => tr.find('.mono-sm').exists() && tr.text().includes(suffix))
  if (!row) throw new Error(`row ${suffix} not rendered`)
  return row.text()
}

describe('PreferredSection in points mode', () => {
  it('lists per-model point rates and marks the active period', () => {
    const wrapper = mountSection(true)
    const text = rowText(wrapper, 'p1')
    expect(text).toContain('claude-sonnet')
    expect(text).toContain('峰 ×1.50')
    expect(text).toContain('谷 ×0.80')
    expect(text).toContain('glm-4.6')
    expect(text).toContain('峰 ×2.00')
    // 方案级默认只对未单独配置的模型生效，排在模型行之后。
    expect(text).toContain('其他模型')
    expect(text).toContain('峰 ×1.20')
    expect(text).toContain('谷 ×0.60')
    // p1 处于高峰：峰侧重、谷侧弱。
    const now = wrapper.findAll('.pref-rate-now').map((el) => el.text())
    expect(now).toContain('峰 ×1.50')
    expect(now).toContain('峰 ×2.00')
    expect(now).toContain('峰 ×1.20')
    expect(now).not.toContain('谷 ×0.80')
  })

  it('shows — when a plan has neither model rates nor a default', () => {
    const text = rowText(mountSection(true), 'p2')
    expect(text).not.toContain('其他模型')
    expect(text).not.toContain('×')
  })

  it('shows the effective point cap instead of the unused pool limit', () => {
    const text = rowText(mountSection(true), 'p1')
    expect(text).toContain('500 点/周 · 个人')
    expect(text).not.toContain('1.0M/天')
    expect(text).not.toContain('额度池')
    expect(rowText(mountSection(true), 'p2')).toContain('不限')
  })
})

describe('PreferredSection in quota-pool mode', () => {
  it('keeps the pool limit, pool label and flat peak/off-peak rates', () => {
    const text = rowText(mountSection(false), 'p1')
    expect(text).toContain('额度池：池A')
    expect(text).toContain('1.0M/天 · 池')
    expect(text).not.toContain('claude-sonnet')
    expect(text).not.toContain('点/周')
    // 未下发 peak/offPeak 时沿用 ×1 兜底。
    expect(text).toContain('峰 ×1.00')
  })
})
