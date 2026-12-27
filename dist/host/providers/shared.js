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
/** A provider reports a monetary balance. */
export const KIND_AMOUNT = 'amount';
/** A provider reports a remaining allowance (quota, time, call count). */
export const KIND_QUOTA = 'quota';
/** Signing styles a provider endpoint accepts. */
const AUTH_STYLES = new Set(['bearer', 'raw']);
/** The credential-reference grammar the harness credentials service accepts. */
const REF_PATTERN = /^[A-Za-z_][A-Za-z0-9_]*$/;
/**
 * Read a JSON body as a plain object.
 */
export function asObject(payload) {
    return payload && typeof payload === 'object' ? payload : {};
}
/**
 * Parse a numeric string the providers use for money amounts.
 */
export function parseAmount(value) {
    const parsed = typeof value === 'number' ? value : Number.parseFloat(String(value ?? ''));
    return Number.isFinite(parsed) ? parsed : undefined;
}
/**
 * Parse an instant the providers report, as epoch milliseconds or ISO text.
 *
 * Reset times arrive in three shapes across the vendors: epoch milliseconds
 * (MiniMax, Zhipu), RFC 3339 text (Kimi, OpenCode), and numeric strings. One
 * reader keeps every adapter from inventing its own numeric-string heuristic.
 */
export function parseInstant(value) {
    if (typeof value === 'number')
        return Number.isFinite(value) ? value : undefined;
    if (typeof value !== 'string')
        return undefined;
    const text = value.trim();
    if (text === '')
        return undefined;
    if (/^\d+(?:\.\d+)?$/.test(text)) {
        const numeric = Number(text);
        return Number.isFinite(numeric) ? numeric : undefined;
    }
    const parsed = Date.parse(text);
    return Number.isFinite(parsed) ? parsed : undefined;
}
/**
 * Name a window length from its duration.
 *
 * Reporting the window the provider actually enforces matters: MiniMax meters
 * a 7-day window, not a calendar month, and saying "month" would be wrong.
 */
export function windowLength(ms) {
    if (ms === undefined || !Number.isFinite(ms) || ms <= 0)
        return { unit: 'unknown' };
    const hours = ms / 3_600_000;
    if (hours < 24)
        return { unit: 'hour', count: Math.round(hours) };
    const days = ms / 86_400_000;
    if (days < 28)
        return { unit: 'day', count: Math.round(days) };
    return { unit: 'month', count: Math.round(days / 30) };
}
/**
 * The most-constrained window of a reading.
 *
 * The badge speaks for the window closest to its limit; the panel breaks the
 * rest down. A window that reports no percentage cannot constrain anything,
 * so it sorts last.
 */
export function bindingWindow(windows) {
    return windows.reduce((current, candidate) => {
        const a = current?.remainingPercent ?? Number.POSITIVE_INFINITY;
        const b = candidate.remainingPercent ?? Number.POSITIVE_INFINITY;
        return b < a ? candidate : current;
    }, undefined);
}
/**
 * Declare one provider adapter and refuse a declaration that cannot work.
 *
 * Two forms exist. An endpoint adapter names its URL and signing style, so the
 * balance service is the only code that performs the request: timeout, status
 * mapping, and JSON decoding behave the same for every provider, and the
 * vendor file only projects the body. A `readWithEnv` adapter performs its own
 * read, which is what a Host-service-backed route needs.
 */
export function defineAdapter(spec) {
    const where = `adapter "${String(spec?.id)}"`;
    if (typeof spec?.id !== 'string' || spec.id === '') {
        throw new Error('a provider adapter needs a non-empty id');
    }
    if (!Array.isArray(spec.routes) || spec.routes.length === 0) {
        throw new Error(`${where} declares no routes`);
    }
    for (const route of spec.routes) {
        if (typeof route !== 'string' || route === '')
            throw new Error(`${where} has an empty route`);
    }
    if (spec.kind !== KIND_AMOUNT && spec.kind !== KIND_QUOTA) {
        throw new Error(`${where} must declare kind "${KIND_AMOUNT}" or "${KIND_QUOTA}"`);
    }
    if (spec.consoleUrl !== undefined) {
        if (typeof spec.consoleUrl !== 'string' || !spec.consoleUrl.startsWith('https://')) {
            throw new Error(`${where} needs an https console link`);
        }
    }
    if (spec.setupUrl !== undefined) {
        if (typeof spec.setupUrl !== 'string' || !spec.setupUrl.startsWith('https://')) {
            throw new Error(`${where} needs an https setup guide link`);
        }
    }
    if (spec.status !== undefined) {
        if (typeof spec.status !== 'object' || spec.status === null) {
            throw new Error(`${where} declares an unreadable status source`);
        }
        if (typeof spec.status.endpoint !== 'string' || !spec.status.endpoint.startsWith('https://')) {
            throw new Error(`${where} needs an https status endpoint`);
        }
        if (typeof spec.status.url !== 'string' || !spec.status.url.startsWith('https://')) {
            throw new Error(`${where} needs an https status page link`);
        }
        if (typeof spec.status.parse !== 'function') {
            throw new Error(`${where} needs a status parser`);
        }
    }
    const name = spec.display?.name;
    if (typeof name?.zh !== 'string' ||
        name.zh === '' ||
        typeof name?.en !== 'string' ||
        name.en === '') {
        throw new Error(`${where} needs a display name for both zh and en`);
    }
    const color = spec.display?.mark?.color;
    if (typeof color !== 'string' || color === '')
        throw new Error(`${where} needs a brand colour`);
    const hasEndpoint = spec.endpoint !== undefined;
    const hasEnvRead = typeof spec.readWithEnv === 'function';
    if (hasEndpoint === hasEnvRead) {
        throw new Error(`${where} must declare exactly one of endpoint and readWithEnv`);
    }
    if (hasEndpoint) {
        if (typeof spec.endpoint !== 'string' || !spec.endpoint.startsWith('https://')) {
            throw new Error(`${where} needs an https endpoint`);
        }
        if (spec.auth === undefined || !AUTH_STYLES.has(spec.auth)) {
            throw new Error(`${where} needs an auth style (${[...AUTH_STYLES].join(' or ')})`);
        }
        if (typeof spec.read !== 'function') {
            throw new Error(`${where} needs a read() to project the response`);
        }
    }
    if (spec.service !== undefined && (typeof spec.service !== 'string' || spec.service === '')) {
        throw new Error(`${where} names an empty service`);
    }
    for (const ref of spec.credentialRefs ?? []) {
        if (typeof ref !== 'string' || !REF_PATTERN.test(ref)) {
            throw new Error(`${where} names an invalid credential reference "${String(ref)}"`);
        }
    }
    if (spec.schedule !== undefined &&
        (typeof spec.schedule !== 'object' || spec.schedule === null)) {
        throw new Error(`${where} declares an unreadable schedule`);
    }
    if (spec.promotions !== undefined && !Array.isArray(spec.promotions)) {
        throw new Error(`${where} declares unreadable promotions`);
    }
    if (spec.readPromotions !== undefined && typeof spec.readPromotions !== 'function') {
        throw new Error(`${where} declares an unreadable promotions source`);
    }
    const fixtures = spec.fixtures ?? [];
    if (!Array.isArray(fixtures) || fixtures.length === 0) {
        throw new Error(`${where} ships no fixture, so nothing would prove it still parses`);
    }
    return Object.freeze({
        id: spec.id,
        routes: Object.freeze([...spec.routes]),
        ...(spec.modelRoutes === undefined
            ? {}
            : { modelRoutes: Object.freeze([...spec.modelRoutes]) }),
        kind: spec.kind,
        ...(spec.modelScoped === true ? { modelScoped: true } : {}),
        ...(spec.consoleUrl === undefined ? {} : { consoleUrl: spec.consoleUrl }),
        ...(spec.setupUrl === undefined ? {} : { setupUrl: spec.setupUrl }),
        service: spec.service,
        http: hasEndpoint && spec.endpoint !== undefined && spec.auth !== undefined
            ? Object.freeze({ endpoint: spec.endpoint, auth: spec.auth })
            : undefined,
        credentialRefs: Object.freeze([...(spec.credentialRefs ?? [])]),
        display: Object.freeze({
            name: Object.freeze({ zh: name.zh, en: name.en }),
            mark: Object.freeze({
                ...(typeof spec.display.mark.icon === 'string' && spec.display.mark.icon !== ''
                    ? { icon: spec.display.mark.icon }
                    : {}),
                color,
            }),
        }),
        status: spec.status === undefined
            ? undefined
            : Object.freeze({
                endpoint: spec.status.endpoint,
                url: spec.status.url,
                parse: spec.status.parse,
            }),
        schedule: spec.schedule,
        ...(spec.promotions === undefined || spec.promotions.length === 0
            ? {}
            : { promotions: Object.freeze([...spec.promotions]) }),
        ...(spec.readPromotions === undefined ? {} : { readPromotions: spec.readPromotions }),
        read: spec.read,
        readWithEnv: spec.readWithEnv,
        fixtures: Object.freeze(fixtures.map((fixture) => Object.freeze({ ...fixture }))),
    });
}
/**
 * Perform one endpoint adapter query and project its body.
 *
 * The service owns the transport so every provider shares one timeout, one
 * status mapping, and one decode step; the adapter owns only the projection.
 * Transport failures throw and are translated by the caller, exactly like a
 * failed `response.json()`.
 */
export async function readEndpointAdapter(adapter, { route, apiKey, signal, model, }) {
    if (adapter.http === undefined || adapter.read === undefined) {
        throw new Error('adapter has no endpoint');
    }
    const headers = adapter.http.auth === 'bearer'
        ? { authorization: `Bearer ${apiKey}` }
        : { authorization: String(apiKey) };
    const response = await fetch(adapter.http.endpoint, { headers, signal });
    if (!response.ok) {
        return {
            provider: route,
            status: 'failed',
            kind: adapter.kind,
            error: `HTTP ${response.status}`,
        };
    }
    const body = asObject(await response.json());
    return await adapter.read({ route, apiKey, body, model });
}
/**
 * The wire metadata for one adapter: what the browser needs to name and draw
 * the route without knowing any vendor.
 */
export function displayOf(adapter) {
    return {
        name: { ...adapter.display.name },
        color: adapter.display.mark.color,
        ...(adapter.display.mark.icon === undefined ? {} : { iconHint: adapter.display.mark.icon }),
    };
}
