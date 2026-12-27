/**
 * Host half of the model-allowance bundle.
 *
 * The Host owns every provider credential, queries provider balance endpoints,
 * caches the readings, and publishes them through a Remote controller. The
 * Client half only ever sees readings.
 */
import { type Context, Service } from '@deepseek-ai/cordis';
import z from '@deepseek-ai/schemastery';
import type { BalanceView, Promotion, PromotionsPayload, ProviderEntry, SchedulePayload, StatusView } from '../shared/types.ts';
import { type BalanceListener, BalanceService, type ReadBalanceOptions } from './balance.ts';
import { KIND_AMOUNT, KIND_QUOTA, PROVIDER_ADAPTERS } from './providers/index.ts';
import { BalanceController } from './remote.ts';
import { StatusService } from './status.ts';
/** The resolved plugin configuration. */
export interface ModelAllowanceConfig {
    ttlMs?: number;
    requestTimeoutMs?: number;
    statusTtlMs?: number;
    statusFailureTtlMs?: number;
    statusTimeoutMs?: number;
    debug?: boolean;
}
interface ActiveReading {
    provider: string;
    model: string | undefined;
    count: number;
    until: number;
}
interface PromotionCacheEntry {
    at: number;
    ok: boolean;
    value?: readonly Promotion[];
}
/** The Host-side balance service, registered as `ctx.modelAllowance`. */
declare class ModelAllowanceService extends Service {
    static readonly inject: string[];
    static readonly Config: z<Schemastery.ObjectS<NoInfer<{
        /** Lifetime of one cached reading, in milliseconds; also the sweep period. */
        ttlMs: z<number, number, "defined">;
        /** Timeout for one provider request, in milliseconds. */
        requestTimeoutMs: z<number, number, "defined">;
        /** Lifetime of one successful platform-status reading. */
        statusTtlMs: z<number, number, "defined">;
        /** How long a failed platform-status fetch is remembered. */
        statusFailureTtlMs: z<number, number, "defined">;
        /** Timeout for one platform-status request. */
        statusTimeoutMs: z<number, number, "defined">;
        /** Write each reading and its failure reason to `$DSH_HOME/model-allowance-debug.log`. */
        debug: z<boolean, boolean, "defined">;
    }>>, Schemastery.ObjectT<NoInfer<{
        /** Lifetime of one cached reading, in milliseconds; also the sweep period. */
        ttlMs: z<number, number, "defined">;
        /** Timeout for one provider request, in milliseconds. */
        requestTimeoutMs: z<number, number, "defined">;
        /** Lifetime of one successful platform-status reading. */
        statusTtlMs: z<number, number, "defined">;
        /** How long a failed platform-status fetch is remembered. */
        statusFailureTtlMs: z<number, number, "defined">;
        /** Timeout for one platform-status request. */
        statusTimeoutMs: z<number, number, "defined">;
        /** Write each reading and its failure reason to `$DSH_HOME/model-allowance-debug.log`. */
        debug: z<boolean, boolean, "defined">;
    }>>, "plain">;
    readonly config: ModelAllowanceConfig;
    readonly balance: BalanceService;
    readonly active: Map<string, ActiveReading>;
    readonly promotionReads: Map<string, PromotionCacheEntry>;
    readonly statusService: StatusService;
    readonly controller: BalanceController;
    constructor(ownerContext: Context, config: ModelAllowanceConfig);
    /** Read one provider's balance. */
    read(provider: string, options?: ReadBalanceOptions): Promise<BalanceView>;
    /** Keep one route/model reading in the periodic and turn-end sweeps. */
    track(provider: string, model?: string): () => void;
    /**
     * Mark one reading as recently asked about without holding a stream.
     *
     * Deliberately a normal method, not a `#private` one: Cordis calls service
     * methods through a context shadow, and a private member would fail its
     * brand check with "Receiver must be an instance of class".
     */
    markActive(provider: string, model: string | undefined): void;
    /** Subscribe to new readings for one provider and model. */
    subscribe(provider: string, model: string | undefined, listener: BalanceListener): () => void;
    /** List the providers this installation can read. */
    list(): Promise<ProviderEntry[]>;
    /** Read one provider's platform status, for the card's status row. */
    status(provider: string): Promise<StatusView>;
    /** The pricing schedule a provider meters by, when it publishes one. */
    schedule(provider: string): SchedulePayload | null;
    /** The model-scoped usage promotions a vendor has, when it has any. */
    promotions(provider: string): Promise<PromotionsPayload | null>;
    /** The provider a session with no model selection would use. */
    defaultProvider(): string | undefined;
    /** Refresh every reading a browser is currently watching or recently read. */
    refreshAll(options?: {
        minAgeMs?: number;
    }): Promise<void>;
    /** Run after construction: install refresh triggers and diagnostics. */
    [Service.init](): void;
    /** Read every adapter once and write the outcome to the debug log. */
    probe(): void;
}
export { KIND_AMOUNT, KIND_QUOTA, ModelAllowanceService as default, ModelAllowanceService, PROVIDER_ADAPTERS, };
