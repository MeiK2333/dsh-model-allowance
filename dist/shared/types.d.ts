/**
 * Shared domain and wire types used by both the Host service and the browser
 * client. Keeping these in one place prevents Host/Client contract drift.
 */
/** Quantity dimension of a balance reading. */
export type BalanceKind = 'amount' | 'quota';
/** Outcome of a balance reading. */
export type BalanceStatus = 'ready' | 'unsupported' | 'unconfigured' | 'failed';
/** Length unit of a metering window. */
export type WindowUnit = 'hour' | 'day' | 'week' | 'month' | 'unknown';
/** Complete bilingual copy declared by the Host. */
export interface LocalizedText {
    readonly zh: string;
    readonly en: string;
}
/** Partial bilingual copy as received over the wire. */
export interface PartialLocalizedText {
    readonly zh?: string;
    readonly en?: string;
}
/**
 * One metering window a subscription plan enforces.
 */
export interface BalanceWindow {
    id: string;
    unit: WindowUnit;
    label?: PartialLocalizedText;
    count?: number;
    used?: number;
    total?: number;
    remainingPercent?: number;
    resetAt?: number;
}
/** Movement since the previous published reading. */
export interface ConsumptionDelta {
    kind: 'amount' | 'percent';
    delta: number;
    at: number;
}
/**
 * Shared reading shape returned by every provider adapter and streamed to the
 * browser.
 */
export interface BalanceView {
    provider: string;
    status: BalanceStatus;
    kind?: BalanceKind;
    amount?: number;
    currency?: string;
    remaining?: number;
    total?: number;
    percent?: number;
    remainingMs?: number;
    resetsAt?: number;
    windows?: readonly BalanceWindow[];
    consumption?: ConsumptionDelta;
    consoleUrl?: string;
    setupUrl?: string;
    updatedAt?: number;
    error?: string;
}
/** Shared vocabulary for provider platform status. */
export type StatusState = 'operational' | 'degraded' | 'partial-outage' | 'major-outage' | 'maintenance' | 'unknown';
/** Platform status reading for one provider route. */
export interface StatusView {
    provider: string;
    state: StatusState;
    summary?: string;
    url?: string;
    updatedAt?: number;
    error?: string;
}
/** One same-day wall-clock peak window (`HH:MM` to `HH:MM` or `24:00`). */
export interface ScheduleWindow {
    readonly from: string;
    readonly to: string;
}
/** Time-of-day pricing schedule declared by a provider. */
export interface Schedule {
    readonly timezone: string;
    readonly timezoneLabel: LocalizedText;
    readonly days: readonly number[];
    readonly windows: readonly ScheduleWindow[];
    readonly holidays: readonly string[];
    readonly note?: LocalizedText;
}
/** Pricing schedule published over the wire for one provider route. */
export interface SchedulePayload {
    readonly provider: string;
    readonly timezone: string;
    readonly timezoneLabel: PartialLocalizedText;
    readonly days: readonly number[];
    readonly windows: readonly ScheduleWindow[];
    readonly holidays?: readonly string[];
    readonly note?: PartialLocalizedText;
}
/** Daily wall-clock window for a promotion (`to < from` crosses midnight). */
export interface DailyWindow {
    readonly from: string;
    readonly to: string;
}
/** Model-scoped usage promotion. */
export interface Promotion {
    readonly models: readonly string[];
    readonly chip: PartialLocalizedText;
    readonly note: PartialLocalizedText;
    readonly timezone?: string;
    readonly from?: string;
    readonly to?: string;
    readonly daily?: DailyWindow;
}
/** Promotions published over the wire for one provider route. */
export interface PromotionsPayload {
    readonly provider: string;
    readonly promotions: readonly Promotion[];
}
/** Provider directory entry exposed by `balance/list`. */
export interface ProviderEntry {
    route: string;
    configured: boolean;
    name?: PartialLocalizedText;
    color?: string;
    iconHint?: string;
    aliases?: readonly string[];
    modelRoutes?: readonly string[];
}
/** Outcome of verifying a provider's credential pair against live endpoints. */
export type TestCredentialsResult = {
    ok: true;
} | {
    ok: false;
    error: string;
};
/** Wire capabilities advertised by the Host. */
export interface WireCapabilities {
    modelScoped: boolean;
}
