/**
 * The mounted `balance` namespace and inject-free Remote lookups.
 */
import type { BalanceRemoteApi, CatalogReader, ClientContext, SessionRemoteFace } from './types.ts'

let balanceNamespace: BalanceRemoteApi | null = null
let settleBalanceNamespace!: (value: BalanceRemoteApi | null) => void

const balanceNamespaceReady = new Promise<BalanceRemoteApi | null>((resolve) => {
  settleBalanceNamespace = resolve
})

/** Resolve the balance namespace, or null when the mount failed. */
export async function getBalanceApi(): Promise<BalanceRemoteApi | null> {
  if (balanceNamespace) return balanceNamespace
  return await balanceNamespaceReady
}

/**
 * Look up a Remote namespace without requiring it to be injected.
 *
 * DSH 0.4 moved Remote namespace keys from `remote.<name>` to `remote:<name>`,
 * while 0.2/0.3 still use the dot form. Checking the colon key first serves
 * both releases cleanly.
 */
export function lookupRemote<T>(ctx: ClientContext, name: string): T | undefined {
  try {
    return (ctx.get?.(`remote:${name}`) ?? ctx.get?.(`remote.${name}`)) as T | undefined
  } catch {
    return undefined
  }
}

/** Look the namespace up without requiring it to be injected. */
export function lookupBalanceNamespace(ctx: ClientContext): BalanceRemoteApi | undefined {
  return lookupRemote<BalanceRemoteApi>(ctx, 'balance')
}

/** Publish the mounted namespace and release every waiting component. */
export function setBalanceNamespace(value: BalanceRemoteApi | null): BalanceRemoteApi | null {
  balanceNamespace = value
  settleBalanceNamespace(value)
  return value
}

let modelSupport: boolean | undefined

/** Forget the namespace when the plugin instance is disposed. */
export function resetBalanceNamespace(): void {
  balanceNamespace = null
  modelSupport = undefined
}

/** The Host's Session face, looked up without requiring it to be injected. */
export function lookupSessionFace(ctx: ClientContext): SessionRemoteFace | undefined {
  const face = lookupRemote<SessionRemoteFace>(ctx, 'session')
  if (face !== undefined) return face
  return ctx.remote?.session
}

/** The Host's model catalog reader, looked up without requiring an injection. */
export function lookupCatalogReader(ctx: ClientContext): CatalogReader | undefined {
  const models = lookupRemote<CatalogReader>(ctx, 'models')
  if (typeof models?.catalog === 'function') return models
  const session = lookupSessionFace(ctx)
  const modelCatalog = session?.modelCatalog
  return typeof modelCatalog === 'function'
    ? { catalog: () => modelCatalog.call(session) }
    : undefined
}

/** Whether this Host accepts the optional model argument. */
export async function supportsModel(api: BalanceRemoteApi | null): Promise<boolean> {
  if (modelSupport !== undefined) return modelSupport
  if (typeof api?.capabilities !== 'function') {
    modelSupport = false
    return modelSupport
  }
  try {
    const result = await api.capabilities()
    modelSupport = result?.ok === true && result.value?.modelScoped === true
  } catch {
    modelSupport = false
  }
  return modelSupport
}
