/**
 * Pure time and error helpers shared between the Host and browser client.
 */

/** HH:MM in 24-hour wall time; `24:00` is the day's end. */
export const TIME_PATTERN = /^(?:(?:[01]\d|2[0-3]):[0-5]\d|24:00)$/

/** ISO calendar date (`YYYY-MM-DD`). */
export const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/

/**
 * Parse one `HH:MM` string to minutes since midnight.
 * Returns `NaN` when unparsable.
 */
export function timeToMinutes(value: string): number {
  const text = String(value)
  if (!TIME_PATTERN.test(text)) return Number.NaN
  const [hour, minute] = text.split(':').map(Number)
  return hour * 60 + minute
}

/** Zone date formatters, built once: constructing one is not free. */
const ZONE_DATE_FORMATTERS = new Map<string, Intl.DateTimeFormat>()

/**
 * The calendar date of one instant in a named IANA zone, as `YYYY-MM-DD`.
 */
export function zoneDateOf(ms: number, timeZone: string): string {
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
  const value = (type: Intl.DateTimeFormatPartTypes) =>
    parts.find((part) => part.type === type)?.value ?? ''
  return `${value('year')}-${value('month')}-${value('day')}`
}

/**
 * Extract a readable message from an unknown thrown value.
 */
export function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error)
}
