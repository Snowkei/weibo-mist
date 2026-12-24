import { Pencil } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'

import { usePageRuntime } from '@/lib/weibo/app/page-runtime'

export function cleanTopicName(value: string) {
  return value.trim().replace(/^#+/, '').replace(/#+$/, '').trim()
}

/** Floating "write with this topic" action anchored inside the visible primary column. */
export function TopicComposeButton({
  topic,
  onCompose,
}: {
  topic: string
  onCompose: (text: string) => void
}) {
  const runtime = usePageRuntime()
  const anchorRef = useRef<HTMLSpanElement>(null)
  const [column, setColumn] = useState<HTMLElement | null>(null)
  const [right, setRight] = useState(16)
  const cleanTopic = cleanTopicName(topic)

  useEffect(() => {
    let cancelled = false
    let frame = 0
    let observer: MutationObserver | null = null

    // The primary column is created by the imperative workspace canvas. On a
    // cold topic/search visit this page can commit before that node has been
    // attached (and the scroll ref may still be null), so resolve it from our
    // own anchor inside the same shadow root and keep watching until it exists.
    // Looking at `document` here would miss WXT's shadow-root host entirely.
    const scope = anchorRef.current?.getRootNode() as ParentNode | undefined
    const locate = () => {
      if (cancelled) return true
      const found =
        anchorRef.current?.closest<HTMLElement>('[data-primary-column]') ??
        runtime.scrollRootRef.current?.closest<HTMLElement>('[data-primary-column]') ??
        (typeof scope?.querySelector === 'function'
          ? scope.querySelector<HTMLElement>('[data-primary-column]')
          : null)
      if (!found) return false
      setColumn((previous) => (previous === found ? previous : found))
      return true
    }

    if (!locate()) {
      if (typeof MutationObserver !== 'undefined') {
        observer = new MutationObserver(() => {
          if (!locate()) return
          observer?.disconnect()
          observer = null
          cancelAnimationFrame(frame)
        })
        observer.observe(scope instanceof Node ? scope : document.documentElement, {
          childList: true,
          subtree: true,
        })
      }
      const retry = () => {
        if (cancelled || locate()) return
        frame = requestAnimationFrame(retry)
      }
      frame = requestAnimationFrame(retry)
    }

    return () => {
      cancelled = true
      cancelAnimationFrame(frame)
      observer?.disconnect()
    }
  }, [runtime.page, runtime.scrollRootRef])

  useEffect(() => {
    if (!column) return
    let frame = 0
    const updatePosition = () => {
      cancelAnimationFrame(frame)
      frame = requestAnimationFrame(() => {
        const rect = column.getBoundingClientRect()
        if (rect.width <= 0) return
        setRight(Math.max(16, Math.round(window.innerWidth - rect.right + 16)))
      })
    }
    updatePosition()
    window.addEventListener('resize', updatePosition)
    window.addEventListener('scroll', updatePosition, true)
    const observer =
      typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(updatePosition)
    observer?.observe(column)
    return () => {
      cancelAnimationFrame(frame)
      window.removeEventListener('resize', updatePosition)
      window.removeEventListener('scroll', updatePosition, true)
      observer?.disconnect()
    }
  }, [column])

  return (
    <>
      <span ref={anchorRef} hidden aria-hidden="true" data-topic-compose-anchor />
      {column && cleanTopic ? (
        <button
          type="button"
          data-glass-control="true"
          data-testid="topic-compose"
          aria-label={`带上话题 #${cleanTopic}# 发微博`}
          title={`带 #${cleanTopic}# 发微博`}
          onClick={() => onCompose(`#${cleanTopic}# `)}
          style={{ right, bottom: 'max(1rem, env(safe-area-inset-bottom))' }}
          className="mist-topic-compose fixed z-40 grid size-12 place-items-center rounded-full bg-[color:var(--foreground)] text-[color:var(--background)] shadow-[0_10px_30px_rgba(0,0,0,.24),inset_0_1px_0_rgba(255,255,255,.25)] transition-[transform,box-shadow,background-color] duration-200 hover:scale-105 active:scale-95 motion-reduce:transition-none"
        >
          <Pencil className="size-[18px]" strokeWidth={2} aria-hidden="true" />
        </button>
      ) : null}
    </>
  )
}
