/**
 * A small debug log for diagnosing provider readings.
 *
 * Writes go through an in-memory queue and are appended in batches, one
 * `setImmediate` turn at a time: the home directory is created once per
 * process, rotation is checked once per batch instead of once per line, and a
 * failed batch is dropped silently — a debug log must never break a reading.
 */
/** Append one line to the debug log. */
export declare function logDebug(message: string): Promise<void>;
/** Describe an error with its stack, for one log line. */
export declare function describeError(error: unknown): string;
