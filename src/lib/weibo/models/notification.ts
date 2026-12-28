import type { FeedAuthor } from './feed'

interface NotificationAuthor extends FeedAuthor {}

/** The status a notification points back to (route: /authorId/mblogId). */
export interface NotificationStatusTarget {
  id: string
  mblogId?: string | null
  text: string
  author: NotificationAuthor
}

/** Comment notification with reply reference (similar to retweet relationship) */
export interface CommentNotification {
  id: string
  /** 所属一级评论 ID；一级评论通知时与 id 相同，回复通知时用于定位原评论线程。 */
  rootId?: string
  /** Comment text */
  text: string
  /** Commenter */
  user: NotificationAuthor
  /** The weibo being commented */
  status?: NotificationStatusTarget
  /** The comment being replied to (if this is a reply) */
  replyComment?: {
    id: string
    text: string
    user: NotificationAuthor
  }
  createdAtLabel: string
  source?: string
}

/** Mention notification */
export interface MentionNotification {
  id: string
  /** Raw text with @mentions */
  textRaw: string
  /** Mentioner */
  user: NotificationAuthor
  /** The status where user was mentioned */
  status: {
    id: string
    mblogId?: string | null
    textRaw: string
    author: NotificationAuthor
  }
  /** Original status id/mblogId for opening the detail page. */
  mblogId?: string | null
  createdAtLabel: string
  source?: string
}

/** Like notification */
export interface LikeNotification {
  id: string
  /** User who liked */
  user: NotificationAuthor
  /** The liked weibo */
  status: NotificationStatusTarget
  createdAtLabel: string
  source?: string
}

/** Direct message conversation notification (shown in the inbox's default tab) */
export interface DirectMessageNotification {
  kind: 'dm'
  id: string
  /** Latest message text */
  text: string
  /** Sender / conversation partner */
  user: NotificationAuthor
  createdAtLabel: string
  source?: string
  unread?: number
  /** WebIM 会话标识；用于一键已读，不展示在界面上。 */
  conversationId?: string
  /** 单聊使用 set_unread_count，群聊使用 groupchat/clear_unread。 */
  conversationType?: 'user' | 'group'
}

export type NotificationItem =
  | MentionNotification
  | CommentNotification
  | LikeNotification
  | DirectMessageNotification

export interface NotificationsPage {
  items: NotificationItem[]
  nextCursor: string | null
}
