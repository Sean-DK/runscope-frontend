export const BASE = import.meta.env.VITE_API_BASE_URL ?? ''

type HttpMethod = 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE'

interface FetchOptions {
  method?: HttpMethod
  body?: unknown
}

export class ApiError extends Error {
  constructor(public status: number, message: string) {
    super(message)
    this.name = 'ApiError'
  }
}

export const fetchClient = async <T>(
  path: string,
  options: FetchOptions = {}
): Promise<T> => {
  const { method = 'GET', body } = options

  const res = await fetch(`${BASE}${path}`, {
    method,
    credentials: 'include', // send HttpOnly cookie on every request
    headers: body ? { 'Content-Type': 'application/json' } : undefined,
    body: body ? JSON.stringify(body) : undefined,
  })

  if (!res.ok) {
    const message = await res.text().catch(() => res.statusText)
    throw new ApiError(res.status, message)
  }

  // 204 No Content - return undefined cast to T
  if (res.status === 204) return undefined as T

  return res.json()
}

// Pulls a human-readable message out of an API error. The backend returns
// plain-string problems (e.g. 409 Conflict) as JSON-encoded strings.
export const apiErrorMessage = (err: unknown, fallback: string): string => {
  if (!(err instanceof ApiError) || err.status >= 500 || !err.message) return fallback
  try {
    const parsed = JSON.parse(err.message)
    return typeof parsed === 'string' && parsed.trim() ? parsed : fallback
  } catch {
    return err.message.trim().startsWith('<') ? fallback : err.message
  }
}

export class TimeoutError extends Error {
  constructor(ms: number) {
    super(`No answer after ${ms / 1000}s`)
    this.name = 'TimeoutError'
  }
}

// Rejects if the promise hasn't settled in time. The work itself carries on
// (native requests can't be cancelled); its result is just no longer waited for.
export const withTimeout = <T>(promise: Promise<T>, ms: number): Promise<T> =>
  new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => reject(new TimeoutError(ms)), ms)
    promise.then(
      (v) => { clearTimeout(timer); resolve(v) },
      (e) => { clearTimeout(timer); reject(e) },
    )
  })

