import { createElement as h, type ReactElement } from 'react'
import { effortChoices } from '../models.ts'
import type { CatalogModel, HoverModelState, Translator } from '../types.ts'

export interface EffortFlyoutProps {
  t: Translator
  hoverModel: HoverModelState
  currentModel: string | undefined
  selectedEffort: string | undefined
  switchingModel: string | null
  switchToModel: (model: CatalogModel, effort?: string) => Promise<void>
  keepEffortFlyout: () => void
  scheduleEffortFlyoutClose: (id: string) => void
}

/**
 * The effort flyout is a sibling of the list, not a child: the list
 * scrolls, and a nested panel would be clipped by it.
 */
export function EffortFlyout({
  t,
  hoverModel,
  currentModel,
  selectedEffort,
  switchingModel,
  switchToModel,
  keepEffortFlyout,
  scheduleEffortFlyoutClose,
}: EffortFlyoutProps): ReactElement {
  const choices = effortChoices(hoverModel.model) ?? []
  return h(
    'div',
    {
      className: 'dsh-model-allowance-effort-menu',
      role: 'menu',
      'aria-label': t('model.title'),
      style: { top: `${hoverModel.top}px` },
      onMouseEnter: keepEffortFlyout,
      onMouseLeave: () => {
        scheduleEffortFlyoutClose(hoverModel.model.id)
      },
    },
    ...choices.map((effort) => {
      const isCurrentEffort = hoverModel.model.id === currentModel && effort.id === selectedEffort
      return h(
        'button',
        {
          type: 'button',
          key: effort.id ?? 'provider-default',
          role: 'menuitemradio',
          'aria-checked': isCurrentEffort ? 'true' : 'false',
          'data-current': isCurrentEffort ? 'true' : 'false',
          'data-default': effort.isDefault ? 'true' : 'false',
          className: 'dsh-model-allowance-effort-item',
          disabled: switchingModel !== null,
          onClick: () => {
            void switchToModel(hoverModel.model, effort.id)
          },
        },
        h(
          'span',
          { className: 'dsh-model-allowance-model-name' },
          effort.providerDefault ? t('model.effortDefault') : effort.name,
        ),
        effort.isDefault && !isCurrentEffort
          ? h('span', { className: 'dsh-model-allowance-model-note' }, t('model.effortDefault'))
          : null,
      )
    }),
  )
}
