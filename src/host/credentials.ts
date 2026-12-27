/**
 * Credential discovery for provider routes.
 *
 * The chain, most authoritative first:
 *  1. the route profile's `apiKeyEnv`, read through the settings service;
 *  2. the catalog's native authentication env names, from the llm directory.
 *
 * When the harness names the route, those two answers are authoritative and
 * the adapter's own table is not consulted. Only a route the harness does not
 * know falls through to the adapter's `credentialRefs`.
 */

import type { Context } from '@deepseek-ai/cordis'

/** How long one directory-and-settings snapshot is trusted. */
const SNAPSHOT_TTL_MS = 30_000

interface DirectoryEntry {
  settingsNs?: string
  settingsPath?: readonly (string | number)[]
  nativeAuthEnv: readonly string[]
}

interface HarnessSnapshot {
  directory: Map<string, DirectoryEntry>
  profiles: Map<string, unknown>
}

export interface RouteCredentialResolver {
  resolve(
    route: string,
    adapter: { credentialRefs?: readonly string[] },
  ): Promise<{ ref: string; value: string } | undefined>
}

/** Walk a settings path into a plain value. */
function walkPath(value: unknown, path: readonly (string | number)[]): unknown {
  let current = value
  for (const segment of path) {
    if (current === null || typeof current !== 'object') return undefined
    current = (current as Record<string | number, unknown>)[segment]
  }
  return current
}

/** Read the harness's provider directory and live settings once. */
function readHarnessSnapshot(ctx: Context): HarnessSnapshot {
  const directory = new Map<string, DirectoryEntry>()
  const profiles = new Map<string, unknown>()
  const llm = typeof ctx.get === 'function' ? ctx.get('llm') : undefined
  const settings = typeof ctx.get === 'function' ? ctx.get('settings') : undefined
  try {
    const entries =
      typeof llm?.listConfigurableProviders === 'function' ? llm.listConfigurableProviders() : []
    for (const entry of entries ?? []) {
      if (!entry || typeof entry.provider !== 'string') continue
      directory.set(entry.provider, {
        settingsNs: typeof entry.settingsNs === 'string' ? entry.settingsNs : undefined,
        settingsPath: Array.isArray(entry.settingsPath) ? entry.settingsPath : undefined,
        nativeAuthEnv: Array.isArray(entry.nativeAuth?.env)
          ? entry.nativeAuth.env.filter(
              (ref): ref is string => typeof ref === 'string' && ref !== '',
            )
          : [],
      })
    }
    const rows = typeof settings?.describe === 'function' ? settings.describe() : []
    for (const row of rows ?? []) {
      if (row && typeof row.ns === 'string') profiles.set(row.ns, row.value)
    }
  } catch {
    // A harness seam that is not mounted, or throws, is simply absent here.
  }
  return { directory, profiles }
}

/** Create the per-route credential resolver for one balance service. */
export function createRouteCredentialResolver({
  ctx,
  resolveCredential,
}: {
  ctx: Context
  resolveCredential: (ref: string) => Promise<string | undefined>
}): RouteCredentialResolver {
  let snapshot: HarnessSnapshot | undefined
  let readAt = 0

  const harness = (): HarnessSnapshot => {
    if (snapshot !== undefined && Date.now() - readAt < SNAPSHOT_TTL_MS) return snapshot
    snapshot = readHarnessSnapshot(ctx)
    readAt = Date.now()
    return snapshot
  }

  function candidateRefs(route: string, adapter: { credentialRefs?: readonly string[] }): string[] {
    const refs: string[] = []
    const seen = new Set<string>()
    const push = (ref: unknown): void => {
      if (typeof ref !== 'string' || ref === '' || seen.has(ref)) return
      seen.add(ref)
      refs.push(ref)
    }
    const { directory, profiles } = harness()
    const entry = directory.get(route)
    if (entry !== undefined) {
      if (entry.settingsNs !== undefined && entry.settingsPath !== undefined) {
        const profile = walkPath(profiles.get(entry.settingsNs), entry.settingsPath)
        if (profile !== null && typeof profile === 'object') {
          push((profile as Record<string, unknown>).apiKeyEnv)
        }
      }
      for (const ref of entry.nativeAuthEnv) push(ref)
      return refs
    }
    for (const ref of adapter.credentialRefs ?? []) push(ref)
    return refs
  }

  return {
    async resolve(route, adapter) {
      for (const ref of candidateRefs(route, adapter)) {
        const value = await resolveCredential(ref)
        if (typeof value === 'string' && value !== '') return { ref, value }
      }
      return undefined
    },
  }
}
