/**
 * Provider platform status.
 *
 * A reading is cached per source, not per route: the two DeepSeek routes share
 * one status page, and asking twice must not mean fetching twice.
 */

import type { Context } from '@deepseek-ai/cordis'
import { errorMessage } from '../shared/time.ts'
import type { StatusState, StatusView } from '../shared/types.ts'
import { findAdapter } from './providers/index.ts'
import type { StatusSource } from './providers/shared.ts'

export type { StatusView }

const DEFAULT_TTL_MS = 60 * 1000
const DEFAULT_FAILURE_TTL_MS = 30 * 1000
const DEFAULT_TIMEOUT_MS = 8 * 1000
const MAX_PAGE_BYTES = 2 * 1024 * 1024

export interface StatusServiceOptions {
  ttlMs?: number
  failureTtlMs?: number
  timeoutMs?: number
}

interface StatusReading {
  state: StatusState
  summary?: string
  url?: string
  updatedAt?: number
  error?: string
}

interface CacheEntry {
  view: StatusReading
  at: number
  failed: boolean
}

/** Host-side status readings, keyed by source endpoint. */
export class StatusService {
  readonly ctx: Context
  readonly ttlMs: number
  readonly failureTtlMs: number
  readonly timeoutMs: number
  readonly cache = new Map<string, CacheEntry>()
  readonly inflight = new Map<string, Promise<StatusReading>>()

  constructor({ ctx, options = {} }: { ctx: Context; options?: StatusServiceOptions }) {
    this.ctx = ctx
    this.ttlMs = options.ttlMs ?? DEFAULT_TTL_MS
    this.failureTtlMs = options.failureTtlMs ?? DEFAULT_FAILURE_TTL_MS
    this.timeoutMs = options.timeoutMs ?? DEFAULT_TIMEOUT_MS
  }

  /** Read one provider's platform status. */
  async read(provider: string): Promise<StatusView> {
    const source = findAdapter(provider)?.status
    if (source === undefined) return { provider, state: 'unknown' }
    try {
      const view = await this.#readSource(source)
      return { ...view, provider }
    } catch (error) {
      return { provider, state: 'unknown', url: source.url, error: errorMessage(error) }
    }
  }

  async #readSource(source: StatusSource): Promise<StatusReading> {
    const cached = this.cache.get(source.endpoint)
    if (cached) {
      const ttl = cached.failed ? this.failureTtlMs : this.ttlMs
      if (Date.now() - cached.at < ttl) return cached.view
    }
    const pending = this.inflight.get(source.endpoint)
    if (pending) return await pending
    const request = this.#query(source)
      .then((view) => {
        this.cache.set(source.endpoint, { view, at: Date.now(), failed: false })
        return view
      })
      .catch((error: unknown): StatusReading => {
        const view: StatusReading = {
          state: 'unknown',
          url: source.url,
          error: errorMessage(error),
          updatedAt: Date.now(),
        }
        this.cache.set(source.endpoint, { view, at: Date.now(), failed: true })
        return view
      })
      .finally(() => {
        this.inflight.delete(source.endpoint)
      })
    this.inflight.set(source.endpoint, request)
    return await request
  }

  async #query(source: StatusSource): Promise<StatusReading> {
    const timeout = AbortSignal.timeout(this.timeoutMs)
    const response = await fetch(source.endpoint, {
      headers: { accept: 'application/json, text/html;q=0.9' },
      signal: timeout,
    })
    if (!response.ok) throw new Error(`HTTP ${response.status}`)
    const declared = Number(response.headers?.get?.('content-length'))
    if (Number.isFinite(declared) && declared > MAX_PAGE_BYTES) {
      throw new Error('status page too large')
    }
    const text = await response.text()
    if (text.length > MAX_PAGE_BYTES) throw new Error('status page too large')
    let json: unknown
    const contentType = response.headers?.get?.('content-type') ?? ''
    if (contentType.includes('json')) {
      try {
        json = JSON.parse(text)
      } catch {
        // A body that claims JSON and is not: the parser decides what that means.
      }
    }
    const parsed = source.parse({ text, json, response })
    if (parsed === null || typeof parsed !== 'object' || typeof parsed.state !== 'string') {
      throw new Error('status source returned no state')
    }
    return {
      state: parsed.state,
      ...(typeof parsed.summary === 'string' && parsed.summary !== ''
        ? { summary: parsed.summary }
        : {}),
      url: source.url,
      updatedAt: Date.now(),
    }
  }
}
