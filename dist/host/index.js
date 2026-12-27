/**
 * Host half of the model-allowance bundle.
 *
 * The Host owns every provider credential, queries provider balance endpoints,
 * caches the readings, and publishes them through a Remote controller. The
 * Client half only ever sees readings.
 */
import { Service } from '@deepseek-ai/cordis';
import z from '@deepseek-ai/schemastery';
import { BalanceService } from './balance.js';
import { describeError, logDebug } from './debug.js';
import { findAdapter, KIND_AMOUNT, KIND_QUOTA, PROVIDER_ADAPTERS } from './providers/index.js';
import { promotionExpired } from './providers/promotions.js';
import { holidayCoverage } from './providers/schedule.js';
import { BalanceController } from './remote.js';
import { StatusService } from './status.js';
/** The identity of one watched reading. */
function activeKey(provider, model) {
    const scoped = findAdapter(provider)?.modelScoped === true;
    return scoped && typeof model === 'string' && model !== ''
        ? `${provider}\u0000${model}`
        : provider;
}
/** Normalize the optional model option. */
function modelOf(model) {
    return typeof model === 'string' && model !== '' ? model : undefined;
}
/**
 * The timer service of the running DSH release (0.4 `std:timer`, 0.3 `timer`).
 */
function resolveTimer(ctx) {
    if (typeof ctx.get !== 'function')
        return undefined;
    return ctx.get('std:timer') ?? ctx.get('timer');
}
/** How long a successful live promotions read is reused: offers change rarely. */
const PROMOTIONS_TTL_MS = 60 * 60 * 1000;
/** How long a failed live promotions read is remembered before trying again. */
const PROMOTIONS_FAILURE_TTL_MS = 5 * 60 * 1000;
/** The Host-side balance service, registered as `ctx.modelAllowance`. */
class ModelAllowanceService extends Service {
    static inject = ['credentials'];
    static Config = z.object({
        /** Lifetime of one cached reading, in milliseconds; also the sweep period. */
        ttlMs: z
            .number()
            .min(30_000)
            .max(24 * 60 * 60 * 1000)
            .default(5 * 60 * 1000),
        /** Timeout for one provider request, in milliseconds. */
        requestTimeoutMs: z
            .number()
            .min(1000)
            .max(120 * 1000)
            .default(15 * 1000),
        /** Lifetime of one successful platform-status reading. */
        statusTtlMs: z
            .number()
            .min(5_000)
            .max(60 * 60 * 1000)
            .default(60 * 1000),
        /** How long a failed platform-status fetch is remembered. */
        statusFailureTtlMs: z
            .number()
            .min(1000)
            .max(30 * 60 * 1000)
            .default(30 * 1000),
        /** Timeout for one platform-status request. */
        statusTimeoutMs: z
            .number()
            .min(1000)
            .max(60 * 1000)
            .default(8 * 1000),
        /** Write each reading and its failure reason to `$DSH_HOME/model-allowance-debug.log`. */
        debug: z.boolean().default(false),
    });
    config;
    balance;
    active = new Map();
    promotionReads = new Map();
    statusService;
    controller;
    constructor(ownerContext, config) {
        super(ownerContext, 'modelAllowance');
        this.config = config;
        this.balance = new BalanceService({
            ctx: ownerContext,
            resolveCredential: async (ref) => {
                const credentials = ownerContext.get('credentials');
                const resolved = await credentials?.resolve(ref);
                return resolved?.value;
            },
            options: {
                ttlMs: typeof config.ttlMs === 'number' ? config.ttlMs : undefined,
                requestTimeoutMs: typeof config.requestTimeoutMs === 'number' ? config.requestTimeoutMs : undefined,
            },
        });
        this.statusService = new StatusService({
            ctx: ownerContext,
            options: {
                ttlMs: config.statusTtlMs,
                failureTtlMs: config.statusFailureTtlMs,
                timeoutMs: config.statusTimeoutMs,
            },
        });
        this.controller = new BalanceController(ownerContext);
    }
    /** Read one provider's balance. */
    async read(provider, options) {
        const model = modelOf(options?.model);
        this.markActive(provider, model);
        const view = await this.balance.read(provider, { ...options, model });
        if (this.config.debug === true && view.status !== 'ready') {
            await logDebug(`read route=${provider} model=${model ?? '-'} status=${view.status} error=${view.error ?? '-'}`);
        }
        return view;
    }
    /** Keep one route/model reading in the periodic and turn-end sweeps. */
    track(provider, model) {
        const normalized = modelOf(model);
        const key = activeKey(provider, normalized);
        const entry = this.active.get(key) ?? {
            provider,
            model: normalized,
            count: 0,
            until: 0,
        };
        entry.count += 1;
        entry.until = Math.max(entry.until, Date.now() + this.balance.ttlMs);
        this.active.set(key, entry);
        let released = false;
        return () => {
            if (released)
                return;
            released = true;
            entry.count = Math.max(0, entry.count - 1);
            entry.until = Date.now() + this.balance.ttlMs;
        };
    }
    /**
     * Mark one reading as recently asked about without holding a stream.
     *
     * Deliberately a normal method, not a `#private` one: Cordis calls service
     * methods through a context shadow, and a private member would fail its
     * brand check with "Receiver must be an instance of class".
     */
    markActive(provider, model) {
        const key = activeKey(provider, model);
        const entry = this.active.get(key);
        if (entry !== undefined && entry.count > 0)
            return;
        this.active.set(key, {
            provider,
            model,
            count: entry?.count ?? 0,
            until: Date.now() + this.balance.ttlMs,
        });
    }
    /** Subscribe to new readings for one provider and model. */
    subscribe(provider, model, listener) {
        return this.balance.subscribe(provider, model, listener);
    }
    /** List the providers this installation can read. */
    async list() {
        return await this.balance.available();
    }
    /** Read one provider's platform status, for the card's status row. */
    async status(provider) {
        return await this.statusService.read(provider);
    }
    /** The pricing schedule a provider meters by, when it publishes one. */
    schedule(provider) {
        const schedule = findAdapter(provider)?.schedule;
        return schedule === undefined ? null : { provider, ...schedule };
    }
    /** The model-scoped usage promotions a vendor has, when it has any. */
    async promotions(provider) {
        const adapter = findAdapter(provider);
        if (adapter === undefined)
            return null;
        if (adapter.promotions !== undefined) {
            return { provider, promotions: adapter.promotions };
        }
        if (typeof adapter.readPromotions !== 'function')
            return null;
        const now = Date.now();
        const cached = this.promotionReads.get(provider);
        const ttl = cached?.ok === true ? PROMOTIONS_TTL_MS : PROMOTIONS_FAILURE_TTL_MS;
        if (cached !== undefined && now - cached.at < ttl) {
            return cached.ok === true && cached.value !== undefined && cached.value.length > 0
                ? { provider, promotions: cached.value }
                : null;
        }
        try {
            const value = await adapter.readPromotions({
                signal: AbortSignal.timeout(this.balance.requestTimeoutMs),
            });
            this.promotionReads.set(provider, { at: now, ok: true, value });
            return value.length > 0 ? { provider, promotions: value } : null;
        }
        catch (error) {
            this.promotionReads.set(provider, { at: now, ok: false });
            if (this.config.debug === true) {
                await logDebug(`promotions route=${provider} failed: ${describeError(error)}`);
            }
            return null;
        }
    }
    /** The provider a session with no model selection would use. */
    defaultProvider() {
        try {
            const selection = this.ctx.get('agentDefaultModel')?.currentSelection?.();
            const provider = selection?.provider;
            return typeof provider === 'string' && provider.length > 0 ? provider : undefined;
        }
        catch {
            return undefined;
        }
    }
    /** Refresh every reading a browser is currently watching or recently read. */
    async refreshAll(options = {}) {
        const minAgeMs = typeof options.minAgeMs === 'number' ? options.minAgeMs : 0;
        const now = Date.now();
        const targets = [];
        for (const [key, entry] of this.active) {
            if (entry.count > 0 || entry.until > now) {
                targets.push(entry);
            }
            else {
                this.active.delete(key);
            }
        }
        if (targets.length === 0)
            return;
        await Promise.all(targets.map((entry) => {
            if (minAgeMs > 0) {
                const cached = this.balance.peek(entry.provider, entry.model);
                if (cached?.updatedAt !== undefined && now - cached.updatedAt < minAgeMs)
                    return cached;
            }
            return this.balance
                .read(entry.provider, { force: true, model: entry.model })
                .then((view) => {
                if (this.config.debug === true && view.consumption !== undefined) {
                    void logDebug(`movement route=${entry.provider} model=${entry.model ?? '-'} status=${view.status}` +
                        ` consumption=${view.consumption.kind}:${String(view.consumption.delta)}`);
                }
                return view;
            });
        }));
    }
    /** Run after construction: install refresh triggers and diagnostics. */
    [Service.init]() {
        const ctx = this.ctx;
        const thisYear = new Date().getFullYear();
        for (const adapter of PROVIDER_ADAPTERS) {
            const coverage = adapter.schedule === undefined ? undefined : holidayCoverage(adapter.schedule);
            if (coverage !== undefined && coverage.to < thisYear) {
                console.warn(`[model-allowance] ${adapter.id} holiday data ends in ${String(coverage.to)}; ` +
                    `extend it for ${String(thisYear)}`);
            }
            for (const promotion of adapter.promotions ?? []) {
                if (promotion.to !== undefined && promotionExpired(promotion, Date.now())) {
                    console.warn(`[model-allowance] ${adapter.id} promotion for ${promotion.models.join(', ')} ` +
                        `ended ${promotion.to}; remove the declaration`);
                }
            }
        }
        const GLOBAL = { global: true };
        ctx.on('session/event', (_session, event) => {
            if (event.type !== 'turn/end')
                return;
            if (this.config.debug === true) {
                void logDebug(`turn end: refreshing ${String(this.active.size)} reading(s)`);
            }
            this.refreshAll().catch((error) => {
                console.error('[model-allowance] turn refresh failed', { error });
            });
        }, GLOBAL);
        const timer = resolveTimer(ctx);
        if (timer === undefined) {
            console.warn('[model-allowance] no timer service; periodic refresh is off');
        }
        else {
            timer.interval(() => {
                this.refreshAll({ minAgeMs: 10 * 1000 }).catch((error) => {
                    console.error('[model-allowance] periodic refresh failed', { error });
                });
            }, this.balance.ttlMs);
        }
        if (this.config.debug === true)
            this.probe();
    }
    /** Read every adapter once and write the outcome to the debug log. */
    probe() {
        const ctx = this.ctx;
        void (async () => {
            await logDebug(`=== probe: ${PROVIDER_ADAPTERS.length} adapters ===`);
            await logDebug(`deepseekAccount present: ${String(ctx.get('deepseekAccount') !== undefined)}`);
            try {
                const routes = await this.list();
                await logDebug(`available=${JSON.stringify(routes.filter((route) => route.configured).map((route) => route.route))}`);
            }
            catch (error) {
                await logDebug(`available probe THREW ${describeError(error)}`);
            }
            for (const adapter of PROVIDER_ADAPTERS) {
                const route = adapter.routes[0];
                try {
                    const view = await this.balance.read(route, { force: true });
                    await logDebug(`adapter=${adapter.id} route=${route} status=${view.status}` +
                        ` kind=${view.kind ?? '-'}` +
                        ` amount=${view.amount ?? '-'} percent=${view.percent ?? '-'}` +
                        ` error=${view.error ?? '-'}`);
                    if (Array.isArray(view.windows) && view.windows.length > 0) {
                        await logDebug(`  windows=${JSON.stringify(view.windows)}`);
                    }
                    if (adapter.status !== undefined) {
                        const platform = await this.statusService.read(route);
                        await logDebug(`  platform=${platform.state}` +
                            (platform.summary ? ` summary=${platform.summary}` : '') +
                            (platform.error ? ` error=${platform.error}` : ''));
                    }
                }
                catch (error) {
                    await logDebug(`adapter=${adapter.id} route=${route} THREW ${describeError(error)}`);
                }
            }
            await logDebug(`no-adapter route probe: ${String(findAdapter('__none__') === undefined)}`);
            await logDebug('=== probe done ===');
        })().catch((error) => {
            console.error('[model-allowance] probe failed', { error });
        });
    }
}
export { KIND_AMOUNT, KIND_QUOTA, ModelAllowanceService as default, ModelAllowanceService, PROVIDER_ADAPTERS, };
