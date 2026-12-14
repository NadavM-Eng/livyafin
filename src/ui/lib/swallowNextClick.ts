// Swallowing the one click that follows a press which already did its job (a long-press that opened a menu, a tap that woke the screensaver), so it never reaches what lies under the finger.
/**
 * Swallows the next click anywhere in the page (capture phase). Forgotten at the next press, which starts a new
 * gesture, or `withinMs` after the call when given.
 */
export function swallowNextClick(withinMs?: number) {
  const forget = () => {
    window.clearTimeout(timer)
    window.removeEventListener('click', swallow, true)
    window.removeEventListener('pointerdown', forget, true)
  }
  const swallow = (e: MouseEvent) => {
    forget()
    e.preventDefault()
    e.stopImmediatePropagation()
  }
  window.addEventListener('click', swallow, true)
  window.addEventListener('pointerdown', forget, true)
  const timer = withinMs != null ? window.setTimeout(forget, withinMs) : undefined
}
