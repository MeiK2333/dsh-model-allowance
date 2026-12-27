/**
 * OpenCode Go adapter.
 *
 * The Go plan meters three windows and reports each as the share already
 * spent — the opposite direction of every other vendor this plugin reads —
 * plus the instant it resets.
 */
import { type ProviderAdapter } from './shared.ts';
/** OpenCode Go's route. */
export declare const opencodeGoAdapters: readonly ProviderAdapter[];
