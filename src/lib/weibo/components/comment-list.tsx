import { useMemo } from 'react'

import { filterCommentTree, useContentFilter } from '@/lib/content-filter'
import { CommentCard } from '@/lib/weibo/components/comment-card'
import { PageEmptyState } from '@/lib/weibo/components/page-state'
import type { CommentItem } from '@/lib/weibo/models/status'

export function CommentList({
  comments,
  emptyLabel,
  rootStatusId,
  authorUid,
  focusCommentId,
}: {
  comments: CommentItem[]
  emptyLabel: string
  rootStatusId: string
  authorUid?: string
  focusCommentId?: string
}) {
  const contentFilter = useContentFilter()
  const visibleComments = useMemo(
    () => filterCommentTree(comments, contentFilter),
    [comments, contentFilter],
  )
  if (visibleComments.length === 0) {
    return <PageEmptyState label={comments.length > 0 ? '已按内容筛选隐藏这些评论' : emptyLabel} />
  }

  return (
    <div className="flex flex-col">
      {visibleComments.map((item) => (
        <div key={item.id} className="py-3 first:pt-0 last:pb-0">
          <CommentCard
            item={item}
            rootStatusId={rootStatusId}
            authorUid={authorUid}
            focusCommentId={focusCommentId}
          />
        </div>
      ))}
    </div>
  )
}
