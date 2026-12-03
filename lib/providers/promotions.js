/**
 * Model-scoped usage promotions.
 *
 * A vendor occasionally declares that the same plan allowance supports more
 * usage of specific models — for a dated window, or for as long as its catalog
 * says so. The card's only statement of that is a small badge on the covered
 * model's row in the switch menu; hovering the badge reads the vendor's
 * one-line announcement. Nothing else is written out: the allowance itself
 * never changes, so no reading, panel block, or countdown is involved.
 *
 * Two sources share one shape. A static declaration carries its own date
 * window, and the browser evaluates it against its own clock, so the badge
 * appears and disappears with no extra round trips. A live source (a public
 * catalog API) carries no window: its badge is its own truth, and the Host
 * re-reads it on a slow cache.
 */

/** ISO calendar date, in the promotion's own zone. */
const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/

/** HH:MM in 24-hour wall time; `24:00` is the day's end. */
const TIME_PATTERN = /^(?:(?:[01]\d|2[0-3]):[0-5]\d|24:00)$/

/**
 * Minutes since midnight for one `HH:MM` wall time.
 * @param {string} time Wall-clock time.
 * @returns {number} Minutes since midnight.
 */
export function timeToMinutes(time) {
  const [hour, minute] = time.split(':').map(Number)
  return hour * 60 + minute
}

/**
 * One promotion, as {@link definePromotions} normalizes it.
 * @typedef {object} Promotion
 * @property {readonly string[]} models Provider-owned model ids the promotion
 *   covers. The browser matches them case-insensitively against the catalog.
 * @property {{zh: string, en: string}} chip The badge label, in the vendor's
 *   own words, e.g. `×2` or `限时夜间4折`.
 * @property {{zh: string, en: string}} note The vendor's one-line announcement,
 *   shown when the pointer rests on the badge.
 * @property {string} [timezone] IANA zone the date range and daily window refer to.
 * @property {string} [from] First covered calendar date, inclusive, ISO in that
 *   zone. Absent together with `to` for a live source.
 * @property {string} [to] Last covered calendar date, inclusive, ISO in that zone.
 * @property {{from: string, to: string}} [daily] The hours of each covered day
 *   the offer runs, `HH:MM` in that zone. A `to` earlier than `from` crosses
 *   midnight (22:00–08:00 is the night). Absent means the whole day.
 */

/**
 * Declare promotions, refusing an unusable declaration.
 *
 * Both windows are optional — a live source's badge may need neither — but
 * each is facts together: a date range is a zone and two calendar days in it,
 * both ends inclusive; a daily window is a zone and two wall times in it.
 *
 * @param {Array<{models: string[], chip: {zh: string, en: string}, note: {zh: string, en: string}, timezone?: string, from?: string, to?: string, daily?: {from: string, to: string}}>} specs The declarations.
 * @returns {readonly Promotion[]} The frozen promotions.
 */
export function definePromotions(specs) {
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
      for (const field of ['chip', 'note']) {
        for (const key of ['zh', 'en']) {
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
        for (const key of ['from', 'to']) {
          const date = spec[key]
          if (typeof date !== 'string' || !DATE_PATTERN.test(date)) {
            throw new Error(`${at} has a ${key} date that is not YYYY-MM-DD`)
          }
          if (Number.isNaN(Date.parse(`${date}T00:00:00Z`))) {
            throw new Error(`${at} has an invalid ${key} date ${date}`)
          }
        }
        if (spec.to < spec.from) throw new Error(`${at} ends before it starts`)
      }
      if (hasDaily) {
        for (const key of ['from', 'to']) {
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
        ...(hasDaily ? { daily: Object.freeze({ from: spec.daily.from, to: spec.daily.to }) } : {}),
      })
    }),
  )
}

/** Zone date formatters, built once: constructing one is not free. */
const ZONE_DATE_FORMATTERS = new Map()

/**
 * The calendar date of one instant in a named zone, as `YYYY-MM-DD`.
 * @param {number} ms The instant.
 * @param {string} timeZone IANA zone.
 * @returns {string} The zone's date.
 */
export function zoneDateOf(ms, timeZone) {
  let formatter = ZONE_DATE_FORMATTERS.get(timeZone)
  if (formatter === undefined) {
    formatter = new Intl.DateTimeFormat('en-US', {
      timeZone,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    })
    ZONE_DATE_FORMATTERS.set(timeZone, formatter)
  }
  const parts = formatter.formatToParts(new Date(ms))
  const value = (type) => parts.find((part) => part.type === type)?.value ?? ''
  return `${value('year')}-${value('month')}-${value('day')}`
}

/**
 * Whether a dated promotion's last covered day has wholly passed in its zone.
 *
 * Startup diagnostics use this to surface a declaration nobody removed after
 * the event ended; the browser needs no such check, since an expired
 * promotion simply stops matching its date range. A windowless promotion
 * never expires this way — its source decides when it ends.
 *
 * @param {Promotion} promotion The declaration.
 * @param {number} ms The instant to judge at.
 * @returns {boolean} True once the zone's date is past `to`.
 */
export function promotionExpired(promotion, ms) {
  if (promotion.to === undefined || promotion.timezone === undefined) return false
  return zoneDateOf(ms, promotion.timezone) > promotion.to
}
