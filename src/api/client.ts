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

function csrfToken(): string | undefined {
  const match = document.cookie.match(/(?:^|; )tm_csrf=([^;]+)/)
  return match ? decodeURIComponent(match[1]) : undefined
}

export async function apiFetch<T>(path: string, init: RequestInit = {}): Promise<T> {
  const headers = new Headers(init.headers)
  headers.set('Accept', 'application/json')
  if (init.body && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json')
  }

  const method = (init.method ?? 'GET').toUpperCase()
  if (method !== 'GET' && method !== 'HEAD') {
    const token = csrfToken()
    if (token) headers.set('X-CSRF-Token', token)
  }

  const response = await fetch(path, { credentials: 'include', ...init, headers })
  if (!response.ok) {
    let code = `http_${response.status}`
    let message = response.statusText
    try {
      const body = (await response.json()) as {
        error?: { code?: string; message?: string }
        code?: string
        message?: string
      }
      code = body.error?.code ?? body.code ?? code
      message = body.error?.message ?? body.message ?? message
    } catch {
      // non-JSON error body: keep status-based code
    }
    throw new ApiError(response.status, code, message)
  }
  if (response.status === 204) return undefined as T
  return (await response.json()) as T
}

export function getHealth(): Promise<Health> {
  return apiFetch<Health>('/health')
}
