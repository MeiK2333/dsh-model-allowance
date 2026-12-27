import * as React from 'react'
import type { ProviderEntry } from '../../shared/types.ts'
import { pickName } from '../locales.ts'
import { getBalanceApi } from '../namespace.ts'

/** Whether one directory entry stands for a provider route. */
export function entryCovers(
  entry: { route: string; aliases?: readonly string[] } | null | undefined,
  route: string | null | undefined,
): boolean {
  if (entry === undefined || entry === null || typeof route !== 'string') return false
  if (entry.route === route) return true
  return Array.isArray(entry.aliases) && entry.aliases.includes(route)
}

export interface ProviderDirectoryState {
  available: ProviderEntry[]
  defaultProvider: string | null
  entryOf: (route: string | null) => ProviderEntry | undefined
  nameOf: (route: string | null) => string
}

/**
 * The Host's provider directory, the installation's default provider, and
 * the helpers that name and match a route from directory metadata.
 */
export function useProviderDirectory(selected: string | null): ProviderDirectoryState {
  const [directory, setDirectory] = React.useState<ProviderEntry[]>([])
  const [defaultProvider, setDefaultProvider] = React.useState<string | null>(null)

  React.useEffect(() => {
    let cancelled = false
    ;(async () => {
      try {
        const api = await getBalanceApi()
        if (!api || typeof api.list !== 'function') return
        const result = await api.list()
        if (cancelled || !result.ok) return
        setDirectory(result.value)
      } catch (error) {
        console.error('[model-allowance] listing providers failed', { error })
      }
    })()
    return () => {
      cancelled = true
    }
  }, [])

  React.useEffect(() => {
    if (selected !== null) return undefined
    let cancelled = false
    ;(async () => {
      try {
        const api = await getBalanceApi()
        if (!api || typeof api.defaultProvider !== 'function') return
        const result = await api.defaultProvider()
        if (cancelled || result?.ok !== true) return
        const provider = result.value?.provider
        if (typeof provider === 'string' && provider !== '') setDefaultProvider(provider)
      } catch (error) {
        console.error('[model-allowance] reading the default provider failed', { error })
      }
    })()
    return () => {
      cancelled = true
    }
  }, [selected])

  const available = directory.filter((entry) => entry.configured)

  const entryOf = React.useCallback(
    (route: string | null) => directory.find((entry) => entryCovers(entry, route)),
    [directory],
  )

  const nameOf = React.useCallback(
    (route: string | null) => pickName(entryOf(route), route ?? ''),
    [entryOf],
  )

  return { available, defaultProvider, entryOf, nameOf }
}
