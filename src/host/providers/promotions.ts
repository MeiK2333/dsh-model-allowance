/**
 * Model-scoped usage promotions.
 *
 * Two sources share one shape. A static declaration carries its own date
 * window, and the browser evaluates it against its own clock, so the badge
 * appears and disappears with no extra round trips. A live source (a public
 * catalog API) carries no window: its badge is its own truth, and the Host
 * re-reads it on a slow cache.
 */

import { DATE_PATTERN, TIME_PATTERN, timeToMinutes, zoneDateOf } from '../../shared/time.ts'
import type { DailyWindow, LocalizedText, Promotion } from '../../shared/types.ts'

export type { Promotion }
export { timeToMinutes, zoneDateOf }

export interface PromotionSpec {
  models: string[]
  chip: LocalizedText
  note: LocalizedText
  timezone?: string
  from?: string
  to?: string
  daily?: DailyWindow
}

/**
 * Declare promotions, refusing an unusable declaration.
 *
 * Both windows are optional — a live source's badge may need neither — but
 * each is facts together: a date range is a zone and two calendar days in it,
 * both ends inclusive; a daily window is a zone and two wall times in it.
 */
export function definePromotions(specs: readonly PromotionSpec[]): readonly Promotion[] {
  const where = 'promotions'
  if (!Array.isArray(specs)) throw new Error(`${where} must be a list`)
  return Object.freeze(
    specs.map((spec, index) => {
      const at = `${where}[${String(index)}]`
      const models = spec?.models
      if (!Array.isArray(models) || models.length === 0) {
        throw new Error(`${at} names no model`)
      }
      for (const model of models) {
        if (typeof model !== 'string' || model.trim() === '') {
          throw new Error(`${at} has an empty model id`)
        }
      }
      for (const field of ['chip', 'note'] as const) {
        for (const key of ['zh', 'en'] as const) {
          const text = spec?.[field]?.[key]
          if (typeof text !== 'string' || text === '') {
            throw new Error(`${at} needs a ${field} for ${key}`)
          }
        }
      }
      const hasDates = spec.from !== undefined || spec.to !== undefined
      const hasDaily = spec.daily !== undefined
      if (hasDates || hasDaily) {
        if (typeof spec.timezone !== 'string' || spec.timezone === '') {
          throw new Error(`${at} needs an IANA time zone`)
        }
        try {
          new Intl.DateTimeFormat('en-US', { timeZone: spec.timezone })
        } catch {
          throw new Error(`${at} names an unknown time zone "${spec.timezone}"`)
        }
      }
      if (hasDates) {
        for (const key of ['from', 'to'] as const) {
          const date = spec[key]
          if (typeof date !== 'string' || !DATE_PATTERN.test(date)) {
            throw new Error(`${at} has a ${key} date that is not YYYY-MM-DD`)
          }
          if (Number.isNaN(Date.parse(`${date}T00:00:00Z`))) {
            throw new Error(`${at} has an invalid ${key} date ${date}`)
          }
        }
        if (spec.to !== undefined && spec.from !== undefined && spec.to < spec.from) {
          throw new Error(`${at} ends before it starts`)
        }
      }
      if (hasDaily) {
        for (const key of ['from', 'to'] as const) {
          const time = spec.daily?.[key]
          if (typeof time !== 'string' || !TIME_PATTERN.test(time)) {
            throw new Error(`${at} has a daily ${key} that is not HH:MM`)
          }
        }
      }
      return Object.freeze({
        models: Object.freeze(models.map((model) => model.trim())),
        chip: Object.freeze({ zh: spec.chip.zh, en: spec.chip.en }),
        note: Object.freeze({ zh: spec.note.zh, en: spec.note.en }),
        ...(hasDates || hasDaily ? { timezone: spec.timezone } : {}),
        ...(hasDates ? { from: spec.from, to: spec.to } : {}),
        ...(hasDaily && spec.daily !== undefined
          ? { daily: Object.freeze({ from: spec.daily.from, to: spec.daily.to }) }
          : {}),
      })
    }),
  )
}

/**
 * Whether a dated promotion's last covered day has wholly passed in its zone.
 */
export function promotionExpired(promotion: Promotion, ms: number): boolean {
  if (promotion.to === undefined || promotion.timezone === undefined) return false
  return zoneDateOf(ms, promotion.timezone) > promotion.to
}
