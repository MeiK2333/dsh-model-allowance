/**
 * DeepSeek adapters.
 *
 * Two routes exist because two authorizations exist. The signed-in account
 * route forwards to the Host's own `deepseekAccount` service, which already
 * owns that query — re-implementing the Platform call here would be a second
 * source of truth. The API-key route asks the same public endpoint the key
 * itself can read.
 */
import { type ProviderAdapter } from './shared.ts';
/** DeepSeek's two routes. */
export declare const deepseekAdapters: readonly ProviderAdapter[];
