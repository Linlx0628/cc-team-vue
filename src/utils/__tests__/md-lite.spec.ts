import { describe, expect, it } from 'vitest'

import { renderMarkdownLite } from '../md-lite'

describe('renderMarkdownLite', () => {
  it('renders headings, lists, bold, code and links', () => {
    const html = renderMarkdownLite(
      '## 公告\n\n- 第一项 **加粗**\n- `code`\n\n[文档](https://example.com)',
    )
    expect(html).toContain('<h2>公告</h2>')
    expect(html).toContain('<li>第一项 <strong>加粗</strong></li>')
    expect(html).toContain('<li><code>code</code></li>')
    expect(html).toContain('href="https://example.com"')
  })

  it('escapes raw html and drops unsafe links', () => {
    const html = renderMarkdownLite('<script>alert(1)</script>\n\n[bad](javascript:alert(1))')
    expect(html).not.toContain('<script>')
    expect(html).toContain('&lt;script&gt;')
    expect(html).toContain('bad')
    expect(html).not.toContain('javascript:')
  })

  it('renders fenced code blocks as escaped pre', () => {
    const html = renderMarkdownLite('```\n<b>x</b>\n```')
    expect(html).toContain('<pre><code>&lt;b&gt;x&lt;/b&gt;</code></pre>')
  })
})
