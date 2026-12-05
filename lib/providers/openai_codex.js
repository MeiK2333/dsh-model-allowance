/**
 * OpenAI Codex (ChatGPT subscription) adapter.
 *
 * Shun-mao ("with the grain") by construction:
 *  - The data source is the vendor's OWN usage endpoint
 *    `GET https://chatgpt.com/backend-api/wham/usage` — the same one the official
 *    Codex CLI polls. One cheap metadata GET; it spends no plan quota, runs no
 *    inference and bills no turn (even an exhausted plan answers 200).
 *  - Authorization reuses the grant the host already owns and refreshes:
 *    pi-ai stores the ChatGPT OAuth under the credential record
 *    `llm-pi-ai/openai-codex` (kind `grant`, payload {access, refresh, expires,
 *    accountId}). This adapter only READS that record; it never refreshes a
 *    token itself, never spoofs a browser, and never posts a billed probe.
 *  - The request carries the official Codex client headers (bearer +
 *    ChatGPT-Account-Id + codex_cli_rs originator), matching what DSH's own
 *    pi-ai Codex provider sends.
 *
 * The plan meters a short rolling window (primary, usually 5 h) and a long one
 * (secondary, usually weekly). Each reports `used_percent`; the shared shape
 * carries the share LEFT, so this projects `100 - used_percent`. Window length
 * is read from `limit_window_seconds` rather than assumed, because Plus plans
 * have been seen to report a single seven-day primary window with no secondary.
 */

import { asObject, bindingWindow, defineAdapter, KIND_QUOTA, parseAmount } from './shared.js'

/**
 * The host credential service widened to the record half of the seam: the
 * Codex OAuth is a `grant` record read via readRecord, not an env resolve.
 * @typedef {{ readRecord?: (key: string) => Promise<{ payload?: Record<string, unknown> } | undefined> }} GrantReader
 */

/** The official Codex usage endpoint (same one the Codex CLI polls). */
const USAGE_ENDPOINT = 'https://chatgpt.com/backend-api/wham/usage'

/** Subscription side, where the plan itself lives — not the API billing console. */
const CONSOLE = 'https://chatgpt.com/'

/** pi-ai owns the Codex OAuth grant under this credential scope. */
const CREDENTIAL_SCOPE = 'llm-pi-ai'

/**
 * Name a window length from its duration in seconds, preferring whole weeks for
 * the long window so a 7-day plan reads as "1 week", not "7 days".
 * @param {number | undefined} seconds
 * @returns {{unit: 'hour'|'day'|'week'|'month'|'unknown', count?: number}}
 */
function windowShape(seconds) {
  if (seconds === undefined || !Number.isFinite(seconds) || seconds <= 0) return { unit: 'unknown' }
  const hours = seconds / 3600
  if (hours < 24) return { unit: 'hour', count: Math.round(hours) }
  const days = seconds / 86400
  if (days >= 7 && days < 28 && Number.isInteger(days / 7)) return { unit: 'week', count: days / 7 }
  if (days < 28) return { unit: 'day', count: Math.round(days) }
  return { unit: 'month', count: Math.round(days / 30) }
}

/**
 * Project one rate-limit window onto the shared BalanceWindow shape.
 * @param {unknown} raw The vendor window node.
 * @param {string} id Stable positional identity (`session` / `weekly`).
 * @returns {import('./shared.js').BalanceWindow | undefined}
 */
function projectWindow(raw, id) {
  const node = asObject(raw)
  const used = parseAmount(node.used_percent)
  if (used === undefined) return undefined
  const shape = windowShape(parseAmount(node.limit_window_seconds))
  // reset_at is epoch SECONDS; fall back to the relative reset_after_seconds.
  const resetAtSec = parseAmount(node.reset_at)
  const resetAfter = parseAmount(node.reset_after_seconds)
  const resetAt =
    resetAtSec !== undefined
      ? resetAtSec * 1000
      : resetAfter !== undefined
        ? Date.now() + resetAfter * 1000
        : undefined
  return {
    id,
    unit: shape.unit,
    ...(shape.count === undefined ? {} : { count: shape.count }),
    remainingPercent: Math.max(0, Math.round((100 - used) * 100) / 100),
    ...(resetAt === undefined ? {} : { resetAt }),
  }
}

/**
 * Read the Codex subscription rate-limit windows through the host's own grant.
 * @param {import('../providers.js').AdapterEnv} env Query context.
 * @returns {Promise<import('../providers.js').BalanceView>} The reading.
 */
async function readCodexUsage({ route, ctx, signal }) {
  const credentials = /** @type {GrantReader | undefined} */ (
    typeof ctx?.get === 'function' ? ctx.get('credentials') : undefined
  )
  if (credentials === undefined || typeof credentials.readRecord !== 'function') {
    return { provider: route, status: 'unconfigured', kind: KIND_QUOTA }
  }
  // The grant key is deterministic from the route: <pi-ai scope>/<route>.
  let record
  try {
    record = await credentials.readRecord(`${CREDENTIAL_SCOPE}/${route}`)
  } catch {
    record = undefined
  }
  const payload = asObject(record?.payload)
  const access = typeof payload.access === 'string' ? payload.access : ''
  const accountId = typeof payload.accountId === 'string' ? payload.accountId : ''
  if (access === '' || accountId === '') {
    return { provider: route, status: 'unconfigured', kind: KIND_QUOTA }
  }
  // Never refresh the token here — the host (pi-ai) owns refresh. An expired
  // grant is reported so the user knows one Codex request will renew it.
  const expires = parseAmount(payload.expires)
  if (expires !== undefined && expires <= Date.now()) {
    return {
      provider: route,
      status: 'failed',
      kind: KIND_QUOTA,
      error: 'Codex 登录态已过期，在 DSH 里用一次 Codex 模型即可自动刷新',
    }
  }

  const response = await fetch(USAGE_ENDPOINT, {
    headers: {
      authorization: `Bearer ${access}`,
      'ChatGPT-Account-Id': accountId,
      'User-Agent': 'codex_cli_rs/0.164.0',
      originator: 'codex_cli_rs',
      accept: 'application/json',
    },
    signal,
  })
  if (response.status === 401 || response.status === 403) {
    return {
      provider: route,
      status: 'failed',
      kind: KIND_QUOTA,
      error: `Codex 授权被拒（HTTP ${String(response.status)}），请重新登录 ChatGPT/Codex`,
    }
  }
  if (!response.ok) {
    return {
      provider: route,
      status: 'failed',
      kind: KIND_QUOTA,
      error: `HTTP ${String(response.status)}`,
    }
  }
  const body = asObject(await response.json())
  const rateLimit = asObject(body.rate_limit)
  /** @type {import('./shared.js').BalanceWindow[]} */
  const windows = []
  const primary = projectWindow(rateLimit.primary_window, 'session')
  if (primary !== undefined) windows.push(primary)
  const secondary = projectWindow(rateLimit.secondary_window, 'weekly')
  if (secondary !== undefined) windows.push(secondary)
  if (windows.length === 0) {
    return {
      provider: route,
      status: 'failed',
      kind: KIND_QUOTA,
      error: 'wham/usage 未返回限流窗口（上游接口可能已变更）',
    }
  }
  const binding = bindingWindow(windows)
  return {
    provider: route,
    status: 'ready',
    kind: KIND_QUOTA,
    ...(binding?.remainingPercent === undefined ? {} : { percent: binding.remainingPercent }),
    ...(binding?.resetAt === undefined ? {} : { resetsAt: binding.resetAt }),
    windows,
    consoleUrl: CONSOLE,
  }
}

/** A recorded future expiry so fixtures read as a live grant. */
const RECORDED_EXPIRES = 4102444800000 // 2100-01-01

/** The host grant record, as pi-ai stores it (values recorded, not real). */
const RECORDED_CREDENTIALS = {
  readRecord: async (key) =>
    key === 'llm-pi-ai/openai-codex'
      ? {
          kind: 'grant',
          payload: {
            type: 'oauth',
            access: 'recorded-access',
            refresh: 'recorded-refresh',
            expires: RECORDED_EXPIRES,
            accountId: 'recorded-account',
          },
        }
      : undefined,
}

/** An exhausted Plus plan: 5 h window full, weekly window 78 % used. PII stripped. */
const RECORDED_EXHAUSTED = {
  plan_type: 'plus',
  rate_limit: {
    allowed: false,
    limit_reached: true,
    primary_window: {
      used_percent: 100,
      limit_window_seconds: 18000,
      reset_after_seconds: 12650,
      reset_at: 1796495712,
    },
    secondary_window: {
      used_percent: 78,
      limit_window_seconds: 604800,
      reset_after_seconds: 426554,
      reset_at: 1796909616,
    },
  },
}

/** A healthy plan: 5 h window 30 % used, weekly 10 % used. */
const RECORDED_HEALTHY = {
  plan_type: 'plus',
  rate_limit: {
    allowed: true,
    limit_reached: false,
    primary_window: {
      used_percent: 30,
      limit_window_seconds: 18000,
      reset_after_seconds: 9000,
      reset_at: 1796495712,
    },
    secondary_window: {
      used_percent: 10,
      limit_window_seconds: 604800,
      reset_after_seconds: 500000,
      reset_at: 1796909616,
    },
  },
}

/** A single seven-day primary window, no secondary (seen on some Plus plans). */
const RECORDED_SINGLE = {
  plan_type: 'plus',
  rate_limit: {
    allowed: true,
    limit_reached: false,
    primary_window: {
      used_percent: 60,
      limit_window_seconds: 604800,
      reset_after_seconds: 300000,
      reset_at: 1796909616,
    },
    secondary_window: null,
  },
}

/** The declared adapters this module serves. */
export const openaiCodexAdapters = [
  defineAdapter({
    id: 'openai-codex',
    routes: ['openai-codex'],
    kind: KIND_QUOTA,
    consoleUrl: CONSOLE,
    display: {
      name: { zh: 'OpenAI Codex', en: 'OpenAI Codex' },
      mark: { icon: 'openai', color: '#10A37F' },
    },
    readWithEnv: readCodexUsage,
    fixtures: [
      {
        name: 'exhausted five-hour window pins the badge at zero',
        services: { credentials: RECORDED_CREDENTIALS },
        responses: [RECORDED_EXHAUSTED],
        expect: {
          status: 'ready',
          kind: KIND_QUOTA,
          percent: 0,
          resetsAt: 1796495712000,
          windows: [
            { id: 'session', unit: 'hour', count: 5, remainingPercent: 0, resetAt: 1796495712000 },
            { id: 'weekly', unit: 'week', count: 1, remainingPercent: 22, resetAt: 1796909616000 },
          ],
        },
      },
      {
        name: 'healthy plan reports the share left in both windows',
        services: { credentials: RECORDED_CREDENTIALS },
        responses: [RECORDED_HEALTHY],
        expect: {
          status: 'ready',
          percent: 70,
          windows: [
            { id: 'session', remainingPercent: 70 },
            { id: 'weekly', remainingPercent: 90 },
          ],
        },
      },
      {
        name: 'a single seven-day primary window reads as one week',
        services: { credentials: RECORDED_CREDENTIALS },
        responses: [RECORDED_SINGLE],
        expect: {
          status: 'ready',
          percent: 40,
          windows: [{ id: 'session', unit: 'week', count: 1, remainingPercent: 40 }],
        },
        absent: ['windows[1]'],
      },
      {
        name: 'no host grant configured',
        services: {},
        expect: { status: 'unconfigured', kind: KIND_QUOTA },
      },
      {
        name: 'an expired grant is reported, never self-refreshed',
        services: {
          credentials: {
            readRecord: async () => ({
              kind: 'grant',
              payload: { type: 'oauth', access: 'a', accountId: 'b', expires: 1 },
            }),
          },
        },
        expect: { status: 'failed', kind: KIND_QUOTA },
      },
      {
        name: 'an authorization refusal names the status',
        services: { credentials: RECORDED_CREDENTIALS },
        responses: [RECORDED_EXHAUSTED],
        httpStatus: 401,
        expect: { status: 'failed', kind: KIND_QUOTA },
      },
    ],
  }),
]
