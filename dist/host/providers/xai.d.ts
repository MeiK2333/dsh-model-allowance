/**
 * xAI (Grok / The X Subscription) adapter.
 *
 * Reads the Grok CLI billing endpoint using the OAuth grant pi-ai stores under
 * `llm-pi-ai/xai`; the same endpoint backs the CLI's `/usage` command.
 */
import { type ProviderAdapter } from './shared.ts';
/** The declared adapters this module serves. */
export declare const xaiAdapters: readonly ProviderAdapter[];
