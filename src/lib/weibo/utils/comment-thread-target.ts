import type { CommentItem, StatusCommentsPage } from '@/lib/weibo/models/status'

export interface CommentThreadMatch {
  root: CommentItem
  target: CommentItem | null
}

export interface CommentThreadResolvers {
  loadTopPage: (filter: 'flow=1' | 'flow=0', cursor?: string | null) => Promise<StatusCommentsPage>
  loadReplies: (rootId: string, cursor?: string | null) => Promise<StatusCommentsPage>
}

export interface CommentThreadResolveOptions {
  maxTimePages?: number
  maxHotPages?: number
  maxReplyPages?: number
}

const COMMENT_ID_PATTERN = /^\d+$/

export function isCommentId(value: unknown): value is string {
  return typeof value === 'string' && COMMENT_ID_PATTERN.test(value)
}

/** 深度优先查找一级评论或任意层级回复。 */
export function findCommentById(
  comments: readonly CommentItem[],
  commentId: string,
): CommentItem | null {
  for (const comment of comments) {
    if (comment.id === commentId) return comment
    const nested = Array.isArray(comment.comments) ? comment.comments : []
    const match = findCommentById(nested, commentId)
    if (match) return match
  }
  return null
}

function mergeCommentLists(existing: CommentItem[], incoming: CommentItem[]): CommentItem[] {
  if (incoming.length === 0) return existing
  const byId = new Map(existing.map((comment) => [comment.id, comment]))
  for (const comment of incoming) {
    const previous = byId.get(comment.id)
    byId.set(
      comment.id,
      previous
        ? {
            ...previous,
            ...comment,
            comments: mergeCommentLists(previous.comments, comment.comments),
          }
        : comment,
    )
  }
  return Array.from(byId.values())
}

function mergeReplyPage(root: CommentItem, page: StatusCommentsPage): CommentItem {
  return { ...root, comments: mergeCommentLists(root.comments, page.items) }
}

function nextCursorOf(
  page: StatusCommentsPage,
  previous: string | null | undefined,
): string | null {
  const next = page.nextCursor ?? null
  if (!next || next === previous) return null
  return next
}

/**
 * 根据通知里的评论 ID 定位原帖下的评论线程。
 *
 * 通知中的新评论按时间倒序最靠近第一页；先查按时间排序，再回退到热度排序。
 * 回复通知先找到一级评论，再展开楼中楼直到命中目标；目标已删除时返回 root + null，
 * 便于页面仍展示原评论并给出轻量提示。
 */
export async function resolveCommentThread(
  target: { commentId: string; rootCommentId?: string },
  resolvers: CommentThreadResolvers,
  options: CommentThreadResolveOptions = {},
): Promise<CommentThreadMatch | null> {
  const commentId = target.commentId.trim()
  if (!isCommentId(commentId)) return null
  const rootCommentId =
    target.rootCommentId && isCommentId(target.rootCommentId.trim())
      ? target.rootCommentId.trim()
      : commentId
  const maxTimePages = options.maxTimePages ?? 18
  const maxHotPages = options.maxHotPages ?? 8
  const maxReplyPages = options.maxReplyPages ?? 12

  const findRootInTopPages = async (
    filter: 'flow=1' | 'flow=0',
    maxPages: number,
  ): Promise<CommentItem | null> => {
    let cursor: string | null | undefined
    for (let pageIndex = 0; pageIndex < maxPages; pageIndex += 1) {
      const page = await resolvers.loadTopPage(filter, cursor)
      const root = page.items.find((comment) => comment.id === rootCommentId)
      if (root) return root
      cursor = nextCursorOf(page, cursor)
      if (!cursor) return null
    }
    return null
  }

  let root = await findRootInTopPages('flow=1', maxTimePages)
  if (!root) root = await findRootInTopPages('flow=0', maxHotPages)
  if (!root) return null

  if (commentId === root.id) return { root, target: root }
  const previewMatch = findCommentById(root.comments, commentId)
  if (previewMatch) return { root, target: previewMatch }

  let cursor: string | null | undefined
  for (let pageIndex = 0; pageIndex < maxReplyPages; pageIndex += 1) {
    const page = await resolvers.loadReplies(root.id, cursor)
    if (page.items.length === 0) break
    root = mergeReplyPage(root, page)
    const match = findCommentById(root.comments, commentId)
    if (match) return { root, target: match }
    cursor = nextCursorOf(page, cursor)
    if (!cursor) break
  }

  return { root, target: null }
}
