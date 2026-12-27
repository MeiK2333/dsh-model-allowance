import * as React from 'react'
import {
  type CSSProperties,
  createElement as h,
  type KeyboardEvent,
  type ReactElement,
} from 'react'
import type { ProviderEntry } from '../../shared/types.ts'
import { entryCovers } from '../hooks/use-provider-directory.ts'
import { providerIcon } from '../icons.ts'
import type { ProviderMark, Translator } from '../types.ts'

/** Split the switcher's marks into the row and its overflow menu. */
export function splitStrip<T extends { route: string; aliases?: readonly string[] }>(
  entries: readonly T[],
  stripWidth: number,
  activeProvider: string | null,
): { shown: T[]; overflow: T[] } {
  const MARK_SIZE = 26
  const MARK_GAP = 4
  const MENU_SIZE = 26
  const perMark = MARK_SIZE + MARK_GAP
  let visibleCount = entries.length
  if (stripWidth > 0 && entries.length * perMark - MARK_GAP > stripWidth) {
    visibleCount = Math.max(1, Math.floor((stripWidth - MENU_SIZE - MARK_GAP) / perMark))
    visibleCount = Math.min(visibleCount, entries.length - 1)
  }
  let shown = entries.slice(0, visibleCount)
  let overflow = entries.slice(visibleCount)
  const activeIndex = overflow.findIndex((entry) => entryCovers(entry, activeProvider))
  if (activeIndex >= 0 && shown.length > 0) {
    const displaced = shown[shown.length - 1]
    shown = [...shown.slice(0, -1), overflow[activeIndex]]
    overflow = [...overflow.slice(0, activeIndex), displaced, ...overflow.slice(activeIndex + 1)]
  }
  return { shown, overflow }
}

export interface ProviderStripProps {
  t: Translator
  available: ProviderEntry[]
  activeProvider: string | null
  markFor: (route: string) => ProviderMark
  nameOf: (route: string) => string
  onPick: (route: string) => void
  menuOpen: boolean
  setMenuOpen: React.Dispatch<React.SetStateAction<boolean>>
  stripWidth: number
  setStripWidth: React.Dispatch<React.SetStateAction<number>>
  stripRef: React.RefObject<HTMLDivElement | null>
}

/** Single row of provider marks with an overflow menu when narrow. */
export function ProviderStrip({
  t,
  available,
  activeProvider,
  markFor,
  nameOf,
  onPick,
  menuOpen,
  setMenuOpen,
  stripWidth,
  setStripWidth,
  stripRef,
}: ProviderStripProps): ReactElement {
  // biome-ignore lint/correctness/useExhaustiveDependencies: stripRef.current is a DOM node read at effect time
  React.useEffect(() => {
    const node = stripRef.current
    if (!node) return
    const measure = () => setStripWidth(node.clientWidth ?? 0)
    measure()
    if (typeof ResizeObserver !== 'function') return
    const observer = new ResizeObserver(measure)
    observer.observe(node)
    return () => observer.disconnect()
  }, [setStripWidth])

  const { shown, overflow } = splitStrip(available, stripWidth, activeProvider)

  const markButton = (entry: ProviderEntry): ReactElement => {
    const mark = markFor(entry.route)
    const name = nameOf(entry.route)
    const active = entryCovers(entry, activeProvider)
    return h(
      'button',
      {
        type: 'button',
        key: entry.route,
        role: 'tab',
        className: 'dsh-model-allowance-tab',
        'data-active': active ? 'true' : 'false',
        'aria-selected': active ? 'true' : 'false',
        'aria-label': name,
        title: name,
        style: { '--provider-mark': mark.color } as CSSProperties,
        onClick: () => {
          onPick(entry.route)
          setMenuOpen(false)
        },
      },
      providerIcon(entry.route, 14, mark),
    )
  }

  const onTabKeyDown = (event: KeyboardEvent<HTMLDivElement>): void => {
    if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return
    const tabs = [...event.currentTarget.querySelectorAll<HTMLElement>('[role="tab"]')]
    if (tabs.length === 0) return
    const index = tabs.indexOf(document.activeElement as HTMLElement)
    const next =
      event.key === 'Home'
        ? 0
        : event.key === 'End'
          ? tabs.length - 1
          : (index + (event.key === 'ArrowRight' ? 1 : -1) + tabs.length) % tabs.length
    event.preventDefault()
    tabs[next]?.focus()
  }

  return h(
    'div',
    { className: 'dsh-model-allowance-switcher-wrap' },
    h(
      'div',
      {
        ref: stripRef,
        className: 'dsh-model-allowance-switcher',
        role: 'tablist',
        'aria-label': t('detail.provider'),
        onKeyDown: onTabKeyDown,
      },
      ...shown.map(markButton),
      overflow.length > 0
        ? h(
            'button',
            {
              type: 'button',
              className: 'dsh-model-allowance-more',
              'aria-haspopup': 'menu',
              'aria-expanded': menuOpen ? 'true' : 'false',
              'aria-label': t('detail.moreProviders'),
              title: t('detail.moreProviders'),
              onClick: () => setMenuOpen((value) => !value),
            },
            '⋯',
          )
        : null,
    ),
    menuOpen && overflow.length > 0
      ? h(
          'div',
          { className: 'dsh-model-allowance-menu', role: 'menu' },
          ...overflow.map((entry) =>
            h(
              'button',
              {
                type: 'button',
                key: entry.route,
                role: 'menuitem',
                className: 'dsh-model-allowance-menu-item',
                onClick: () => {
                  onPick(entry.route)
                  setMenuOpen(false)
                },
              },
              h(
                'span',
                {
                  className: 'dsh-model-allowance-menu-mark',
                  style: { '--provider-mark': markFor(entry.route).color } as CSSProperties,
                },
                providerIcon(entry.route, 11, markFor(entry.route)),
              ),
              h('span', null, nameOf(entry.route)),
            ),
          ),
        )
      : null,
  )
}
