/**
 * The browser half of the model-allowance plugin.
 */
import { createElement as h } from 'react'
import { BalanceBadge, type BalanceBadgeProps } from './badge.ts'
import { createBalanceContribution } from './contract.ts'
import { CredentialsSection } from './credentials-page.ts'
import { en, NS, zh } from './locales.ts'
import { lookupBalanceNamespace, resetBalanceNamespace, setBalanceNamespace } from './namespace.ts'
import type { ClientContext } from './types.ts'

export const inject = ['slots', 'locale', 'remote'] as const

export function apply(ctx: ClientContext): void {
  const locale = ctx.locale
  const remote = ctx.remote
  const slots = ctx.slots
  if (!locale || !remote || !slots || !ctx.effect) return

  ctx.effect(() => locale.register(NS, { en: { ...en }, zh: { ...zh } }))
  const t = locale.bind(NS)

  ctx.effect(() => {
    let disposed = false
    let unmount: (() => Promise<void> | void) | undefined
    ;(async () => {
      const contribution = createBalanceContribution()
      const info = {
        package: contribution.package,
        get descriptors() {
          const descriptors: object[] = []
          for (const [endpoint, definition] of Object.entries(contribution.methods)) {
            const separator = endpoint.indexOf('/')
            const namespace = endpoint.slice(0, separator)
            const method = endpoint.slice(separator + 1)
            descriptors.push({
              ...definition,
              id: `${contribution.package}#${endpoint}`,
              namespace,
              method,
              parameters: definition.parameters.map((parameter) => ({
                ...parameter,
                wire: parameter.wire ?? parameter.name,
              })),
            })
          }
          return descriptors
        },
      }
      const disposer = await remote.$mount(info)
      if (disposed) {
        await disposer()
        return
      }
      unmount = disposer
      const namespace = lookupBalanceNamespace(ctx)
      if (namespace) {
        setBalanceNamespace(namespace)
      } else {
        console.error('[model-allowance] the balance namespace did not register')
        setBalanceNamespace(null)
      }
    })().catch((error) => {
      console.error('[model-allowance] mounting the balance namespace failed', { error })
      setBalanceNamespace(lookupBalanceNamespace(ctx) ?? null)
    })
    return () => {
      disposed = true
      resetBalanceNamespace()
      void unmount?.()
    }
  }, 'model-allowance: balance namespace')

  const SLOT = 'conversation.input.right'
  slots.inject(SLOT, () =>
    slots.register(
      {
        name: SLOT,
        id: 'model-allowance',
        order: 10,
      },
      (props) => h(BalanceBadge, { ...(props as unknown as BalanceBadgeProps), ctx, t }),
    ),
  )

  const SECTION = 'settings.section'
  slots.inject(SECTION, () =>
    slots.register(
      {
        name: SECTION,
        id: 'model-allowance',
        order: 30,
        label: () => t('settings.nav'),
      },
      (props) => h(CredentialsSection, { ...props, ctx, t }),
    ),
  )
}
