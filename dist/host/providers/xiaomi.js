/**
 * Xiaomi MiMo adapters.
 */
import { defineSchedule } from './schedule.js';
import { asObject, defineAdapter, KIND_AMOUNT, KIND_QUOTA, parseAmount, windowLength, } from './shared.js';
/** MiMo's wallet page. Verified 2026-11-16. */
const BALANCE_CONSOLE = 'https://platform.xiaomimimo.com/console/balance';
/** MiMo's plan management page. Verified 2026-11-16. */
const PLAN_CONSOLE = 'https://platform.xiaomimimo.com/console/plan-manage';
const CN_SCHEDULE = defineSchedule({
    timezone: 'Asia/Shanghai',
    timezoneLabel: { zh: '北京时间', en: 'Beijing time' },
    days: [0, 1, 2, 3, 4, 5, 6],
    windows: [{ from: '08:00', to: '24:00' }],
    holidays: [],
    note: {
        zh: '低谷时段（每日 00:00–08:00）积分按 0.8 倍消耗',
        en: 'Credits are consumed at 0.8x off-peak, daily 00:00–08:00',
    },
});
function readBalance({ route, body }) {
    const infos = Array.isArray(body.balance_infos) ? body.balance_infos : [];
    if (infos.length === 0) {
        return { provider: route, status: 'failed', kind: KIND_AMOUNT, error: 'no balance in response' };
    }
    const primary = asObject(infos[0]);
    const amount = parseAmount(primary.total_available);
    if (amount === undefined) {
        return { provider: route, status: 'failed', kind: KIND_AMOUNT, error: 'no balance in response' };
    }
    const currency = typeof primary.currency === 'string' ? primary.currency : 'CNY';
    return {
        provider: route,
        status: 'ready',
        kind: KIND_AMOUNT,
        amount,
        currency,
        consoleUrl: BALANCE_CONSOLE,
    };
}
function parseUtcInstant(value) {
    if (typeof value !== 'string')
        return undefined;
    const text = value.trim();
    if (!/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/.test(text))
        return undefined;
    const parsed = Date.parse(`${text.replace(' ', 'T')}Z`);
    return Number.isFinite(parsed) ? parsed : undefined;
}
function readTokenPlan({ route, body }) {
    const quota = asObject(body.quota);
    const total = parseAmount(quota.total_credits);
    if (total === undefined || total <= 0) {
        return { provider: route, status: 'failed', kind: KIND_QUOTA, error: 'no quota in response' };
    }
    const used = parseAmount(quota.used_credits);
    const remaining = parseAmount(quota.remaining_credits);
    const remainingPercent = remaining === undefined ? undefined : (remaining / total) * 100;
    const period = asObject(body.period);
    const start = parseUtcInstant(period.start_at);
    const end = parseUtcInstant(period.end_at);
    const window = {
        id: 'monthly',
        ...windowLength(start !== undefined && end !== undefined ? end - start : undefined),
        total,
        ...(used === undefined ? {} : { used }),
        ...(remainingPercent === undefined ? {} : { remainingPercent }),
        ...(end === undefined ? {} : { resetAt: end }),
    };
    return {
        provider: route,
        status: 'ready',
        kind: KIND_QUOTA,
        ...(remainingPercent === undefined ? {} : { percent: remainingPercent }),
        ...(end === undefined ? {} : { resetsAt: end }),
        windows: [window],
        consoleUrl: PLAN_CONSOLE,
    };
}
const RECORDED_PLAN = {
    object: 'token_plan',
    plan_code: 'lite',
    period: { start_at: '2026-11-16 06:42:34', end_at: '2026-12-16 23:59:59' },
    quota: { total_credits: 4100000000, used_credits: 4042860, remaining_credits: 4095957140 },
    auto_renew: false,
    claw_enabled: false,
};
const RECORDED_PLAN_EXPECT = {
    status: 'ready',
    kind: KIND_QUOTA,
    percent: (4095957140 / 4100000000) * 100,
    resetsAt: Date.parse('2026-12-16T23:59:59Z'),
    windows: [
        {
            id: 'monthly',
            unit: 'month',
            count: 1,
            total: 4100000000,
            used: 4042860,
            remainingPercent: (4095957140 / 4100000000) * 100,
            resetAt: Date.parse('2026-12-16T23:59:59Z'),
        },
    ],
};
function tokenPlanAdapter({ id, cluster, credentialRef, name, schedule, extraFixtures = [], }) {
    return defineAdapter({
        id,
        routes: [id],
        kind: KIND_QUOTA,
        endpoint: `https://${cluster}.xiaomimimo.com/v1/platform/token_plan`,
        auth: 'bearer',
        credentialRefs: [credentialRef],
        read: readTokenPlan,
        consoleUrl: PLAN_CONSOLE,
        schedule,
        display: {
            name,
            mark: { icon: 'xiaomi', color: '#1F2329' },
        },
        fixtures: [
            {
                name: 'recorded billing period',
                response: RECORDED_PLAN,
                apiKey: 'tp-test',
                expect: RECORDED_PLAN_EXPECT,
            },
            ...extraFixtures,
        ],
    });
}
/** Xiaomi MiMo's wallet route and three Token Plan clusters. */
export const xiaomiAdapters = [
    defineAdapter({
        id: 'xiaomi',
        routes: ['xiaomi'],
        kind: KIND_AMOUNT,
        endpoint: 'https://api.xiaomimimo.com/v1/platform/balance',
        auth: 'bearer',
        credentialRefs: ['XIAOMI_API_KEY'],
        read: readBalance,
        consoleUrl: BALANCE_CONSOLE,
        display: {
            name: { zh: 'Xiaomi MiMo', en: 'Xiaomi MiMo' },
            mark: { icon: 'xiaomi', color: '#1F2329' },
        },
        fixtures: [
            {
                name: 'recorded wallet',
                response: {
                    object: 'balance',
                    is_available: true,
                    balance_infos: [
                        {
                            currency: 'CNY',
                            cash_balance: '0.00',
                            gift_balance: '5.00',
                            frozen_balance: '0.00',
                            credit_limit: '0.00',
                            credit_available: '0.00',
                            total_available: '5.00',
                        },
                    ],
                },
                apiKey: 'sk-test',
                expect: { status: 'ready', kind: KIND_AMOUNT, amount: 5, currency: 'CNY' },
            },
            {
                name: 'empty balance list',
                response: { object: 'balance', is_available: false, balance_infos: [] },
                expect: { status: 'failed', error: 'no balance in response' },
            },
            {
                name: 'key rejected',
                httpStatus: 401,
                expect: { status: 'failed', error: 'HTTP 401' },
            },
        ],
    }),
    tokenPlanAdapter({
        id: 'xiaomi-token-plan-cn',
        cluster: 'token-plan-cn',
        credentialRef: 'XIAOMI_TOKEN_PLAN_CN_API_KEY',
        name: { zh: 'Xiaomi MiMo Token Plan (国内)', en: 'Xiaomi MiMo Token Plan (CN)' },
        schedule: CN_SCHEDULE,
        extraFixtures: [
            {
                name: 'no quota in response',
                response: { object: 'token_plan', plan_code: 'lite' },
                expect: { status: 'failed', error: 'no quota in response' },
            },
            {
                name: 'key rejected',
                httpStatus: 401,
                expect: { status: 'failed', error: 'HTTP 401' },
            },
        ],
    }),
    tokenPlanAdapter({
        id: 'xiaomi-token-plan-ams',
        cluster: 'token-plan-ams',
        credentialRef: 'XIAOMI_TOKEN_PLAN_AMS_API_KEY',
        name: { zh: 'Xiaomi MiMo Token Plan (阿姆斯特丹)', en: 'Xiaomi MiMo Token Plan (AMS)' },
    }),
    tokenPlanAdapter({
        id: 'xiaomi-token-plan-sgp',
        cluster: 'token-plan-sgp',
        credentialRef: 'XIAOMI_TOKEN_PLAN_SGP_API_KEY',
        name: { zh: 'Xiaomi MiMo Token Plan (新加坡)', en: 'Xiaomi MiMo Token Plan (SGP)' },
    }),
];
