import { describe, expect, it, vi } from 'vitest'

import { adaptCommentsResponse } from '@/lib/weibo/data/io/comments'
import type { CommentItem, StatusCommentsPage } from '@/lib/weibo/models/status'
import {
  findCommentById,
  isCommentId,
  resolveCommentThread,
} from '@/lib/weibo/utils/comment-thread-target'

function comment(id: string, children: CommentItem[] = []): CommentItem {
  return {
    id,
    text: `comment ${id}`,
    createdAtLabel: 'today',
    author: { id: `u${id}`, name: `user ${id}`, avatarUrl: null },
    likeCount: 0,
    source: '',
    images: [],
    replyComment: null,
    comments: children,
  }
}

function page(items: CommentItem[], nextCursor: string | null = null): StatusCommentsPage {
  return { items, total: items.length, nextCursor }
}

describe('comment notification thread target', () => {
  it('validates numeric comment ids and searches nested replies', () => {
    expect(isCommentId('5380294224118712')).toBe(true)
    expect(isCommentId('Rxs1khIOu')).toBe(false)
    expect(isCommentId('')).toBe(false)

    const target = comment('602')
    const root = comment('601', [comment('6011', [target])])
    expect(findCommentById([root], '602')).toBe(target)
    expect(findCommentById([root], 'missing')).toBeNull()
  })

  it('finds a root comment in time order without touching replies', async () => {
    const loadTopPage = vi.fn(async () => page([comment('999'), comment('601', [comment('602')])]))
    const loadReplies = vi.fn(async () => page([]))

    const match = await resolveCommentThread(
      { commentId: '601', rootCommentId: '601' },
      { loadTopPage, loadReplies },
    )

    expect(match?.target?.id).toBe('601')
    expect(loadTopPage).toHaveBeenCalledTimes(1)
    expect(loadTopPage).toHaveBeenCalledWith('flow=1', undefined)
    expect(loadReplies).not.toHaveBeenCalled()
  })

  it('uses the time-sorted preview reply already present in the root comment', async () => {
    const preview = comment('602')
    const loadTopPage = vi.fn(async () => page([comment('601', [preview])]))
    const loadReplies = vi.fn(async () => page([]))

    const match = await resolveCommentThread(
      { commentId: '602', rootCommentId: '601' },
      { loadTopPage, loadReplies },
    )

    expect(match?.root.id).toBe('601')
    expect(match?.target?.id).toBe('602')
    expect(loadReplies).not.toHaveBeenCalled()
  })

  it('falls back to hot order and paginates the reply thread', async () => {
    const seen: string[] = []
    const loadTopPage = vi.fn(async (filter: 'flow=1' | 'flow=0', cursor?: string | null) => {
      seen.push(`${filter}:${cursor ?? 'first'}`)
      if (filter === 'flow=1') return page([comment('900')], 'next-time')
      return page([comment('601', [comment('602')])])
    })
    const loadReplies = vi.fn(async (_rootId: string, cursor?: string | null) => {
      seen.push(`reply:${cursor ?? 'first'}`)
      if (!cursor) return page([comment('7001')], 'reply-page-2')
      return page([comment('7002', [comment('5380294224118712')])])
    })

    const match = await resolveCommentThread(
      { commentId: '5380294224118712', rootCommentId: '601' },
      { loadTopPage, loadReplies },
      { maxHotPages: 2 },
    )

    expect(match?.root.id).toBe('601')
    expect(match?.target?.id).toBe('5380294224118712')
    expect(match?.root.comments.map((item) => item.id)).toEqual(['602', '7001', '7002'])
    expect(match?.target).toBe(findCommentById(match?.root.comments ?? [], '5380294224118712'))
    expect(loadReplies).toHaveBeenNthCalledWith(1, '601', undefined)
    expect(loadReplies).toHaveBeenNthCalledWith(2, '601', 'reply-page-2')
    expect(seen).toEqual([
      'flow=1:first',
      'flow=1:next-time',
      'flow=0:first',
      'reply:first',
      'reply:reply-page-2',
    ])
  })

  it('returns the resolved root with null target when the reply is deleted', async () => {
    const loadTopPage = vi.fn(async () => page([comment('601', [comment('602')])]))
    const loadReplies = vi.fn(async () => page([comment('7001')]))

    const match = await resolveCommentThread(
      { commentId: '777777', rootCommentId: '601' },
      { loadTopPage, loadReplies },
      { maxTimePages: 1 },
    )

    expect(match?.root.id).toBe('601')
    expect(match?.target).toBeNull()
    expect(match?.root.comments.map((item) => item.id)).toEqual(['602', '7001'])
  })

  it('returns null for malformed ids and threads unavailable on every page', async () => {
    const loadTopPage = vi.fn(async () => page([], null))
    const loadReplies = vi.fn(async () => page([]))
    const resolvers = { loadTopPage, loadReplies }

    await expect(resolveCommentThread({ commentId: 'abc' }, resolvers)).resolves.toBeNull()
    expect(loadTopPage).not.toHaveBeenCalled()
    await expect(
      resolveCommentThread({ commentId: '601' }, resolvers, { maxTimePages: 1, maxHotPages: 1 }),
    ).resolves.toBeNull()
    expect(loadReplies).not.toHaveBeenCalled()
  })

  it('keeps the thread root for reply notifications and normalizes zero rootid', () => {
    const rawComment = {
      id: 5380294224118712,
      rootid: 5380280212783688,
      rootidstr: '5380280212783688',
      text: 'reply',
      created_at: 'Sat Dec 26 08:39:27 +0800 2026',
      source: '来自 iPhone',
      user: { id: '3', screen_name: 'Reply User' },
      status: {
        id: '5379725384223842',
        mblogid: 'Rxs1khIOu',
        text: 'post',
        user: { id: '1', screen_name: 'Owner' },
      },
    }
    const replyPage = adaptCommentsResponse({ ok: 1, data: { comments: [rawComment] } })
    expect(replyPage.items[0]).toMatchObject({
      id: '5380294224118712',
      rootId: '5380280212783688',
      status: { id: '5379725384223842', mblogId: 'Rxs1khIOu' },
    })

    const rootPage = adaptCommentsResponse({
      ok: 1,
      data: { comments: [{ ...rawComment, id: 601, rootid: 0, rootidstr: undefined }] },
    })
    expect(rootPage.items[0]).toMatchObject({ rootId: '601' })
  })
})
