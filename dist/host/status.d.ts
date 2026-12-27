/**
 * Provider platform status.
 *
 * A reading is cached per source, not per route: the two DeepSeek routes share
 * one status page, and asking twice must not mean fetching twice.
 */
import type { Context } from '@deepseek-ai/cordis';
import type { StatusState, StatusView } from '../shared/types.ts';
export type { StatusView };
export interface StatusServiceOptions {
    ttlMs?: number;
    failureTtlMs?: number;
    timeoutMs?: number;
}
interface StatusReading {
    state: StatusState;
    summary?: string;
    url?: string;
    updatedAt?: number;
    error?: string;
}
interface CacheEntry {
    view: StatusReading;
    at: number;
    failed: boolean;
}
/** Host-side status readings, keyed by source endpoint. */
export declare class StatusService {
    #private;
    readonly ctx: Context;
    readonly ttlMs: number;
    readonly failureTtlMs: number;
    readonly timeoutMs: number;
    readonly cache: Map<string, CacheEntry>;
    readonly inflight: Map<string, Promise<StatusReading>>;
    constructor({ ctx, options }: {
        ctx: Context;
        options?: StatusServiceOptions;
    });
    /** Read one provider's platform status. */
    read(provider: string): Promise<StatusView>;
}
