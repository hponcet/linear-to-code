import { autoUpdate, computePosition, flip, offset, shift } from "@floating-ui/react"

type ClientRect = (() => DOMRect | null) | null | undefined

/** Keeps a suggestion menu under its caret, flipped or shifted to stay inside the viewport. */
export function floatSuggestionMenu(element: HTMLElement) {
  let clientRect: ClientRect
  const reference = { getBoundingClientRect: () => clientRect?.() ?? new DOMRect() }
  const update = () =>
    void computePosition(reference, element, {
      strategy: "fixed",
      placement: "bottom-start",
      middleware: [offset(4), flip({ padding: 8 }), shift({ padding: 8 })],
    }).then(({ x, y }) => Object.assign(element.style, { left: `${x}px`, top: `${y}px` }))

  Object.assign(element.style, { position: "fixed", left: "0", top: "0", zIndex: "1000" })
  // Watches the menu's own size too, so it re-flips when async results change its height.
  const stop = autoUpdate(reference, element, update)

  return {
    move(next: ClientRect) {
      clientRect = next
      update()
    },
    stop,
  }
}
