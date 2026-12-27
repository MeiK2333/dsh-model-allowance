import { createElement as h, type ReactElement } from 'react'
import { timeToMinutes } from '../shared/time.ts'
import type { Promotion } from '../shared/types.ts'
import { activeLanguage } from './locales.ts'
import { zoneParts } from './schedule.ts'

export type { Promotion as ClientPromotion }

const pad2 = (value: number): string => String(value).padStart(2, '0')

/** Whether one instant falls inside a promotion's windows. */
export function promotionActive(promotion: Promotion, now: number): boolean {
  if (promotion.timezone === undefined) return true
  const parts = zoneParts(now, promotion.timezone)
  if (promotion.from !== undefined && promotion.to !== undefined) {
    const date = `${String(parts.year)}-${pad2(parts.month)}-${pad2(parts.day)}`
    if (date < promotion.from || date > promotion.to) return false
  }
  if (promotion.daily !== undefined) {
    const minutes = parts.hour * 60 + parts.minute
    const from = timeToMinutes(promotion.daily.from)
    const to = timeToMinutes(promotion.daily.to)
    const inside = from <= to ? minutes >= from && minutes < to : minutes >= from || minutes < to
    if (!inside) return false
  }
  return true
}

/** The badge label in the interface language. */
export function promotionChip(promotion: Promotion): string | undefined {
  const language = activeLanguage()
  return promotion.chip?.[language] ?? promotion.chip?.en ?? promotion.chip?.zh
}

/** The promotion covering one catalog model, when any. */
export function promotionForModel(
  promotions: readonly Promotion[] | undefined,
  modelId: string | undefined,
): Promotion | undefined {
  if (
    promotions === undefined ||
    !Array.isArray(promotions) ||
    typeof modelId !== 'string' ||
    modelId === ''
  ) {
    return undefined
  }
  const wanted = modelId.toLowerCase()
  return promotions.find((promotion: Promotion) =>
    promotion.models.some((model) => model.toLowerCase() === wanted),
  )
}

/** The vendor's announcement in the interface language. */
export function promotionNote(promotion: Promotion): string | undefined {
  const language = activeLanguage()
  return promotion.note?.[language] ?? promotion.note?.en ?? promotion.note?.zh
}

/** The badge's hover tip. */
export function promoTipView(
  promotion: Promotion,
  position: { bottom: number; right: number },
): ReactElement | null {
  const note = promotionNote(promotion)
  if (note === undefined) return null
  return h(
    'div',
    {
      className: 'dsh-model-allowance-promo-tip',
      role: 'tooltip',
      style: { bottom: `${String(position.bottom)}px`, right: `${String(position.right)}px` },
    },
    note,
  )
}
