import { cn } from 'cn'

const MAX_VISIBLE_UNREAD = 99

/** 视觉角标最多显示 99+，非正数与非有限值不渲染。 */
export function formatUnreadCount(count: number): string {
  if (!Number.isFinite(count) || count <= 0) return ''
  return count > MAX_VISIBLE_UNREAD ? '99+' : String(Math.round(count))
}

interface UnreadBadgeProps {
  count: number
  className?: string
  /** 传入后角标本身会作为独立状态朗读；导航里由链接的 aria-label 统一朗读。 */
  label?: string
}

/**
 * Mist 未读角标。导航里叠在图标右上角，数字保持胶囊底部对齐，
 * 让「通知」与图标发生关系，而不是在菜单右端单独飘一个红点。
 */
export function UnreadBadge({ count, className, label }: UnreadBadgeProps) {
  const text = formatUnreadCount(count)
  if (!text) return null

  return (
    <span
      className={cn('mist-unread-badge', className)}
      aria-hidden={label ? undefined : true}
      aria-label={label}
      data-unread-badge={text}
      data-digits={text.length}
    >
      {text}
    </span>
  )
}
