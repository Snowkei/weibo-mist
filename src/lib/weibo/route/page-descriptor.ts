export type NotificationTab = 'mentions' | 'comments' | 'likes' | 'dms'

export type WeiboPageDescriptor =
  | {
      kind: 'home'
      tab: 'for-you' | 'following' | 'special-follow' | 'friend-circle'
      groupId?: string
      /** 左侧“关注分组”一级页：顶部为全部分组标签，不再作为首页时间线渲染。 */
      followGroups?: boolean
    }
  | {
      kind: 'status'
      authorId: string
      statusId: string
      /** 从评论通知进入时，要定位的评论或回复 ID。 */
      commentId?: string
      /** 目标评论所属的一级评论 ID（楼中楼线程根）。 */
      rootCommentId?: string
    }
  | {
      kind: 'profile'
      profileId: string
      profileSource: 'u' | 'n'
      tab: 'posts' | 'replies' | 'media'
    }
  | { kind: 'follow'; uid: string; tab: 'following' | 'fans' }
  | { kind: 'favorites'; uid: string }
  | { kind: 'liked'; uid: string }
  | { kind: 'notifications'; tab: NotificationTab }
  | { kind: 'explore'; groupId: string }
  | { kind: 'history' }
  | { kind: 'topic'; topic: string }
  | { kind: 'unsupported'; reason: 'invalid-url' | 'unmatched-path' }

export type ColumnNavigationLocation = Exclude<WeiboPageDescriptor, { kind: 'unsupported' }>

export const PAGE_KINDS_WITH_SCROLL_RESTORATION: ReadonlySet<WeiboPageDescriptor['kind']> = new Set(
  [
    'home',
    'profile',
    'follow',
    'favorites',
    'liked',
    'notifications',
    'explore',
    'history',
    'topic',
  ],
)
