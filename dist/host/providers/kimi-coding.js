/**
 * Kimi for Coding adapter.
 *
 * The official kimi-cli exposes the plan through `GET {base}/usages` with the
 * account key. The body has changed shape across releases: older responses
 * carry one `usage` bucket plus rate-limit `limits`, newer ones carry a
 * `usages` map whose entries report a 0–1 `used_ratio`. Both shapes are read
 * here, a window this module cannot decode is skipped, and duplicate windows
 * reported by both shapes are merged rather than shown twice.
 */
import { asObject, bindingWindow, defineAdapter, KIND_QUOTA, parseAmount, parseInstant, windowLength, } from './shared.js';
import { statuspageView } from './status.js';
/** Kimi's coding console, where plan usage is shown. */
const CONSOLE = 'https://www.kimi.com/code/console';
/**
 * Moonshot — the platform behind Kimi — publishes its live status on an
 * Atlassian Statuspage.
 */
const STATUS = Object.freeze({
    endpoint: 'https://status.moonshot.cn/api/v2/status.json',
    url: 'https://status.moonshot.cn',
    parse: statuspageView,
});
/** Scale one Kimi window duration to milliseconds. */
function windowMs(window) {
    const record = asObject(window);
    const duration = parseAmount(record.duration);
    if (duration === undefined || duration <= 0)
        return undefined;
    const unit = String(record.timeUnit ?? '').toUpperCase();
    if (unit.endsWith('MINUTE'))
        return duration * 60_000;
    if (unit.endsWith('HOUR'))
        return duration * 3_600_000;
    if (unit.endsWith('DAY'))
        return duration * 86_400_000;
    if (unit.endsWith('WEEK'))
        return duration * 7 * 86_400_000;
    return undefined;
}
/** Clamp a percentage into the range a progress bar can show. */
function clampPercent(value) {
    return Math.min(100, Math.max(0, Math.round(value * 100) / 100));
}
/** The remaining share one bucket reports. */
function remainingPercent(bucket) {
    const percent = parseAmount(bucket.remaining_percent ?? bucket.remainingPercent);
    if (percent !== undefined)
        return clampPercent(percent);
    const ratio = parseAmount(bucket.used_ratio ?? bucket.usedRatio);
    if (ratio !== undefined) {
        if (ratio > 1)
            return clampPercent(100 - ratio);
        return clampPercent((1 - ratio) * 100);
    }
    const total = parseAmount(bucket.limit);
    const used = parseAmount(bucket.used);
    const remaining = parseAmount(bucket.remaining);
    if (total !== undefined && total > 0) {
        if (used !== undefined)
            return clampPercent((1 - used / total) * 100);
        if (remaining !== undefined)
            return clampPercent((remaining / total) * 100);
    }
    return undefined;
}
/** The countable fields one bucket reports. */
function counts(bucket) {
    const total = parseAmount(bucket.limit);
    const remaining = parseAmount(bucket.remaining);
    let used = parseAmount(bucket.used);
    if (used === undefined && total !== undefined && remaining !== undefined)
        used = total - remaining;
    return {
        ...(total === undefined ? {} : { total }),
        ...(used === undefined ? {} : { used }),
    };
}
/** The reset instant one bucket reports. */
function resetOf(bucket) {
    const resetAt = parseInstant(bucket.resetTime ?? bucket.reset_time ?? bucket.resetAt ?? bucket.reset_at);
    return resetAt === undefined ? {} : { resetAt };
}
/** The window shape a `usages` key names. */
function usageShape(key) {
    const normalized = key.toLowerCase().replace(/[^a-z0-9]+/g, '');
    if (normalized.includes('5h') || normalized.includes('5hour') || normalized.includes('session')) {
        return { id: 'session', unit: 'hour', count: 5 };
    }
    if (normalized.includes('7d') || normalized.includes('weekly') || normalized.includes('week')) {
        return { id: 'weekly', unit: 'week' };
    }
    if (normalized.includes('monthtotal')) {
        return {
            id: 'monthly-total',
            unit: 'month',
            label: { zh: '每月总额度', en: 'Monthly total' },
        };
    }
    if (normalized.includes('monthcode')) {
        return {
            id: 'monthly-code',
            unit: 'month',
            label: { zh: '每月代码额度', en: 'Monthly code' },
        };
    }
    if (normalized.includes('month'))
        return { id: 'monthly', unit: 'month' };
    if (normalized.includes('day'))
        return { id: `usages-${key}`, unit: 'day' };
    if (normalized.includes('hour'))
        return { id: `usages-${key}`, unit: 'hour' };
    return { id: `usages-${key}`, unit: 'unknown' };
}
/** Project one Kimi usage body. */
function readUsage({ route, body }) {
    const windows = [];
    const byId = new Map();
    const pushWindow = (window) => {
        const existing = byId.get(window.id);
        if (existing === undefined) {
            byId.set(window.id, window);
            windows.push(window);
            return;
        }
        if (existing.count === undefined && window.count !== undefined)
            existing.count = window.count;
        if (existing.total === undefined && window.total !== undefined)
            existing.total = window.total;
        if (existing.used === undefined && window.used !== undefined)
            existing.used = window.used;
        if (existing.resetAt === undefined && window.resetAt !== undefined) {
            existing.resetAt = window.resetAt;
        }
    };
    // Newer responses: one used-ratio entry per plan window.
    const usages = asObject(body.usages);
    for (const [key, entry] of Object.entries(usages)) {
        const raw = asObject(entry);
        const record = { ...asObject(raw.detail), ...raw };
        const percent = remainingPercent(record);
        if (percent === undefined)
            continue;
        pushWindow({
            ...usageShape(key),
            remainingPercent: percent,
            ...resetOf(record),
        });
    }
    // Older responses: one weekly bucket with limit/used/remaining.
    const weekly = asObject(body.usage);
    const weeklyPercent = remainingPercent(weekly);
    if (weeklyPercent !== undefined) {
        pushWindow({
            id: 'weekly',
            unit: 'week',
            ...counts(weekly),
            remainingPercent: weeklyPercent,
            ...resetOf(weekly),
        });
    }
    // Rate-limit windows.
    const limitEntries = Array.isArray(body.limits)
        ? body.limits
        : body.limits !== null && typeof body.limits === 'object'
            ? [body.limits]
            : [];
    for (const entry of limitEntries) {
        const record = asObject(entry);
        const detail = asObject(record.detail);
        const bucket = { ...detail, ...record };
        const percent = remainingPercent(bucket);
        if (percent === undefined)
            continue;
        const length = windowLength(windowMs(record.window));
        const id = length.unit === 'hour'
            ? 'session'
            : length.unit === 'day' && length.count === 7
                ? 'weekly'
                : `limit-${String(windows.length)}`;
        pushWindow({
            id,
            ...length,
            ...counts(bucket),
            remainingPercent: percent,
            ...resetOf(bucket),
        });
    }
    if (windows.length === 0) {
        return {
            provider: route,
            status: 'failed',
            kind: KIND_QUOTA,
            error: 'no usage in response',
        };
    }
    windows.sort((left, right) => Number(left.id === 'monthly-total') - Number(right.id === 'monthly-total'));
    const binding = bindingWindow(windows);
    return {
        provider: route,
        status: 'ready',
        kind: KIND_QUOTA,
        ...(binding?.remainingPercent === undefined ? {} : { percent: binding.remainingPercent }),
        ...(binding?.resetAt === undefined ? {} : { resetsAt: binding.resetAt }),
        windows,
        consoleUrl: CONSOLE,
    };
}
/** Kimi for Coding's route. */
export const kimiCodingAdapters = [
    defineAdapter({
        id: 'kimi-coding',
        routes: ['kimi-coding'],
        kind: KIND_QUOTA,
        endpoint: 'https://api.kimi.com/coding/v1/usages',
        auth: 'bearer',
        credentialRefs: ['KIMI_API_KEY'],
        read: readUsage,
        consoleUrl: CONSOLE,
        status: STATUS,
        display: {
            name: { zh: 'Kimi Coding', en: 'Kimi Coding' },
            mark: { icon: 'kimi', color: '#636ff6' },
        },
        fixtures: [
            {
                name: 'recorded weekly and five-hour windows',
                response: {
                    user: { userId: 'u1', membership: { level: 'LEVEL_STANDARD' } },
                    usage: {
                        limit: '100',
                        used: '40',
                        remaining: '60',
                        resetTime: '2026-08-04T11:05:18Z',
                    },
                    limits: [
                        {
                            window: { duration: 300, timeUnit: 'TIME_UNIT_MINUTE' },
                            detail: {
                                limit: '100',
                                used: '25',
                                remaining: '75',
                                resetTime: '2026-07-28T16:05:18Z',
                            },
                        },
                    ],
                    parallel: { limit: '30' },
                },
                apiKey: 'sk-test',
                expect: {
                    status: 'ready',
                    kind: KIND_QUOTA,
                    percent: 60,
                    windows: [
                        {
                            id: 'weekly',
                            unit: 'week',
                            total: 100,
                            used: 40,
                            remainingPercent: 60,
                            resetAt: Date.parse('2026-08-04T11:05:18Z'),
                        },
                        {
                            id: 'session',
                            unit: 'hour',
                            count: 5,
                            total: 100,
                            used: 25,
                            remainingPercent: 75,
                            resetAt: Date.parse('2026-07-28T16:05:18Z'),
                        },
                    ],
                },
            },
            {
                name: 'newer usages map with used ratios',
                response: {
                    usages: {
                        limit_5h: { used_ratio: 0.2, reset_time: '2026-11-06T06:05:18Z' },
                        limit_7d: { used_ratio: 0.45, reset_time: '2026-11-10T00:00:00Z' },
                        limit_month_total: { used_ratio: 0.1, reset_time: '2026-12-01T00:00:00Z' },
                        limit_month_code: { used_ratio: 0.05, reset_time: '2026-12-01T00:00:00Z' },
                    },
                    limits: [
                        {
                            window: { duration: 300, timeUnit: 'TIME_UNIT_MINUTE' },
                            limit: '100',
                            used: '20',
                            resetTime: '2026-11-06T06:05:18Z',
                        },
                    ],
                },
                apiKey: 'sk-test',
                expect: {
                    status: 'ready',
                    percent: 55,
                    windows: [
                        {
                            id: 'session',
                            unit: 'hour',
                            count: 5,
                            remainingPercent: 80,
                            resetAt: Date.parse('2026-11-06T06:05:18Z'),
                        },
                        {
                            id: 'weekly',
                            unit: 'week',
                            remainingPercent: 55,
                            resetAt: Date.parse('2026-11-10T00:00:00Z'),
                        },
                        {
                            id: 'monthly-code',
                            unit: 'month',
                            label: { zh: '每月代码额度', en: 'Monthly code' },
                            remainingPercent: 95,
                        },
                        {
                            id: 'monthly-total',
                            unit: 'month',
                            label: { zh: '每月总额度', en: 'Monthly total' },
                            remainingPercent: 90,
                        },
                    ],
                },
            },
            {
                name: 'rate limits carry their fields at the top level',
                response: {
                    limits: [
                        {
                            window: { duration: 300, timeUnit: 'TIME_UNIT_MINUTE' },
                            limit: '100',
                            used: '60',
                            resetTime: '2026-11-06T06:05:18Z',
                        },
                    ],
                },
                apiKey: 'sk-test',
                expect: {
                    status: 'ready',
                    percent: 40,
                    windows: [
                        {
                            id: 'session',
                            unit: 'hour',
                            count: 5,
                            total: 100,
                            used: 60,
                            remainingPercent: 40,
                        },
                    ],
                },
            },
            {
                name: 'a remaining-only bucket still yields counts',
                response: {
                    usage: { limit: '100', remaining: '60', resetTime: '2026-08-04T11:05:18Z' },
                },
                apiKey: 'sk-test',
                expect: {
                    status: 'ready',
                    percent: 60,
                    windows: [
                        {
                            id: 'weekly',
                            unit: 'week',
                            total: 100,
                            used: 40,
                            remainingPercent: 60,
                        },
                    ],
                },
            },
            {
                name: 'malformed week, decodable rate limit',
                response: {
                    usage: { limit: 'nope', used: '1', resetTime: null },
                    limits: [
                        {
                            window: { duration: 300, timeUnit: 'TIME_UNIT_MINUTE' },
                            detail: { limit: '100', used: '10', resetTime: '2026-07-28T16:05:18Z' },
                        },
                    ],
                },
                expect: {
                    status: 'ready',
                    percent: 90,
                    windows: [
                        {
                            id: 'session',
                            unit: 'hour',
                            count: 5,
                            total: 100,
                            used: 10,
                            remainingPercent: 90,
                        },
                    ],
                },
            },
            {
                name: 'no decodable window',
                response: { usage: {}, limits: [] },
                expect: { status: 'failed', error: 'no usage in response' },
            },
            {
                name: 'key rejected',
                httpStatus: 401,
                expect: { status: 'failed', error: 'HTTP 401' },
            },
        ],
    }),
];
