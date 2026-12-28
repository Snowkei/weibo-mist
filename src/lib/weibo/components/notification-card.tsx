import { cn } from 'cn'
import { memo } from 'react'
import { Link } from 'react-router'

import { Card, CardContent, CardDescription, CardHeader } from '@/components/ui/card'
import { usePageRuntime } from '@/lib/weibo/app/page-runtime'
import { MentionInlineText } from '@/lib/weibo/components/status-text'
import { UnreadBadge } from '@/lib/weibo/components/unread-badge'
import { UserHoverCard } from '@/lib/weibo/components/user-hover-card'
import { CreatedAtBadge, UserAvatar } from '@/lib/weibo/components/user-presenter'
import type {
  CommentNotification,
  DirectMessageNotification,
  LikeNotification,
  MentionNotification,
  NotificationItem,
  NotificationStatusTarget,
} from '@/lib/weibo/models/notification'

function isCommentNotification(item: NotificationItem): item is CommentNotification {
  return 'text' in item && 'user' in item && 'status' in item
}

function isMentionNotification(item: NotificationItem): item is MentionNotification {
  return 'textRaw' in item && 'status' in item
}

function isLikeNotification(item: NotificationItem): item is LikeNotification {
  return 'status' in item && !('text' in item) && !('textRaw' in item)
}

function isDirectMessageNotification(item: NotificationItem): item is DirectMessageNotification {
  return 'kind' in item && item.kind === 'dm'
}

/** The original status an inbox row opens; DMs have no status target. */
export function getNotificationStatusTarget(
  item: NotificationItem,
): NotificationStatusTarget | null {
  if (isDirectMessageNotification(item)) return null
  if (isMentionNotification(item)) {
    const mentioned = item.status
    if (!mentioned?.id || !mentioned.author?.id) return null
    return {
      id: mentioned.id,
      mblogId: mentioned.mblogId ?? item.mblogId ?? null,
      text: mentioned.textRaw ?? '',
      author: mentioned.author,
    }
  }
  const status = item.status
  if (!status?.id || !status.author?.id || !status.text) return null
  return status
}

function NotificationHeader({
  user,
  createdAtLabel,
  source,
}: {
  user: { id: string; name: string; avatarUrl: string | null }
  createdAtLabel: string
  source?: string
}) {
  return (
    <CardHeader className="flex flex-row gap-3 px-4">
      <UserHoverCard uid={user.id}>
        <Link to={`/n/${encodeURIComponent(user.name)}`}>
          <UserAvatar
            author={user}
            sizeClassName="size-12"
            fallbackClassName="text-sm font-semibold"
          />
        </Link>
      </UserHoverCard>
      <div className="flex min-w-0 flex-1 flex-col gap-1">
        <div className="flex items-start justify-between gap-2">
          <div className="flex min-w-0 flex-1 flex-col gap-1">
            <div className="flex flex-wrap items-center gap-2">
              <UserHoverCard uid={user.id}>
                <Link to={`/n/${encodeURIComponent(user.name)}`}>
                  <span className="truncate text-base hover:underline">{user.name}</span>
                </Link>
              </UserHoverCard>
              <CreatedAtBadge label={createdAtLabel} />
            </div>
            <CardDescription>{source ?? ''}</CardDescription>
          </div>
        </div>
      </div>
    </CardHeader>
  )
}

function ReplyCommentBlock({
  replyComment,
}: {
  replyComment: {
    id: string
    text: string
    user: { id: string; name: string; avatarUrl: string | null }
  }
}) {
  return (
    <div className="border-border/70 bg-muted/40 flex flex-col gap-2 border p-3">
      <div className="flex flex-col gap-1">
        <UserHoverCard uid={replyComment.user.id}>
          <Link
            to={`/n/${encodeURIComponent(replyComment.user.name)}`}
            className="text-sm hover:underline"
          >
            @{replyComment.user.name}
          </Link>
        </UserHoverCard>
        <p className="text-foreground text-sm">
          <MentionInlineText text={replyComment.text} />
        </p>
      </div>
    </div>
  )
}

function CommentNotificationContent({ item }: { item: CommentNotification }) {
  return (
    <div className="flex flex-col gap-3">
      <p className="text-foreground text-sm">
        <MentionInlineText text={item.text} />
      </p>
      {item.replyComment && <ReplyCommentBlock replyComment={item.replyComment} />}
    </div>
  )
}

function MentionNotificationContent({ item }: { item: MentionNotification }) {
  // The mention notification is the original Weibo itself. Rendering its text
  // twice (plain row + quoted excerpt) made the @我 inbox read as repeated spam.
  return (
    <p className="text-foreground text-[15px] leading-relaxed whitespace-pre-wrap">
      <MentionInlineText text={item.textRaw || item.status.textRaw} />
    </p>
  )
}

function LikeNotificationContent({ item }: { item: LikeNotification }) {
  return (
    <div className="flex flex-col gap-2">
      <p className="text-muted-foreground text-sm">赞了你的微博</p>
      {item.status && (
        <div className="border-border/70 bg-muted/40 flex flex-col gap-2 border p-3">
          <div className="flex flex-col gap-1">
            <UserHoverCard uid={item.status.author.id}>
              <Link
                to={`/n/${encodeURIComponent(item.status.author.name)}`}
                className="text-sm hover:underline"
              >
                @{item.status.author.name}
              </Link>
            </UserHoverCard>
            <p className="text-foreground text-sm">
              <MentionInlineText text={item.status.text} />
            </p>
          </div>
        </div>
      )}
    </div>
  )
}

function DirectMessageContent({ item }: { item: DirectMessageNotification }) {
  return (
    <div className="flex flex-col gap-2">
      <div className="flex items-start gap-2">
        <p className="text-foreground line-clamp-3 min-w-0 flex-1 text-sm leading-relaxed break-words">
          {item.text}
        </p>
        <UnreadBadge
          count={item.unread ?? 0}
          label={`${item.unread} 条未读`}
          className="mist-unread-badge--inline"
        />
      </div>
      <a
        href={`https://api.weibo.com/chat/#/chat?uid=${encodeURIComponent(item.user.id)}`}
        target="_blank"
        rel="noreferrer"
        className="text-primary w-fit text-xs font-medium hover:underline"
      >
        打开私信会话
      </a>
    </div>
  )
}

export const NotificationCard = memo(function NotificationCard({
  item,
  className,
}: {
  item: NotificationItem
  className?: string
}) {
  const runtime = usePageRuntime()
  const target = getNotificationStatusTarget(item)

  const openTarget = () => {
    if (!target) return
    runtime.openStatus(
      {
        id: target.id,
        mblogId: target.mblogId ?? null,
        author: target.author,
      },
      isCommentNotification(item)
        ? {
            commentId: item.id,
            rootCommentId: item.rootId ?? item.replyComment?.id ?? item.id,
          }
        : undefined,
    )
  }

  return (
    <Card
      className={cn(
        'gap-4 rounded-none border-x-0 border-t-0 bg-transparent py-4 shadow-none',
        target &&
          'hover:bg-muted/35 focus-visible:bg-muted/50 cursor-pointer transition-colors duration-200 outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[var(--mist-accent,#3b82f6)]',
        className,
      )}
      role={target ? 'link' : undefined}
      tabIndex={target ? 0 : undefined}
      aria-label={target ? '查看原微博' : undefined}
      onClick={(event) => {
        if ((event.target as HTMLElement).closest('a, button')) return
        openTarget()
      }}
      onKeyDown={(event) => {
        if (event.target !== event.currentTarget || !target) return
        if (event.key === 'Enter' || event.key === ' ') {
          event.preventDefault()
          openTarget()
        }
      }}
    >
      <NotificationHeader
        user={item.user}
        createdAtLabel={item.createdAtLabel}
        source={item.source}
      />
      <CardContent className="flex flex-col px-4">
        {isCommentNotification(item) && <CommentNotificationContent item={item} />}
        {isMentionNotification(item) && <MentionNotificationContent item={item} />}
        {isLikeNotification(item) && <LikeNotificationContent item={item} />}
        {isDirectMessageNotification(item) && <DirectMessageContent item={item} />}
      </CardContent>
    </Card>
  )
})
