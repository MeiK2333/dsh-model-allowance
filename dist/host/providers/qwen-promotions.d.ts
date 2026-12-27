/**
 * Qwen Token Plan's public model catalog, read for its promotion badges.
 */
import type { Promotion } from '../../shared/types.ts';
/** Project one catalog reply onto promotions. */
export declare function projectTokenPlanModels(body: Record<string, unknown>): readonly Promotion[];
/** Read the public catalog and project its badges. */
export declare function readQwenPromotions({ signal, }: {
    signal: AbortSignal;
}): Promise<readonly Promotion[]>;
/**
 * A trimmed catalog reply: two badge offers, one free offer, one plain model.
 * Recorded from the public endpoint on 2026-12-03 (descriptions shortened).
 */
export declare const RECORDED_TOKEN_PLAN_MODELS: {
    code: string;
    data: {
        DataV2: {
            ret: string[];
            data: {
                codeEnum: string;
                code: string;
                data: {
                    total: number;
                    pageNo: number;
                    pageSize: number;
                    list: ({
                        modelId: string;
                        provider: string;
                        badgeLabel: string;
                        badgeDescription: string;
                    } | {
                        badgeLabel?: undefined;
                        badgeDescription?: undefined;
                        modelId: string;
                        provider: string;
                    })[];
                };
                success: boolean;
            };
        };
        success: boolean;
        httpStatus: number;
        errorCode: string;
        errorMsg: string;
    };
    httpStatusCode: string;
    successResponse: boolean;
};
