import type { ConsumptionDelta } from '../shared/types.ts'
import type { Translator } from './types.ts'

/** The glyph a currency is read with on the badge. */
const CURRENCY_SYMBOLS: Readonly<Record<string, string>> = {
  CNY: '¥',
  USD: '$',
  EUR: '€',
  GBP: '£',
  JPY: '¥',
  KRW: '₩',
}

/** Format a monetary amount with its currency. */
export function formatAmount(amount: number, currency: string | undefined): string {
  const value = Math.abs(amount) >= 0.01 ? amount.toFixed(2) : amount.toFixed(4)
  const code = typeof currency === 'string' && currency !== '' ? currency : 'CNY'
  const symbol = CURRENCY_SYMBOLS[code]
  return symbol === undefined ? `${code} ${value}` : `${symbol}${value}`
}

/** Format a span in milliseconds as a readable duration. */
export function formatDuration(ms: number, t: Translator): string {
  if (!Number.isFinite(ms) || ms < 0) return '—'
  const totalMinutes = Math.round(ms / 60_000)
  const days = Math.floor(totalMinutes / 1440)
  const hours = Math.floor((totalMinutes % 1440) / 60)
  const minutes = totalMinutes % 60
  if (days > 0) return t('duration.daysHours', { days, hours })
  if (hours > 0) return t('duration.hoursMinutes', { hours, minutes })
  if (minutes > 0) return t('duration.minutes', { minutes })
  return t('duration.lessThanMinute')
}

/** Format a reset instant as `YYYY-MM-DD HH:MM:SS` in local time. */
export function formatResetAt(epochMs: number): string {
  const at = new Date(epochMs)
  const pad = (value: number) => String(value).padStart(2, '0')
  return (
    `${String(at.getFullYear())}-${pad(at.getMonth() + 1)}-${pad(at.getDate())}` +
    ` ${pad(at.getHours())}:${pad(at.getMinutes())}:${pad(at.getSeconds())}`
  )
}

/** Group digits so a five-figure quota stays readable. */
export function formatNumber(value: number): string {
  return Number.isInteger(value) ? value.toLocaleString() : String(value)
}

/** How long a finished turn's difference stays on the badge. */
const CONSUMPTION_MS = 10 * 1000

/** How often the badge re-reads the platform status. */
export const STATUS_REFRESH_MS = 60 * 1000

/** Whether a reading's difference is still worth showing. */
export function consumptionFreshAt(
  consumption: ConsumptionDelta | undefined,
  now: number,
): boolean {
  if (!consumption) return false
  if (!Number.isFinite(consumption.delta)) return false
  if (formatDelta(consumption) === '') return false
  return now - consumption.at < CONSUMPTION_MS
}

/** The magnitude of a difference, without its sign. */
export function formatDelta(consumption: Pick<ConsumptionDelta, 'kind' | 'delta'>): string {
  const magnitude = Math.abs(consumption.delta)
  if (consumption.kind === 'percent') {
    if (magnitude >= 0.95) return `${String(Math.round(magnitude))}%`
    if (magnitude >= 0.05) return `${magnitude.toFixed(1)}%`
    return ''
  }
  if (magnitude < 0.00005) return ''
  return magnitude >= 0.01 ? magnitude.toFixed(2) : magnitude.toFixed(4)
}

/** Format an instant as a wall clock (`HH:MM:SS`), for the footer's reading time. */
export function formatClock(epochMs: number): string {
  const at = new Date(epochMs)
  const pad = (value: number) => String(value).padStart(2, '0')
  return `${pad(at.getHours())}:${pad(at.getMinutes())}:${pad(at.getSeconds())}`
}
