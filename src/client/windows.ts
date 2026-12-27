import type { BalanceWindow, WindowUnit } from '../shared/types.ts'
import { formatNumber } from './format.ts'
import { activeLanguage } from './locales.ts'
import type { Translator } from './types.ts'

export type { BalanceWindow as ClientWindow }

/** Name a metering window. */
export function windowTitle(window: BalanceWindow, t: Translator): string {
  const label = window.label?.[activeLanguage()] ?? window.label?.en ?? window.label?.zh
  if (typeof label === 'string' && label !== '') return label
  if (window.unit === 'hour' && window.count) {
    return t('window.title.hour', { count: window.count })
  }
  if (window.unit === 'week') return t('window.title.week')
  if (window.unit === 'day' && window.count === 7) return t('window.title.week')
  if (window.unit === 'day' && window.count) {
    return t('window.title.day', { count: window.count })
  }
  if (window.unit === 'month') return t('window.title.month')
  return t('window.title.unknown')
}

/** How much of a window's allowance has been spent, as a percentage. */
export function windowUsedPercent(window: BalanceWindow): number | undefined {
  if (typeof window.remainingPercent === 'number') return 100 - window.remainingPercent
  if (typeof window.used === 'number' && typeof window.total === 'number' && window.total > 0) {
    return (window.used / window.total) * 100
  }
  return undefined
}

const UNIT_MS: Partial<Record<WindowUnit, number>> = {
  hour: 3_600_000,
  day: 86_400_000,
  week: 7 * 86_400_000,
  month: 30 * 86_400_000,
}

/** The window a plan meters most finely: the shortest one it reports. */
export function shortestWindow(windows: readonly BalanceWindow[]): BalanceWindow | undefined {
  let shortest: BalanceWindow | undefined
  let shortestMs = Number.POSITIVE_INFINITY
  for (const window of windows) {
    if (typeof window.remainingPercent !== 'number') continue
    const unit = UNIT_MS[window.unit]
    if (unit === undefined) continue
    const count = typeof window.count === 'number' && window.count > 0 ? window.count : 1
    const lengthMs = unit * count
    if (lengthMs < shortestMs) {
      shortest = window
      shortestMs = lengthMs
    }
  }
  return shortest
}

/** The "used / total" label, when the provider meters in countable units. */
export function windowUsage(window: BalanceWindow, t: Translator): string | undefined {
  if (typeof window.total !== 'number' || typeof window.used !== 'number') return undefined
  return t('window.usedOfTotal', {
    used: formatNumber(window.used),
    total: formatNumber(window.total),
  })
}

/** Severity of a consumption level, for colouring the bar. */
export function barTone(percent: number): 'ok' | 'warn' | 'error' {
  if (percent >= 85) return 'error'
  if (percent >= 60) return 'warn'
  return 'ok'
}
