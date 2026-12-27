/**
 * Placeholder adapters for platforms without balance API support.
 *
 * These adapters declare the routes they serve and return `unsupported` status,
 * indicating that no balance or quota reading is available for these providers
 * while keeping their models switchable from the card.
 */
import { type ProviderAdapter } from './shared.ts';
/** All placeholder adapters, in display order. */
export declare const placeholderAdapters: readonly ProviderAdapter[];
