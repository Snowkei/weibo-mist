import type { QueryClient } from '@tanstack/react-query'

import {
  cancelCommentLike,
  cancelStatusLike,
  createFavorite,
  destroyFavorite,
  setCommentLike,
  setStatusLike,
} from '@/lib/weibo/data/weibo-data'
import type { FeedItem } from '@/lib/weibo/models/feed'
import type { CommentItem } from '@/lib/weibo/models/status'

import {
  enqueueStatusMutation,
  findCommentInCache,
  findStatusInCache,
  optimisticallySetCommentLike,
  optimisticallySetStatusFavorite,
  optimisticallySetStatusLike,
  refreshStatusFavoriteLists,
  refreshStatusLikeLists,
  restoreStatusCacheMutation,
} from './status-cache'

export interface StatusInteractionResult {
  /** 写入完成后的目标态（true = 已点赞/已收藏）。 */
  active: boolean
  /** false 表示共享缓存已是目标态，本次调用被合并，没有发请求也没有写缓存。 */
  changed: boolean
}

function statusLikeQueueKey(statusId: string) {
  return `status-like:${statusId}`
}

function statusFavoriteQueueKey(statusId: string) {
  return `status-favorite:${statusId}`
}

function commentLikeQueueKey(commentId: string) {
  return `comment-like:${commentId}`
}

/**
 * 点赞/取消点赞同一条微博。
 *
 * 目标态在点击时由卡片状态取反得出（不随队列推进再次反转），同一微博的写入按队列串行：
 * 后一次调用要等前一次请求落定，再读取最新共享缓存决策；缓存已是目标态时直接合并，
 * 因此多个列里的同一微博快速连点只会产生一次写入。失败回滚并抛出原始错误，由调用方提示。
 */
export function toggleStatusLike(
  queryClient: QueryClient,
  target: FeedItem,
): Promise<StatusInteractionResult> {
  const desired = !target.liked
  return enqueueStatusMutation(queryClient, statusLikeQueueKey(target.id), async () => {
    const latest = findStatusInCache(queryClient, target.id) ?? target
    if (Boolean(latest.liked) === desired) {
      return { active: desired, changed: false }
    }

    const context = await optimisticallySetStatusLike(queryClient, target.id, desired)
    try {
      if (desired) {
        await setStatusLike(target.id)
      } else {
        await cancelStatusLike(target.id)
      }
    } catch (error) {
      restoreStatusCacheMutation(queryClient, context)
      throw error
    }

    refreshStatusLikeLists(queryClient)
    return { active: desired, changed: true }
  })
}

async function applyStatusFavorite(
  queryClient: QueryClient,
  statusId: string,
  desired: boolean,
): Promise<StatusInteractionResult> {
  const latest = findStatusInCache(queryClient, statusId)
  if (latest && Boolean(latest.favorited) === desired) {
    return { active: desired, changed: false }
  }

  const context = await optimisticallySetStatusFavorite(queryClient, statusId, desired)
  try {
    if (desired) {
      await createFavorite(statusId)
    } else {
      await destroyFavorite(statusId)
    }
  } catch (error) {
    restoreStatusCacheMutation(queryClient, context)
    throw error
  }

  refreshStatusFavoriteLists(queryClient)
  return { active: desired, changed: true }
}

/** 收藏/取消收藏同一条微博；与 `unfavoriteStatus` 共用同一队列键。 */
export function toggleStatusFavorite(
  queryClient: QueryClient,
  target: FeedItem,
): Promise<StatusInteractionResult> {
  const desired = !target.favorited
  return enqueueStatusMutation(queryClient, statusFavoriteQueueKey(target.id), () =>
    applyStatusFavorite(queryClient, target.id, desired),
  )
}

/** 强制取消收藏（已删除的收藏微博只剩这一个动作），与收藏切换串行。 */
export function unfavoriteStatus(
  queryClient: QueryClient,
  statusId: string,
): Promise<StatusInteractionResult> {
  return enqueueStatusMutation(queryClient, statusFavoriteQueueKey(statusId), () =>
    applyStatusFavorite(queryClient, statusId, false),
  )
}

/**
 * 点赞/取消点赞同一条评论。语义与 `toggleStatusLike` 一致：
 * 点击时的目标态 + 按评论 id 串行 + 基于最新共享缓存去重。
 */
export function toggleCommentLike(
  queryClient: QueryClient,
  target: CommentItem,
): Promise<StatusInteractionResult> {
  const desired = !target.liked
  return enqueueStatusMutation(queryClient, commentLikeQueueKey(target.id), async () => {
    const latest = findCommentInCache(queryClient, target.id) ?? target
    if (Boolean(latest.liked) === desired) {
      return { active: desired, changed: false }
    }

    const context = await optimisticallySetCommentLike(queryClient, target.id, desired)
    try {
      if (desired) {
        await setCommentLike(target.id)
      } else {
        await cancelCommentLike(target.id)
      }
    } catch (error) {
      restoreStatusCacheMutation(queryClient, context)
      throw error
    }

    return { active: desired, changed: true }
  })
}
