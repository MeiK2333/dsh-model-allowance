import * as React from 'react'
import type { ProviderEntry } from '../../shared/types.ts'
import { currentModelFor, providerModelGroup } from '../models.ts'
import { lookupCatalogReader, lookupSessionFace } from '../namespace.ts'
import type {
  CatalogModel,
  ClientContext,
  HoverModelState,
  ModelCatalog,
  ModelCatalogBundle,
  ModelListState,
  ModelSelectionProjection,
  PromoTipState,
  Translator,
} from '../types.ts'
import { describe } from './use-balance-stream.ts'

const CATALOG_TTL_MS = 60 * 1000

export interface UseModelCatalogArgs {
  ctx: ClientContext
  t: Translator
  sessionId: string | undefined
  activeProvider: string | null
  entryOf: (route: string | null) => ProviderEntry | undefined
  selection: ModelSelectionProjection | undefined
}

/**
 * The Host's model catalog, the list the switch button offers, and the
 * switch itself, with the effort flyout's hover state.
 */
export function useModelCatalog({
  ctx,
  t,
  sessionId,
  activeProvider,
  entryOf,
  selection,
}: UseModelCatalogArgs): ModelCatalogBundle {
  const [modelList, setModelList] = React.useState<CatalogModel[]>([])
  const [modelListRoute, setModelListRoute] = React.useState<string | null>(null)
  const [catalogProvider, setCatalogProvider] = React.useState<string | null>(null)
  const [modelListState, setModelListState] = React.useState<ModelListState>('idle')
  const [modelError, setModelError] = React.useState<string | null>(null)
  const [modelMenuOpen, setModelMenuOpen] = React.useState(false)
  const [hoverModel, setHoverModel] = React.useState<HoverModelState | null>(null)
  const hoverModelTimer = React.useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
  const [promoTip, setPromoTip] = React.useState<PromoTipState | null>(null)
  const [switchingModel, setSwitchingModel] = React.useState<string | null>(null)
  const modelWrapRef = React.useRef<HTMLSpanElement | null>(null)
  const catalogRef = React.useRef<{ value: ModelCatalog | null; at: number }>({
    value: null,
    at: 0,
  })

  const showModels = React.useCallback(
    (catalog: ModelCatalog | null) => {
      const routes = [activeProvider, ...(entryOf(activeProvider)?.modelRoutes ?? [])]
      const group = providerModelGroup(catalog, routes)
      const models = group?.models ?? []
      setCatalogProvider(group?.provider ?? null)
      setModelListRoute(activeProvider)
      setModelList(models)
      setModelListState(models.length > 0 ? 'ready' : 'empty')
    },
    [activeProvider, entryOf],
  )

  React.useEffect(() => {
    if (!modelMenuOpen) return undefined
    let cancelled = false
    ;(async () => {
      const reader = lookupCatalogReader(ctx)
      if (reader === undefined) {
        setModelListState('error')
        setModelError(t('model.unavailable'))
        return
      }
      const cached = catalogRef.current
      if (cached.value !== null && Date.now() - cached.at < CATALOG_TTL_MS) {
        if (!cancelled) showModels(cached.value)
        return
      }
      setModelListState('loading')
      try {
        const result = await reader.catalog()
        if (cancelled) return
        if (!result?.ok) {
          const err = result?.error
          const errText =
            typeof err === 'object' && err !== null
              ? 'message' in err && typeof err.message === 'string'
                ? err.message
                : 'code' in err && typeof err.code === 'string'
                  ? err.code
                  : ''
              : typeof err === 'string'
                ? err
                : ''
          setModelListState('error')
          setModelError(t('model.loadFailed', { error: errText }))
          return
        }
        catalogRef.current = { value: result.value, at: Date.now() }
        showModels(result.value)
      } catch (error) {
        if (cancelled) return
        setModelListState('error')
        setModelError(t('model.loadFailed', { error: describe(error) }))
      }
    })()
    return () => {
      cancelled = true
    }
  }, [modelMenuOpen, ctx, t, showModels])

  React.useEffect(() => {
    if (!modelMenuOpen) return undefined
    const onPointerDown = (event: PointerEvent) => {
      const wrap = modelWrapRef.current
      if (wrap && event.target instanceof Node && wrap.contains(event.target)) return
      setModelMenuOpen(false)
    }
    document.addEventListener('pointerdown', onPointerDown, true)
    return () => {
      document.removeEventListener('pointerdown', onPointerDown, true)
    }
  }, [modelMenuOpen])

  const switchToModel = React.useCallback(
    async (model: CatalogModel, effort?: string): Promise<void> => {
      const face = lookupSessionFace(ctx)
      if (face === undefined || typeof face.selectModel !== 'function') {
        setModelError(t('model.unavailable'))
        return
      }
      if (typeof sessionId !== 'string' || sessionId === '') {
        setModelError(t('model.unavailable'))
        return
      }
      const targetProvider = catalogProvider ?? activeProvider
      if (targetProvider === null) {
        setModelError(t('model.unavailable'))
        return
      }
      setSwitchingModel(model.id)
      try {
        const result = await face.selectModel({
          sessionId,
          provider: targetProvider,
          model: model.id,
          ...(typeof effort === 'string' && effort !== '' ? { reasoningEffort: effort } : {}),
        })
        if (!result?.ok) {
          const err = result?.error
          const errText =
            typeof err === 'object' && err !== null
              ? 'message' in err && typeof err.message === 'string'
                ? err.message
                : 'code' in err && typeof err.code === 'string'
                  ? err.code
                  : ''
              : typeof err === 'string'
                ? err
                : ''
          setModelError(t('model.failed', { error: errText }))
          return
        }
        setModelError(null)
        setModelMenuOpen(false)
      } catch (error) {
        console.error('[model-allowance] switching the model failed', { error })
        setModelError(t('model.failed', { error: describe(error) }))
      } finally {
        setSwitchingModel(null)
      }
    },
    [ctx, sessionId, activeProvider, catalogProvider, t],
  )

  const showEffortFlyout = React.useCallback((model: CatalogModel, top: number) => {
    clearTimeout(hoverModelTimer.current)
    setHoverModel({ model, top })
  }, [])
  const scheduleEffortFlyoutClose = React.useCallback((id: string) => {
    clearTimeout(hoverModelTimer.current)
    hoverModelTimer.current = setTimeout(() => {
      setHoverModel((current) => (current?.model?.id === id ? null : current))
    }, 150)
  }, [])
  const keepEffortFlyout = React.useCallback(() => {
    clearTimeout(hoverModelTimer.current)
  }, [])

  const showPromoTip = React.useCallback(
    (model: CatalogModel, event: React.MouseEvent<HTMLElement>) => {
      const wrap = modelWrapRef.current
      if (!wrap) return
      const chip = event.currentTarget.getBoundingClientRect()
      const wrapRect = wrap.getBoundingClientRect()
      setPromoTip({
        model,
        bottom: wrapRect.bottom - chip.top + 6,
        right: wrapRect.right - chip.right,
      })
    },
    [],
  )
  const hidePromoTip = React.useCallback(() => {
    setPromoTip(null)
  }, [])

  const toggleModelMenu = React.useCallback(() => {
    setModelError(null)
    clearTimeout(hoverModelTimer.current)
    setHoverModel(null)
    setPromoTip(null)
    setModelMenuOpen((value) => !value)
  }, [])

  const modelProvider = catalogProvider ?? activeProvider
  const currentModel = currentModelFor(selection, modelProvider)
  const shownModelList = modelListRoute === activeProvider ? modelList : []
  const shownModelListState: ModelListState =
    modelListRoute === activeProvider ? modelListState : 'loading'

  return {
    modelMenuOpen,
    setModelMenuOpen,
    modelWrapRef,
    shownModelList,
    shownModelListState,
    modelError,
    setModelError,
    currentModel,
    switchingModel,
    hoverModel,
    showEffortFlyout,
    scheduleEffortFlyoutClose,
    keepEffortFlyout,
    promoTip,
    showPromoTip,
    hidePromoTip,
    toggleModelMenu,
    switchToModel,
  }
}
