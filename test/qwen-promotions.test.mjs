/**
 * The Qwen Token Plan catalog read: the public query's shape, the badge
 * projection, and the refusal path. The recorded reply proves the projection;
 * the request assertions prove the query stays public (no credential travels).
 */
import assert from 'node:assert/strict'
import test from 'node:test'
import { findAdapter } from '../src/host/providers/index.ts'
import {
  projectTokenPlanModels,
  RECORDED_TOKEN_PLAN_MODELS,
  readQwenPromotions,
} from '../src/host/providers/qwen-promotions.ts'
import { withFetch } from '../tools/fixture-fetch.mjs'

test('the qwen adapter reads its promotions from the public catalog', () => {
  const adapter = findAdapter('qwen-token-plan-cn')
  assert.equal(typeof adapter?.readPromotions, 'function')
  // The live source declares no static window of its own.
  assert.equal(adapter.promotions, undefined)
})

test('the catalog query is public and asks for the personal edition', async () => {
  const { result, seen } = await withFetch({ response: RECORDED_TOKEN_PLAN_MODELS }, () =>
    readQwenPromotions({ signal: AbortSignal.timeout(5000) }),
  )
  assert.ok(Array.isArray(result))
  assert.equal(seen.length, 1)
  const request = seen[0]
  assert.match(String(request.url), /cs-data\.qianwenai\.com/)
  assert.match(String(request.url), /listTokenPlanModels/)
  assert.equal(request.init.method, 'POST')
  // No credential of any kind travels with this query.
  assert.equal(request.init.headers.authorization, undefined)
  assert.equal(request.init.headers.cookie, undefined)
  const body = new URLSearchParams(String(request.init.body))
  assert.equal(body.get('product'), 'sfm_bailian')
  assert.equal(body.get('region'), 'cn-beijing')
  const params = JSON.parse(body.get('params'))
  assert.equal(params.Data.input.edition, 'PERSONAL')
  assert.equal(params.Data.cornerstoneParam.consoleSite, 'QIANWENAI')
})

test('each badge becomes a multiplier with the hours it names', () => {
  const promotions = projectTokenPlanModels(RECORDED_TOKEN_PLAN_MODELS)
  assert.equal(promotions.length, 3)
  const [auto, deepseek, free] = promotions
  assert.deepEqual([...auto.models], ['auto'])
  // 4折 is paying four tenths: the same allowance buys 2.5 times the usage.
  assert.equal(auto.chip.zh, '×2.5')
  // The tip keeps the vendor's description verbatim.
  assert.equal(auto.note.zh, '每晚 22:00 - 次日 08:00 期间调用模型，Credits 消耗低至 4 折。')
  // The night hours become a daily window in Beijing time, crossing midnight.
  assert.equal(auto.timezone, 'Asia/Shanghai')
  assert.deepEqual(auto.daily, { from: '22:00', to: '08:00' })
  // A live badge carries no date range: the catalog is its own truth.
  assert.equal(auto.from, undefined)
  assert.equal(auto.to, undefined)
  assert.deepEqual([...deepseek.models], ['deepseek-v4.1-flash'])
  assert.equal(deepseek.chip.zh, '×2')
  assert.deepEqual([...free.models], ['decision-model-preview'])
  // A free offer is unbounded usage.
  assert.equal(free.chip.zh, '×∞')
  // Its description names no hours: the offer runs the whole day.
  assert.equal(free.daily, undefined)
  // qwen4-max has no badge and must not appear.
  assert.ok(!promotions.some((promotion) => promotion.models.includes('qwen4-max')))
})

test('a label without a description falls back to the label itself', () => {
  const body = {
    data: {
      success: true,
      DataV2: { data: { data: { list: [{ modelId: 'm', badgeLabel: '限时免费' }] } } },
    },
  }
  const [promotion] = projectTokenPlanModels(body)
  assert.equal(promotion.note.zh, '限时免费')
  assert.equal(promotion.chip.zh, '×∞')
})

test('an offer whose label names no rate gets no badge', () => {
  const body = {
    data: {
      success: true,
      DataV2: {
        data: {
          data: { list: [{ modelId: 'm', badgeLabel: '限时特惠', badgeDescription: '优惠' }] },
        },
      },
    },
  }
  assert.equal(projectTokenPlanModels(body).length, 0)
})

test('a spaced discount label and a same-day window still parse', () => {
  const body = {
    data: {
      success: true,
      DataV2: {
        data: {
          data: {
            list: [
              {
                modelId: 'm',
                badgeLabel: '限时夜间 5 折',
                badgeDescription: '每日 09:00 - 18:00 期间调用模型，Credits 消耗低至 5 折。',
              },
            ],
          },
        },
      },
    },
  }
  const [promotion] = projectTokenPlanModels(body)
  assert.equal(promotion.chip.zh, '×2')
  assert.deepEqual(promotion.daily, { from: '09:00', to: '18:00' })
})

test('a gateway refusal throws so the caller caches a failure, not a stale badge', () => {
  assert.throws(
    () =>
      projectTokenPlanModels({
        data: { success: false, errorCode: 'Some.Code', errorMsg: 'refused for a reason' },
      }),
    /refused for a reason/,
  )
})

test('an HTTP failure throws', async () => {
  await assert.rejects(
    withFetch({ httpStatus: 503, response: {} }, () =>
      readQwenPromotions({ signal: AbortSignal.timeout(5000) }),
    ).then((outcome) => outcome.result),
    /HTTP 503/,
  )
})
