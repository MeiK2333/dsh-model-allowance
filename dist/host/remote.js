/**
 * The Remote controller exposing balance readings to the browser.
 *
 * The controller is the only thing a browser can reach. It never returns a
 * credential: a reading carries the amount or allowance, the outcome, and a
 * console link.
 */
import { Remote, TypertRemoteService } from '@deepseek-ai/dsh-typert-protocol';
import { testQwenPlanCredentials } from './providers/qwen-token-plan.js';
/**
 * Apply the protocol's `@Remote` marker to a method without decorator syntax.
 * Keeping this explicit preserves erasable TypeScript syntax so Node 24 can
 * execute the source directly without decorator transforms.
 */
function markRemote(prototype, method, options) {
    const initializers = [];
    const context = {
        kind: 'method',
        name: method,
        private: false,
        static: false,
        access: {
            has: (obj) => method in obj,
            get: (obj) => obj[method],
        },
        metadata: {},
        addInitializer(initializer) {
            initializers.push(initializer);
        },
    };
    const decorated = prototype[method];
    if (options) {
        ;
        Remote(options)(decorated, context);
    }
    else {
        ;
        Remote(decorated, context);
    }
    return (instance) => {
        for (const initializer of initializers)
            initializer.call(instance);
    };
}
/** Balance readings for the current conversation's provider. */
export class BalanceController extends TypertRemoteService {
    static __applyRemoteMarkers = [
        markRemote(BalanceController.prototype, 'capabilities'),
        markRemote(BalanceController.prototype, 'balance'),
        markRemote(BalanceController.prototype, 'list'),
        markRemote(BalanceController.prototype, 'testCredentials'),
        markRemote(BalanceController.prototype, 'status'),
        markRemote(BalanceController.prototype, 'schedule'),
        markRemote(BalanceController.prototype, 'promotions'),
        markRemote(BalanceController.prototype, 'defaultProvider'),
        markRemote(BalanceController.prototype, 'refresh'),
        markRemote(BalanceController.prototype, 'watch', { mode: 'stream' }),
    ];
    constructor(ctx) {
        super(ctx, 'balanceController', { namespace: 'balance' });
        for (const apply of BalanceController.__applyRemoteMarkers)
            apply(this);
    }
    /** Advertise the wire capabilities this Host supports. */
    async capabilities() {
        return { modelScoped: true };
    }
    /** Read one provider's balance. */
    async balance(provider, model) {
        return await this.ctx.modelAllowance.read(provider, { model });
    }
    /** List the providers this installation can read, for the card's switcher. */
    async list() {
        return await this.ctx.modelAllowance.list();
    }
    /** Walk a provider's credential chain against the live endpoints. */
    async testCredentials(accessKeyId, secretAccessKey) {
        return await testQwenPlanCredentials({ accessKeyId, secretAccessKey });
    }
    /** Read one provider's platform status. */
    async status(provider) {
        return await this.ctx.modelAllowance.status(provider);
    }
    /** The pricing schedule a provider meters by, when it publishes one. */
    async schedule(provider) {
        return this.ctx.modelAllowance.schedule(provider);
    }
    /** The model-scoped usage promotions a vendor declares, when it has any. */
    async promotions(provider) {
        return await this.ctx.modelAllowance.promotions(provider);
    }
    /** The provider a session with no model selection would use. */
    async defaultProvider() {
        return { provider: this.ctx.modelAllowance.defaultProvider() };
    }
    /** Force a fresh reading, bypassing the cache and backoff. */
    async refresh(provider, model) {
        return await this.ctx.modelAllowance.read(provider, { force: true, model, bypassBackoff: true });
    }
    /** Stream balance readings for one provider and model until the stream ends. */
    async *watch(provider, model, signal) {
        const service = this.ctx.modelAllowance;
        const queue = [];
        let wake;
        const notify = () => {
            wake?.();
            wake = undefined;
        };
        const unsubscribe = service.subscribe(provider, model, (view) => {
            queue.push(view);
            notify();
        });
        const release = service.track(provider, model);
        const abort = () => notify();
        signal.addEventListener('abort', abort, { once: true });
        let opening;
        try {
            opening = await service.read(provider, { model });
            yield opening;
            while (!signal.aborted) {
                if (queue.length > 0) {
                    const next = queue.shift();
                    if (next === undefined)
                        continue;
                    if (next === opening)
                        continue;
                    if (opening?.updatedAt !== undefined &&
                        next.updatedAt !== undefined &&
                        next.updatedAt <= opening.updatedAt) {
                        continue;
                    }
                    yield next;
                    continue;
                }
                await new Promise((resolve) => {
                    wake = resolve;
                });
            }
        }
        finally {
            unsubscribe();
            release();
            signal.removeEventListener('abort', abort);
        }
    }
}
