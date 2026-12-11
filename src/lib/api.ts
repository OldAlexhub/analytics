import { useEffect, useState } from 'react'
import type { QueryResult, QuerySpec } from './types'

export class ApiError extends Error {
  status: number
  constructor(message: string, status: number) {
    super(message)
    this.status = status
  }
}

/**
 * Where the Compass server lives. Empty (the default) means the same site that
 * serves this app. Set VITE_API_URL in client/.env to the server's address,
 * e.g. https://compass-api.example.com, when the app is hosted separately.
 */
export const SERVER_URL = (import.meta.env.VITE_API_URL || '').trim().replace(/\/+$/, '').replace(/\/api$/, '')

/** The full address of an API path, e.g. apiUrl('/reports'). */
export const apiUrl = (path: string) => `${SERVER_URL}/api${path}`

const signedOutListeners = new Set<() => void>()
/** Called when any request finds the session has ended. */
export function onSignedOut(listener: () => void) {
  signedOutListeners.add(listener)
  return () => { signedOutListeners.delete(listener) }
}

export async function api<T>(path: string, options: { method?: string; body?: unknown; signal?: AbortSignal } = {}): Promise<T> {
  const hasBody = options.body !== undefined
  let res: Response
  try {
    res = await fetch(apiUrl(path), {
      method: options.method || (hasBody ? 'POST' : 'GET'),
      headers: hasBody ? { 'Content-Type': 'application/json' } : undefined,
      body: hasBody ? JSON.stringify(options.body) : undefined,
      credentials: 'include', // the session cookie, also when the server is on another site
      signal: options.signal,
    })
  } catch (error) {
    if ((error as Error).name === 'AbortError') throw error
    throw new ApiError('Cannot reach the Compass server. Check that it is running.', 0)
  }
  if (res.status === 401 && !path.startsWith('/auth/')) signedOutListeners.forEach((fn) => fn())
  const text = await res.text()
  let data: unknown
  try { data = text ? JSON.parse(text) : null } catch { data = null }
  if (!res.ok) {
    const message = (data as { error?: string } | null)?.error || `Something went wrong (${res.status}).`
    throw new ApiError(message, res.status)
  }
  return data as T
}

// ─── A small read cache: pages open instantly when you come back to them ───

interface Entry { data: unknown; at: number }
const cache = new Map<string, Entry>()
const inflight = new Map<string, Promise<unknown>>()

export function forget(prefix: string) {
  for (const key of cache.keys()) if (key.startsWith(prefix)) cache.delete(key)
}

export function peek<T>(key: string): T | undefined {
  return cache.get(key)?.data as T | undefined
}

function load<T>(key: string, loader: () => Promise<T>): Promise<T> {
  let pending = inflight.get(key) as Promise<T> | undefined
  if (!pending) {
    pending = loader().then((data) => {
      cache.set(key, { data, at: Date.now() })
      if (cache.size > 400) cache.delete(cache.keys().next().value as string) // oldest first
      return data
    })
    inflight.set(key, pending)
    pending.finally(() => inflight.delete(key)).catch(() => {})
  }
  return pending
}

export interface Resource<T> {
  data: T | undefined
  error: string | undefined
  loading: boolean
  /** True while new data loads over data already on screen. */
  refreshing: boolean
  reload: () => void
}

/**
 * Loads `key` once and shares it. Cached data shows at once (and quietly
 * refreshes when older than maxAgeMs). With keepPrevious, the last data stays
 * on screen (dimmed by the caller) while a changed key loads, so nothing jumps.
 */
export function useResource<T>(key: string | null, loader: () => Promise<T>, { maxAgeMs = 60_000, keepPrevious = false } = {}): Resource<T> {
  // What the last finished request for this hook returned.
  const [done, setDone] = useState<{ key: string | null; nonce: number; data?: T; error?: string }>({ key: null, nonce: 0 })
  const [nonce, setNonce] = useState(0)

  useEffect(() => {
    if (!key) return
    const hit = cache.get(key)
    if (hit && Date.now() - hit.at < maxAgeMs && nonce === 0) return
    let alive = true
    load(key, loader).then(
      (data) => { if (alive) setDone({ key, nonce, data }) },
      (error: Error) => { if (alive) setDone({ key, nonce, error: error.message }) },
    )
    return () => { alive = false }
    // The loader is derived from the key.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, nonce, maxAgeMs])

  const hit = key ? cache.get(key) : undefined
  const settled = done.key === key && done.nonce === nonce
  const sameKey = done.key === key
  const data = (settled ? done.data : undefined) ?? (hit?.data as T | undefined) ?? (sameKey || keepPrevious ? done.data : undefined)
  const loading = Boolean(key) && !settled && !hit
  return {
    data,
    error: settled ? done.error : undefined,
    loading,
    refreshing: loading && data !== undefined,
    reload: () => { if (key) cache.delete(key); setNonce((n) => n + 1) },
  }
}

export function useApi<T>(path: string | null, options: { maxAgeMs?: number; keepPrevious?: boolean } = {}) {
  return useResource<T>(path, () => api<T>(path as string), options)
}

/** Runs a query spec through the server (which caches results too). */
export function useQuery(spec: QuerySpec | null, { fresh = 0, keepPrevious = true } = {}) {
  const key = spec ? `query:${JSON.stringify(spec)}${fresh ? `:${fresh}` : ''}` : null
  return useResource<QueryResult>(key, () => api<QueryResult>('/query', { body: { spec, fresh: fresh > 0 } }), { maxAgeMs: 5 * 60_000, keepPrevious })
}

export async function downloadCsv(spec: QuerySpec, filename: string) {
  const res = await fetch(apiUrl('/query/csv'), {
    method: 'POST', credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ spec: { ...spec, limit: 50000 }, filename }),
  })
  if (!res.ok) {
    const data = await res.json().catch(() => null) as { error?: string } | null
    throw new ApiError(data?.error || 'The download failed.', res.status)
  }
  const blob = await res.blob()
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = `${filename.replace(/[^a-z0-9 _-]/gi, '').slice(0, 80) || 'export'}.csv`
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 2000)
}

// ─── Specs travel in links (Explore), so they must survive a URL ───

export function encodeSpec(spec: QuerySpec): string {
  const bytes = new TextEncoder().encode(JSON.stringify(spec))
  let binary = ''
  bytes.forEach((b) => { binary += String.fromCharCode(b) })
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
}

export function decodeSpec(text: string | null): QuerySpec | null {
  if (!text) return null
  try {
    const binary = atob(text.replace(/-/g, '+').replace(/_/g, '/'))
    const bytes = Uint8Array.from(binary, (c) => c.charCodeAt(0))
    const spec = JSON.parse(new TextDecoder().decode(bytes)) as QuerySpec
    return spec && typeof spec.table === 'string' ? spec : null
  } catch {
    return null
  }
}

export const exploreLink = (spec: QuerySpec, chart?: string) => `/explore?q=${encodeSpec(spec)}${chart ? `&chart=${chart}` : ''}`
