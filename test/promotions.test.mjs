/**
 * Model-scoped usage promotions: the declaration guard, the date-range
 * evaluation in the vendor's own zone, the model matching, and the card's
 * only statement of a promotion — the menu badge and its hover tip.
 */
import assert from 'node:assert/strict'
import test from 'node:test'
import { createElement as h } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { findAdapter } from '../src/host/providers/index.ts'
import { definePromotions, promotionExpired } from '../src/host/providers/promotions.ts'

globalThis.document = { documentElement: { lang: 'zh-CN' } }

const { promotionActive, promotionForModel, promotionNote, promoTipView } = await import(
  '../src/client/promotions.ts'
)
const { ModelMenu } = await import('../src/client/components/model-menu.ts')

const t = (key, params = {}) => {
  const dictionary = {
    'model.title': '模型',
    'model.current': '当前',
    'model.switching': '切换中…',
    'model.effortDefault': '默认',
  }
  let text = dictionary[key] ?? key
  for (const [name, value] of Object.entries(params))
    text = text.replaceAll(`{${name}}`, String(value))
  return text
}

/** The GLM double-usage declaration, as the zai adapter ships it. */
const declaration = {
  models: ['GLM-5.3-Flash'],
  chip: { zh: '×2', en: '×2' },
  timezone: 'Asia/Shanghai',
  from: '2026-11-24',
  to: '2026-12-24',
  note: {
    zh: '11月24日至12月24日，GLM-5.3-Flash 限时双倍用量。',
    en: 'Nov 24 – Dec 24: limited-time double usage for GLM-5.3-Flash.',
  },
}

const [promotion] = definePromotions([declaration])

// --- the declaration guard --------------------------------------------------

test('definePromotions refuses a declaration that cannot work', () => {
  const bad = (patch) => ({ ...declaration, ...patch })
  assert.throws(() => definePromotions([bad({ models: [] })]), /names no model/)
  assert.throws(() => definePromotions([bad({ models: [''] })]), /empty model id/)
  assert.throws(() => definePromotions([bad({ chip: { zh: '×2' } })]), /chip for en/)
  assert.throws(() => definePromotions([bad({ timezone: 'Mars/Olympus' })]), /unknown time zone/)
  assert.throws(() => definePromotions([bad({ from: '2026/11/24' })]), /YYYY-MM-DD/)
  assert.throws(() => definePromotions([bad({ to: '2026-11-23' })]), /ends before it starts/)
  // A window is three facts together: a zone and two dates, or none at all.
  assert.throws(
    () =>
      definePromotions([
        { models: ['m'], chip: declaration.chip, note: declaration.note, from: '2026-11-24' },
      ]),
    /IANA time zone/,
  )
  assert.throws(() => definePromotions([bad({ note: { zh: '只有中文' } })]), /note for en/)
  assert.throws(() => definePromotions('not a list'), /must be a list/)
})

test('a windowless declaration is a live source badge and always runs', () => {
  const [live] = definePromotions([
    {
      models: ['auto'],
      chip: { zh: '限时夜间4折', en: '限时夜间4折' },
      note: {
        zh: '每晚 22:00 - 次日 08:00 期间调用模型，Credits 消耗低至 4 折。',
        en: 'Nightly offer.',
      },
    },
  ])
  assert.equal(live.from, undefined)
  assert.equal(promotionActive(live, Date.parse('2026-12-03T07:00:00Z')), true)
  assert.equal(promotionActive(live, Date.parse('2030-01-01T00:00:00Z')), true)
  assert.equal(promotionExpired(live, Date.parse('2030-01-01T00:00:00Z')), false)
})

test('a night offer badges only at night, in the vendor zone', () => {
  const [night] = definePromotions([
    {
      models: ['auto'],
      chip: { zh: '×2.5', en: '×2.5' },
      note: { zh: '夜间优惠', en: 'Night offer' },
      timezone: 'Asia/Shanghai',
      daily: { from: '22:00', to: '08:00' },
    },
  ])
  // Beijing noon: outside the night window.
  assert.equal(promotionActive(night, Date.parse('2026-12-03T04:00:00Z')), false)
  // 23:00 Beijing: inside.
  assert.equal(promotionActive(night, Date.parse('2026-12-03T15:00:00Z')), true)
  // 07:59 Beijing: still inside, before the 08:00 end.
  assert.equal(promotionActive(night, Date.parse('2026-12-03T23:59:00Z')), true)
  // 08:00 Beijing: the window has ended.
  assert.equal(promotionActive(night, Date.parse('2026-12-04T00:00:00Z')), false)
  // 22:00 Beijing: the window starts exactly here.
  assert.equal(promotionActive(night, Date.parse('2026-12-03T14:00:00Z')), true)
})

test('a same-day daily window and a date range compose', () => {
  const [composed] = definePromotions([
    {
      ...declaration,
      daily: { from: '09:00', to: '18:00' },
    },
  ])
  // Inside the date range, inside the hours: 10:00 Beijing on Dec 3.
  assert.equal(promotionActive(composed, Date.parse('2026-12-03T02:00:00Z')), true)
  // Inside the date range, outside the hours: 20:00 Beijing on Dec 3.
  assert.equal(promotionActive(composed, Date.parse('2026-12-03T12:00:00Z')), false)
  // Inside the hours, outside the date range: 10:00 Beijing on Dec 25.
  assert.equal(promotionActive(composed, Date.parse('2026-12-25T02:00:00Z')), false)
})

test('a daily window needs a zone and wall times', () => {
  const base = { models: ['m'], chip: declaration.chip, note: declaration.note }
  assert.throws(
    () => definePromotions([{ ...base, daily: { from: '22:00', to: '08:00' } }]),
    /IANA time zone/,
  )
  assert.throws(
    () =>
      definePromotions([
        { ...base, timezone: 'Asia/Shanghai', daily: { from: '22点', to: '08:00' } },
      ]),
    /daily from that is not HH:MM/,
  )
})

test('the zai adapter declares the GLM promotion on both of its routes', () => {
  const cn = findAdapter('zai')
  const intl = findAdapter('zai-coding-cn')
  assert.ok(cn?.promotions?.length === 1)
  // Both routes address the same plan family, so they share the declaration.
  assert.equal(cn.promotions, intl?.promotions)
  assert.deepEqual([...cn.promotions[0].models], ['GLM-5.3-Flash'])
  assert.equal(cn.promotions[0].chip.zh, '×2')
  assert.equal(cn.promotions[0].note.zh, '11月24日至12月24日，GLM-5.3-Flash 限时双倍用量。')
})

// --- the date range, in the vendor's own zone -------------------------------

test('the promotion covers both boundary days in Beijing time and nothing outside', () => {
  // 23:59:59 on Nov 23 in Beijing: the day before the event.
  assert.equal(promotionActive(promotion, Date.parse('2026-11-23T15:59:59Z')), false)
  // Midnight starting Nov 24 in Beijing: the first covered instant.
  assert.equal(promotionActive(promotion, Date.parse('2026-11-23T16:00:00Z')), true)
  // 23:59:59 on Dec 24 in Beijing: still covered.
  assert.equal(promotionActive(promotion, Date.parse('2026-12-24T15:59:59Z')), true)
  // Midnight starting Dec 25 in Beijing: the event is over.
  assert.equal(promotionActive(promotion, Date.parse('2026-12-24T16:00:00Z')), false)
})

test('the Host expiry check agrees with the zone boundary', () => {
  assert.equal(promotionExpired(promotion, Date.parse('2026-12-24T15:59:59Z')), false)
  assert.equal(promotionExpired(promotion, Date.parse('2026-12-24T16:00:00Z')), true)
})

// --- model matching ----------------------------------------------------------

test('matching is case-insensitive and exact, never a prefix', () => {
  assert.equal(promotionForModel([promotion], 'GLM-5.3-Flash'), promotion)
  assert.equal(promotionForModel([promotion], 'glm-5.3-flash'), promotion)
  // A derivative id is a different model: the promotion must not catch it.
  assert.equal(promotionForModel([promotion], 'glm-5.3-flash-air'), undefined)
  assert.equal(promotionForModel([promotion], 'glm-5.3'), undefined)
  assert.equal(promotionForModel([promotion], undefined), undefined)
  assert.equal(promotionForModel(undefined, 'glm-5.3-flash'), undefined)
})

// --- the badge and its tip ----------------------------------------------------

/** The menu's fixed props, with the list ready and nothing switching. */
const menuProps = {
  t,
  state: 'ready',
  modelError: null,
  currentModel: undefined,
  switchingModel: null,
  switchToModel: async () => {},
  modelWrapRef: { current: null },
  showEffortFlyout: () => {},
  scheduleEffortFlyoutClose: () => {},
  showPromoTip: () => {},
  hidePromoTip: () => {},
}

test('the menu marks only the covered model with the multiplier badge', () => {
  const models = [
    { id: 'glm-5.3-flash', name: 'GLM-5.3-Flash' },
    { id: 'glm-5.3-air', name: 'GLM-5.3-Air' },
  ]
  const html = renderToStaticMarkup(h(ModelMenu, { ...menuProps, models, promotions: [promotion] }))
  assert.equal(html.split('dsh-model-allowance-promo-chip').length - 1, 1)
  assert.match(html, /×2/)
  // The badge carries the announcement for assistive tech.
  assert.match(html, /role="img"/)
  assert.match(html, /aria-label="11月24日至12月24日，GLM-5\.3-Flash 限时双倍用量。"/)
  // Without a running promotion the rows stay as they were.
  const plain = renderToStaticMarkup(h(ModelMenu, { ...menuProps, models }))
  assert.doesNotMatch(plain, /promo-chip/)
})

test('the badge tip reads the announcement and nothing else', () => {
  const html = renderToStaticMarkup(promoTipView(promotion, { bottom: 32, right: 0 }))
  assert.match(html, /role="tooltip"/)
  assert.match(html, /11月24日至12月24日，GLM-5\.3-Flash 限时双倍用量。/)
  assert.match(html, /bottom:32px/)
  assert.match(html, /right:0px/)
  // One line: no title, no countdown, no link.
  assert.doesNotMatch(html, /<a\b/)
  assert.doesNotMatch(html, /距结束/)
})

test('the announcement follows the interface language', () => {
  assert.equal(promotionNote(promotion), declaration.note.zh)
  globalThis.document = { documentElement: { lang: 'en-US' } }
  try {
    assert.equal(promotionNote(promotion), declaration.note.en)
  } finally {
    globalThis.document = { documentElement: { lang: 'zh-CN' } }
  }
})
