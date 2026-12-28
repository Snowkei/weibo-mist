import type { QueryClient, QueryKey } from '@tanstack/react-query'

import type { FeedItem } from '@/lib/weibo/models/feed'
import type { CommentItem } from '@/lib/weibo/models/status'

import { createStatusCacheCoordinator } from './status-cache-coordinator'

export interface StatusCacheMutationContext {
  rollbacks: Array<(queryClient: QueryClient) => void>
}

type InfinitePagesData<PageItem> = {
  pages: Array<{ items: PageItem[] }>
}

type ItemsData<Item> = {
  items: Item[]
}

function createStatusCacheMutationContext(): StatusCacheMutationContext {
  return {
    rollbacks: [],
  }
}

export function restoreStatusCacheMutation(
  queryClient: QueryClient,
  context: StatusCacheMutationContext | undefined,
) {
  if (!context?.rollbacks) {
    return
  }

  for (const rollback of context.rollbacks.toReversed()) {
    rollback(queryClient)
  }
}

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null
}

function hasInfinitePages<Item>(value: unknown): value is InfinitePagesData<Item> {
  return (
    isObject(value) &&
    Array.isArray(value.pages) &&
    value.pages.every((page) => isObject(page) && Array.isArray(page.items))
  )
}

function hasItems<Item>(value: unknown): value is ItemsData<Item> {
  return isObject(value) && Array.isArray(value.items)
}

function isFeedItem(value: unknown): value is FeedItem {
  return isObject(value) && isObject(value.stats) && isObject(value.author)
}

function isCommentItem(value: unknown): value is CommentItem {
  return isObject(value) && typeof value.likeCount === 'number' && isObject(value.author)
}

function updateFeedItemById(
  item: FeedItem,
  statusId: string,
  update: (item: FeedItem) => FeedItem,
): { item: FeedItem; changed: boolean } {
  if (item.id === statusId) {
    return { item: update(item), changed: true }
  }

  if (item.retweetedStatus?.id === statusId) {
    return {
      item: {
        ...item,
        retweetedStatus: update(item.retweetedStatus as FeedItem),
      },
      changed: true,
    }
  }

  return { item, changed: false }
}

function updateStatusInData(
  data: unknown,
  statusId: string,
  update: (item: FeedItem) => FeedItem,
): { data: unknown; changed: boolean } {
  if (hasInfinitePages<unknown>(data)) {
    let changed = false
    const pages = data.pages.map((page) => ({
      ...page,
      items: page.items.map((item) => {
        if (!isFeedItem(item)) {
          return item
        }

        const result = updateFeedItemById(item, statusId, update)
        changed ||= result.changed
        return result.item
      }),
    }))

    return changed ? { data: { ...data, pages }, changed } : { data, changed }
  }

  if (isObject(data) && isFeedItem(data.status) && data.status.id === statusId) {
    return {
      data: {
        ...data,
        status: update(data.status),
      },
      changed: true,
    }
  }

  return { data, changed: false }
}

function updateStatusInKeys(
  queryClient: QueryClient,
  queryKeys: QueryKey[],
  statusId: string,
  update: (item: FeedItem) => FeedItem,
) {
  for (const queryKey of queryKeys) {
    const cached = queryClient.getQueryData(queryKey)
    const result = updateStatusInData(cached, statusId, update)

    if (result.changed) {
      queryClient.setQueryData(queryKey, result.data)
    }
  }
}

function findFeedItemById(item: FeedItem, statusId: string): FeedItem | null {
  if (item.id === statusId) {
    return item
  }

  return item.retweetedStatus?.id === statusId ? (item.retweetedStatus as FeedItem) : null
}

function findStatusInData(data: unknown, statusId: string): FeedItem | null {
  if (hasInfinitePages<unknown>(data)) {
    for (const page of data.pages) {
      for (const item of page.items) {
        if (!isFeedItem(item)) {
          continue
        }

        const found = findFeedItemById(item, statusId)
        if (found) {
          return found
        }
      }
    }
  }

  if (isObject(data) && isFeedItem(data.status) && data.status.id === statusId) {
    return data.status
  }

  return null
}

/** 读取共享缓存里某条微博的最新状态（含转发嵌套与详情缓存）。 */
export function findStatusInCache(queryClient: QueryClient, statusId: string): FeedItem | null {
  return createStatusCacheCoordinator(queryClient).findStatus(statusId)
}

function collectStatusCommentCounts(queryClient: QueryClient, statusId: string) {
  const commentsByKey = new Map<QueryKey, number>()

  for (const [queryKey, data] of queryClient.getQueriesData({ queryKey: ['weibo'] })) {
    const item = findStatusInData(data, statusId)
    if (item) {
      commentsByKey.set(queryKey, item.stats.comments)
    }
  }

  return commentsByKey
}

function updateStatusEverywhere(
  queryClient: QueryClient,
  statusId: string,
  update: (item: FeedItem) => FeedItem,
): QueryKey[] {
  return createStatusCacheCoordinator(queryClient).updateStatus(statusId, update)
}

function restoreRemovedFavoriteItem(
  queryClient: QueryClient,
  queryKey: QueryKey,
  removedItems: Array<{ pageIndex: number; itemIndex: number; item: FeedItem }>,
  fallbackData: unknown,
) {
  queryClient.setQueryData(queryKey, (current) => {
    if (!hasInfinitePages<unknown>(current)) {
      return fallbackData
    }

    const pages = current.pages.map((page) => ({ ...page, items: [...page.items] }))

    for (const removed of removedItems.toSorted((a, b) => b.itemIndex - a.itemIndex)) {
      const page = pages[removed.pageIndex]
      if (!page || page.items.some((item) => isFeedItem(item) && item.id === removed.item.id)) {
        continue
      }

      page.items.splice(Math.min(removed.itemIndex, page.items.length), 0, removed.item)
    }

    return {
      ...current,
      pages,
    }
  })
}

function removeStatusFromFavorites(
  queryClient: QueryClient,
  context: StatusCacheMutationContext,
  statusId: string,
) {
  for (const [queryKey, data] of queryClient.getQueriesData({ queryKey: ['weibo', 'favorites'] })) {
    if (!hasInfinitePages<unknown>(data)) {
      continue
    }

    const removedItems: Array<{ pageIndex: number; itemIndex: number; item: FeedItem }> = []
    const pages = data.pages.map((page, pageIndex) => ({
      ...page,
      items: page.items.filter((item, itemIndex) => {
        const shouldRemove = isFeedItem(item) && item.id === statusId
        if (shouldRemove) {
          removedItems.push({ pageIndex, itemIndex, item })
        }
        return !shouldRemove
      }),
    }))

    if (removedItems.length === 0) {
      continue
    }

    queryClient.setQueryData(queryKey, { ...data, pages })
    context.rollbacks.push((client) => {
      restoreRemovedFavoriteItem(client, queryKey, removedItems, data)
    })
  }
}

function updateCommentInTree(
  comment: CommentItem,
  commentId: string,
  update: (comment: CommentItem) => CommentItem,
): CommentItem {
  if (comment.id === commentId) {
    return update(comment)
  }

  if (comment.comments.length > 0) {
    return {
      ...comment,
      comments: comment.comments.map((child) => updateCommentInTree(child, commentId, update)),
    }
  }

  return comment
}

export function shouldCancelWeiboQueryForStatusMutation(queryKey: readonly unknown[]): boolean {
  if (!Array.isArray(queryKey) || queryKey[0] !== 'weibo') return false
  const second = queryKey[1]
  if (second === 'explore' && queryKey[2] === 'groups') return false
  return (
    second === 'timeline' ||
    second === 'explore' ||
    second === 'profile' ||
    second === 'favorites' ||
    second === 'liked-statuses' ||
    second === 'status' ||
    second === 'status-comments' ||
    second === 'nested-comments' ||
    second === 'feed-comments' ||
    second === 'topic' ||
    second === 'notifications'
  )
}

async function prepareMutation(queryClient: QueryClient): Promise<StatusCacheMutationContext> {
  await queryClient.cancelQueries({
    predicate: (query) => shouldCancelWeiboQueryForStatusMutation(query.queryKey),
  })
  return createStatusCacheMutationContext()
}

export function refreshStatusLikeLists(queryClient: QueryClient) {
  void queryClient.invalidateQueries({ queryKey: ['weibo', 'liked-statuses'] })
}

export function refreshStatusFavoriteLists(queryClient: QueryClient) {
  void queryClient.invalidateQueries({ queryKey: ['weibo', 'favorites'] })
}

export function refreshStatusCommentLists(queryClient: QueryClient, statusId: string) {
  void queryClient.invalidateQueries({ queryKey: ['weibo', 'status-comments', statusId] })
  void queryClient.invalidateQueries({ queryKey: ['weibo', 'feed-comments', statusId] })
  void queryClient.invalidateQueries({ queryKey: ['weibo', 'nested-comments'] })
}

const statusMutationQueues = new WeakMap<QueryClient, Map<string, Promise<void>>>()

function getStatusMutationQueue(queryClient: QueryClient) {
  let queue = statusMutationQueues.get(queryClient)
  if (!queue) {
    queue = new Map()
    statusMutationQueues.set(queryClient, queue)
  }
  return queue
}

/**
 * 按 (QueryClient, 队列键) 串行执行互动写入。
 * 同一实体同一操作类型的前一次写入未落定前，后一次调用只排队不执行；
 * 前一次失败不会阻塞后续调用，返回值与 task 的 Promise 一致。
 */
export function enqueueStatusMutation<T>(
  queryClient: QueryClient,
  key: string,
  task: () => Promise<T>,
): Promise<T> {
  const queue = getStatusMutationQueue(queryClient)
  const previous = queue.get(key) ?? Promise.resolve()
  const result = previous.then(() => task())
  const tail = result.then(
    () => undefined,
    () => undefined,
  )
  queue.set(key, tail)
  void tail.then(() => {
    if (queue.get(key) === tail) {
      queue.delete(key)
    }
  })
  return result
}

/**
 * 把某条微博显式设为 liked/unliked，并同步所有缓存副本。
 * 每个缓存键记录自己的旧值用于回滚；重复写入同一目标态不会重复计数。
 */
export async function optimisticallySetStatusLike(
  queryClient: QueryClient,
  statusId: string,
  liked: boolean,
): Promise<StatusCacheMutationContext> {
  const context = await prepareMutation(queryClient)

  const previousByKey = new Map<QueryKey, { liked: boolean; likes: number }>()
  for (const [queryKey, data] of queryClient.getQueriesData({ queryKey: ['weibo'] })) {
    const item = findStatusInData(data, statusId)
    if (item) {
      previousByKey.set(queryKey, { liked: Boolean(item.liked), likes: item.stats.likes })
    }
  }

  updateStatusEverywhere(queryClient, statusId, (item) => {
    const wasLiked = Boolean(item.liked)
    return {
      ...item,
      liked,
      stats: {
        ...item.stats,
        likes: item.stats.likes + (liked ? 1 : 0) - (wasLiked ? 1 : 0),
      },
    }
  })

  context.rollbacks.push((client) => {
    for (const [queryKey, previous] of previousByKey) {
      updateStatusInKeys(client, [queryKey], statusId, (item) => ({
        ...item,
        liked: previous.liked,
        stats: {
          ...item.stats,
          likes: previous.likes,
        },
      }))
    }
  })

  return context
}

/**
 * 把某条微博显式设为已收藏/未收藏，并同步所有缓存副本。
 * 取消收藏时同时从收藏列表缓存移除；回滚时恢复列表与标记。
 */
export async function optimisticallySetStatusFavorite(
  queryClient: QueryClient,
  statusId: string,
  favorited: boolean,
): Promise<StatusCacheMutationContext> {
  const context = await prepareMutation(queryClient)

  const previousByKey = new Map<QueryKey, boolean>()
  for (const [queryKey, data] of queryClient.getQueriesData({ queryKey: ['weibo'] })) {
    const item = findStatusInData(data, statusId)
    if (item) {
      previousByKey.set(queryKey, Boolean(item.favorited))
    }
  }

  updateStatusEverywhere(queryClient, statusId, (item) => ({
    ...item,
    favorited,
  }))

  context.rollbacks.push((client) => {
    for (const [queryKey, previousFavorited] of previousByKey) {
      updateStatusInKeys(client, [queryKey], statusId, (item) => ({
        ...item,
        favorited: previousFavorited,
      }))
    }
  })

  if (!favorited) {
    removeStatusFromFavorites(queryClient, context, statusId)
  }

  return context
}

export async function optimisticallyRemoveStatusFromFavorites(
  queryClient: QueryClient,
  statusId: string,
): Promise<StatusCacheMutationContext> {
  return optimisticallySetStatusFavorite(queryClient, statusId, false)
}

export async function optimisticallyIncrementStatusComments(
  queryClient: QueryClient,
  statusId: string,
): Promise<StatusCacheMutationContext> {
  const context = await prepareMutation(queryClient)

  const previousCommentsByKey = collectStatusCommentCounts(queryClient, statusId)
  const changedQueryKeys = updateStatusEverywhere(queryClient, statusId, (item) => ({
    ...item,
    stats: {
      ...item.stats,
      comments: item.stats.comments + 1,
    },
  }))

  context.rollbacks.push((client) => {
    for (const queryKey of changedQueryKeys) {
      const previousComments = previousCommentsByKey.get(queryKey)
      if (previousComments === undefined) {
        continue
      }

      updateStatusInKeys(client, [queryKey], statusId, (item) => ({
        ...item,
        stats: {
          ...item.stats,
          comments: previousComments,
        },
      }))
    }
  })

  return context
}

function updateCommentInData(
  data: unknown,
  commentId: string,
  update: (comment: CommentItem) => CommentItem,
): { data: unknown; changed: boolean } {
  if (hasInfinitePages<unknown>(data)) {
    let changed = false
    const pages = data.pages.map((page) => ({
      ...page,
      items: page.items.map((item) => {
        if (!isCommentItem(item)) {
          return item
        }

        const next = updateCommentInTree(item, commentId, (comment) => {
          changed = true
          return update(comment)
        })
        return next
      }),
    }))

    return changed ? { data: { ...data, pages }, changed } : { data, changed }
  }

  if (hasItems<unknown>(data)) {
    let changed = false
    const items = data.items.map((item) => {
      if (!isCommentItem(item)) {
        return item
      }

      const next = updateCommentInTree(item, commentId, (comment) => {
        changed = true
        return update(comment)
      })
      return next
    })

    return changed ? { data: { ...data, items }, changed } : { data, changed }
  }

  return { data, changed: false }
}

function updateCommentInKeys(
  queryClient: QueryClient,
  queryKeys: QueryKey[],
  commentId: string,
  update: (comment: CommentItem) => CommentItem,
) {
  for (const queryKey of queryKeys) {
    const cached = queryClient.getQueryData(queryKey)
    const result = updateCommentInData(cached, commentId, update)

    if (result.changed) {
      queryClient.setQueryData(queryKey, result.data)
    }
  }
}

function updateCommentEverywhere(
  queryClient: QueryClient,
  commentId: string,
  update: (comment: CommentItem) => CommentItem,
): QueryKey[] {
  return createStatusCacheCoordinator(queryClient).updateComment(commentId, update)
}

function findCommentInTree(comment: CommentItem, commentId: string): CommentItem | null {
  if (comment.id === commentId) {
    return comment
  }

  for (const child of comment.comments) {
    const found = findCommentInTree(child, commentId)
    if (found) {
      return found
    }
  }

  return null
}

function findCommentInData(data: unknown, commentId: string): CommentItem | null {
  const itemLists: unknown[][] = []
  if (hasInfinitePages<unknown>(data)) {
    for (const page of data.pages) {
      itemLists.push(page.items)
    }
  }
  if (hasItems<unknown>(data)) {
    itemLists.push(data.items)
  }

  for (const items of itemLists) {
    for (const item of items) {
      if (!isCommentItem(item)) {
        continue
      }
      const found = findCommentInTree(item, commentId)
      if (found) {
        return found
      }
    }
  }

  return null
}

/** 读取共享缓存里某条评论（含嵌套回复、feed-comments、nested-comments）的最新状态。 */
export function findCommentInCache(
  queryClient: QueryClient,
  commentId: string,
): CommentItem | null {
  for (const [, data] of queryClient.getQueriesData({ queryKey: ['weibo'] })) {
    const found = findCommentInData(data, commentId)
    if (found) {
      return found
    }
  }
  return null
}

/** 把某条评论显式设为 liked/unliked，并同步所有缓存副本；重复写入同一目标态不会重复计数。 */
export async function optimisticallySetCommentLike(
  queryClient: QueryClient,
  commentId: string,
  liked: boolean,
): Promise<StatusCacheMutationContext> {
  const context = await prepareMutation(queryClient)

  const previousByKey = new Map<QueryKey, { liked: boolean; likeCount: number }>()
  for (const [queryKey, data] of queryClient.getQueriesData({ queryKey: ['weibo'] })) {
    const comment = findCommentInData(data, commentId)
    if (comment) {
      previousByKey.set(queryKey, {
        liked: Boolean(comment.liked),
        likeCount: comment.likeCount,
      })
    }
  }

  updateCommentEverywhere(queryClient, commentId, (comment) => {
    const wasLiked = Boolean(comment.liked)
    return {
      ...comment,
      liked,
      likeCount: comment.likeCount + (liked ? 1 : 0) - (wasLiked ? 1 : 0),
    }
  })

  context.rollbacks.push((client) => {
    for (const [queryKey, previous] of previousByKey) {
      updateCommentInKeys(client, [queryKey], commentId, (comment) => ({
        ...comment,
        liked: previous.liked,
        likeCount: previous.likeCount,
      }))
    }
  })

  return context
}
