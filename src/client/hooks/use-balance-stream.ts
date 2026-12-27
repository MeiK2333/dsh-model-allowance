import * as React from 'react'
import { errorMessage } from '../../shared/time.ts'
import type { BalanceView, StatusView } from '../../shared/types.ts'
import { getBalanceApi, supportsModel } from '../namespace.ts'
import type { BalanceRemoteApi, ClientContext, RemoteStreamHandle } from '../types.ts'

/** The message of a thrown value. */
export function describe(error: unknown): string {
  return errorMessage(error)
}

/** Read one provider's status and always settle on a displayable result. */
export async function readProviderStatus(provider: string): Promise<StatusView> {
  try {
    const api = await getBalanceApi()
    if (!api || typeof api.status !== 'function') {
      return { provider, state: 'unknown', error: 'status API unavailable' }
    }
    const result = await api.status(provider)
    if (!result.ok) {
      const error =
        typeof result.error === 'object' &&
        result.error !== null &&
        'message' in result.error &&
        typeof result.error.message === 'string'
          ? result.error.message
          : typeof result.error === 'string'
            ? result.error
            : 'status reading failed'
      return { provider, state: 'unknown', error }
    }
    return result.value
  } catch (error) {
    console.error('[model-allowance] reading provider status failed', { provider, error })
    return { provider, state: 'unknown', error: describe(error) }
  }
}

export interface UseBalanceStreamArgs {
  activeProvider: string | null
  activeModel: string | undefined
  ctx: ClientContext
  setView: React.Dispatch<React.SetStateAction<BalanceView | null>>
  setLoading: React.Dispatch<React.SetStateAction<boolean>>
}

/**
 * Subscribe to the provider's balance reading: the Host's stream when it
 * offers one, one unary read when it does not.
 */
export function useBalanceStream({
  activeProvider,
  activeModel,
  ctx,
  setView,
  setLoading,
}: UseBalanceStreamArgs): void {
  React.useEffect(() => {
    if (!activeProvider) {
      setView(null)
      setLoading(false)
      return
    }
    let cancelled = false
    let handle: RemoteStreamHandle<BalanceView> | undefined
    setLoading(true)

    const readOnce = async (api: BalanceRemoteApi, model: string | undefined): Promise<void> => {
      try {
        let result = await api.balance(activeProvider, model)
        if (!result.ok && model !== undefined) {
          result = await api.balance(activeProvider, undefined)
        }
        if (cancelled) return
        if (!result.ok) {
          const detail =
            typeof result.error === 'object' &&
            result.error !== null &&
            'message' in result.error &&
            typeof result.error.message === 'string'
              ? result.error.message
              : typeof result.error === 'string'
                ? result.error
                : 'balance reading failed'
          throw new Error(detail)
        }
        setView(result.value)
      } catch (error) {
        console.error('[model-allowance] reading failed', {
          provider: activeProvider,
          model,
          error,
        })
        if (!cancelled) {
          setView({
            provider: activeProvider,
            status: 'failed',
            kind: 'quota',
            error: errorMessage(error),
          })
        }
      } finally {
        if (!cancelled) setLoading(false)
      }
    }

    ;(async () => {
      const api = await getBalanceApi()
      if (cancelled) return
      if (!api) {
        setView({
          provider: activeProvider,
          status: 'failed',
          kind: 'quota',
          error: 'balance namespace unavailable',
        })
        setLoading(false)
        return
      }
      const readModel = (await supportsModel(api)) ? activeModel : undefined
      if (cancelled) return

      const remote = ctx.remote
      if (typeof remote?.$stream === 'function' && typeof api.watch === 'function') {
        const watch = api.watch
        try {
          handle = remote.$stream({
            name: 'balance',
            open: (signal) => watch(activeProvider, readModel, signal),
            ended: () => new Error('balance stream ended'),
          })
        } catch (error) {
          console.error('[model-allowance] opening the reading stream failed', { error })
          handle = undefined
        }
        if (handle) {
          let received = false
          try {
            for await (const item of handle) {
              if (cancelled) return
              const frame = item?.value
              if (frame === undefined) continue
              received = true
              setView(frame)
              setLoading(false)
              item?.accept?.()
            }
          } catch (error) {
            if (!cancelled) {
              console.error('[model-allowance] reading stream failed', {
                provider: activeProvider,
                error,
              })
            }
          } finally {
            if (!cancelled && !received) await readOnce(api, readModel)
          }
          return
        }
      }

      await readOnce(api, readModel)
    })()

    return () => {
      cancelled = true
      handle?.dispose?.()
    }
  }, [activeProvider, activeModel, ctx, setView, setLoading])
}
