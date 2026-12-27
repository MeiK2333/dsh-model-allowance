/**
 * Shared machinery for provider balance adapters.
 *
 * An adapter declares the routes it serves, how its query is authorized, and
 * how the provider's response is projected onto the shared `BalanceView`
 * shape. The projection is always bespoke — every provider words its response
 * differently — so this module owns only what every adapter repeats: the
 * quantity dimensions, the tolerant readers for numbers and instants, the
 * window-length naming, the HTTP request that signs and bounds one query, and
 * the validation that keeps a newly added vendor honest about its metadata.
 */
import type { Context } from '@deepseek-ai/cordis';
import type { BalanceKind, BalanceView, BalanceWindow, LocalizedText, Promotion, Schedule, StatusState, WindowUnit } from '../../shared/types.ts';
/** A provider reports a monetary balance. */
export declare const KIND_AMOUNT: 'amount';
/** A provider reports a remaining allowance (quota, time, call count). */
export declare const KIND_QUOTA: 'quota';
/** Signing style a provider endpoint accepts. */
export type AuthStyle = 'bearer' | 'raw';
/** Live platform status source declared by a provider adapter. */
export interface StatusSource {
    readonly endpoint: string;
    readonly url: string;
    readonly parse: (env: {
        text?: string;
        json?: unknown;
        response?: unknown;
    }) => {
        state: StatusState;
        summary?: string;
    };
}
/** Display metadata declared by a provider adapter. */
export interface AdapterDisplay {
    readonly name: LocalizedText;
    readonly mark: {
        readonly icon?: string;
        readonly color: string;
    };
}
/** What a `readWithEnv` adapter may use to answer one reading. */
export interface AdapterEnv {
    route: string;
    apiKey: string | undefined;
    ctx: Context;
    signal: AbortSignal;
    model?: string;
}
/** Context passed to an endpoint adapter's `read` projection. */
export interface EndpointReadEnv {
    route: string;
    apiKey: string;
    body: Record<string, unknown>;
    model?: string;
}
/** Recorded response fixture proving an adapter's projection still parses. */
export interface AdapterFixture {
    readonly name: string;
    readonly route?: string;
    readonly response?: Record<string, unknown>;
    readonly responses?: readonly Record<string, unknown>[];
    readonly httpStatus?: number;
    readonly services?: Record<string, unknown>;
    readonly apiKey?: string;
    readonly model?: string;
    readonly expect: Record<string, unknown>;
    readonly absent?: readonly string[];
}
/** Shared fields for all adapter declarations. */
interface BaseAdapterSpec {
    id: string;
    routes: readonly string[];
    modelRoutes?: readonly string[];
    kind: BalanceKind;
    modelScoped?: boolean;
    consoleUrl?: string;
    setupUrl?: string;
    service?: string;
    credentialRefs?: readonly string[];
    display: AdapterDisplay;
    status?: StatusSource;
    schedule?: Schedule;
    promotions?: readonly Promotion[];
    readPromotions?: (env: {
        signal: AbortSignal;
    }) => Promise<readonly Promotion[]>;
    fixtures: readonly AdapterFixture[];
}
/** Endpoint-backed adapter declaration. */
export interface EndpointAdapterSpec extends BaseAdapterSpec {
    endpoint: string;
    auth: AuthStyle;
    read: (env: EndpointReadEnv) => BalanceView | Promise<BalanceView>;
    readWithEnv?: never;
}
/** Custom-environment adapter declaration (e.g. Host service or multi-step chain). */
export interface EnvAdapterSpec extends BaseAdapterSpec {
    endpoint?: never;
    auth?: never;
    read?: never;
    readWithEnv: (env: AdapterEnv) => Promise<BalanceView>;
}
export type AdapterSpec = EndpointAdapterSpec | EnvAdapterSpec;
/** One declared provider adapter, as {@link defineAdapter} normalizes it. */
export interface ProviderAdapter {
    readonly id: string;
    readonly routes: readonly string[];
    readonly modelRoutes?: readonly string[];
    readonly kind: BalanceKind;
    readonly modelScoped?: boolean;
    readonly consoleUrl?: string;
    readonly setupUrl?: string;
    readonly service?: string;
    readonly http?: {
        readonly endpoint: string;
        readonly auth: AuthStyle;
    };
    readonly credentialRefs: readonly string[];
    readonly display: AdapterDisplay;
    readonly status?: StatusSource;
    readonly schedule?: Schedule;
    readonly promotions?: readonly Promotion[];
    readonly readPromotions?: (env: {
        signal: AbortSignal;
    }) => Promise<readonly Promotion[]>;
    readonly read?: (env: EndpointReadEnv) => BalanceView | Promise<BalanceView>;
    readonly readWithEnv?: (env: AdapterEnv) => Promise<BalanceView>;
    readonly fixtures: readonly AdapterFixture[];
}
/**
 * Read a JSON body as a plain object.
 */
export declare function asObject(payload: unknown): Record<string, unknown>;
/**
 * Parse a numeric string the providers use for money amounts.
 */
export declare function parseAmount(value: unknown): number | undefined;
/**
 * Parse an instant the providers report, as epoch milliseconds or ISO text.
 *
 * Reset times arrive in three shapes across the vendors: epoch milliseconds
 * (MiniMax, Zhipu), RFC 3339 text (Kimi, OpenCode), and numeric strings. One
 * reader keeps every adapter from inventing its own numeric-string heuristic.
 */
export declare function parseInstant(value: unknown): number | undefined;
/**
 * Name a window length from its duration.
 *
 * Reporting the window the provider actually enforces matters: MiniMax meters
 * a 7-day window, not a calendar month, and saying "month" would be wrong.
 */
export declare function windowLength(ms: number | undefined): {
    unit: Extract<WindowUnit, 'hour' | 'day' | 'month' | 'unknown'>;
    count?: number;
};
/**
 * The most-constrained window of a reading.
 *
 * The badge speaks for the window closest to its limit; the panel breaks the
 * rest down. A window that reports no percentage cannot constrain anything,
 * so it sorts last.
 */
export declare function bindingWindow<T extends BalanceWindow>(windows: readonly T[]): T | undefined;
/**
 * Declare one provider adapter and refuse a declaration that cannot work.
 *
 * Two forms exist. An endpoint adapter names its URL and signing style, so the
 * balance service is the only code that performs the request: timeout, status
 * mapping, and JSON decoding behave the same for every provider, and the
 * vendor file only projects the body. A `readWithEnv` adapter performs its own
 * read, which is what a Host-service-backed route needs.
 */
export declare function defineAdapter(spec: AdapterSpec): ProviderAdapter;
/**
 * Perform one endpoint adapter query and project its body.
 *
 * The service owns the transport so every provider shares one timeout, one
 * status mapping, and one decode step; the adapter owns only the projection.
 * Transport failures throw and are translated by the caller, exactly like a
 * failed `response.json()`.
 */
export declare function readEndpointAdapter(adapter: ProviderAdapter, { route, apiKey, signal, model, }: {
    route: string;
    apiKey: string;
    signal: AbortSignal;
    model?: string;
}): Promise<BalanceView>;
/**
 * The wire metadata for one adapter: what the browser needs to name and draw
 * the route without knowing any vendor.
 */
export declare function displayOf(adapter: ProviderAdapter): {
    name: LocalizedText;
    color: string;
    iconHint?: string;
};
export type { BalanceKind, BalanceView, BalanceWindow };
