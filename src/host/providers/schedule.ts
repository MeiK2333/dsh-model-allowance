/**
 * Time-of-day pricing schedules.
 *
 * A schedule is data, not a clock: the Host publishes it, and the browser
 * evaluates it against its own ticking clock, so the countdown is smooth with
 * no extra round trips.
 */

import { DATE_PATTERN, TIME_PATTERN, timeToMinutes } from '../../shared/time.ts'
import type { LocalizedText, Schedule, ScheduleWindow } from '../../shared/types.ts'

export type { Schedule, ScheduleWindow }
export { timeToMinutes }

/** The declaration a vendor file passes to {@link defineSchedule}. */
export interface ScheduleSpec {
  timezone: string
  timezoneLabel: LocalizedText
  days: number[]
  windows: ScheduleWindow[]
  holidays?: string[]
  note?: LocalizedText
}

/**
 * The calendar years a schedule's holiday list covers.
 */
export function holidayCoverage(
  schedule: Pick<Schedule, 'holidays'>,
): { from: number; to: number } | undefined {
  if (!Array.isArray(schedule.holidays) || schedule.holidays.length === 0) return undefined
  const years = schedule.holidays.map((date) => Number(date.slice(0, 4))).filter(Number.isFinite)
  if (years.length === 0) return undefined
  return { from: Math.min(...years), to: Math.max(...years) }
}

/**
 * Declare one vendor's time-of-day pricing schedule, refusing an unusable one.
 *
 * Only same-day windows are modeled: a peak period that crosses midnight can
 * be written as two windows, which keeps the phase test a plain comparison.
 */
export function defineSchedule(spec: ScheduleSpec): Schedule {
  const where = 'schedule'
  if (typeof spec?.timezone !== 'string' || spec.timezone === '') {
    throw new Error(`${where} needs an IANA time zone`)
  }
  try {
    // Throws on a zone this runtime cannot resolve.
    new Intl.DateTimeFormat('en-US', { timeZone: spec.timezone })
  } catch {
    throw new Error(`${where} names an unknown time zone "${spec.timezone}"`)
  }
  for (const key of ['zh', 'en'] as const) {
    const label = spec?.timezoneLabel?.[key]
    if (typeof label !== 'string' || label === '') {
      throw new Error(`${where} needs a time-zone label for ${key}`)
    }
  }
  const days = spec.days
  if (!Array.isArray(days) || days.length === 0) throw new Error(`${where} declares no weekdays`)
  for (const day of days) {
    if (!Number.isInteger(day) || day < 0 || day > 6) {
      throw new Error(`${where} has an invalid weekday ${String(day)}`)
    }
  }
  if (new Set(days).size !== days.length) throw new Error(`${where} repeats a weekday`)

  const windows = spec.windows
  if (!Array.isArray(windows) || windows.length === 0) {
    throw new Error(`${where} declares no window`)
  }
  for (const window of windows) {
    if (!TIME_PATTERN.test(String(window?.from)) || !TIME_PATTERN.test(String(window?.to))) {
      throw new Error(`${where} has a window that is not HH:MM`)
    }
    if (timeToMinutes(window.from) >= timeToMinutes(window.to)) {
      throw new Error(`${where} has a window that does not end after it starts`)
    }
  }

  const holidays = spec.holidays ?? []
  if (!Array.isArray(holidays)) throw new Error(`${where} holidays must be a list`)
  for (const holiday of holidays) {
    if (!DATE_PATTERN.test(String(holiday))) {
      throw new Error(`${where} has an invalid holiday date ${JSON.stringify(holiday)}`)
    }
    const parsed = Date.parse(`${holiday}T00:00:00Z`)
    if (Number.isNaN(parsed)) throw new Error(`${where} has an invalid holiday date ${holiday}`)
  }

  const note = spec.note
  if (note !== undefined) {
    for (const key of ['zh', 'en'] as const) {
      if (typeof note?.[key] !== 'string' || note[key] === '') {
        throw new Error(`${where} needs a note for ${key}`)
      }
    }
  }

  return Object.freeze({
    timezone: spec.timezone,
    timezoneLabel: Object.freeze({ zh: spec.timezoneLabel.zh, en: spec.timezoneLabel.en }),
    days: Object.freeze([...days]),
    windows: Object.freeze(
      windows.map((window) => Object.freeze({ from: window.from, to: window.to })),
    ),
    holidays: Object.freeze([...holidays]),
    ...(note === undefined ? {} : { note: Object.freeze({ zh: note.zh, en: note.en }) }),
  })
}
