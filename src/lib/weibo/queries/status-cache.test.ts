import { QueryClient } from '@tanstack/react-query'
import { describe, expect, it, vi } from 'vitest'

import type { FeedItem } from '@/lib/weibo/models/feed'
import type { CommentItem } from '@/lib/weibo/models/status'
import {
  enqueueStatusMutation,
  findCommentInCache,
  findStatusInCache,
  optimisticallyRemoveStatusFromFavorites,
  optimisticallyIncrementStatusComments,
  optimisticallySetCommentLike,
  optimisticallySetStatusFavorite,
  optimisticallySetStatusLike,
  refreshStatusCommentLists,
  refreshStatusFavoriteLists,
  refreshStatusLikeLists,
  restoreStatusCacheMutation,
  shouldCancelWeiboQueryForStatusMutation,
} from '@/lib/weibo/queries/status-cache'

function createFeedItem(overrides: Partial<FeedItem> = {}): FeedItem {
  return {
    id: 'status-1',
    mblogId: 'mblog-1',
    isLongText: false,
    liked: false,
    favorited: false,
    author: { id: 'user-1', name: 'Alice', avatarUrl: null },
    text: 'hello',
    createdAt: '',
    createdAtLabel: '',
    stats: { likes: 1, comments: 2, reposts: 3 },
    images: [],
    media: null,
    ...overrides,
  }
}

function createCommentItem(overrides: Partial<CommentItem> = {}): CommentItem {
  return {
    id: 'comment-1',
    text: 'comment',
    createdAtLabel: '',
    author: { id: 'user-1', name: 'Alice', avatarUrl: null },
    likeCount: 1,
    liked: false,
    images: [],
    replyComment: null,
    comments: [],
    ...overrides,
  }
}

describe('status-cache', () => {
  it('toggles status like in feed pages, retweeted status, and status detail caches', async () => {
    const queryClient = new QueryClient()
    const root = createFeedItem({
      id: 'root',
      liked: false,
      stats: { likes: 1, comments: 0, reposts: 0 },
    })
    const retweeted = createFeedItem({
      id: 'retweeted',
      liked: false,
      stats: { likes: 5, comments: 0, reposts: 0 },
    })
    const wrapper = createFeedItem({
      id: 'wrapper',
      retweetedStatus: retweeted,
    })

    queryClient.setQueryData(['weibo', 'timeline'], { pages: [{ items: [root, wrapper] }] })
    queryClient.setQueryData(['weibo', 'status', 'retweeted'], { status: retweeted })

    await optimisticallySetStatusLike(queryClient, retweeted.id, true)

    const feed = queryClient.getQueryData<{ pages: Array<{ items: FeedItem[] }> }>([
      'weibo',
      'timeline',
    ])
    expect(feed?.pages[0]?.items[1]?.retweetedStatus?.liked).toBe(true)
    expect(feed?.pages[0]?.items[1]?.retweetedStatus?.stats.likes).toBe(6)
    expect(
      queryClient.getQueryData<{ status: FeedItem }>(['weibo', 'status', 'retweeted'])?.status
        .liked,
    ).toBe(true)
  })

  it('toggles status favorite and can restore the previous snapshot', async () => {
    const queryClient = new QueryClient()
    const item = createFeedItem({ id: 'status-1', favorited: false })
    queryClient.setQueryData(['weibo', 'timeline'], { pages: [{ items: [item] }] })

    const context = await optimisticallySetStatusFavorite(queryClient, item.id, true)
    expect(
      queryClient.getQueryData<{ pages: Array<{ items: FeedItem[] }> }>(['weibo', 'timeline'])
        ?.pages[0]?.items[0]?.favorited,
    ).toBe(true)

    restoreStatusCacheMutation(queryClient, context)
    expect(
      queryClient.getQueryData<{ pages: Array<{ items: FeedItem[] }> }>(['weibo', 'timeline'])
        ?.pages[0]?.items[0]?.favorited,
    ).toBe(false)
  })

  it('does not roll back later optimistic changes when an earlier mutation fails', async () => {
    const queryClient = new QueryClient()
    const item = createFeedItem({
      id: 'status-1',
      favorited: false,
      liked: false,
      stats: { likes: 1, comments: 0, reposts: 0 },
    })
    queryClient.setQueryData(['weibo', 'timeline'], { pages: [{ items: [item] }] })

    const likeContext = await optimisticallySetStatusLike(queryClient, item.id, true)

    const favoriteContext = await optimisticallySetStatusFavorite(queryClient, item.id, true)
    expect(favoriteContext).toBeDefined()

    restoreStatusCacheMutation(queryClient, likeContext)

    const current = queryClient.getQueryData<{ pages: Array<{ items: FeedItem[] }> }>([
      'weibo',
      'timeline',
    ])?.pages[0]?.items[0]
    expect(current?.liked).toBe(false)
    expect(current?.stats.likes).toBe(1)
    expect(current?.favorited).toBe(true)
  })

  it('removes unfavorited statuses from favorites pages and can restore the previous snapshot', async () => {
    const queryClient = new QueryClient()
    const item = createFeedItem({ id: 'status-1', favorited: true })
    const other = createFeedItem({ id: 'status-2', favorited: true })
    queryClient.setQueryData(['weibo', 'favorites', 'user-1'], {
      pages: [{ items: [item, other] }],
    })
    queryClient.setQueryData(['weibo', 'timeline'], { pages: [{ items: [item] }] })

    const context = await optimisticallySetStatusFavorite(queryClient, item.id, false)

    expect(
      queryClient
        .getQueryData<{ pages: Array<{ items: FeedItem[] }> }>(['weibo', 'favorites', 'user-1'])
        ?.pages[0]?.items.map((cachedItem) => cachedItem.id),
    ).toEqual(['status-2'])
    expect(
      queryClient.getQueryData<{ pages: Array<{ items: FeedItem[] }> }>(['weibo', 'timeline'])
        ?.pages[0]?.items[0]?.favorited,
    ).toBe(false)

    restoreStatusCacheMutation(queryClient, context)
    expect(
      queryClient
        .getQueryData<{ pages: Array<{ items: FeedItem[] }> }>(['weibo', 'favorites', 'user-1'])
        ?.pages[0]?.items.map((cachedItem) => cachedItem.id),
    ).toEqual(['status-1', 'status-2'])
  })

  it('removes deleted statuses from favorites pages and can restore the previous snapshot', async () => {
    const queryClient = new QueryClient()
    const item = createFeedItem({ id: 'status-1', deleted: true, favorited: true })
    queryClient.setQueryData(['weibo', 'favorites', 'user-1'], {
      pages: [{ items: [item] }],
    })

    const context = await optimisticallyRemoveStatusFromFavorites(queryClient, item.id)

    expect(
      queryClient.getQueryData<{ pages: Array<{ items: FeedItem[] }> }>([
        'weibo',
        'favorites',
        'user-1',
      ])?.pages[0]?.items,
    ).toEqual([])

    restoreStatusCacheMutation(queryClient, context)
    expect(
      queryClient.getQueryData<{ pages: Array<{ items: FeedItem[] }> }>([
        'weibo',
        'favorites',
        'user-1',
      ])?.pages[0]?.items,
    ).toEqual([item])
  })

  it('increments status comments in feed pages and status detail caches', async () => {
    const queryClient = new QueryClient()
    const item = createFeedItem({ id: 'status-1', stats: { likes: 0, comments: 2, reposts: 0 } })
    queryClient.setQueryData(['weibo', 'timeline'], { pages: [{ items: [item] }] })
    queryClient.setQueryData(['weibo', 'status', 'status-1'], { status: item })

    await optimisticallyIncrementStatusComments(queryClient, 'status-1')

    expect(
      queryClient.getQueryData<{ pages: Array<{ items: FeedItem[] }> }>(['weibo', 'timeline'])
        ?.pages[0]?.items[0]?.stats.comments,
    ).toBe(3)
    expect(
      queryClient.getQueryData<{ status: FeedItem }>(['weibo', 'status', 'status-1'])?.status.stats
        .comments,
    ).toBe(3)
  })

  it('toggles nested comment like in comment pages', async () => {
    const queryClient = new QueryClient()
    const child = createCommentItem({ id: 'child', likeCount: 4, liked: false })
    const parent = createCommentItem({ id: 'parent', comments: [child] })
    queryClient.setQueryData(['weibo', 'status-comments', 'status-1'], {
      pages: [{ items: [parent] }],
    })

    await optimisticallySetCommentLike(queryClient, child.id, true)

    const comments = queryClient.getQueryData<{ pages: Array<{ items: CommentItem[] }> }>([
      'weibo',
      'status-comments',
      'status-1',
    ])
    expect(comments?.pages[0]?.items[0]?.comments[0]?.liked).toBe(true)
    expect(comments?.pages[0]?.items[0]?.comments[0]?.likeCount).toBe(5)
  })

  it('toggles comment like in feed and nested comment item caches', async () => {
    const queryClient = new QueryClient()
    const child = createCommentItem({ id: 'child', likeCount: 4, liked: false })
    const parent = createCommentItem({ id: 'parent', comments: [child] })
    queryClient.setQueryData(['weibo', 'feed-comments', 'status-1'], {
      items: [parent],
      totalNumber: 1,
    })
    queryClient.setQueryData(['weibo', 'nested-comments', 'parent'], {
      items: [child],
      nextCursor: null,
    })

    await optimisticallySetCommentLike(queryClient, child.id, true)

    const feedComments = queryClient.getQueryData<{
      items: CommentItem[]
      totalNumber: number
    }>(['weibo', 'feed-comments', 'status-1'])
    const nestedComments = queryClient.getQueryData<{
      items: CommentItem[]
      nextCursor: string | null
    }>(['weibo', 'nested-comments', 'parent'])
    expect(feedComments?.items[0]?.comments[0]?.liked).toBe(true)
    expect(feedComments?.items[0]?.comments[0]?.likeCount).toBe(5)
    expect(nestedComments?.items[0]?.liked).toBe(true)
    expect(nestedComments?.items[0]?.likeCount).toBe(5)
  })

  it('sets status like to an explicit target without double counting and restores per-key snapshots', async () => {
    const queryClient = new QueryClient()
    const stale = createFeedItem({
      id: 'status-1',
      liked: false,
      stats: { likes: 1, comments: 0, reposts: 0 },
    })
    const fresh = createFeedItem({
      id: 'status-1',
      liked: true,
      stats: { likes: 1, comments: 0, reposts: 0 },
    })
    queryClient.setQueryData(['weibo', 'timeline'], { pages: [{ items: [stale, stale] }] })
    queryClient.setQueryData(['weibo', 'status', 'status-1'], { status: fresh })

    const context = await optimisticallySetStatusLike(queryClient, 'status-1', true)
    const timelineItems = () =>
      queryClient.getQueryData<{ pages: Array<{ items: FeedItem[] }> }>(['weibo', 'timeline'])
        ?.pages[0]?.items ?? []
    const detail = () =>
      queryClient.getQueryData<{ status: FeedItem }>(['weibo', 'status', 'status-1'])?.status

    // 两个旧副本都从 false → true 各加一；已是 true 的详情副本不重复计数
    expect(timelineItems().map((item) => [item.liked, item.stats.likes])).toEqual([
      [true, 2],
      [true, 2],
    ])
    expect(detail()?.liked).toBe(true)
    expect(detail()?.stats.likes).toBe(1)
    expect(findStatusInCache(queryClient, 'status-1')?.liked).toBe(true)

    // 同一目标态重复写入不会把计数再加一
    await optimisticallySetStatusLike(queryClient, 'status-1', true)
    expect(timelineItems()[0]?.stats.likes).toBe(2)
    expect(detail()?.stats.likes).toBe(1)

    restoreStatusCacheMutation(queryClient, context)
    expect(timelineItems().map((item) => [item.liked, item.stats.likes])).toEqual([
      [false, 1],
      [false, 1],
    ])
    expect(detail()?.liked).toBe(true)
    expect(detail()?.stats.likes).toBe(1)
  })

  it('sets comment like to an explicit target without double counting and restores per-key snapshots', async () => {
    const queryClient = new QueryClient()
    const stale = createCommentItem({ id: 'child', liked: false, likeCount: 4 })
    const fresh = createCommentItem({ id: 'child', liked: true, likeCount: 4 })
    queryClient.setQueryData(['weibo', 'feed-comments', 'status-1'], {
      items: [createCommentItem({ id: 'parent', comments: [stale] })],
      totalNumber: 1,
    })
    queryClient.setQueryData(['weibo', 'nested-comments', 'parent'], {
      items: [fresh],
      nextCursor: null,
    })

    const context = await optimisticallySetCommentLike(queryClient, 'child', true)
    const feedChild = () =>
      queryClient.getQueryData<{ items: CommentItem[] }>(['weibo', 'feed-comments', 'status-1'])
        ?.items[0]?.comments[0]
    const nestedChild = () =>
      queryClient.getQueryData<{ items: CommentItem[] }>(['weibo', 'nested-comments', 'parent'])
        ?.items[0]

    expect(feedChild()?.liked).toBe(true)
    expect(feedChild()?.likeCount).toBe(5)
    expect(nestedChild()?.liked).toBe(true)
    expect(nestedChild()?.likeCount).toBe(4)
    expect(findCommentInCache(queryClient, 'child')?.likeCount).toBe(5)

    await optimisticallySetCommentLike(queryClient, 'child', true)
    expect(feedChild()?.likeCount).toBe(5)
    expect(nestedChild()?.likeCount).toBe(4)

    restoreStatusCacheMutation(queryClient, context)
    expect(feedChild()?.liked).toBe(false)
    expect(feedChild()?.likeCount).toBe(4)
    expect(nestedChild()?.liked).toBe(true)
    expect(nestedChild()?.likeCount).toBe(4)
  })
})

describe('enqueueStatusMutation', () => {
  it('runs tasks sharing a key in order and keeps going after a failure', async () => {
    const queryClient = new QueryClient()
    const events: string[] = []
    let releaseFirst: () => void = () => {}
    const firstGate = new Promise<void>((resolve) => {
      releaseFirst = resolve
    })

    const first = enqueueStatusMutation(queryClient, 'status-like:1', async () => {
      events.push('first:start')
      await firstGate
      events.push('first:end')
      throw new Error('boom')
    })
    const second = enqueueStatusMutation(queryClient, 'status-like:1', async () => {
      events.push('second:start')
      return 'second'
    })
    const other = enqueueStatusMutation(queryClient, 'status-like:2', async () => {
      events.push('other:start')
      return 'other'
    })

    // 不同键互不阻塞
    await expect(other).resolves.toBe('other')
    expect(events).toEqual(['first:start', 'other:start'])

    releaseFirst()
    await expect(first).rejects.toThrow('boom')
    await expect(second).resolves.toBe('second')
    expect(events).toEqual(['first:start', 'other:start', 'first:end', 'second:start'])
  })
})

describe('互动列表刷新', () => {
  it('点赞和收藏各自刷新对应的列表', () => {
    const queryClient = new QueryClient()
    const invalidateQueries = vi.spyOn(queryClient, 'invalidateQueries')

    refreshStatusLikeLists(queryClient)
    refreshStatusFavoriteLists(queryClient)

    expect(invalidateQueries).toHaveBeenCalledWith({ queryKey: ['weibo', 'liked-statuses'] })
    expect(invalidateQueries).toHaveBeenCalledWith({ queryKey: ['weibo', 'favorites'] })

    refreshStatusCommentLists(queryClient, 'status-1')
    expect(invalidateQueries).toHaveBeenCalledWith({
      queryKey: ['weibo', 'status-comments', 'status-1'],
    })
    expect(invalidateQueries).toHaveBeenCalledWith({
      queryKey: ['weibo', 'feed-comments', 'status-1'],
    })
    expect(invalidateQueries).toHaveBeenCalledWith({ queryKey: ['weibo', 'nested-comments'] })
  })
})

describe('shouldCancelWeiboQueryForStatusMutation', () => {
  it('returns false for non-weibo and status-unrelated weibo keys', () => {
    expect(shouldCancelWeiboQueryForStatusMutation(['other', 'timeline'])).toBe(false)
    expect(shouldCancelWeiboQueryForStatusMutation(['weibo', 'unread'])).toBe(false)
    expect(shouldCancelWeiboQueryForStatusMutation(['weibo', 'hotsearch'])).toBe(false)
    expect(shouldCancelWeiboQueryForStatusMutation(['weibo', 'explore', 'groups'])).toBe(false)
    expect(shouldCancelWeiboQueryForStatusMutation(['weibo', 'follow-groups'])).toBe(false)
    expect(shouldCancelWeiboQueryForStatusMutation(['weibo', 'friends'])).toBe(false)
    expect(shouldCancelWeiboQueryForStatusMutation(['weibo', 'search'])).toBe(false)
    expect(shouldCancelWeiboQueryForStatusMutation(['weibo', 'super-topics'])).toBe(false)
    expect(shouldCancelWeiboQueryForStatusMutation(['weibo', 'longtext', 'id'])).toBe(false)
  })

  it('returns true for status-relevant weibo query keys', () => {
    expect(shouldCancelWeiboQueryForStatusMutation(['weibo', 'timeline'])).toBe(true)
    expect(shouldCancelWeiboQueryForStatusMutation(['weibo', 'timeline', 'new-check'])).toBe(true)
    expect(shouldCancelWeiboQueryForStatusMutation(['weibo', 'explore', 'gid-1'])).toBe(true)
    expect(shouldCancelWeiboQueryForStatusMutation(['weibo', 'profile', 'uid'])).toBe(true)
    expect(shouldCancelWeiboQueryForStatusMutation(['weibo', 'favorites'])).toBe(true)
    expect(shouldCancelWeiboQueryForStatusMutation(['weibo', 'liked-statuses'])).toBe(true)
    expect(shouldCancelWeiboQueryForStatusMutation(['weibo', 'status', 'id'])).toBe(true)
    expect(shouldCancelWeiboQueryForStatusMutation(['weibo', 'status-comments', 'id'])).toBe(true)
    expect(shouldCancelWeiboQueryForStatusMutation(['weibo', 'nested-comments', 'id'])).toBe(true)
    expect(shouldCancelWeiboQueryForStatusMutation(['weibo', 'feed-comments', 'id'])).toBe(true)
    expect(shouldCancelWeiboQueryForStatusMutation(['weibo', 'topic', 'slug'])).toBe(true)
    expect(shouldCancelWeiboQueryForStatusMutation(['weibo', 'notifications'])).toBe(true)
  })
})
