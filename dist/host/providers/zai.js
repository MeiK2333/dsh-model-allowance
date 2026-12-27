/**
 * Zhipu ZAI adapter.
 */
import { definePromotions } from './promotions.js';
import { defineSchedule } from './schedule.js';
import { asObject, bindingWindow, defineAdapter, KIND_QUOTA, parseAmount, } from './shared.js';
/** Zhipu's coding-plan overview. Verified 2026-11-06. */
const CONSOLE = 'https://bigmodel.cn/coding-plan/personal/overview';
const SCHEDULE = defineSchedule({
    timezone: 'Asia/Shanghai',
    timezoneLabel: { zh: '北京时间', en: 'Beijing time' },
    days: [1, 2, 3, 4, 5],
    windows: [{ from: '14:00', to: '18:00' }],
    holidays: [],
    note: { zh: '低谷时段积分按 50% 抵扣', en: 'Credits are halved off-peak' },
});
const PROMOTIONS = definePromotions([
    {
        models: ['GLM-5.3-Flash'],
        chip: { zh: '×2', en: '×2' },
        timezone: 'Asia/Shanghai',
        from: '2026-11-24',
        to: '2026-12-24',
        note: {
            zh: '11月24日至12月24日，GLM-5.3-Flash 限时双倍用量。',
            en: 'Nov 24 – Dec 24: limited-time double usage for GLM-5.3-Flash.',
        },
    },
]);
function readQuota({ route, body }) {
    if (typeof body.code === 'number' && body.code !== 200) {
        return {
            provider: route,
            status: 'failed',
            kind: KIND_QUOTA,
            error: String(body.msg ?? body.code),
        };
    }
    const data = asObject(body.data);
    const limits = Array.isArray(data.limits) ? data.limits : [];
    if (limits.length === 0) {
        return { provider: route, status: 'failed', kind: KIND_QUOTA, error: 'no limits in response' };
    }
    const windowOf = (limit, index) => {
        const code = parseAmount(limit.unit);
        const count = parseAmount(limit.number);
        const unit = code === 3 ? 'hour' : code === 6 ? 'week' : 'unknown';
        const total = parseAmount(limit.usage);
        const used = parseAmount(limit.currentValue);
        const spentPercent = parseAmount(limit.percentage);
        const resetAt = parseAmount(limit.nextResetTime);
        const id = unit === 'hour' ? 'session' : unit === 'week' ? 'weekly' : `limit-${String(index)}`;
        return {
            id,
            unit,
            ...(count === undefined ? {} : { count }),
            ...(used === undefined ? {} : { used }),
            ...(total === undefined ? {} : { total }),
            ...(spentPercent === undefined ? {} : { remainingPercent: 100 - spentPercent }),
            ...(resetAt === undefined ? {} : { resetAt }),
        };
    };
    const windows = limits.map((limit, index) => windowOf(asObject(limit), index));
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
/** Zhipu ZAI's coding-plan routes: the CN plan and the international route. */
export const zaiAdapters = [
    defineAdapter({
        id: 'zai-coding-cn',
        routes: ['zai', 'zai-coding-cn'],
        kind: KIND_QUOTA,
        endpoint: 'https://open.bigmodel.cn/api/monitor/usage/quota/limit',
        auth: 'raw',
        credentialRefs: ['ZAI_API_KEY', 'ZAI_CODING_CN_API_KEY'],
        read: readQuota,
        consoleUrl: CONSOLE,
        schedule: SCHEDULE,
        promotions: PROMOTIONS,
        display: {
            name: { zh: '智谱 ZAI', en: 'Zhipu ZAI' },
            mark: { icon: 'zhipu', color: '#5668f5' },
        },
        fixtures: [
            {
                name: 'recorded limits',
                response: {
                    code: 200,
                    data: {
                        limits: [
                            {
                                type: 'CREDIT_LIMIT',
                                unit: 3,
                                number: 5,
                                usage: 2000,
                                currentValue: 0,
                                remaining: 2000,
                                percentage: 0,
                            },
                            {
                                type: 'CREDIT_LIMIT',
                                unit: 6,
                                number: 1,
                                usage: 10000,
                                currentValue: 10071,
                                remaining: 0,
                                percentage: 100,
                                nextResetTime: 1794305132998,
                            },
                        ],
                        level: 'lite',
                    },
                },
                apiKey: 'test-key',
                expect: {
                    status: 'ready',
                    kind: KIND_QUOTA,
                    percent: 0,
                    windows: [
                        {
                            id: 'session',
                            unit: 'hour',
                            count: 5,
                            total: 2000,
                            used: 0,
                            remainingPercent: 100,
                        },
                        {
                            id: 'weekly',
                            unit: 'week',
                            total: 10000,
                            used: 10071,
                            remainingPercent: 0,
                            resetAt: 1794305132998,
                        },
                    ],
                },
            },
            {
                name: 'envelope rejected',
                response: { code: 1000, msg: 'token expired' },
                expect: { status: 'failed', error: 'token expired' },
            },
        ],
    }),
];
