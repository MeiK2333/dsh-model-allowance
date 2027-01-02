/**
 * xAI (Grok / The X Subscription) adapter.
 *
 * Reads the Grok CLI billing endpoint using the OAuth grant pi-ai stores under
 * `llm-pi-ai/xai`; the same endpoint backs the CLI's `/usage` command.
 */
import { asObject, bindingWindow, defineAdapter, KIND_QUOTA, parseAmount, parseInstant, } from './shared.js';
import { statuspageView } from './status.js';
/** The Grok CLI billing endpoint; `format=credits` selects the included pool. */
const BILLING_ENDPOINT = 'https://cli-chat-proxy.grok.com/v1/billing?format=credits';
/** Subscription side, where the included pool itself is shown. */
const CONSOLE = 'https://grok.com/dashboard/usage';
/**
 * The status page is browser-facing and answers this plugin's request with a
 * 403; the card still carries the link so the user can open it themselves.
 */
const STATUS = Object.freeze({
    endpoint: 'https://status.x.ai/api-chat',
    url: 'https://status.x.ai/api-chat',
    parse: statuspageView,
});
/** pi-ai owns the xAI OAuth grant under this credential scope. */
const CREDENTIAL_SCOPE = 'llm-pi-ai';
/** The metering period the API reports, named the way the card renders it. */
const PERIODS = {
    USAGE_PERIOD_TYPE_WEEKLY: { id: 'weekly', unit: 'week' },
    USAGE_PERIOD_TYPE_MONTHLY: { id: 'monthly', unit: 'month' },
};
/** Read the current-period share through the host's own xAI grant. */
async function readXaiQuota({ route, ctx, signal }) {
    const credentials = typeof ctx?.get === 'function' ? ctx.get('credentials') : undefined;
    let record;
    if (credentials !== undefined && typeof credentials.readRecord === 'function') {
        try {
            record = await credentials.readRecord(`${CREDENTIAL_SCOPE}/${route}`);
        }
        catch {
            record = undefined;
        }
    }
    const payload = asObject(record?.payload);
    const access = typeof payload.access === 'string' ? payload.access : '';
    if (access === '') {
        return {
            provider: route,
            status: 'failed',
            kind: KIND_QUOTA,
            error: '仅支持 SuperGrok / X 订阅登录（DSH 的 xAI OAuth），API Key 无法查询该额度',
        };
    }
    const expires = parseAmount(payload.expires);
    if (expires !== undefined && expires <= Date.now()) {
        return {
            provider: route,
            status: 'failed',
            kind: KIND_QUOTA,
            error: 'xAI 登录态已过期，在 DSH 里用一次 xAI 模型即可自动刷新',
        };
    }
    const response = await fetch(BILLING_ENDPOINT, {
        headers: { authorization: `Bearer ${access}`, accept: 'application/json' },
        signal,
    });
    if (response.status === 401 || response.status === 403) {
        return {
            provider: route,
            status: 'failed',
            kind: KIND_QUOTA,
            error: `Grok 授权被拒（HTTP ${String(response.status)}），请在 DSH 里重新登录 xAI`,
        };
    }
    if (!response.ok) {
        return {
            provider: route,
            status: 'failed',
            kind: KIND_QUOTA,
            error: `HTTP ${String(response.status)}`,
        };
    }
    const body = asObject(await response.json());
    const config = asObject(body.config);
    const used = parseAmount(config.creditUsagePercent);
    if (used === undefined) {
        return {
            provider: route,
            status: 'failed',
            kind: KIND_QUOTA,
            error: 'billing 未返回额度百分比（上游接口可能已变更）',
        };
    }
    const period = asObject(config.currentPeriod);
    const type = typeof period.type === 'string' ? period.type : '';
    const shape = PERIODS[type] ?? { id: 'current', unit: 'unknown' };
    const resetAt = parseInstant(period.end) ?? parseInstant(config.billingPeriodEnd);
    const windows = [
        {
            id: shape.id,
            unit: shape.unit,
            remainingPercent: Math.max(0, Math.round((100 - used) * 100) / 100),
            ...(resetAt === undefined ? {} : { resetAt }),
        },
    ];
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
const RECORDED_EXPIRES = 4102444800000; // 2100-01-01
const RECORDED_WEEK_END = Date.parse('2027-01-07T05:33:30.132+00:00');
const RECORDED_MONTH_END = Date.parse('2027-02-01T00:00:00+00:00');
const RECORDED_CREDENTIALS = {
    readRecord: async (key) => key === 'llm-pi-ai/xai'
        ? {
            kind: 'grant',
            payload: {
                type: 'oauth',
                access: 'recorded-access',
                refresh: 'recorded-refresh',
                expires: RECORDED_EXPIRES,
            },
        }
        : undefined,
};
const RECORDED_WEEKLY = {
    config: {
        currentPeriod: {
            type: 'USAGE_PERIOD_TYPE_WEEKLY',
            start: '2026-12-31T05:33:30.132+00:00',
            end: '2027-01-07T05:33:30.132+00:00',
        },
        creditUsagePercent: 11,
        prepaidBalance: { val: 0 },
        additionalUsageLimit: {
            state: 'STATE_NONE',
            spent: { val: 0 },
            resetsAt: '2027-02-01T00:00:00+00:00',
        },
        billingPeriodStart: '2026-12-31T05:33:30.132+00:00',
        billingPeriodEnd: '2027-01-07T05:33:30.132+00:00',
    },
};
const RECORDED_MONTHLY = {
    config: {
        currentPeriod: {
            type: 'USAGE_PERIOD_TYPE_MONTHLY',
            start: '2027-01-01T00:00:00+00:00',
            end: '2027-02-01T00:00:00+00:00',
        },
        creditUsagePercent: 40,
        billingPeriodEnd: '2027-02-01T00:00:00+00:00',
    },
};
/** The declared adapters this module serves. */
export const xaiAdapters = [
    defineAdapter({
        id: 'xai',
        routes: ['xai'],
        kind: KIND_QUOTA,
        consoleUrl: CONSOLE,
        status: STATUS,
        display: {
            name: { zh: 'xAI (Grok)', en: 'xAI (Grok)' },
            mark: { icon: 'xai', color: 'var(--dsw-alias-label-primary)' },
        },
        readWithEnv: readXaiQuota,
        fixtures: [
            {
                name: 'recorded weekly pool reports the share left',
                services: { credentials: RECORDED_CREDENTIALS },
                response: RECORDED_WEEKLY,
                expect: {
                    status: 'ready',
                    kind: KIND_QUOTA,
                    percent: 89,
                    resetsAt: RECORDED_WEEK_END,
                    windows: [
                        {
                            id: 'weekly',
                            unit: 'week',
                            remainingPercent: 89,
                            resetAt: RECORDED_WEEK_END,
                        },
                    ],
                    consoleUrl: CONSOLE,
                },
            },
            {
                name: 'a legacy monthly pool maps to a monthly window',
                services: { credentials: RECORDED_CREDENTIALS },
                response: RECORDED_MONTHLY,
                expect: {
                    status: 'ready',
                    kind: KIND_QUOTA,
                    percent: 60,
                    resetsAt: RECORDED_MONTH_END,
                    windows: [
                        {
                            id: 'monthly',
                            unit: 'month',
                            remainingPercent: 60,
                            resetAt: RECORDED_MONTH_END,
                        },
                    ],
                },
            },
            {
                name: 'an unrecognized period type still reports the share',
                services: { credentials: RECORDED_CREDENTIALS },
                response: {
                    config: {
                        currentPeriod: { type: 'USAGE_PERIOD_TYPE_DAILY', end: '2027-01-03T00:00:00+00:00' },
                        creditUsagePercent: 25,
                    },
                },
                expect: {
                    status: 'ready',
                    percent: 75,
                    windows: [{ id: 'current', unit: 'unknown', remainingPercent: 75 }],
                },
            },
            {
                name: 'no subscription grant points API-key users at the subscription',
                services: {},
                expect: {
                    status: 'failed',
                    kind: KIND_QUOTA,
                    error: '仅支持 SuperGrok / X 订阅登录（DSH 的 xAI OAuth），API Key 无法查询该额度',
                },
            },
            {
                name: 'an expired grant is reported, never self-refreshed',
                services: {
                    credentials: {
                        readRecord: async () => ({
                            kind: 'grant',
                            payload: { type: 'oauth', access: 'a', expires: 1 },
                        }),
                    },
                },
                expect: {
                    status: 'failed',
                    kind: KIND_QUOTA,
                    error: 'xAI 登录态已过期，在 DSH 里用一次 xAI 模型即可自动刷新',
                },
            },
            {
                name: 'an authorization refusal names the status',
                services: { credentials: RECORDED_CREDENTIALS },
                response: RECORDED_WEEKLY,
                httpStatus: 401,
                expect: {
                    status: 'failed',
                    kind: KIND_QUOTA,
                    error: 'Grok 授权被拒（HTTP 401），请在 DSH 里重新登录 xAI',
                },
            },
            {
                name: 'a billing server error names its status',
                services: { credentials: RECORDED_CREDENTIALS },
                response: {},
                httpStatus: 500,
                expect: { status: 'failed', kind: KIND_QUOTA, error: 'HTTP 500' },
            },
            {
                name: 'a response without a usage percentage is refused',
                services: { credentials: RECORDED_CREDENTIALS },
                response: {
                    config: {
                        currentPeriod: { type: 'USAGE_PERIOD_TYPE_WEEKLY', end: '2027-01-07T00:00:00+00:00' },
                    },
                },
                expect: {
                    status: 'failed',
                    kind: KIND_QUOTA,
                    error: 'billing 未返回额度百分比（上游接口可能已变更）',
                },
            },
        ],
    }),
];
