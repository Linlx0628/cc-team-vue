/**
 * 极简 Markdown 渲染（站内公告/通知正文用）。
 *
 * 只支持：标题、无序/有序列表、引用、代码块、行内代码、加粗、链接、换行。
 * 所有文本先做 HTML 转义，链接只允许 http/https/mailto 与站内绝对路径，避免注入。
 */

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
}

function safeUrl(url: string): string {
  const value = url.trim()
  if (/^(https?:|mailto:|\/)/i.test(value)) return escapeHtml(value)
  return '#'
}

function inline(text: string): string {
  let out = escapeHtml(text)
  out = out.replace(/`([^`]+)`/g, (_, code: string) => `<code>${code}</code>`)
  out = out.replace(/\*\*([^*]+)\*\*/g, (_, bold: string) => `<strong>${bold}</strong>`)
  out = out.replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, (_, label: string, url: string) => {
    const href = safeUrl(url)
    return href === '#' ? label : `<a href="${href}" target="_blank" rel="noreferrer">${label}</a>`
  })
  return out
}

export function renderMarkdownLite(input: string): string {
  const lines = String(input ?? '')
    .replace(/\r\n/g, '\n')
    .split('\n')
  const html: string[] = []
  let list: 'ul' | 'ol' | null = null
  let listItems: string[] = []
  let paragraph: string[] = []
  let code: string[] | null = null

  const flushParagraph = () => {
    if (!paragraph.length) return
    html.push(`<p>${paragraph.map(inline).join('<br>')}</p>`)
    paragraph = []
  }
  const flushList = () => {
    if (!list) return
    html.push(`<${list}>${listItems.map((item) => `<li>${inline(item)}</li>`).join('')}</${list}>`)
    list = null
    listItems = []
  }

  for (const line of lines) {
    if (code) {
      if (/^```/.test(line)) {
        html.push(`<pre><code>${escapeHtml(code.join('\n'))}</code></pre>`)
        code = null
      } else {
        code.push(line)
      }
      continue
    }
    if (/^```/.test(line)) {
      flushParagraph()
      flushList()
      code = []
      continue
    }
    if (!line.trim()) {
      flushParagraph()
      flushList()
      continue
    }
    const heading = /^(#{1,6})\s+(.*)$/.exec(line)
    if (heading) {
      flushParagraph()
      flushList()
      const level = heading[1].length
      html.push(`<h${level}>${inline(heading[2])}</h${level}>`)
      continue
    }
    const ordered = /^\s*\d+[.)]\s+(.*)$/.exec(line)
    if (ordered) {
      flushParagraph()
      if (list !== 'ol') {
        flushList()
        list = 'ol'
      }
      listItems.push(ordered[1])
      continue
    }
    const bullet = /^\s*[-*]\s+(.*)$/.exec(line)
    if (bullet) {
      flushParagraph()
      if (list !== 'ul') {
        flushList()
        list = 'ul'
      }
      listItems.push(bullet[1])
      continue
    }
    if (/^\s*>\s?/.test(line)) {
      flushParagraph()
      flushList()
      html.push(`<blockquote>${inline(line.replace(/^\s*>\s?/, ''))}</blockquote>`)
      continue
    }
    flushList()
    paragraph.push(line)
  }
  flushParagraph()
  flushList()
  if (code) html.push(`<pre><code>${escapeHtml(code.join('\n'))}</code></pre>`)
  return html.join('\n')
}
