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

/** Look the namespace up without requiring it to be injected. */
export function lookupBalanceNamespace(ctx: ClientContext): BalanceRemoteApi | undefined {
  try {
    return ctx.get?.('remote.balance') as BalanceRemoteApi | undefined
  } catch {
    return undefined
  }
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
  try {
    const face = ctx.get?.('remote.session') as SessionRemoteFace | undefined
    if (face !== undefined) return face
  } catch {
    // The property read below is the fallback.
  }
  return ctx.remote?.session
}

/** The Host's model catalog reader, looked up without requiring an injection. */
export function lookupCatalogReader(ctx: ClientContext): CatalogReader | undefined {
  try {
    const models = ctx.get?.('remote.models') as CatalogReader | undefined
    if (typeof models?.catalog === 'function') return models
  } catch {
    // The Session face below is the fallback.
  }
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
