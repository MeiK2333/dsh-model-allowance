/**
 * Provider balance adapters: the registry.
 *
 * Every adapter declares the routes it serves, the credential reference that
 * authorizes the query, how the request is authenticated, and how the response
 * is projected onto the shared {@link BalanceView} shape.
 */
import { deepseekAdapters } from './deepseek.js';
import { kimiCodingAdapters } from './kimi-coding.js';
import { minimaxCnAdapters } from './minimax-cn.js';
import { openaiCodexAdapters } from './openai-codex.js';
import { opencodeGoAdapters } from './opencode-go.js';
import { placeholderAdapters } from './placeholder.js';
import { qwenTokenPlanAdapters } from './qwen-token-plan.js';
import { KIND_AMOUNT, KIND_QUOTA, } from './shared.js';
import { xaiAdapters } from './xai.js';
import { xiaomiAdapters } from './xiaomi.js';
import { zaiAdapters } from './zai.js';
/** The registry of provider balance adapters, in switcher order. */
export const PROVIDER_ADAPTERS = Object.freeze([
    // Fully implemented adapters
    ...deepseekAdapters,
    ...minimaxCnAdapters,
    ...zaiAdapters,
    ...kimiCodingAdapters,
    ...opencodeGoAdapters,
    ...xiaomiAdapters,
    ...qwenTokenPlanAdapters,
    ...openaiCodexAdapters,
    ...xaiAdapters,
    // Placeholder adapters (unsupported status)
    ...placeholderAdapters,
]);
/** Route to the adapter serving it, resolved once at load. */
const BY_ROUTE = new Map();
/** Host route id to the adapter whose vendor it stands for. */
const BY_MODEL_ROUTE = new Map();
for (const adapter of PROVIDER_ADAPTERS) {
    for (const route of adapter.routes) {
        if (BY_ROUTE.has(route)) {
            throw new Error(`two provider adapters declare the route "${route}"`);
        }
        BY_ROUTE.set(route, adapter);
    }
    for (const route of adapter.modelRoutes ?? []) {
        if (BY_ROUTE.get(route) === adapter)
            continue;
        if (BY_ROUTE.has(route) || BY_MODEL_ROUTE.has(route)) {
            throw new Error(`two provider adapters declare the route "${route}"`);
        }
        BY_MODEL_ROUTE.set(route, adapter);
    }
}
/** Find the adapter serving one provider route. */
export function findAdapter(route) {
    return BY_ROUTE.get(route) ?? BY_MODEL_ROUTE.get(route);
}
/** The Host route ids that stand for the same vendor as one balance route. */
export function aliasesOf(adapter) {
    return (adapter.modelRoutes ?? []).filter((route) => !adapter.routes.includes(route));
}
export { KIND_AMOUNT, KIND_QUOTA };
