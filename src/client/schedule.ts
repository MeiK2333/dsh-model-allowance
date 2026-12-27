import { createElement as h, type ReactElement } from 'react'
import { timeToMinutes } from '../shared/time.ts'
import type { SchedulePayload } from '../shared/types.ts'
import { activeLanguage } from './locales.ts'
import type { Translator } from './types.ts'

export type { SchedulePayload as ClientSchedule }

/** Format a countdown as `dd.HH:MM:SS`, or `HH:MM:SS` within a day. */
export function formatCountdown(ms: number): string {
  const remaining = Number.isFinite(ms) && ms > 0 ? ms : 0
  const totalSeconds = Math.floor(remaining / 1000)
  const days = Math.floor(totalSeconds / 86_400)
  const hours = Math.floor((totalSeconds % 86_400) / 3600)
  const minutes = Math.floor((totalSeconds % 3600) / 60)
  const seconds = totalSeconds % 60
  const pad = (value: number) => String(value).padStart(2, '0')
  const clock = `${pad(hours)}:${pad(minutes)}:${pad(seconds)}`
  return days > 0 ? `${pad(days)}.${clock}` : clock
}

const pad2 = (value: number): string => String(value).padStart(2, '0')

const ZONE_FORMATTERS = new Map<string, Intl.DateTimeFormat>()

function zoneFormatter(timeZone: string): Intl.DateTimeFormat {
  let formatter = ZONE_FORMATTERS.get(timeZone)
  if (formatter === undefined) {
    formatter = new Intl.DateTimeFormat('en-US', {
      timeZone,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hour12: false,
      weekday: 'short',
    })
    ZONE_FORMATTERS.set(timeZone, formatter)
  }
  return formatter
}

export interface ZoneParts {
  year: number
  month: number
  day: number
  hour: number
  minute: number
  second: number
  weekday: number
}

/** The wall-clock parts of one instant in a named zone. */
export function zoneParts(ms: number, timeZone: string): ZoneParts {
  const parts = zoneFormatter(timeZone).formatToParts(new Date(ms))
  const value = (type: Intl.DateTimeFormatPartTypes) =>
    parts.find((part) => part.type === type)?.value ?? ''
  return {
    year: Number(value('year')),
    month: Number(value('month')),
    day: Number(value('day')),
    hour: Number(value('hour')) % 24,
    minute: Number(value('minute')),
    second: Number(value('second')),
    weekday: ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].indexOf(value('weekday')),
  }
}

function zoneOffsetMs(ms: number, timeZone: string): number {
  const parts = zoneParts(ms, timeZone)
  const wall = Date.UTC(
    parts.year,
    parts.month - 1,
    parts.day,
    parts.hour,
    parts.minute,
    parts.second,
  )
  return wall - Math.floor(ms / 1000) * 1000
}

function zoneInstant(
  timeZone: string,
  year: number,
  month: number,
  day: number,
  hour: number,
  minute: number,
): number {
  const wall = Date.UTC(year, month - 1, day, hour, minute, 0)
  const first = wall - zoneOffsetMs(wall, timeZone)
  return wall - zoneOffsetMs(first, timeZone)
}

function dayPercent(minutes: number): string {
  return `${String(Number(((minutes / 1440) * 100).toFixed(2)))}%`
}

/** The schedule's phase at one instant. */
export function schedulePhase(schedule: SchedulePayload, now: number): 'peak' | 'off-peak' {
  const parts = zoneParts(now, schedule.timezone)
  const date = `${String(parts.year)}-${pad2(parts.month)}-${pad2(parts.day)}`
  if ((schedule.holidays ?? []).includes(date)) return 'off-peak'
  if (!schedule.days.includes(parts.weekday)) return 'off-peak'
  const minutes = parts.hour * 60 + parts.minute
  for (const window of schedule.windows) {
    if (minutes >= timeToMinutes(window.from) && minutes < timeToMinutes(window.to)) return 'peak'
  }
  return 'off-peak'
}

/** The next instant at which the phase flips. */
export function nextScheduleChange(schedule: SchedulePayload, now: number): number | undefined {
  const parts = zoneParts(now, schedule.timezone)
  let next: number | undefined
  for (let offset = 0; offset <= 10; offset += 1) {
    const day = new Date(Date.UTC(parts.year, parts.month - 1, parts.day) + offset * 86_400_000)
    const year = day.getUTCFullYear()
    const month = day.getUTCMonth() + 1
    const date = day.getUTCDate()
    const key = `${String(year)}-${pad2(month)}-${pad2(date)}`
    if ((schedule.holidays ?? []).includes(key)) continue
    if (!schedule.days.includes(day.getUTCDay())) continue
    for (const window of schedule.windows) {
      for (const time of [window.from, window.to]) {
        const [hour, minute] = time.split(':').map(Number)
        const at = zoneInstant(schedule.timezone, year, month, date, hour, minute)
        if (at > now && (next === undefined || at < next)) next = at
      }
    }
  }
  return next
}

/** The time-of-day pricing block. */
export function scheduleView(schedule: SchedulePayload, now: number, t: Translator): ReactElement {
  const language = activeLanguage()
  const phase = schedulePhase(schedule, now)
  const change = nextScheduleChange(schedule, now)
  const separator = language === 'zh' ? '、' : ', '
  const windows = schedule.windows.map((window) => `${window.from}–${window.to}`).join(separator)
  const days =
    schedule.days.length === 7
      ? t('schedule.daysDaily')
      : [1, 2, 3, 4, 5].every((day) => schedule.days.includes(day))
        ? t('schedule.daysWeekdays')
        : t('schedule.daysOther')
  const timezone =
    schedule.timezoneLabel?.[language] ?? schedule.timezoneLabel?.en ?? schedule.timezone
  const note = schedule.note?.[language] ?? schedule.note?.en ?? schedule.note?.zh
  const rules = [t('schedule.ranges', { days, windows, timezone })]
  if ((schedule.holidays ?? []).length > 0) rules.push(t('schedule.holidays'))
  if (note !== undefined) rules.push(note)

  const parts = zoneParts(now, schedule.timezone)
  const date = `${String(parts.year)}-${pad2(parts.month)}-${pad2(parts.day)}`
  const offToday =
    (schedule.holidays ?? []).includes(date) || !schedule.days.includes(parts.weekday)
  const segments = offToday
    ? []
    : schedule.windows.map((window) => ({
        left: dayPercent(timeToMinutes(window.from)),
        width: dayPercent(timeToMinutes(window.to) - timeToMinutes(window.from)),
      }))
  const cursor = dayPercent(parts.hour * 60 + parts.minute + parts.second / 60)

  return h(
    'div',
    { className: 'dsh-model-allowance-schedule', 'data-phase': phase },
    h(
      'div',
      { className: 'dsh-model-allowance-schedule-head' },
      h(
        'span',
        { className: 'dsh-model-allowance-schedule-title' },
        phase === 'peak' ? t('schedule.peakTitle') : t('schedule.offPeakTitle'),
      ),
      h(
        'span',
        {
          className: 'dsh-model-allowance-schedule-help',
          tabIndex: 0,
          role: 'note',
          'aria-label': rules.join(' '),
        },
        h('span', { 'aria-hidden': true }, '?'),
        h(
          'span',
          { className: 'dsh-model-allowance-schedule-tip', role: 'tooltip' },
          ...rules.map((line, index) =>
            h(
              'span',
              {
                key: `rule-${String(index)}`,
                className: 'dsh-model-allowance-schedule-tip-line',
              },
              line,
            ),
          ),
        ),
      ),
    ),
    h(
      'div',
      { className: 'dsh-model-allowance-schedule-timeline', role: 'img', 'aria-label': rules[0] },
      ...segments.map((segment, index) =>
        h('span', {
          key: `peak-${String(index)}`,
          className: 'dsh-model-allowance-schedule-timeline-peak',
          style: { left: segment.left, width: segment.width },
        }),
      ),
      h('span', {
        className: 'dsh-model-allowance-schedule-timeline-now',
        style: { left: cursor },
      }),
    ),
    h(
      'div',
      { className: 'dsh-model-allowance-schedule-ticks' },
      ...['00:00', '06:00', '12:00', '18:00', '24:00'].map((tick) =>
        h('span', { key: tick, className: 'dsh-model-allowance-schedule-tick' }, tick),
      ),
    ),
    change === undefined
      ? null
      : h(
          'div',
          { className: 'dsh-model-allowance-schedule-countdown' },
          t(phase === 'peak' ? 'schedule.toOffPeak' : 'schedule.toPeak', {
            duration: formatCountdown(change - now),
          }),
        ),
  )
}
