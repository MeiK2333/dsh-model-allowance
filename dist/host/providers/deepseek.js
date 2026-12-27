/**
 * DeepSeek adapters.
 *
 * Two routes exist because two authorizations exist. The signed-in account
 * route forwards to the Host's own `deepseekAccount` service, which already
 * owns that query — re-implementing the Platform call here would be a second
 * source of truth. The API-key route asks the same public endpoint the key
 * itself can read.
 */
import { DEEPSEEK_HOLIDAYS } from './holidays.js';
import { defineSchedule } from './schedule.js';
import { asObject, defineAdapter, KIND_AMOUNT, parseAmount, } from './shared.js';
import { normalizeState, STATUS_DEGRADED, STATUS_MAINTENANCE, STATUS_OPERATIONAL, worstState, } from './status.js';
/**
 * Where DeepSeek's own console shows the same wallet this plugin reads.
 * Verified 2026-11-06.
 */
const CONSOLE = 'https://platform.deepseek.com/usage';
/**
 * DeepSeek publishes its live platform status on a FlashCat status page.
 */
const STATUS = Object.freeze({
    endpoint: 'https://status.deepseek.com/',
    url: 'https://status.deepseek.com',
    parse: parseStatusPage,
});
/**
 * DeepSeek prices by wall clock: Monday to Friday, 09:00–12:00 and
 * 14:00–18:00 Beijing time are peak, and off-peak prices are half. Chinese
 * statutory holidays are off-peak all day; a working weekend stays a weekend
 * under the rule, which names Monday to Friday.
 */
const SCHEDULE = defineSchedule({
    timezone: 'Asia/Shanghai',
    timezoneLabel: { zh: '北京时间', en: 'Beijing time' },
    days: [1, 2, 3, 4, 5],
    windows: [
        { from: '09:00', to: '12:00' },
        { from: '14:00', to: '18:00' },
    ],
    holidays: DEEPSEEK_HOLIDAYS,
    note: { zh: '低谷时段 API 价格减半', en: 'API prices are halved off-peak' },
});
/**
 * Decode the flight payload a Next.js server-rendered page embeds.
 */
function flightText(html) {
    let text = '';
    for (const match of html.matchAll(/self\.__next_f\.push\((\[[\s\S]*?\])\)/g)) {
        try {
            const chunk = JSON.parse(match[1]);
            if (Array.isArray(chunk) && chunk[0] === 1 && typeof chunk[1] === 'string') {
                text += chunk[1];
            }
        }
        catch {
            // Not a [1, text] pair; nothing to add.
        }
    }
    return text;
}
/**
 * Find the page-level `initialData` object inside a flight payload.
 */
function findPageData(node, depth) {
    if (depth > 10 || node === null || typeof node !== 'object')
        return undefined;
    const record = node;
    const initial = record.initialData;
    if (!Array.isArray(node) && initial && Array.isArray(initial.active_changes)) {
        return initial;
    }
    for (const value of Array.isArray(node) ? node : Object.values(record)) {
        const found = findPageData(value, depth + 1);
        if (found !== undefined)
            return found;
    }
    return undefined;
}
/**
 * Read the page-level data row out of one decoded flight payload.
 */
function pageData(payload) {
    for (const line of payload.split('\n')) {
        const separator = line.indexOf(':');
        if (separator <= 0)
            continue;
        const json = line.slice(separator + 1);
        if (!json.startsWith('['))
            continue;
        let node;
        try {
            node = JSON.parse(json);
        }
        catch {
            // A payload row that is not JSON is not a page row.
            continue;
        }
        const found = findPageData(node, 0);
        if (found !== undefined)
            return found;
    }
    return undefined;
}
/**
 * The state one active change implies.
 */
function changeState(change) {
    const record = asObject(change);
    const direct = normalizeState(record.status) ?? normalizeState(record.impact);
    if (direct !== undefined)
        return direct;
    const impacts = [];
    for (const key of ['impacts', 'affected_components', 'sections']) {
        const list = Array.isArray(record[key]) ? record[key] : [];
        for (const entry of list)
            impacts.push(asObject(entry).status);
    }
    const worst = worstState(impacts);
    if (worst !== undefined)
        return worst;
    if (record.type === 'maintenance')
        return STATUS_MAINTENANCE;
    return STATUS_DEGRADED;
}
/**
 * Project one DeepSeek status page.
 */
function parseStatusPage({ text }) {
    const data = pageData(flightText(typeof text === 'string' ? text : ''));
    if (data === undefined)
        throw new Error('no status payload in page');
    const changes = Array.isArray(data.active_changes) ? data.active_changes : [];
    if (changes.length === 0)
        return { state: STATUS_OPERATIONAL };
    const titles = [];
    const states = [];
    for (const change of changes) {
        const record = asObject(change);
        const title = typeof record.title === 'string' ? record.title.trim() : '';
        if (title !== '')
            titles.push(title);
        states.push(changeState(record));
    }
    return {
        state: worstState(states) ?? STATUS_DEGRADED,
        ...(titles.length === 0 ? {} : { summary: titles.join('; ') }),
    };
}
/**
 * Report the same wallet balances the Account settings page shows, through
 * the Host service that already owns that query.
 */
async function readAccountBalance(env) {
    const { route, ctx } = env;
    const account = typeof ctx.get === 'function' ? ctx.get('deepseekAccount') : undefined;
    if (!account || typeof account.getBalance !== 'function') {
        return { provider: route, status: 'unsupported', kind: KIND_AMOUNT };
    }
    const details = await account.getBalance({
        version: '1.0.0',
        locale: 'en',
        timezoneOffsetSeconds: -new Date().getTimezoneOffset() * 60,
    });
    if (!details) {
        return { provider: route, status: 'unconfigured', kind: KIND_AMOUNT };
    }
    if (details.status !== 'ready') {
        return { provider: route, status: 'failed', kind: KIND_AMOUNT, error: 'account balance failed' };
    }
    const wallets = [...(details.value ?? []), ...(details.bonusWallets ?? [])];
    if (wallets.length === 0) {
        return { provider: route, status: 'failed', kind: KIND_AMOUNT, error: 'no wallet in response' };
    }
    // The reading is one figure, so sum wallets that share the primary currency.
    const primary = asObject(wallets[0]);
    const currency = typeof primary.currency === 'string' ? primary.currency : 'CNY';
    let amount = 0;
    for (const wallet of wallets) {
        const record = asObject(wallet);
        if (record.currency !== currency)
            continue;
        amount += parseAmount(record.balance) ?? 0;
    }
    return {
        provider: route,
        status: 'ready',
        kind: KIND_AMOUNT,
        amount,
        currency,
        consoleUrl: CONSOLE,
    };
}
/**
 * Project the API-key route's `/user/balance` body.
 */
function readApiKeyBalance({ route, body }) {
    const infos = Array.isArray(body.balance_infos) ? body.balance_infos : [];
    if (infos.length === 0) {
        return { provider: route, status: 'failed', kind: KIND_AMOUNT, error: 'no balance in response' };
    }
    const primary = asObject(infos[0]);
    const currency = typeof primary.currency === 'string' ? primary.currency : 'CNY';
    let amount = 0;
    for (const info of infos) {
        const record = asObject(info);
        if (record.currency !== currency)
            continue;
        amount += parseAmount(record.total_balance) ?? 0;
    }
    return {
        provider: route,
        status: 'ready',
        kind: KIND_AMOUNT,
        amount,
        currency,
        consoleUrl: CONSOLE,
    };
}
/** DeepSeek's two routes. */
export const deepseekAdapters = [
    defineAdapter({
        id: 'deepseek-account',
        routes: ['deepseek-account'],
        kind: KIND_AMOUNT,
        service: 'deepseekAccount',
        readWithEnv: readAccountBalance,
        consoleUrl: CONSOLE,
        status: STATUS,
        schedule: SCHEDULE,
        display: {
            name: { zh: 'DeepSeek 账号', en: 'DeepSeek account' },
            mark: { icon: 'deepseek', color: '#4d6bfe' },
        },
        fixtures: [
            {
                name: 'wallet plus bonus wallet',
                services: {
                    deepseekAccount: {
                        getBalance: async () => ({
                            status: 'ready',
                            value: [{ currency: 'CNY', balance: '40.00' }],
                            bonusWallets: [{ currency: 'CNY', balance: '6.71' }],
                        }),
                    },
                },
                expect: { status: 'ready', kind: KIND_AMOUNT, amount: 46.71, currency: 'CNY' },
            },
            {
                name: 'service absent',
                services: {},
                expect: { status: 'unsupported', kind: KIND_AMOUNT },
            },
        ],
    }),
    defineAdapter({
        id: 'deepseek-api-key',
        routes: ['deepseek'],
        kind: KIND_AMOUNT,
        modelRoutes: ['deepseek', 'deepseek-official'],
        endpoint: 'https://api.deepseek.com/user/balance',
        auth: 'bearer',
        credentialRefs: ['DEEPSEEK_API_KEY'],
        read: readApiKeyBalance,
        consoleUrl: CONSOLE,
        status: STATUS,
        schedule: SCHEDULE,
        display: {
            name: { zh: 'DeepSeek API', en: 'DeepSeek API' },
            mark: { icon: 'deepseek', color: '#4d6bfe' },
        },
        fixtures: [
            {
                name: 'recorded balance',
                response: {
                    is_available: true,
                    balance_infos: [
                        {
                            currency: 'CNY',
                            total_balance: '46.71',
                            granted_balance: '0.00',
                            topped_up_balance: '46.71',
                        },
                    ],
                },
                apiKey: 'sk-test',
                expect: { status: 'ready', kind: KIND_AMOUNT, amount: 46.71, currency: 'CNY' },
            },
            {
                name: 'multiple currencies keep only the primary wallet',
                response: {
                    is_available: true,
                    balance_infos: [
                        { currency: 'CNY', total_balance: '40.00' },
                        { currency: 'USD', total_balance: '10.00' },
                        { currency: 'CNY', total_balance: '6.71' },
                    ],
                },
                apiKey: 'sk-test',
                expect: { status: 'ready', kind: KIND_AMOUNT, amount: 46.71, currency: 'CNY' },
            },
            {
                name: 'empty balance list',
                response: { is_available: false, balance_infos: [] },
                expect: { status: 'failed', error: 'no balance in response' },
            },
            {
                name: 'key rejected',
                httpStatus: 401,
                expect: { status: 'failed', error: 'HTTP 401' },
            },
        ],
    }),
];
