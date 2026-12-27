/**
 * Model-scoped usage promotions.
 *
 * Two sources share one shape. A static declaration carries its own date
 * window, and the browser evaluates it against its own clock, so the badge
 * appears and disappears with no extra round trips. A live source (a public
 * catalog API) carries no window: its badge is its own truth, and the Host
 * re-reads it on a slow cache.
 */
import { timeToMinutes, zoneDateOf } from '../../shared/time.ts';
import type { DailyWindow, LocalizedText, Promotion } from '../../shared/types.ts';
export type { Promotion };
export { timeToMinutes, zoneDateOf };
export interface PromotionSpec {
    models: string[];
    chip: LocalizedText;
    note: LocalizedText;
    timezone?: string;
    from?: string;
    to?: string;
    daily?: DailyWindow;
}
/**
 * Declare promotions, refusing an unusable declaration.
 *
 * Both windows are optional — a live source's badge may need neither — but
 * each is facts together: a date range is a zone and two calendar days in it,
 * both ends inclusive; a daily window is a zone and two wall times in it.
 */
export declare function definePromotions(specs: readonly PromotionSpec[]): readonly Promotion[];
/**
 * Whether a dated promotion's last covered day has wholly passed in its zone.
 */
export declare function promotionExpired(promotion: Promotion, ms: number): boolean;
