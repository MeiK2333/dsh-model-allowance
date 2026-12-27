/**
 * Kimi for Coding adapter.
 *
 * The official kimi-cli exposes the plan through `GET {base}/usages` with the
 * account key. The body has changed shape across releases: older responses
 * carry one `usage` bucket plus rate-limit `limits`, newer ones carry a
 * `usages` map whose entries report a 0–1 `used_ratio`. Both shapes are read
 * here, a window this module cannot decode is skipped, and duplicate windows
 * reported by both shapes are merged rather than shown twice.
 */
import { type ProviderAdapter } from './shared.ts';
/** Kimi for Coding's route. */
export declare const kimiCodingAdapters: readonly ProviderAdapter[];
