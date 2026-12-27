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
import type { Context } from '@deepseek-ai/cordis';
export interface RouteCredentialResolver {
    resolve(route: string, adapter: {
        credentialRefs?: readonly string[];
    }): Promise<{
        ref: string;
        value: string;
    } | undefined>;
}
/** Create the per-route credential resolver for one balance service. */
export declare function createRouteCredentialResolver({ ctx, resolveCredential, }: {
    ctx: Context;
    resolveCredential: (ref: string) => Promise<string | undefined>;
}): RouteCredentialResolver;
