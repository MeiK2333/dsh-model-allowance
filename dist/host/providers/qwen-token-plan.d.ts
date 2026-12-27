import type { TestCredentialsResult } from '../../shared/types.ts';
import { type ProviderAdapter } from './shared.ts';
/** Credential references the settings page stores the AccessKey pair under. */
export declare const ACCESS_KEY_ID_REF = "ALIBABA_CLOUD_ACCESS_KEY_ID";
export declare const ACCESS_KEY_SECRET_REF = "ALIBABA_CLOUD_ACCESS_KEY_SECRET";
/** The guide that walks obtaining the AccessKey pair, linked from the UI. */
export declare const SETUP_DOC_URL = "https://github.com/MeiK2333/dsh-model-allowance/blob/master/docs/qwen-token-plen-cn/README.md";
export interface Acs3AuthorizationInput {
    accessKeyId: string;
    secretAccessKey: string;
    host: string;
    path: string;
    action: string;
    version: string;
    body: string;
    date: string;
    nonce: string;
}
/** Build the ACS3-HMAC-SHA256 headers for one console API call. */
export declare function acs3Authorization({ accessKeyId, secretAccessKey, host, path, action, version, body, date, nonce, }: Acs3AuthorizationInput): Record<string, string>;
/**
 * Walk the credential test chain: exchange a console token, then read the
 * usage windows with it.
 */
export declare function testQwenPlanCredentials({ accessKeyId, secretAccessKey, signal, }: {
    accessKeyId: string;
    secretAccessKey: string;
    signal?: AbortSignal;
}): Promise<TestCredentialsResult>;
/** The declared adapters this module serves. */
export declare const qwenTokenPlanAdapters: readonly ProviderAdapter[];
