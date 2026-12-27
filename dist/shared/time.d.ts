/**
 * Pure time and error helpers shared between the Host and browser client.
 */
/** HH:MM in 24-hour wall time; `24:00` is the day's end. */
export declare const TIME_PATTERN: RegExp;
/** ISO calendar date (`YYYY-MM-DD`). */
export declare const DATE_PATTERN: RegExp;
/**
 * Parse one `HH:MM` string to minutes since midnight.
 * Returns `NaN` when unparsable.
 */
export declare function timeToMinutes(value: string): number;
/**
 * The calendar date of one instant in a named IANA zone, as `YYYY-MM-DD`.
 */
export declare function zoneDateOf(ms: number, timeZone: string): string;
/**
 * Extract a readable message from an unknown thrown value.
 */
export declare function errorMessage(error: unknown): string;
