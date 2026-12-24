import { Pencil } from 'lucide-react'
import { useEffect, useState } from 'react'
import { createPortal } from 'react-dom'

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
  const [column, setColumn] = useState<HTMLElement | null>(null)
  const [right, setRight] = useState(16)
  const cleanTopic = cleanTopicName(topic)

  useEffect(() => {
    const scrollRoot = runtime.scrollRootRef.current
    const found =
      scrollRoot?.closest<HTMLElement>('[data-primary-column]') ??
      document.querySelector<HTMLElement>('[data-primary-column]')
    if (found) {
      // 节点来自命令式布局，测量为外部系统，需要同步到 React 状态。
      // oxlint-disable-next-line react/set-state-in-effect
      setColumn(found)
      return
    }
    // Unit tests mount pages without the workspace canvas.
    // oxlint-disable-next-line react/set-state-in-effect
    setColumn(null)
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

  if (!column || !cleanTopic) return null

  return createPortal(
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
    </button>,
    document.body,
  )
}
