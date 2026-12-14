// Whether an element is within one screen of being seen, latched once it is: "Your requests" rows load their details only then. Without IntersectionObserver (tests, very old browsers) it counts as near at once.
import { useEffect, useState } from 'react'

export function useNearScreen(el: Element | null): boolean {
  const [near, setNear] = useState(() => typeof IntersectionObserver === 'undefined')
  useEffect(() => {
    if (!el || near) return
    const io = new IntersectionObserver((entries) => {
      if (entries.some((e) => e.isIntersecting)) setNear(true)
    }, { rootMargin: '100% 0px' })
    io.observe(el)
    return () => io.disconnect()
  }, [el, near])
  return near
}
