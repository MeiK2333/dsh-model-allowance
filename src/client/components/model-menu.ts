import { createElement as h, type MouseEvent, type ReactElement, type RefObject } from 'react'
import type { Promotion } from '../../shared/types.ts'
import { effortChoices } from '../models.ts'
import { promotionChip, promotionForModel, promotionNote } from '../promotions.ts'
import type { CatalogModel, ModelListState, Translator } from '../types.ts'

export interface ModelMenuProps {
  t: Translator
  models: CatalogModel[]
  state: ModelListState
  modelError: string | null
  currentModel: string | undefined
  switchingModel: string | null
  switchToModel: (model: CatalogModel, effort?: string) => Promise<void>
  modelWrapRef: RefObject<HTMLSpanElement | null>
  showEffortFlyout: (model: CatalogModel, top: number) => void
  scheduleEffortFlyoutClose: (id: string) => void
  promotions?: readonly Promotion[]
  showPromoTip?: (model: CatalogModel, event: MouseEvent<HTMLElement>) => void
  hidePromoTip?: () => void
}

/** The model list menu behind the switch button. */
export function ModelMenu({
  t,
  models,
  state,
  modelError,
  currentModel,
  switchingModel,
  switchToModel,
  modelWrapRef,
  showEffortFlyout,
  scheduleEffortFlyoutClose,
  promotions,
  showPromoTip,
  hidePromoTip,
}: ModelMenuProps): ReactElement {
  return h(
    'div',
    {
      className: 'dsh-model-allowance-model-menu',
      role: 'menu',
      'aria-label': t('model.title'),
    },
    state === 'loading'
      ? h('div', { className: 'dsh-model-allowance-model-message' }, t('model.loading'))
      : null,
    state === 'empty'
      ? h('div', { className: 'dsh-model-allowance-model-message' }, t('model.empty'))
      : null,
    state === 'error'
      ? h(
          'div',
          {
            className: 'dsh-model-allowance-model-message',
            'data-tone': 'error',
          },
          modelError ?? t('model.unavailable'),
        )
      : null,
    ...models.map((model) => {
      const isCurrent = model.id === currentModel
      const efforts = effortChoices(model)
      const defaultEffortId = efforts?.find((effort) => effort.isDefault)?.id
      const promotion = promotionForModel(promotions, model.id)
      const chip = promotion === undefined ? undefined : promotionChip(promotion)
      return h(
        'button',
        {
          type: 'button',
          key: model.id,
          role: 'menuitemradio',
          'aria-checked': isCurrent ? 'true' : 'false',
          'data-current': isCurrent ? 'true' : 'false',
          className: 'dsh-model-allowance-model-item',
          disabled: switchingModel !== null,
          title: model.id,
          ...(efforts === null ? {} : { 'aria-haspopup': 'menu' as const }),
          onClick: () => {
            void switchToModel(model, defaultEffortId)
          },
          ...(efforts === null
            ? {}
            : {
                onMouseEnter: (event: MouseEvent<HTMLButtonElement>) => {
                  const target = event.target as HTMLElement | null
                  if (target?.closest?.('.dsh-model-allowance-promo-chip')) return
                  const wrap = modelWrapRef.current
                  if (!wrap) return
                  const top =
                    event.currentTarget.getBoundingClientRect().top -
                    wrap.getBoundingClientRect().top
                  showEffortFlyout(model, top)
                },
                onMouseLeave: () => {
                  scheduleEffortFlyoutClose(model.id)
                },
              }),
        },
        h('span', { className: 'dsh-model-allowance-model-name' }, model.name ?? model.id),
        promotion === undefined || chip === undefined || chip === ''
          ? null
          : h(
              'span',
              {
                className: 'dsh-model-allowance-promo-chip',
                role: 'img',
                'aria-label': promotionNote(promotion),
                onMouseEnter: (event: MouseEvent<HTMLSpanElement>) => {
                  scheduleEffortFlyoutClose(model.id)
                  showPromoTip?.(model, event)
                },
                onMouseLeave: () => {
                  hidePromoTip?.()
                },
              },
              chip,
            ),
        h(
          'span',
          { className: 'dsh-model-allowance-model-side' },
          switchingModel === model.id
            ? h('span', { className: 'dsh-model-allowance-model-note' }, t('model.switching'))
            : isCurrent
              ? h('span', { className: 'dsh-model-allowance-model-note' }, t('model.current'))
              : null,
          efforts === null
            ? null
            : h(
                'span',
                {
                  className: 'dsh-model-allowance-model-arrow',
                  'aria-hidden': true,
                },
                '›',
              ),
        ),
      )
    }),
    modelError && state !== 'error'
      ? h(
          'div',
          {
            className: 'dsh-model-allowance-model-message',
            'data-tone': 'error',
          },
          modelError,
        )
      : null,
  )
}
