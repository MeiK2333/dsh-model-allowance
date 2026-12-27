/**
 * Client-side types for DSH plugin context, Remote faces, model catalog, and UI state.
 */
import type * as React from 'react'
import type {
  BalanceView,
  PromotionsPayload,
  ProviderEntry,
  SchedulePayload,
  StatusState,
  StatusView,
  TestCredentialsResult,
  WireCapabilities,
} from '../shared/types.ts'

/** Bound locale translator function. */
export type Translator = (key: string, params?: Record<string, unknown>) => string

/** Standard Remote RPC response envelope. */
export type RemoteResult<T> =
  | { ok: true; value: T }
  | { ok: false; error?: { message?: string; code?: string } | string | Error }

/** Mounted `balance` Remote namespace. */
export interface BalanceRemoteApi {
  capabilities?(): Promise<RemoteResult<WireCapabilities>>
  balance(provider: string, model?: string): Promise<RemoteResult<BalanceView>>
  refresh(provider: string, model?: string): Promise<RemoteResult<BalanceView>>
  list?(): Promise<RemoteResult<ProviderEntry[]>>
  status?(provider: string): Promise<RemoteResult<StatusView>>
  schedule?(provider: string): Promise<RemoteResult<SchedulePayload | null>>
  promotions?(provider: string): Promise<RemoteResult<PromotionsPayload | null>>
  defaultProvider?(): Promise<RemoteResult<{ provider?: string }>>
  testCredentials?(
    accessKeyId: string,
    secretAccessKey: string,
  ): Promise<RemoteResult<TestCredentialsResult>>
  watch?(
    provider: string,
    model: string | undefined,
    signal: AbortSignal,
  ): AsyncIterable<BalanceView>
}

/** Remote stream frame yielded by `ctx.remote.$stream`. */
export interface StreamFrame<T> {
  value?: T
  accept?: () => void
}

/** Handle returned by `ctx.remote.$stream`. */
export interface RemoteStreamHandle<T> extends AsyncIterable<StreamFrame<T>> {
  dispose?: () => void
}

/** Mounted `credentials` Remote namespace. */
export interface CredentialsRemoteApi {
  describe(
    refs: string[],
  ): Promise<
    RemoteResult<
      Record<string, { configured: boolean; source?: string; writable: boolean; masked?: string }>
    >
  >
  set(ref: string, value: string): Promise<RemoteResult<unknown>>
  unset(ref: string): Promise<RemoteResult<unknown>>
}

/** Reasoning effort entry in the Host model catalog. */
export interface CatalogEffort {
  id: string
  name?: string
}

/** Model entry in the Host model catalog. */
export interface CatalogModel {
  id: string
  name?: string
  reasoning?: {
    defaultEffort?: string
    efforts?: CatalogEffort[]
  }
}

/** Provider group in the Host model catalog. */
export interface CatalogGroup {
  id?: string
  models?: CatalogModel[]
}

/** Host model catalog document. */
export interface ModelCatalog {
  groups?: CatalogGroup[]
}

/** Mounted `session` Remote face. */
export interface SessionRemoteFace {
  selectModel?(params: {
    sessionId: string
    provider: string
    model: string
    reasoningEffort?: string
  }): Promise<RemoteResult<unknown>>
  modelCatalog?(): Promise<RemoteResult<ModelCatalog>>
}

/** Mounted `models` Remote namespace (or Session fallback). */
export interface CatalogReader {
  catalog(): Promise<RemoteResult<ModelCatalog>>
}

/** Minimal DSH client plugin context surface used by this plugin. */
export interface ClientContext {
  effect?(fn: () => (() => void) | undefined, label?: string): (() => void) | undefined
  locale?: {
    register(
      ns: string,
      dicts: { en: Record<string, string>; zh: Record<string, string> },
    ): () => void
    bind(ns: string): Translator
  }
  remote?: {
    $mount(info: {
      package: string
      descriptors: readonly object[]
    }): Promise<() => Promise<void> | void>
    $stream?<T>(options: {
      name: string
      open: (signal: AbortSignal) => AsyncIterable<T>
      ended: () => Error
    }): RemoteStreamHandle<T>
    session?: SessionRemoteFace
  }
  slots?: {
    inject(slot: string, callback: () => unknown): unknown
    register(
      options: { name: string; id: string; order: number; label?: () => string },
      component: (props: Record<string, unknown>) => React.ReactNode,
    ): unknown
  }
  get?(key: string): unknown
}

/** Session `modelSelection` projection shape. */
export interface ModelSelectionEntry {
  provider?: string
  model?: string
  reasoningEffort?: string
}

export interface ModelSelectionProjection {
  next?: ModelSelectionEntry | null
  lastUsed?: ModelSelectionEntry | null
}

/** Visual mark drawn for a provider route. */
export interface ProviderMark {
  icon?: string
  letter?: string
  color: string
}

/** Card-level platform status display state. */
export type StatusDisplayState = StatusState | 'loading' | 'unsupported'

/** Hovered model state for the reasoning effort flyout. */
export interface HoverModelState {
  model: CatalogModel
  top: number
}

/** Hovered promotion badge state for the tooltip. */
export interface PromoTipState {
  model: CatalogModel
  bottom: number
  right: number
}

/** State of the model list menu. */
export type ModelListState = 'idle' | 'loading' | 'ready' | 'empty' | 'error'

/** Bundle returned by `useModelCatalog`. */
export interface ModelCatalogBundle {
  modelMenuOpen: boolean
  setModelMenuOpen: React.Dispatch<React.SetStateAction<boolean>>
  modelWrapRef: React.RefObject<HTMLSpanElement | null>
  shownModelList: CatalogModel[]
  shownModelListState: ModelListState
  modelError: string | null
  setModelError?: React.Dispatch<React.SetStateAction<string | null>>
  currentModel: string | undefined
  switchingModel: string | null
  hoverModel: HoverModelState | null
  showEffortFlyout: (model: CatalogModel, top: number) => void
  scheduleEffortFlyoutClose: (id: string) => void
  keepEffortFlyout: () => void
  promoTip?: PromoTipState | null
  showPromoTip?: (model: CatalogModel, event: React.MouseEvent<HTMLElement>) => void
  hidePromoTip?: () => void
  toggleModelMenu: () => void
  switchToModel: (model: CatalogModel, effort?: string) => Promise<void>
}
