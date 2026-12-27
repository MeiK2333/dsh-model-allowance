import * as React from 'react'

export interface UseDismissArgs {
  open: boolean
  rootRef: React.RefObject<HTMLDivElement | null>
  modelMenuOpen: boolean
  setOpen: React.Dispatch<React.SetStateAction<boolean>>
  setModelMenuOpen: React.Dispatch<React.SetStateAction<boolean>>
}

/**
 * Close the detail panel on a click outside it or on Escape.
 */
export function useDismiss({
  open,
  rootRef,
  modelMenuOpen,
  setOpen,
  setModelMenuOpen,
}: UseDismissArgs): void {
  // biome-ignore lint/correctness/useExhaustiveDependencies: rootRef.current is a DOM node read at event time
  React.useEffect(() => {
    if (!open) return
    const onPointerDown = (event: PointerEvent) => {
      const root = rootRef.current
      if (root && event.target instanceof Node && root.contains(event.target)) return
      setOpen(false)
    }
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return
      if (modelMenuOpen) {
        setModelMenuOpen(false)
        return
      }
      setOpen(false)
    }
    document.addEventListener('pointerdown', onPointerDown, true)
    document.addEventListener('keydown', onKeyDown)
    return () => {
      document.removeEventListener('pointerdown', onPointerDown, true)
      document.removeEventListener('keydown', onKeyDown)
    }
  }, [open, modelMenuOpen, setOpen, setModelMenuOpen])
}
