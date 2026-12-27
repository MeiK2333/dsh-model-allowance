/**
 * Credential discovery for provider routes.
 *
 * The chain, most authoritative first:
 *  1. the route profile's `apiKeyEnv`, read through the settings service;
 *  2. the catalog's native authentication env names, from the llm directory.
 *
 * When the harness names the route, those two answers are authoritative and
 * the adapter's own table is not consulted. Only a route the harness does not
 * know falls through to the adapter's `credentialRefs`.
 */
/** How long one directory-and-settings snapshot is trusted. */
const SNAPSHOT_TTL_MS = 30_000;
/** Walk a settings path into a plain value. */
function walkPath(value, path) {
    let current = value;
    for (const segment of path) {
        if (current === null || typeof current !== 'object')
            return undefined;
        current = current[segment];
    }
    return current;
}
/** Read the harness's provider directory and live settings once. */
function readHarnessSnapshot(ctx) {
    const directory = new Map();
    const profiles = new Map();
    const llm = typeof ctx.get === 'function' ? ctx.get('llm') : undefined;
    const settings = typeof ctx.get === 'function' ? ctx.get('settings') : undefined;
    try {
        const entries = typeof llm?.listConfigurableProviders === 'function' ? llm.listConfigurableProviders() : [];
        for (const entry of entries ?? []) {
            if (!entry || typeof entry.provider !== 'string')
                continue;
            directory.set(entry.provider, {
                settingsNs: typeof entry.settingsNs === 'string' ? entry.settingsNs : undefined,
                settingsPath: Array.isArray(entry.settingsPath) ? entry.settingsPath : undefined,
                nativeAuthEnv: Array.isArray(entry.nativeAuth?.env)
                    ? entry.nativeAuth.env.filter((ref) => typeof ref === 'string' && ref !== '')
                    : [],
            });
        }
        const rows = typeof settings?.describe === 'function' ? settings.describe() : [];
        for (const row of rows ?? []) {
            if (row && typeof row.ns === 'string')
                profiles.set(row.ns, row.value);
        }
    }
    catch {
        // A harness seam that is not mounted, or throws, is simply absent here.
    }
    return { directory, profiles };
}
/** Create the per-route credential resolver for one balance service. */
export function createRouteCredentialResolver({ ctx, resolveCredential, }) {
    let snapshot;
    let readAt = 0;
    const harness = () => {
        if (snapshot !== undefined && Date.now() - readAt < SNAPSHOT_TTL_MS)
            return snapshot;
        snapshot = readHarnessSnapshot(ctx);
        readAt = Date.now();
        return snapshot;
    };
    function candidateRefs(route, adapter) {
        const refs = [];
        const seen = new Set();
        const push = (ref) => {
            if (typeof ref !== 'string' || ref === '' || seen.has(ref))
                return;
            seen.add(ref);
            refs.push(ref);
        };
        const { directory, profiles } = harness();
        const entry = directory.get(route);
        if (entry !== undefined) {
            if (entry.settingsNs !== undefined && entry.settingsPath !== undefined) {
                const profile = walkPath(profiles.get(entry.settingsNs), entry.settingsPath);
                if (profile !== null && typeof profile === 'object') {
                    push(profile.apiKeyEnv);
                }
            }
            for (const ref of entry.nativeAuthEnv)
                push(ref);
            return refs;
        }
        for (const ref of adapter.credentialRefs ?? [])
            push(ref);
        return refs;
    }
    return {
        async resolve(route, adapter) {
            for (const ref of candidateRefs(route, adapter)) {
                const value = await resolveCredential(ref);
                if (typeof value === 'string' && value !== '')
                    return { ref, value };
            }
            return undefined;
        },
    };
}
