/**
 * The Remote controller exposing balance readings to the browser.
 *
 * The controller is the only thing a browser can reach. It never returns a
 * credential: a reading carries the amount or allowance, the outcome, and a
 * console link.
 */
import type { Context } from '@deepseek-ai/cordis';
import { TypertRemoteService } from '@deepseek-ai/dsh-typert-protocol';
import type { BalanceView, PromotionsPayload, ProviderEntry, SchedulePayload, StatusView, TestCredentialsResult, WireCapabilities } from '../shared/types.ts';
/** Balance readings for the current conversation's provider. */
export declare class BalanceController extends TypertRemoteService {
    static readonly __applyRemoteMarkers: ReadonlyArray<(instance: BalanceController) => void>;
    constructor(ctx: Context);
    /** Advertise the wire capabilities this Host supports. */
    capabilities(): Promise<WireCapabilities>;
    /** Read one provider's balance. */
    balance(provider: string, model?: string): Promise<BalanceView>;
    /** List the providers this installation can read, for the card's switcher. */
    list(): Promise<ProviderEntry[]>;
    /** Walk a provider's credential chain against the live endpoints. */
    testCredentials(accessKeyId: string, secretAccessKey: string): Promise<TestCredentialsResult>;
    /** Read one provider's platform status. */
    status(provider: string): Promise<StatusView>;
    /** The pricing schedule a provider meters by, when it publishes one. */
    schedule(provider: string): Promise<SchedulePayload | null>;
    /** The model-scoped usage promotions a vendor declares, when it has any. */
    promotions(provider: string): Promise<PromotionsPayload | null>;
    /** The provider a session with no model selection would use. */
    defaultProvider(): Promise<{
        provider?: string;
    }>;
    /** Force a fresh reading, bypassing the cache and backoff. */
    refresh(provider: string, model?: string): Promise<BalanceView>;
    /** Stream balance readings for one provider and model until the stream ends. */
    watch(provider: string, model: string | undefined, signal: AbortSignal): AsyncGenerator<BalanceView>;
}
