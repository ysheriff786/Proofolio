export class ApiError extends Error {
  status: number
  code: string
  extra: Record<string, unknown>

  constructor(status: number, code: string, message: string, extra: Record<string, unknown> = {}) {
    super(message)
    this.name = 'ApiError'
    this.status = status
    this.code = code
    this.extra = extra
  }
}

const API_BASE = ((import.meta.env.VITE_API_URL as string | undefined) ?? '').replace(/\/$/, '')

type Body = Record<string, unknown> | unknown[] | FormData | undefined

export function apiUrl(path: string): string {
  return `${API_BASE}${path}`
}

async function request<T>(method: string, path: string, body?: Body): Promise<T> {
  const headers: Record<string, string> = { Accept: 'application/json' }
  let payload: BodyInit | undefined
  if (body instanceof FormData) {
    payload = body
  } else if (body !== undefined) {
    headers['Content-Type'] = 'application/json'
    payload = JSON.stringify(body)
  }

  let response: Response
  try {
    response = await fetch(apiUrl(path), { method, headers, body: payload, credentials: 'include' })
  } catch {
    throw new ApiError(0, 'network_error', 'Could not reach the Proofolio API. Check that the backend is running.')
  }

  if (response.status === 204) return undefined as T

  const contentType = response.headers.get('content-type') || ''
  if (!response.ok) {
    let code = 'request_failed'
    let message = `Request failed (${response.status}).`
    let extra: Record<string, unknown> = {}
    if (contentType.includes('application/json')) {
      try {
        const data = await response.json()
        const detail = data?.detail
        if (detail && typeof detail === 'object') {
          code = typeof detail.code === 'string' ? detail.code : code
          message = typeof detail.message === 'string' ? detail.message : message
          extra = detail as Record<string, unknown>
        } else if (typeof detail === 'string') {
          message = detail
        }
      } catch {
        // keep generic message
      }
    }
    if (response.status === 401 && !path.startsWith('/api/auth/') && !path.startsWith('/api/admin/auth/')) {
      window.dispatchEvent(new Event('proofolio:unauthorized'))
    }
    throw new ApiError(response.status, code, message, extra)
  }

  if (contentType.includes('application/json')) return (await response.json()) as T
  return (await response.blob()) as T
}

export const api = {
  get: <T>(path: string) => request<T>('GET', path),
  post: <T>(path: string, body?: Body) => request<T>('POST', path, body),
  put: <T>(path: string, body?: Body) => request<T>('PUT', path, body),
  patch: <T>(path: string, body?: Body) => request<T>('PATCH', path, body),
  delete: <T = void>(path: string) => request<T>('DELETE', path),
}

export function errorMessage(error: unknown): string {
  if (error instanceof ApiError) return error.message
  if (error instanceof Error) return error.message
  return 'Something went wrong. Please try again.'
}
