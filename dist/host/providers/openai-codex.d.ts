/**
 * OpenAI Codex (ChatGPT subscription) adapter.
 *
 * Reads the official Codex usage endpoint `GET https://chatgpt.com/backend-api/wham/usage`
 * using the OAuth grant stored by pi-ai under `llm-pi-ai/<route>`.
 */
import { type ProviderAdapter } from './shared.ts';
/** The declared adapters this module serves. */
export declare const openaiCodexAdapters: readonly ProviderAdapter[];
