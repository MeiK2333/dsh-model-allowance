/**
 * Status-page parsing shared by the providers that publish one.
 *
 * Every vendor words its status differently — Statuspage's boolean-ish
 * indicators, OpenCode's own state machine, FlashCat's impact vocabulary — so
 * the mapping onto the plugin's shared vocabulary lives here, and each adapter
 * names the source it reads.
 */
import type { StatusState } from '../../shared/types.ts';
/** A provider reports full availability. */
export declare const STATUS_OPERATIONAL: StatusState;
/** A provider reports slowed or partly impaired service. */
export declare const STATUS_DEGRADED: StatusState;
/** A provider reports some services down. */
export declare const STATUS_PARTIAL_OUTAGE: StatusState;
/** A provider reports critical services down. */
export declare const STATUS_MAJOR_OUTAGE: StatusState;
/** A provider reports a maintenance window in progress. */
export declare const STATUS_MAINTENANCE: StatusState;
/** No reading, no source, or an unparsable one. */
export declare const STATUS_UNKNOWN: StatusState;
/**
 * Normalize one state word onto the shared vocabulary.
 */
export declare function normalizeState(raw: unknown): StatusState | undefined;
/**
 * The worst state of a list, ignoring unparsable entries.
 */
export declare function worstState(states: Iterable<unknown>): StatusState | undefined;
/**
 * Project one Atlassian-Statuspage `/api/v2/status.json` body.
 */
export declare function statuspageView({ json }: {
    json?: unknown;
}): {
    state: StatusState;
    summary?: string;
};
