/**
 * Time-of-day pricing schedules.
 *
 * A schedule is data, not a clock: the Host publishes it, and the browser
 * evaluates it against its own ticking clock, so the countdown is smooth with
 * no extra round trips.
 */
import { timeToMinutes } from '../../shared/time.ts';
import type { LocalizedText, Schedule, ScheduleWindow } from '../../shared/types.ts';
export type { Schedule, ScheduleWindow };
export { timeToMinutes };
/** The declaration a vendor file passes to {@link defineSchedule}. */
export interface ScheduleSpec {
    timezone: string;
    timezoneLabel: LocalizedText;
    days: number[];
    windows: ScheduleWindow[];
    holidays?: string[];
    note?: LocalizedText;
}
/**
 * The calendar years a schedule's holiday list covers.
 */
export declare function holidayCoverage(schedule: Pick<Schedule, 'holidays'>): {
    from: number;
    to: number;
} | undefined;
/**
 * Declare one vendor's time-of-day pricing schedule, refusing an unusable one.
 *
 * Only same-day windows are modeled: a peak period that crosses midnight can
 * be written as two windows, which keeps the phase test a plain comparison.
 */
export declare function defineSchedule(spec: ScheduleSpec): Schedule;
