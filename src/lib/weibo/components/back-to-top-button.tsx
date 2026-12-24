import { ArrowUp } from 'lucide-react'
import { useReducedMotion } from 'motion/react'
import { useEffect, useState } from 'react'

const SHOW_AFTER_PX = 480

function readScrollPosition(): { top: number; container: HTMLElement | Window } {
  if (window.scrollY > SHOW_AFTER_PX) return { top: window.scrollY, container: window }
  const containers = Array.from(document.querySelectorAll<HTMLElement>('[data-mist-scroll-root]'))
  const active = containers.sort((a, b) => b.scrollTop - a.scrollTop)[0]
  return active ? { top: active.scrollTop, container: active } : { top: 0, container: window }
}

/** 右下角悬浮的返回顶部按钮，兼容主列滚动和文档滚动。 */
export function BackToTopButton() {
  const reduceMotion = useReducedMotion()
  const [visible, setVisible] = useState(false)

  useEffect(() => {
    let frame = 0
    const measure = () => {
      frame = 0
      setVisible(readScrollPosition().top > SHOW_AFTER_PX)
    }
    const onScroll = () => {
      if (!frame) frame = window.requestAnimationFrame(measure)
    }
    measure()
    window.addEventListener('scroll', onScroll, { capture: true, passive: true })
    return () => {
      window.removeEventListener('scroll', onScroll, { capture: true })
      if (frame) window.cancelAnimationFrame(frame)
    }
  }, [])

  return (
    <button
      type="button"
      data-glass-control
      data-testid="back-to-top"
      data-visible={visible ? 'true' : 'false'}
      aria-label="回到顶部"
      title="回到顶部"
      aria-hidden={!visible}
      tabIndex={visible ? 0 : -1}
      className="mist-back-to-top"
      onClick={() => {
        const { container } = readScrollPosition()
        const behavior = reduceMotion ? 'auto' : 'smooth'
        if (container === window) window.scrollTo({ top: 0, behavior })
        else container.scrollTo({ top: 0, behavior })
      }}
    >
      <ArrowUp aria-hidden="true" strokeWidth={2.2} />
    </button>
  )
}
