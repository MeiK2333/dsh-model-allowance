/**
 * Qwen Token Plan's public model catalog, read for its promotion badges.
 */
import { definePromotions } from './promotions.js';
import { asObject } from './shared.js';
/** The catalog's offers run on Beijing time, the console's own zone. */
const OFFER_ZONE = 'Asia/Shanghai';
/** A discount label names its rate: `限时夜间4折` is four tenths of the price. */
const DISCOUNT_PATTERN = /(\d+(?:\.\d+)?)\s*折/;
/** The description names the hours: `每晚 22:00 - 次日 08:00 期间`. */
const HOURS_PATTERN = /(\d{1,2}:\d{2})\s*(?:[-–—~～]|至|到)\s*(次日\s*)?(\d{1,2}:\d{2})/;
function multiplierChip(label) {
    const discount = DISCOUNT_PATTERN.exec(label);
    if (discount !== null) {
        const rate = Number(discount[1]);
        if (rate > 0 && rate <= 10) {
            const multiplier = Math.round((10 / rate) * 100) / 100;
            return `×${String(multiplier)}`;
        }
    }
    if (label.includes('免费'))
        return '×∞';
    return undefined;
}
function dailyHours(description) {
    const hours = HOURS_PATTERN.exec(description);
    if (hours === null)
        return undefined;
    const pad = (time) => {
        const [h, m] = time.split(':');
        return `${h.padStart(2, '0')}:${m}`;
    };
    return { from: pad(hours[1]), to: pad(hours[3]) };
}
const CATALOG_API = 'zeldaHttp.dashscopeModel./zelda/api/v1/modelCenter/listTokenPlanModels';
const CATALOG_URL = 'https://cs-data.qianwenai.com/data/api.json?product=sfm_bailian' +
    `&action=BroadScopeAspnGateway&api=${encodeURIComponent(CATALOG_API)}`;
function catalogBody() {
    const params = JSON.stringify({
        Api: CATALOG_API,
        V: '1.0',
        Data: {
            input: { pageNo: 1, pageSize: 100, edition: 'PERSONAL' },
            cornerstoneParam: {
                domain: 'platform.qianwenai.com',
                consoleSite: 'QIANWENAI',
                console: 'ONE_CONSOLE',
                xsp_lang: 'zh-CN',
                protocol: 'V2',
                productCode: 'p_efm',
            },
        },
    });
    return new URLSearchParams({
        product: 'sfm_bailian',
        action: 'BroadScopeAspnGateway',
        region: 'cn-beijing',
        params,
    }).toString();
}
/** Project one catalog reply onto promotions. */
export function projectTokenPlanModels(body) {
    const data = asObject(body?.data);
    if (data.success === false) {
        const code = typeof data.errorCode === 'string' ? data.errorCode : '';
        const message = typeof data.errorMsg === 'string' ? data.errorMsg : '';
        throw new Error(message !== '' ? message : code !== '' ? code : 'catalog refused the query');
    }
    const payload = asObject(asObject(asObject(data.DataV2).data).data);
    const list = Array.isArray(payload.list) ? payload.list : [];
    const specs = [];
    for (const entry of list) {
        const model = asObject(entry);
        const id = typeof model.modelId === 'string' ? model.modelId.trim() : '';
        const label = typeof model.badgeLabel === 'string' ? model.badgeLabel.trim() : '';
        if (id === '' || label === '')
            continue;
        const chip = multiplierChip(label);
        if (chip === undefined)
            continue;
        const description = typeof model.badgeDescription === 'string' && model.badgeDescription.trim() !== ''
            ? model.badgeDescription.trim()
            : label;
        const daily = dailyHours(description);
        specs.push({
            models: [id],
            chip: { zh: chip, en: chip },
            note: { zh: description, en: description },
            timezone: OFFER_ZONE,
            ...(daily === undefined ? {} : { daily }),
        });
    }
    return definePromotions(specs);
}
/** Read the public catalog and project its badges. */
export async function readQwenPromotions({ signal, }) {
    const response = await fetch(CATALOG_URL, {
        method: 'POST',
        headers: {
            accept: 'application/json, text/plain, */*',
            'content-type': 'application/x-www-form-urlencoded',
        },
        body: catalogBody(),
        signal,
    });
    if (!response.ok)
        throw new Error(`listTokenPlanModels: HTTP ${String(response.status)}`);
    return projectTokenPlanModels(asObject(await response.json()));
}
/**
 * A trimmed catalog reply: two badge offers, one free offer, one plain model.
 * Recorded from the public endpoint on 2026-12-03 (descriptions shortened).
 */
export const RECORDED_TOKEN_PLAN_MODELS = {
    code: '200',
    data: {
        DataV2: {
            ret: ['SUCCESS::接口调用成功'],
            data: {
                codeEnum: 'SUCCESS',
                code: '200',
                data: {
                    total: 4,
                    pageNo: 1,
                    pageSize: 100,
                    list: [
                        {
                            modelId: 'auto',
                            provider: 'qwen',
                            badgeLabel: '限时夜间4折',
                            badgeDescription: '每晚 22:00 - 次日 08:00 期间调用模型，Credits 消耗低至 4 折。',
                        },
                        {
                            modelId: 'qwen4-max',
                            provider: 'qwen',
                        },
                        {
                            modelId: 'deepseek-v4.1-flash',
                            provider: 'deepseek',
                            badgeLabel: '限时夜间5折',
                            badgeDescription: '每晚 22:00 - 次日 08:00 期间调用模型，Credits 消耗低至 5 折。',
                        },
                        {
                            modelId: 'decision-model-preview',
                            provider: 'qwen-domain-model',
                            badgeLabel: '限时免费',
                            badgeDescription: '当前模型处于预览阶段，服务能力及调用配额可能根据运行情况动态调整。',
                        },
                    ],
                },
                success: true,
            },
        },
        success: true,
        httpStatus: 200,
        errorCode: '',
        errorMsg: '',
    },
    httpStatusCode: '200',
    successResponse: true,
};
