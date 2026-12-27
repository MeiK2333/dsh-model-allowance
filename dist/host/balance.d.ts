/**
 * The balance service: credential resolution, provider queries, caching, and
 * the refresh triggers.
 *
 * The service is Host-only. It is the single place that holds a provider
 * credential, so a browser never sees one.
 */
import type { Context } from '@deepseek-ai/cordis';
import type { BalanceView, ProviderEntry } from '../shared/types.ts';
import { type RouteCredentialResolver } from './credentials.ts';
interface CacheEntry {
    view: BalanceView;
    at: number;
    failures?: number;
    failedAt?: number;
}
export interface BalanceServiceOptions {
    ttlMs?: number;
    requestTimeoutMs?: number;
}
export interface ReadBalanceOptions {
    force?: boolean;
    model?: string;
    bypassBackoff?: boolean;
}
export type BalanceListener = (view: BalanceView) => void;
/** Host-side balance readings, keyed by provider route. */
export declare class BalanceService {
    #private;
    readonly ctx: Context;
    readonly resolveCredential: (ref: string) => Promise<string | undefined>;
    readonly ttlMs: number;
    readonly requestTimeoutMs: number;
    readonly routeCredentials: RouteCredentialResolver;
    readonly cache: Map<string, CacheEntry>;
    readonly lastPublished: Map<string, BalanceView>;
    readonly inflight: Map<string, Promise<BalanceView>>;
    readonly listeners: Map<string, Set<BalanceListener>>;
    constructor({ ctx, resolveCredential, options, }: {
        ctx: Context;
        resolveCredential: (ref: string) => Promise<string | undefined>;
        options?: BalanceServiceOptions;
    });
    /** Read one provider's balance, reusing a fresh cached reading. */
    read(route: string, options?: ReadBalanceOptions): Promise<BalanceView>;
    /** The cached reading, without refreshing it. */
    peek(route: string, model?: string): BalanceView | undefined;
    /** Drop one provider's cached reading so the next read refetches. */
    invalidate(route: string, model?: string): void;
    /** List every route this installation can read, with display metadata. */
    available(): Promise<ProviderEntry[]>;
    /** Drop every cached reading. */
    invalidateAll(): void;
    /** Subscribe to readings for one provider route and model. */
    subscribe(route: string, listener: BalanceListener): () => void;
    subscribe(route: string, model: string | undefined, listener: BalanceListener): () => void;
}
export {};
