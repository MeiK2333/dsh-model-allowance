/**
 * The xAI adapter queries the Grok CLI billing endpoint with the OAuth grant
 * DSH stores. The fixture runner proves the projection; this pins the request.
 */
import assert from 'node:assert/strict'
import test from 'node:test'
import { xaiAdapters } from '../src/host/providers/xai.ts'
import { withFetch } from '../tools/fixture-fetch.mjs'

test('xAI reads the credits billing endpoint with the DSH grant', async () => {
  const adapter = xaiAdapters[0]
  const fixture = adapter.fixtures[0]
  const { result, seen } = await withFetch(fixture, () =>
    adapter.readWithEnv({
      route: 'xai',
      apiKey: undefined,
      ctx: { get: (key) => fixture.services?.[key] },
      signal: AbortSignal.timeout(5000),
    }),
  )
  assert.equal(result.status, 'ready')
  assert.equal(seen.length, 1)
  assert.equal(seen[0].url, 'https://cli-chat-proxy.grok.com/v1/billing?format=credits')
  assert.equal(seen[0].init.headers.authorization, 'Bearer recorded-access')
})
