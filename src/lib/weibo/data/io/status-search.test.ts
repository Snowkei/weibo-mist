import { describe, expect, it } from 'vitest'

import type { FeedItem } from '@/lib/weibo/models/feed'
import type { WeiboStatus } from '@/lib/weibo/models/weibo-api'

import {
  DEFAULT_ADVANCED_SEARCH_FILTERS,
  adaptStatusSearchResponse,
  filterAndSortSearchStatuses,
  hasSearchImage,
  hasSearchVideo,
} from './status-search'

function feedItem(overrides: Partial<FeedItem> & { id: string }): FeedItem {
  return {
    mblogId: overrides.id,
    isLongText: false,
    author: { id: 'u', name: '作者', avatarUrl: null },
    text: '正文',
    createdAt: 'Fri Nov 20 12:00:00 +0800 2026',
    createdAtLabel: '11-20 12:00',
    stats: { likes: 0, comments: 0, reposts: 0 },
    images: [],
    media: null,
    ...overrides,
  }
}

const rawStatus = (id: string): WeiboStatus =>
  ({
    id,
    idstr: id,
    mid: id,
    mblogid: `m${id}`,
    created_at: 'Fri Nov 20 12:00:00 +0800 2026',
    text_raw: `第 ${id} 条微博`,
    user: { id: 'u1', idstr: 'u1', screen_name: '测试用户', profile_image_url: '' },
    reposts_count: 0,
    comments_count: 0,
    attitudes_count: 0,
  }) as WeiboStatus

describe('status search response adapter', () => {
  it('reads top-level statuses and total_number, and computes paging', () => {
    const page = adaptStatusSearchResponse(
      {
        ok: 100000,
        statuses: [rawStatus('101'), rawStatus('102')],
        total_number: 120,
      },
      1,
    )
    expect(page.items.map((item) => item.id)).toEqual(['101', '102'])
    expect(page.items[0]?.text).toContain('第 101 条微博')
    expect(page.total).toBe(120)
    expect(page.hasMore).toBe(true)
    expect(
      adaptStatusSearchResponse({ statuses: [rawStatus('101')], total_number: 120 }, 3).hasMore,
    ).toBe(false)
  })

  it('supports a data wrapper and drops duplicate or missing ids', () => {
    const page = adaptStatusSearchResponse({
      data: {
        statuses: [rawStatus('7'), rawStatus('7'), rawStatus(''), rawStatus('8')],
        total_number: '2',
      },
    })
    expect(page.items.map((item) => item.id)).toEqual(['7', '8'])
    expect(page.total).toBe(2)
    expect(page.hasMore).toBe(false)
  })

  it('returns an empty page for an empty payload', () => {
    expect(adaptStatusSearchResponse(undefined)).toEqual({
      items: [],
      page: 1,
      total: 0,
      hasMore: false,
    })
  })
})

describe('advanced search local filters', () => {
  const now = Date.parse('2026-11-20T12:00:00+08:00')
  const iso = (hoursAgo: number) => new Date(now - hoursAgo * 3_600_000).toISOString()
  const items = [
    feedItem({
      id: 'a',
      createdAt: iso(2),
      stats: { likes: 30, comments: 1, reposts: 0 },
      images: [{ id: 'p', thumbnailUrl: 't', largeUrl: 'l' }],
    }),
    feedItem({
      id: 'b',
      createdAt: iso(30),
      stats: { likes: 1, comments: 20, reposts: 0 },
      media: { type: 'video', streamUrl: 'x', title: '视频', coverUrl: null },
    }),
    feedItem({
      id: 'c',
      createdAt: iso(24 * 10),
      stats: { likes: 100, comments: 0, reposts: 10 },
      retweetedStatus: feedItem({
        id: 'root',
        createdAt: iso(24 * 12),
        images: [{ id: 'q', thumbnailUrl: 't', largeUrl: 'l' }],
      }),
    }),
  ]

  it('filters original, image and video types, including retweeted media', () => {
    const run = (kind: 'original' | 'image' | 'video') =>
      filterAndSortSearchStatuses(items, { ...DEFAULT_ADVANCED_SEARCH_FILTERS, kind }, now).map(
        (item) => item.id,
      )
    expect(run('original')).toEqual(['a', 'b'])
    expect(run('image')).toEqual(['a', 'c'])
    expect(run('video')).toEqual(['b'])
    expect(hasSearchImage(items[2]!)).toBe(true)
    expect(hasSearchVideo(items[0]!)).toBe(false)
  })

  it('filters time windows against current time', () => {
    const run = (time: 'day' | 'week' | 'month') =>
      filterAndSortSearchStatuses(items, { ...DEFAULT_ADVANCED_SEARCH_FILTERS, time }, now).map(
        (item) => item.id,
      )
    expect(run('day')).toEqual(['a'])
    expect(run('week')).toEqual(['a', 'b'])
    expect(run('month')).toEqual(['a', 'b', 'c'])
  })

  it('sorts by latest time or weighted heat without mutating the source array', () => {
    const originalOrder = items.map((item) => item.id)
    const latest = filterAndSortSearchStatuses(
      items,
      { ...DEFAULT_ADVANCED_SEARCH_FILTERS, sort: 'latest' },
      now,
    ).map((item) => item.id)
    const hot = filterAndSortSearchStatuses(
      items,
      { ...DEFAULT_ADVANCED_SEARCH_FILTERS, sort: 'hot' },
      now,
    ).map((item) => item.id)
    expect(latest).toEqual(['a', 'b', 'c'])
    // c=100+10*3=130, a=30+1*2=32, b=1+20*2=41
    expect(hot).toEqual(['c', 'b', 'a'])
    expect(items.map((item) => item.id)).toEqual(originalOrder)
  })

  it('keeps relevance order by default', () => {
    expect(
      filterAndSortSearchStatuses(items, DEFAULT_ADVANCED_SEARCH_FILTERS, now).map(
        (item) => item.id,
      ),
    ).toEqual(['a', 'b', 'c'])
  })
})
