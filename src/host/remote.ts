/**
 * The Remote controller exposing balance readings to the browser.
 *
 * The controller is the only thing a browser can reach. It never returns a
 * credential: a reading carries the amount or allowance, the outcome, and a
 * console link.
 */

import type { Context } from '@deepseek-ai/cordis'
import { Remote, TypertRemoteService } from '@deepseek-ai/dsh-typert-protocol'
import type {
  BalanceView,
  PromotionsPayload,
  ProviderEntry,
  SchedulePayload,
  StatusView,
  TestCredentialsResult,
  WireCapabilities,
} from '../shared/types.ts'
import { testQwenPlanCredentials } from './providers/qwen-token-plan.ts'

/**
 * Apply the protocol's `@Remote` marker to a method without decorator syntax.
 * Keeping this explicit preserves erasable TypeScript syntax so Node 24 can
 * execute the source directly without decorator transforms.
 */
function markRemote<T extends object>(
  prototype: T,
  method: keyof T & string,
  options?: { mode?: 'stream' },
): (instance: T) => void {
  const initializers: Array<(this: T) => void> = []
  const context = {
    kind: 'method' as const,
    name: method,
    private: false,
    static: false,
    access: {
      has: (obj: T) => method in obj,
      get: (obj: T) => obj[method],
    },
    metadata: {},
    addInitializer(initializer: (this: T) => void) {
      initializers.push(initializer)
    },
  }
  const decorated = prototype[method] as (...args: never[]) => unknown
  if (options) {
    ;(Remote as (opts: { mode?: 'stream' }) => (fn: unknown, ctx: unknown) => void)(options)(
      decorated,
      context,
    )
  } else {
    ;(Remote as (fn: unknown, ctx: unknown) => void)(decorated, context)
  }
  return (instance: T) => {
    for (const initializer of initializers) initializer.call(instance)
  }
}

/** Balance readings for the current conversation's provider. */
export class BalanceController extends TypertRemoteService {
  static readonly __applyRemoteMarkers: ReadonlyArray<(instance: BalanceController) => void> = [
    markRemote(BalanceController.prototype, 'capabilities'),
    markRemote(BalanceController.prototype, 'balance'),
    markRemote(BalanceController.prototype, 'list'),
    markRemote(BalanceController.prototype, 'testCredentials'),
    markRemote(BalanceController.prototype, 'status'),
    markRemote(BalanceController.prototype, 'schedule'),
    markRemote(BalanceController.prototype, 'promotions'),
    markRemote(BalanceController.prototype, 'defaultProvider'),
    markRemote(BalanceController.prototype, 'refresh'),
    markRemote(BalanceController.prototype, 'watch', { mode: 'stream' }),
  ]

  constructor(ctx: Context) {
    super(ctx, 'balanceController', { namespace: 'balance' })
    for (const apply of BalanceController.__applyRemoteMarkers) apply(this)
  }

  /** Advertise the wire capabilities this Host supports. */
  async capabilities(): Promise<WireCapabilities> {
    return { modelScoped: true }
  }

  /** Read one provider's balance. */
  async balance(provider: string, model?: string): Promise<BalanceView> {
    return await this.ctx.modelAllowance.read(provider, { model })
  }

  /** List the providers this installation can read, for the card's switcher. */
  async list(): Promise<ProviderEntry[]> {
    return await this.ctx.modelAllowance.list()
  }

  /** Walk a provider's credential chain against the live endpoints. */
  async testCredentials(
    accessKeyId: string,
    secretAccessKey: string,
  ): Promise<TestCredentialsResult> {
    return await testQwenPlanCredentials({ accessKeyId, secretAccessKey })
  }

  /** Read one provider's platform status. */
  async status(provider: string): Promise<StatusView> {
    return await this.ctx.modelAllowance.status(provider)
  }

  /** The pricing schedule a provider meters by, when it publishes one. */
  async schedule(provider: string): Promise<SchedulePayload | null> {
    return this.ctx.modelAllowance.schedule(provider)
  }

  /** The model-scoped usage promotions a vendor declares, when it has any. */
  async promotions(provider: string): Promise<PromotionsPayload | null> {
    return await this.ctx.modelAllowance.promotions(provider)
  }

  /** The provider a session with no model selection would use. */
  async defaultProvider(): Promise<{ provider?: string }> {
    return { provider: this.ctx.modelAllowance.defaultProvider() }
  }

  /** Force a fresh reading, bypassing the cache and backoff. */
  async refresh(provider: string, model?: string): Promise<BalanceView> {
    return await this.ctx.modelAllowance.read(provider, { force: true, model, bypassBackoff: true })
  }

  /** Stream balance readings for one provider and model until the stream ends. */
  async *watch(
    provider: string,
    model: string | undefined,
    signal: AbortSignal,
  ): AsyncGenerator<BalanceView> {
    const service = this.ctx.modelAllowance
    const queue: BalanceView[] = []
    let wake: (() => void) | undefined
    const notify = (): void => {
      wake?.()
      wake = undefined
    }
    const unsubscribe = service.subscribe(provider, model, (view) => {
      queue.push(view)
      notify()
    })
    const release = service.track(provider, model)
    const abort = () => notify()
    signal.addEventListener('abort', abort, { once: true })
    let opening: BalanceView | undefined
    try {
      opening = await service.read(provider, { model })
      yield opening
      while (!signal.aborted) {
        if (queue.length > 0) {
          const next = queue.shift()
          if (next === undefined) continue
          if (next === opening) continue
          if (
            opening?.updatedAt !== undefined &&
            next.updatedAt !== undefined &&
            next.updatedAt <= opening.updatedAt
          ) {
            continue
          }
          yield next
          continue
        }
        await new Promise<void>((resolve) => {
          wake = resolve
        })
      }
    } finally {
      unsubscribe()
      release()
      signal.removeEventListener('abort', abort)
    }
  }
}
