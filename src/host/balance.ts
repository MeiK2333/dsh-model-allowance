/**
 * The balance service: credential resolution, provider queries, caching, and
 * the refresh triggers.
 *
 * The service is Host-only. It is the single place that holds a provider
 * credential, so a browser never sees one.
 */

import type { Context } from '@deepseek-ai/cordis'
import { errorMessage } from '../shared/time.ts'
import type { BalanceView, ProviderEntry } from '../shared/types.ts'
import { createRouteCredentialResolver, type RouteCredentialResolver } from './credentials.ts'
import {
  aliasesOf,
  findAdapter,
  KIND_AMOUNT,
  KIND_QUOTA,
  PROVIDER_ADAPTERS,
  type ProviderAdapter,
} from './providers/index.ts'
import { displayOf, readEndpointAdapter } from './providers/shared.ts'

/** Default lifetime of one cached reading, in milliseconds. */
const DEFAULT_TTL_MS = 5 * 60 * 1000

/** The colour a vendor without a declared brand colour is drawn in. */
const NEUTRAL_COLOR = '#6b7280'

/** Timeout for one provider request, in milliseconds. */
const REQUEST_TIMEOUT_MS = 15 * 1000

/** The consecutive-failure count from which force reads are throttled. */
const BACKOFF_MIN_FAILURES = 2

/** Upper bound of the exponential backoff window, in milliseconds. */
const MAX_BACKOFF_MS = 30 * 60 * 1000

function roundAmount(value: number): number {
  return Math.round(value * 10000) / 10000
}

function roundPercent(value: number): number {
  return Math.round(value * 100) / 100
}

function keyOf(route: string, model: string | undefined): string {
  return typeof model === 'string' && model !== '' ? `${route}\u0000${model}` : route
}

function withTimeout<T>(promise: Promise<T>, signal: AbortSignal): Promise<T> {
  if (signal.aborted) return Promise.reject(signal.reason)
  return new Promise((resolve, reject) => {
    const onAbort = () => reject(signal.reason)
    signal.addEventListener('abort', onAbort, { once: true })
    promise.then(
      (value) => {
        signal.removeEventListener('abort', onAbort)
        resolve(value)
      },
      (error) => {
        signal.removeEventListener('abort', onAbort)
        reject(error)
      },
    )
  })
}

interface CacheEntry {
  view: BalanceView
  at: number
  failures?: number
  failedAt?: number
}

function nextFailureState(
  prior: { failures?: number; failedAt?: number } | undefined,
  view: BalanceView,
): { failures: number; failedAt?: number } {
  if (view.status === 'failed') {
    const failures = (prior?.failures ?? 0) + 1
    return { failures, failedAt: Date.now() }
  }
  if (view.status === 'ready') return { failures: 0 }
  return { failures: prior?.failures ?? 0, failedAt: prior?.failedAt }
}

function largestWindowMove(view: BalanceView, before: BalanceView): number | undefined {
  const previous = new Map(
    (Array.isArray(before.windows) ? before.windows : [])
      .filter(
        (window): window is typeof window & { remainingPercent: number } =>
          typeof window.remainingPercent === 'number',
      )
      .map((window) => [window.id, window.remainingPercent]),
  )
  let largest: number | undefined
  for (const window of Array.isArray(view.windows) ? view.windows : []) {
    const was = previous.get(window.id)
    if (was === undefined || typeof window.remainingPercent !== 'number') continue
    const delta = roundPercent(window.remainingPercent - was)
    if (largest === undefined || Math.abs(delta) > Math.abs(largest)) largest = delta
  }
  return largest
}

function withConsumption(view: BalanceView, before: BalanceView): BalanceView {
  if (view.status !== 'ready' || before.status !== 'ready') return view
  if (view.kind === KIND_AMOUNT) {
    if (typeof view.amount !== 'number' || typeof before.amount !== 'number') return view
    return {
      ...view,
      consumption: {
        kind: 'amount',
        delta: roundAmount(view.amount - before.amount),
        at: Date.now(),
      },
    }
  }
  const moved = largestWindowMove(view, before)
  if (moved !== undefined) {
    return { ...view, consumption: { kind: 'percent', delta: roundPercent(moved), at: Date.now() } }
  }
  if (typeof view.percent !== 'number' || typeof before.percent !== 'number') return view
  return {
    ...view,
    consumption: {
      kind: 'percent',
      delta: roundPercent(view.percent - before.percent),
      at: Date.now(),
    },
  }
}

export interface BalanceServiceOptions {
  ttlMs?: number
  requestTimeoutMs?: number
}

export interface ReadBalanceOptions {
  force?: boolean
  model?: string
  bypassBackoff?: boolean
}

export type BalanceListener = (view: BalanceView) => void

/** Host-side balance readings, keyed by provider route. */
export class BalanceService {
  readonly ctx: Context
  readonly resolveCredential: (ref: string) => Promise<string | undefined>
  readonly ttlMs: number
  readonly requestTimeoutMs: number
  readonly routeCredentials: RouteCredentialResolver
  readonly cache = new Map<string, CacheEntry>()
  readonly lastPublished = new Map<string, BalanceView>()
  readonly inflight = new Map<string, Promise<BalanceView>>()
  readonly listeners = new Map<string, Set<BalanceListener>>()

  constructor({
    ctx,
    resolveCredential,
    options = {},
  }: {
    ctx: Context
    resolveCredential: (ref: string) => Promise<string | undefined>
    options?: BalanceServiceOptions
  }) {
    this.ctx = ctx
    this.resolveCredential = resolveCredential
    this.ttlMs = options.ttlMs ?? DEFAULT_TTL_MS
    this.requestTimeoutMs = options.requestTimeoutMs ?? REQUEST_TIMEOUT_MS
    this.routeCredentials = createRouteCredentialResolver({ ctx, resolveCredential })
  }

  #key(route: string, model: string | undefined): string {
    const adapter = findAdapter(route)
    return adapter?.modelScoped === true ? keyOf(route, model) : route
  }

  #backoffMs(failures: number): number {
    return Math.min(this.ttlMs * 2 ** (failures - 1), MAX_BACKOFF_MS)
  }

  /** Read one provider's balance, reusing a fresh cached reading. */
  async read(route: string, options: ReadBalanceOptions = {}): Promise<BalanceView> {
    const model =
      typeof options.model === 'string' && options.model !== '' ? options.model : undefined
    const key = this.#key(route, model)
    const cached = this.cache.get(key)
    if (!options.force && cached && Date.now() - cached.at < this.ttlMs) {
      return cached.view
    }
    if (
      options.force &&
      !options.bypassBackoff &&
      cached &&
      (cached.failures ?? 0) >= BACKOFF_MIN_FAILURES &&
      cached.failedAt !== undefined &&
      Date.now() - cached.failedAt < this.#backoffMs(cached.failures ?? 0)
    ) {
      return cached.view
    }
    const pending = this.inflight.get(key)
    if (pending) return await pending

    const request = this.#query(route, model)
      .then((view) => {
        const anchor = this.lastPublished.get(key)
        const published = anchor ? withConsumption(view, anchor) : view
        const prior = this.cache.get(key)
        this.cache.set(key, { view, at: Date.now(), ...nextFailureState(prior, view) })
        if (view.status === 'ready') this.lastPublished.set(key, view)
        else this.lastPublished.delete(key)
        this.#publish(key, published)
        return published
      })
      .finally(() => {
        this.inflight.delete(key)
      })
    this.inflight.set(key, request)
    return await request
  }

  /** The cached reading, without refreshing it. */
  peek(route: string, model?: string): BalanceView | undefined {
    return this.cache.get(this.#key(route, model))?.view
  }

  /** Drop one provider's cached reading so the next read refetches. */
  invalidate(route: string, model?: string): void {
    const key = this.#key(route, model)
    this.cache.delete(key)
    this.lastPublished.delete(key)
  }

  /** List every route this installation can read, with display metadata. */
  async available(): Promise<ProviderEntry[]> {
    const host = this.#hostRoutes()
    const routes: ProviderEntry[] = []
    for (const adapter of PROVIDER_ADAPTERS) {
      const aliases = aliasesOf(adapter)
      for (const route of adapter.routes) {
        routes.push({
          route,
          configured: await this.#configured(adapter, route, host),
          ...displayOf(adapter),
          ...(adapter.modelRoutes === undefined ? {} : { modelRoutes: adapter.modelRoutes }),
          ...(aliases.length === 0 ? {} : { aliases }),
        })
      }
    }
    for (const [route, name] of host ?? []) {
      if (routes.some((entry) => entry.route === route || entry.aliases?.includes(route))) continue
      routes.push({
        route,
        configured: true,
        name: { zh: name, en: name },
        color: NEUTRAL_COLOR,
      })
    }
    return routes
  }

  #hostRoutes(): Map<string, string> | undefined {
    const llm = typeof this.ctx.get === 'function' ? this.ctx.get('llm') : undefined
    if (typeof llm?.listProviders !== 'function') return undefined
    const routes = new Map<string, string>()
    try {
      for (const info of llm.listProviders() ?? []) {
        if (!info || typeof info.id !== 'string' || info.id === '') continue
        routes.set(info.id, typeof info.name === 'string' && info.name !== '' ? info.name : info.id)
      }
    } catch {
      // A harness that cannot answer knows no routes; the plugin's own registry still stands.
    }
    return routes
  }

  async #configured(
    adapter: ProviderAdapter,
    route: string,
    host: Map<string, string> | undefined,
  ): Promise<boolean> {
    if (adapter.service !== undefined) {
      const service =
        typeof this.ctx.get === 'function'
          ? (this.ctx.get as (name: string) => unknown)(adapter.service)
          : undefined
      return service !== undefined
    }
    if (host !== undefined) {
      return host.has(route) || (adapter.modelRoutes ?? []).some((alias) => host.has(alias))
    }
    return (await this.routeCredentials.resolve(route, adapter)) !== undefined
  }

  /** Drop every cached reading. */
  invalidateAll(): void {
    this.cache.clear()
    this.lastPublished.clear()
  }

  /** Subscribe to readings for one provider route and model. */
  subscribe(route: string, listener: BalanceListener): () => void
  subscribe(route: string, model: string | undefined, listener: BalanceListener): () => void
  subscribe(
    route: string,
    modelOrListener: string | BalanceListener | undefined,
    listener?: BalanceListener,
  ): () => void {
    let key: string
    let callback = listener
    if (typeof modelOrListener === 'function') {
      callback = modelOrListener
      key = this.#key(route, undefined)
    } else {
      key = this.#key(route, modelOrListener)
    }
    if (typeof callback !== 'function') {
      throw new TypeError('a balance subscriber must be a function')
    }
    let set = this.listeners.get(key)
    if (!set) {
      set = new Set()
      this.listeners.set(key, set)
    }
    set.add(callback)
    return () => {
      set?.delete(callback)
      if (set && set.size === 0) this.listeners.delete(key)
    }
  }

  #publish(key: string, view: BalanceView): void {
    for (const listener of this.listeners.get(key) ?? []) {
      try {
        listener(view)
      } catch (error) {
        console.error('[model-allowance] listener failed', { key, error })
      }
    }
  }

  async #query(route: string, model: string | undefined): Promise<BalanceView> {
    const adapter = findAdapter(route)
    if (!adapter) {
      return { provider: route, status: 'unsupported', kind: KIND_QUOTA }
    }
    const hit = adapter.readWithEnv
      ? undefined
      : await this.routeCredentials.resolve(route, adapter)
    if (!adapter.readWithEnv && hit === undefined) {
      return {
        provider: route,
        status: 'unconfigured',
        kind: adapter.kind,
        consoleUrl: adapter.consoleUrl,
        ...(adapter.setupUrl === undefined ? {} : { setupUrl: adapter.setupUrl }),
      }
    }
    const timeout = AbortSignal.timeout(this.requestTimeoutMs)
    const signal = timeout
    try {
      const view = adapter.readWithEnv
        ? await withTimeout(
            adapter.readWithEnv({ route, apiKey: hit?.value, ctx: this.ctx, signal, model }),
            signal,
          )
        : await readEndpointAdapter(adapter, {
            route,
            apiKey: hit === undefined ? '' : hit.value,
            signal,
            model,
          })
      return {
        ...view,
        consoleUrl: view.consoleUrl ?? adapter.consoleUrl,
        ...(view.status === 'unconfigured' && adapter.setupUrl !== undefined
          ? { setupUrl: adapter.setupUrl }
          : {}),
        updatedAt: Date.now(),
      }
    } catch (error) {
      if (timeout.aborted) {
        return {
          provider: route,
          status: 'failed',
          kind: adapter.kind,
          error: 'timeout',
          consoleUrl: adapter.consoleUrl,
        }
      }
      return {
        provider: route,
        status: 'failed',
        kind: adapter.kind,
        error: errorMessage(error),
        consoleUrl: adapter.consoleUrl,
      }
    }
  }
}
