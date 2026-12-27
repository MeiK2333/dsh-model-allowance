/**
 * MiniMax (CN) adapter.
 *
 * The coding plan answers a GET with bearer auth; a POST with a `key` body is
 * the pay-as-you-go shape and returns 404 for a plan key, so the GET is the
 * only form worth asking. The plan meters a 5-hour window and a 7-day window
 * and reports both as remaining percentages plus the closing timestamp of
 * each — a single "remaining" number cannot express that.
 */
import { type ProviderAdapter } from './shared.ts';
/** MiniMax (CN)'s coding-plan route. */
export declare const minimaxCnAdapters: readonly ProviderAdapter[];
