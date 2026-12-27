/**
 * Provider balance adapters: the registry.
 *
 * Every adapter declares the routes it serves, the credential reference that
 * authorizes the query, how the request is authenticated, and how the response
 * is projected onto the shared {@link BalanceView} shape.
 */
import { type AdapterEnv, type BalanceView, KIND_AMOUNT, KIND_QUOTA, type ProviderAdapter } from './shared.ts';
/** The registry of provider balance adapters, in switcher order. */
export declare const PROVIDER_ADAPTERS: readonly ProviderAdapter[];
/** Find the adapter serving one provider route. */
export declare function findAdapter(route: string): ProviderAdapter | undefined;
/** The Host route ids that stand for the same vendor as one balance route. */
export declare function aliasesOf(adapter: ProviderAdapter): readonly string[];
export type { AdapterEnv, BalanceView, ProviderAdapter };
export { KIND_AMOUNT, KIND_QUOTA };
