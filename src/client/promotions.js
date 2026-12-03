import { createElement as h } from 'react'
import { activeLanguage } from './locales.js'
import { zoneParts } from './schedule.js'

/**
 * The promotions the Host publishes for one route.
 *
 * A promotion is a dated, model-scoped usage multiplier: while its date range
 * runs, the same plan allowance supports `multiplier` times the usual usage of
 * the models it names. The card states it only as a small badge on the covered
 * model's row in the switch menu; the badge's hover tip reads the vendor's
 * one-line announcement. The allowance itself never changes, so a promotion
 * never touches a reading.
 *
 * @typedef {object} ClientPromotion
 * @property {string[]} models Provider-owned model ids, matched case-insensitively.
 * @property {{zh?: string, en?: string}} chip The badge label, in the vendor's words.
 * @property {{zh?: string, en?: string}} note The vendor's one-line announcement.
 * @property {string} [timezone] IANA zone the date range and daily window refer to.
 * @property {string} [from] First covered date, inclusive, ISO in that zone.
 * @property {string} [to] Last covered date, inclusive, ISO in that zone.
 * @property {{from: string, to: string}} [daily] The hours of each covered day
 *   the offer runs; a `to` earlier than `from` crosses midnight.
 */

/** Two-digit calendar segment. */
const pad2 = (value) => String(value).padStart(2, '0')

/**
 * Minutes since midnight for one `HH:MM` wall time.
 * @param {string} time Wall-clock time.
 * @returns {number} Minutes since midnight.
 */
function wallMinutes(time) {
  const [hour, minute] = time.split(':').map(Number)
  return hour * 60 + minute
}

/**
 * Whether one instant falls inside a promotion's windows.
 *
 * Both windows are evaluated in the vendor's own zone, so the boundaries are
 * the vendor's midnight and the vendor's wall clock, not the reader's. The
 * date range is calendar days, both ends inclusive; the daily window is the
 * hours of each covered day, and a `to` earlier than `from` crosses midnight
 * (22:00–08:00 is the night). A promotion with no windows runs for as long as
 * its source keeps sending it.
 *
 * @param {ClientPromotion} promotion The declaration.
 * @param {number} now The instant.
 * @returns {boolean} True while the promotion runs.
 */
export function promotionActive(promotion, now) {
  if (promotion.timezone === undefined) return true
  const parts = zoneParts(now, promotion.timezone)
  if (promotion.from !== undefined && promotion.to !== undefined) {
    const date = `${String(parts.year)}-${pad2(parts.month)}-${pad2(parts.day)}`
    if (date < promotion.from || date > promotion.to) return false
  }
  if (promotion.daily !== undefined) {
    const minutes = parts.hour * 60 + parts.minute
    const from = wallMinutes(promotion.daily.from)
    const to = wallMinutes(promotion.daily.to)
    const inside = from <= to ? minutes >= from && minutes < to : minutes >= from || minutes < to
    if (!inside) return false
  }
  return true
}

/**
 * The badge label in the interface language.
 * @param {ClientPromotion} promotion The declaration.
 * @returns {string | undefined} The vendor's badge text.
 */
export function promotionChip(promotion) {
  const language = activeLanguage()
  return promotion.chip?.[language] ?? promotion.chip?.en ?? promotion.chip?.zh
}

/**
 * The promotion covering one catalog model, when any.
 *
 * Matching is case-insensitive and exact: a promotion for `GLM-5.3-Flash`
 * must not catch a derivative id like `glm-5.3-flash-air`.
 *
 * @param {ClientPromotion[] | undefined} promotions Active declarations.
 * @param {string | undefined} modelId Catalog model id.
 * @returns {ClientPromotion | undefined} The covering promotion.
 */
export function promotionForModel(promotions, modelId) {
  if (!Array.isArray(promotions) || typeof modelId !== 'string' || modelId === '') return undefined
  const wanted = modelId.toLowerCase()
  return promotions.find((promotion) =>
    promotion.models.some((model) => model.toLowerCase() === wanted),
  )
}

/**
 * The vendor's announcement in the interface language.
 * @param {ClientPromotion} promotion The declaration.
 * @returns {string | undefined} The one-line note.
 */
export function promotionNote(promotion) {
  const language = activeLanguage()
  return promotion.note?.[language] ?? promotion.note?.en ?? promotion.note?.zh
}

/**
 * The badge's hover tip: the vendor's one-line announcement on the card's
 * shared tooltip surface. It renders as a sibling of the scrolling menu, so
 * nothing clips it, and `pointer-events:none` keeps it a pure hint — the
 * pointer never needs to travel into it.
 *
 * @param {ClientPromotion} promotion The declaration.
 * @param {{bottom: number, right: number}} position Offsets inside the switch wrap.
 * @returns {object | null} The tip element.
 */
export function promoTipView(promotion, position) {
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
