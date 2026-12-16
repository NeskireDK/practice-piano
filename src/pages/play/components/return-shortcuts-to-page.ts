import type { PressEvent } from 'react-aria-components'

const DIRECT_POINTERS = ['mouse', 'touch', 'pen']

/** Drop focus after a click or tap, so Space starts playback instead of pressing the button again. */
export function returnShortcutsToPage({ pointerType, target }: PressEvent) {
  if (DIRECT_POINTERS.includes(pointerType) && target instanceof HTMLElement) {
    target.blur()
  }
}
