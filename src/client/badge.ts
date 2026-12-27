import * as React from 'react'
import { createElement as h, type ReactElement } from 'react'
import type {
  BalanceView,
  PromotionsPayload,
  SchedulePayload,
  StatusState,
  StatusView,
} from '../shared/types.ts'
import { BalancePanel } from './components/balance-panel.ts'
import {
  consumptionFreshAt,
  formatAmount,
  formatDelta,
  formatDuration,
  STATUS_REFRESH_MS,
} from './format.ts'
import { readProviderStatus, useBalanceStream } from './hooks/use-balance-stream.ts'
import { useDismiss } from './hooks/use-dismiss.ts'
import { useModelCatalog } from './hooks/use-model-catalog.ts'
import { entryCovers, useProviderDirectory } from './hooks/use-provider-directory.ts'
import { markOf } from './icons.ts'
import { getBalanceApi, lookupSessionFace, supportsModel } from './namespace.ts'
import { STYLES } from './styles.ts'
import type {
  ClientContext,
  ModelSelectionProjection,
  ProviderMark,
  StatusDisplayState,
  Translator,
} from './types.ts'
import { shortestWindow } from './windows.ts'

export { entryCovers }

/** Project a status reading onto the states the card can present. */
export function statusDisplayState(
  status: { state: StatusState; url?: string; error?: string } | null,
): StatusDisplayState {
  if (status === null) return 'loading'
  if (status.state === 'unknown' && !status.url && !status.error) return 'unsupported'
  return status.state
}

export interface BalanceBadgeProps {
  useProjection: (key: string) => ModelSelectionProjection | undefined
  ctx: ClientContext
  t: Translator
  sessionId?: string
}

/**
 * The badge and its detail popover.
 *
 * The read states the verification harness addresses by hook-slot index —
 * the reading, the open state, the panel root, the clock, and the switcher
 * strip's measured width — stay declared here, in this order.
 */
export function BalanceBadge(props: BalanceBadgeProps): ReactElement | null {
  const { useProjection, ctx, t } = props

  const selection = useProjection('modelSelection')
  const selected = selection?.next?.provider ?? selection?.lastUsed?.provider ?? null
  const selectedModel = selection?.next?.model ?? selection?.lastUsed?.model ?? undefined
  const selectedEffort =
    selection?.next?.reasoningEffort ?? selection?.lastUsed?.reasoningEffort ?? undefined
  const sessionId = props.sessionId

  const [rawView, setView] = React.useState<BalanceView | null>(null)
  const [loading, setLoading] = React.useState(false)
  const [open, setOpen] = React.useState(false)
  const [refreshing, setRefreshing] = React.useState(false)
  const rootRef = React.useRef<HTMLDivElement | null>(null)
  const [now, setNow] = React.useState(() => Date.now())
  const [picked, setPicked] = React.useState<string | null>(null)
  const [menuOpen, setMenuOpen] = React.useState(false)
  const [providerStatus, setProviderStatus] = React.useState<StatusView | null>(null)
  const [schedule, setSchedule] = React.useState<SchedulePayload | null>(null)
  const lastModelProvider = React.useRef<string | null>(null)

  React.useEffect(() => {
    if (open) return
    setPicked(null)
    setMenuOpen(false)
  }, [open])

  const [stripWidth, setStripWidth] = React.useState(0)
  const stripRef = React.useRef<HTMLDivElement | null>(null)
  const [promotions, setPromotions] = React.useState<PromotionsPayload | null>(null)

  const { available, defaultProvider, entryOf, nameOf } = useProviderDirectory(selected)
  const provider = selected ?? defaultProvider

  const activeProvider = picked ?? provider
  const inUse = activeProvider === provider || entryOf(provider)?.route === activeProvider
  const activeModel = inUse ? selectedModel : undefined
  const switchLabel = t(inUse ? 'detail.switchModelHere' : 'detail.switchModelThere', {
    name: nameOf(activeProvider),
  })
  const view = rawView?.provider === activeProvider ? rawView : null
  const showingDifference = consumptionFreshAt(view?.consumption, now)

  React.useEffect(() => {
    if (!open && !showingDifference) return
    setNow(Date.now())
    const timer = setInterval(() => setNow(Date.now()), 1000)
    return () => clearInterval(timer)
  }, [open, showingDifference])

  React.useEffect(() => {
    if (!activeProvider) return undefined
    let cancelled = false
    const readStatus = async () => {
      const status = await readProviderStatus(activeProvider)
      if (!cancelled) setProviderStatus(status)
    }
    void readStatus()
    const timer = setInterval(readStatus, STATUS_REFRESH_MS)
    return () => {
      cancelled = true
      clearInterval(timer)
    }
  }, [activeProvider])

  React.useEffect(() => {
    if (!activeProvider) return undefined
    let cancelled = false
    const readSchedule = async () => {
      try {
        const api = await getBalanceApi()
        if (!api || typeof api.schedule !== 'function') return
        const result = await api.schedule(activeProvider)
        if (!cancelled && result.ok) setSchedule(result.value)
      } catch (error) {
        console.error('[model-allowance] reading the pricing schedule failed', { error })
      }
    }
    const readPromotions = async () => {
      try {
        const api = await getBalanceApi()
        if (!api || typeof api.promotions !== 'function') return
        const result = await api.promotions(activeProvider)
        if (!cancelled && result.ok) setPromotions(result.value)
      } catch (error) {
        console.error('[model-allowance] reading the usage promotions failed', { error })
      }
    }
    void readSchedule()
    void readPromotions()
    return () => {
      cancelled = true
    }
  }, [activeProvider])

  useBalanceStream({ activeProvider, activeModel, ctx, setView, setLoading })

  const catalog = useModelCatalog({ ctx, t, sessionId, activeProvider, entryOf, selection })

  useDismiss({
    open,
    rootRef,
    modelMenuOpen: catalog.modelMenuOpen,
    setOpen,
    setModelMenuOpen: catalog.setModelMenuOpen,
  })

  const selectionKey = `${provider ?? ''}\u0000${selectedModel ?? ''}`
  React.useEffect(() => {
    if (lastModelProvider.current === selectionKey) return
    lastModelProvider.current = selectionKey
    setPicked(null)
  })

  const refresh = React.useCallback(async () => {
    if (!activeProvider) return
    setRefreshing(true)
    try {
      const api = await getBalanceApi()
      if (!api) return
      const readModel = (await supportsModel(api)) ? activeModel : undefined
      let result = await api.refresh(activeProvider, readModel)
      if (!result.ok && readModel !== undefined) {
        result = await api.refresh(activeProvider, undefined)
      }
      if (result.ok) setView(result.value)
      const status = await readProviderStatus(activeProvider)
      setProviderStatus(status)
    } catch (error) {
      console.error('[model-allowance] refresh failed', {
        provider: activeProvider,
        model: activeModel,
        error,
      })
    } finally {
      setRefreshing(false)
    }
  }, [activeProvider, activeModel])

  const markFor = (route: string | null): ProviderMark => markOf(entryOf(route), route ?? '')

  const sessionFace = lookupSessionFace(ctx)
  const canSwitch =
    typeof sessionId === 'string' &&
    sessionId !== '' &&
    sessionFace !== undefined &&
    typeof sessionFace.selectModel === 'function'

  const label = React.useMemo(() => {
    if (!provider) return ''
    if (!view) return t('badge.loading')
    if (view.status === 'ready') {
      if (view.kind === 'amount' && typeof view.amount === 'number') {
        return t('badge.amount', { amount: formatAmount(view.amount, view.currency) })
      }
      const windows = Array.isArray(view.windows) ? view.windows : []
      const exhausted = windows.some(
        (window) => typeof window.remainingPercent === 'number' && window.remainingPercent <= 0,
      )
      const percent = exhausted ? 0 : (shortestWindow(windows)?.remainingPercent ?? view.percent)
      if (typeof percent === 'number') {
        return t('badge.quotaPercent', { percent: Math.round(percent) })
      }
      if (typeof view.remainingMs === 'number') {
        return t('badge.quotaDuration', {
          duration: formatDuration(view.remainingMs, t),
        })
      }
      if (typeof view.remaining === 'number' && typeof view.total === 'number') {
        return t('badge.quotaRatio', { remaining: view.remaining, total: view.total })
      }
      if (typeof view.remaining === 'number') {
        return t('badge.quotaRatio', { remaining: view.remaining, total: '—' })
      }
      return t('badge.noData')
    }
    if (view.status === 'unsupported') {
      const name = nameOf(activeProvider)
      return t('badge.unsupportedWithName', { name })
    }
    if (view.status === 'unconfigured') return t('badge.unconfigured')
    return t('badge.failed')
  }, [view, provider, activeProvider, nameOf, t])

  if (!provider) return null

  const currentStatus = providerStatus?.provider === activeProvider ? providerStatus : null
  const serviceState = statusDisplayState(currentStatus)

  return h(
    'div',
    {
      ref: rootRef,
      className: 'dsh-model-allowance-root',
      'data-service': serviceState,
      'data-loading': loading ? 'true' : 'false',
    },
    h('style', { key: 'styles' }, STYLES),
    h(
      'button',
      {
        type: 'button',
        className: 'dsh-model-allowance-badge',
        'data-provider': activeProvider,
        'aria-expanded': open ? 'true' : 'false',
        'aria-controls': open ? 'dsh-model-allowance-panel' : undefined,
        onClick: () => setOpen((value) => !value),
      },
      h('span', { className: 'dsh-model-allowance-dot', 'aria-hidden': true }),
      h('span', { className: 'dsh-model-allowance-label' }, label),
      showingDifference && view?.consumption
        ? h(
            'span',
            {
              className: 'dsh-model-allowance-delta',
              'data-direction': view.consumption.delta < 0 ? 'down' : 'up',
              title: t('badge.consumption'),
            },
            `${view.consumption.delta < 0 ? '↓' : '↑'}${formatDelta(view.consumption)}`,
          )
        : null,
    ),
    open
      ? h(BalancePanel, {
          t,
          now,
          view,
          activeProvider,
          available,
          schedule,
          promotions,
          currentStatus,
          serviceState,
          refresh,
          refreshing,
          canSwitch,
          inUse,
          switchLabel,
          selectedEffort,
          setPicked,
          nameOf,
          markFor,
          catalog,
          menuOpen,
          setMenuOpen,
          stripWidth,
          setStripWidth,
          stripRef,
        })
      : null,
  )
}
