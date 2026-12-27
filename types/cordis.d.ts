/**
 * Host services and cross-session events this plugin reads through Cordis.
 *
 * The packages that provide them augment the context at runtime; these
 * declarations give TypeScript the exact shape the plugin relies on without
 * adding runtime dependencies.
 */
import '@deepseek-ai/cordis'
import type { ModelAllowanceService } from '../src/host/index.ts'

export interface TimerService {
  interval(callback: () => void, delay: number): () => void
}

export interface CredentialsService {
  resolve(ref: string): Promise<{ value?: string; source?: string } | undefined>
  readRecord?(
    key: string,
  ): Promise<{ kind?: string; payload?: Record<string, unknown> } | undefined>
}

export interface DeepSeekAccountService {
  getBalance(request: Record<string, unknown>): Promise<
    | {
        status: string
        value?: unknown[]
        bonusWallets?: unknown[]
      }
    | undefined
  >
}

export interface ConfigurableProviderInfo {
  provider?: string
  displayName?: string
  settingsNs?: string
  settingsPath?: readonly (string | number)[]
  nativeAuth?: { env?: readonly unknown[] }
}

declare module '@deepseek-ai/cordis' {
  interface Context {
    /** `cordis-plugin-timer` (DSH 0.3). */
    timer?: TimerService
    /** Standard timer service (DSH 0.4+). */
    'std:timer'?: TimerService
    /** `dsh-credentials`, injected by this plugin. */
    credentials?: CredentialsService
    /** Optional installation default, read through `ctx.get`. */
    agentDefaultModel?: {
      currentSelection(): { provider?: string; model?: string } | undefined
    }
    /** Optional Host service behind the DeepSeek account route. */
    deepseekAccount?: DeepSeekAccountService
    /** Optional settings service used for credential discovery. */
    settings?: {
      describe(): Array<{ ns: string; value?: unknown }> | undefined
    }
    /** Optional provider directory used for credential discovery. */
    llm?: {
      listConfigurableProviders?(): ConfigurableProviderInfo[] | undefined
      /** The routes this installation has configured, with their names. */
      listProviders?(): Array<{ id: string; name?: string }> | undefined
    }
    /** Registered by this plugin's own service class. */
    modelAllowance: ModelAllowanceService
  }

  interface Events {
    'session/event'(session: unknown, event: { type: string }): void
  }
}
