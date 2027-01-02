import type * as React from 'react'
import { type CSSProperties, createElement as h, type ReactElement } from 'react'
import type {
  BalanceView,
  PromotionsPayload,
  ProviderEntry,
  SchedulePayload,
  StatusView,
} from '../../shared/types.ts'
import { formatAmount, formatClock, formatDuration, formatResetAt } from '../format.ts'
import { consoleGlyph, modelGlyph, refreshGlyph } from '../icons.ts'
import { statusLabel } from '../locales.ts'
import { promoTipView, promotionActive, promotionForModel } from '../promotions.ts'
import { formatCountdown, scheduleView } from '../schedule.ts'
import type { ModelCatalogBundle, ProviderMark, StatusDisplayState, Translator } from '../types.ts'
import { barTone, windowTitle, windowUsage, windowUsedPercent } from '../windows.ts'
import { EffortFlyout } from './effort-flyout.ts'
import { ModelMenu } from './model-menu.ts'
import { ProviderStrip } from './provider-strip.ts'

export interface BalancePanelProps {
  t: Translator
  now: number
  view: BalanceView | null
  activeProvider: string | null
  available: ProviderEntry[]
  schedule: SchedulePayload | null
  promotions?: PromotionsPayload | null
  currentStatus: StatusView | null
  serviceState: StatusDisplayState
  refresh: () => Promise<void>
  refreshing: boolean
  canSwitch: boolean
  inUse: boolean
  switchLabel: string
  selectedEffort: string | undefined
  setPicked: (route: string) => void
  nameOf: (route: string | null) => string
  markFor: (route: string | null) => ProviderMark
  catalog: ModelCatalogBundle
  menuOpen?: boolean
  setMenuOpen?: React.Dispatch<React.SetStateAction<boolean>>
  stripWidth?: number
  setStripWidth?: React.Dispatch<React.SetStateAction<number>>
  stripRef?: React.RefObject<HTMLDivElement | null>
}

/** The detail panel the badge opens. */
export function BalancePanel({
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
  menuOpen = false,
  setMenuOpen = () => {},
  stripWidth = 0,
  setStripWidth = () => {},
  stripRef = { current: null },
}: BalancePanelProps): ReactElement {
  const activePromotions =
    promotions?.provider === activeProvider
      ? (promotions.promotions ?? []).filter((promotion) => promotionActive(promotion, now))
      : []
  const tipPromotion =
    catalog.promoTip == null
      ? undefined
      : promotionForModel(activePromotions, catalog.promoTip.model.id)
  return h(
    'div',
    {
      className: 'dsh-model-allowance-panel',
      id: 'dsh-model-allowance-panel',
      role: 'dialog',
      'aria-label': t('detail.title'),
    },
    available.length > 1
      ? h(ProviderStrip, {
          t,
          available,
          activeProvider,
          markFor,
          nameOf,
          onPick: setPicked,
          menuOpen,
          setMenuOpen,
          stripWidth,
          setStripWidth,
          stripRef,
        })
      : h(
          'div',
          { className: 'dsh-model-allowance-row' },
          h('span', null, t('detail.provider')),
          h('span', null, nameOf(activeProvider)),
        ),
    view === null
      ? h('div', { className: 'dsh-model-allowance-reason' }, t('detail.loading'))
      : null,
    view?.kind === 'amount' && typeof view.amount === 'number'
      ? h(
          'div',
          { className: 'dsh-model-allowance-row' },
          h('span', null, t('detail.amount')),
          h('span', null, formatAmount(view.amount, view.currency)),
        )
      : null,
    ...(Array.isArray(view?.windows) && view.windows.length > 0
      ? view.windows.map((window, index) => {
          const consumed = windowUsedPercent(window)
          const percent = consumed === undefined ? undefined : Math.max(0, Math.round(consumed))
          const filled = consumed === undefined ? 0 : Math.min(100, Math.max(0, consumed))
          const usage = windowUsage(window, t)
          return h(
            'div',
            {
              className: 'dsh-model-allowance-window',
              key: `w-${String(index)}`,
              'data-first': index === 0 ? 'true' : undefined,
            },
            h(
              'div',
              { className: 'dsh-model-allowance-window-head' },
              h('span', { className: 'dsh-model-allowance-window-title' }, windowTitle(window, t)),
              usage === undefined
                ? null
                : h('span', { className: 'dsh-model-allowance-usage' }, usage),
            ),
            percent === undefined
              ? null
              : h(
                  'div',
                  { className: 'dsh-model-allowance-percent' },
                  t('window.usedPercent', { percent }),
                ),
            percent === undefined
              ? null
              : h(
                  'div',
                  {
                    className: 'dsh-model-allowance-bar',
                    role: 'progressbar',
                    'aria-valuenow': percent,
                    'aria-valuemin': 0,
                    'aria-valuemax': 100,
                    'aria-valuetext': t('window.usedPercent', { percent }),
                  },
                  h('div', {
                    className: 'dsh-model-allowance-bar-fill',
                    'data-tone': barTone(percent),
                    style: { width: `${String(filled)}%` },
                  }),
                ),
            typeof window.resetAt === 'number' &&
              (typeof window.remainingPercent !== 'number' || window.remainingPercent < 100)
              ? h(
                  'div',
                  { className: 'dsh-model-allowance-foot' },
                  h(
                    'span',
                    null,
                    t('window.resetIn', {
                      duration: formatCountdown(window.resetAt - now),
                    }),
                  ),
                  h('span', null, formatResetAt(window.resetAt)),
                )
              : null,
          )
        })
      : []),
    !Array.isArray(view?.windows) && typeof view?.remainingMs === 'number'
      ? h(
          'div',
          { className: 'dsh-model-allowance-row' },
          h('span', null, t('detail.remaining')),
          h('span', null, formatDuration(view.remainingMs, t)),
        )
      : null,
    !Array.isArray(view?.windows) && typeof view?.remaining === 'number'
      ? h(
          'div',
          { className: 'dsh-model-allowance-row' },
          h('span', null, t('detail.remaining')),
          h('span', null, String(view.remaining)),
        )
      : null,
    !Array.isArray(view?.windows) && typeof view?.total === 'number'
      ? h(
          'div',
          { className: 'dsh-model-allowance-row' },
          h('span', null, t('detail.total')),
          h('span', null, String(view.total)),
        )
      : null,
    view?.status === 'failed'
      ? h(
          'div',
          { className: 'dsh-model-allowance-error' },
          t('detail.error'),
          view.error ? h('div', { className: 'dsh-model-allowance-reason' }, view.error) : null,
        )
      : null,
    view?.status === 'unsupported'
      ? h(
          'div',
          { className: 'dsh-model-allowance-reason' },
          t('badge.unsupportedWithName', { name: nameOf(activeProvider) }),
        )
      : null,
    view?.status === 'unconfigured'
      ? h(
          'div',
          { className: 'dsh-model-allowance-reason' },
          t('badge.setupHint'),
          view.setupUrl
            ? h(
                'a',
                {
                  className: 'dsh-model-allowance-setup-link',
                  href: view.setupUrl,
                  target: '_blank',
                  rel: 'noreferrer noopener',
                },
                `${t('badge.setupDoc')} ↗`,
              )
            : null,
        )
      : null,
    schedule && schedule.provider === activeProvider ? scheduleView(schedule, now, t) : null,
    h(
      'div',
      { className: 'dsh-model-allowance-actions' },
      h(
        'span',
        { className: 'dsh-model-allowance-status-wrap' },
        h(
          currentStatus?.url ? 'a' : 'span',
          {
            className: 'dsh-model-allowance-status',
            'data-state': serviceState,
            ...(currentStatus?.url
              ? {
                  href: currentStatus.url,
                  target: '_blank',
                  rel: 'noreferrer noopener',
                }
              : {}),
          },
          h('span', {
            className: 'dsh-model-allowance-status-dot',
            'aria-hidden': true,
          }),
          h(
            'span',
            { className: 'dsh-model-allowance-status-label' },
            statusLabel(serviceState, t),
          ),
          ...(currentStatus?.url
            ? [
                h(
                  'span',
                  {
                    className: 'dsh-model-allowance-status-arrow',
                    'aria-hidden': true,
                  },
                  '↗',
                ),
              ]
            : []),
        ),
        currentStatus?.summary
          ? h(
              'span',
              {
                className: 'dsh-model-allowance-status-help',
                tabIndex: 0,
                role: 'note',
                'aria-label': currentStatus.summary,
              },
              h('span', { 'aria-hidden': true }, '!'),
              h(
                'span',
                { className: 'dsh-model-allowance-status-tip', role: 'tooltip' },
                currentStatus.summary,
              ),
            )
          : null,
      ),
      view?.updatedAt
        ? h(
            'span',
            { className: 'dsh-model-allowance-updated' },
            t('detail.updatedAt', { time: formatClock(view.updatedAt) }),
          )
        : null,
      h(
        'button',
        {
          type: 'button',
          className: 'dsh-model-allowance-icon-button',
          onClick: refresh,
          disabled: refreshing,
          title: refreshing ? t('detail.refreshing') : t('detail.refresh'),
          'aria-label': refreshing ? t('detail.refreshing') : t('detail.refresh'),
        },
        refreshGlyph(16),
      ),
      view?.consoleUrl
        ? h(
            'a',
            {
              className: 'dsh-model-allowance-icon-button',
              href: view.consoleUrl,
              target: '_blank',
              rel: 'noreferrer noopener',
              title: t('detail.console'),
              'aria-label': t('detail.console'),
            },
            consoleGlyph(16),
          )
        : null,
      canSwitch
        ? h(
            'span',
            { ref: catalog.modelWrapRef, className: 'dsh-model-allowance-model-wrap' },
            h(
              'button',
              {
                type: 'button',
                className: 'dsh-model-allowance-icon-button',
                'aria-haspopup': 'menu',
                'aria-expanded': catalog.modelMenuOpen ? 'true' : 'false',
                'data-in-use': inUse ? 'true' : 'false',
                style: { '--provider-mark': markFor(activeProvider).color } as CSSProperties,
                title: switchLabel,
                'aria-label': switchLabel,
                onClick: catalog.toggleModelMenu,
              },
              modelGlyph(16),
            ),
            catalog.modelMenuOpen
              ? h(ModelMenu, {
                  t,
                  models: catalog.shownModelList,
                  state: catalog.shownModelListState,
                  modelError: catalog.modelError,
                  currentModel: catalog.currentModel,
                  switchingModel: catalog.switchingModel,
                  switchToModel: catalog.switchToModel,
                  modelWrapRef: catalog.modelWrapRef,
                  showEffortFlyout: catalog.showEffortFlyout,
                  scheduleEffortFlyoutClose: catalog.scheduleEffortFlyoutClose,
                  promotions: activePromotions,
                  showPromoTip: catalog.showPromoTip,
                  hidePromoTip: catalog.hidePromoTip,
                })
              : null,
            catalog.modelMenuOpen &&
              catalog.hoverModel !== null &&
              catalog.shownModelList.includes(catalog.hoverModel.model)
              ? h(EffortFlyout, {
                  t,
                  hoverModel: catalog.hoverModel,
                  currentModel: catalog.currentModel,
                  selectedEffort,
                  switchingModel: catalog.switchingModel,
                  switchToModel: catalog.switchToModel,
                  keepEffortFlyout: catalog.keepEffortFlyout,
                  scheduleEffortFlyoutClose: catalog.scheduleEffortFlyoutClose,
                })
              : null,
            catalog.modelMenuOpen &&
              catalog.promoTip != null &&
              tipPromotion !== undefined &&
              catalog.shownModelList.some((model) => model.id === catalog.promoTip?.model.id)
              ? promoTipView(tipPromotion, catalog.promoTip)
              : null,
          )
        : null,
    ),
  )
}
