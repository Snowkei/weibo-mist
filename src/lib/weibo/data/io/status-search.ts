/**
 * 微博正文关键词搜索。PC 端只返回实时结果；时间、类型与排序在已加载结果上做本地筛选。
 * 不跳 s.weibo.com，不依赖额外登录态或第三方接口。
 */
import type { FeedItem } from '@/lib/weibo/models/feed'
import type { WeiboStatus } from '@/lib/weibo/models/weibo-api'
import { wbGet } from '@/lib/weibo/services/client'
import { WEIBO_ENDPOINTS } from '@/lib/weibo/services/endpoints'
import { toFeedItem } from '@/lib/weibo/utils/transform/status'

import { parseWeiboDate } from '../../services/utils/date'

export const STATUS_SEARCH_PAGE_SIZE = 50
export const STATUS_SEARCH_MAX_PAGES = 20

export type SearchStatusKind = 'all' | 'original' | 'image' | 'video'
export type SearchStatusTime = 'all' | 'day' | 'week' | 'month' | 'year'
export type SearchStatusSort = 'relevance' | 'latest' | 'hot'

export interface AdvancedSearchFilters {
  kind: SearchStatusKind
  time: SearchStatusTime
  sort: SearchStatusSort
}

export const DEFAULT_ADVANCED_SEARCH_FILTERS: AdvancedSearchFilters = {
  kind: 'all',
  time: 'all',
  sort: 'relevance',
}

export interface StatusSearchPage {
  items: FeedItem[]
  page: number
  total: number
  hasMore: boolean
}

interface StatusSearchPayload {
  ok?: number | string
  statuses?: WeiboStatus[] | null
  total_number?: number | string | null
  total?: number | string | null
  data?: StatusSearchPayload | null
}

export function adaptStatusSearchResponse(
  payload: StatusSearchPayload | null | undefined,
  page = 1,
): StatusSearchPage {
  const root = payload?.data && Array.isArray(payload.data.statuses) ? payload.data : payload
  const raw = Array.isArray(root?.statuses) ? root.statuses : []
  const seen = new Set<string>()
  const items: FeedItem[] = []
  for (const status of raw) {
    const item = toFeedItem(status)
    if (!item.id || seen.has(item.id)) continue
    seen.add(item.id)
    items.push(item)
  }
  const numericTotal = Number(root?.total_number ?? root?.total ?? 0)
  const total = Number.isFinite(numericTotal) && numericTotal > 0 ? numericTotal : 0
  const hasMore =
    raw.length > 0 &&
    page < STATUS_SEARCH_MAX_PAGES &&
    (total > 0 ? page * STATUS_SEARCH_PAGE_SIZE < total : raw.length >= STATUS_SEARCH_PAGE_SIZE)
  return { items, page, total: total || items.length, hasMore }
}

export async function loadStatusSearch(query: string, page = 1): Promise<StatusSearchPage> {
  const trimmed = query.trim()
  if (!trimmed) return { items: [], page, total: 0, hasMore: false }
  const payload = await wbGet<StatusSearchPayload>(WEIBO_ENDPOINTS.statusSearch, {
    q: trimmed,
    page,
  })
  return adaptStatusSearchResponse(payload, page)
}

type SearchMediaCarrier = Pick<FeedItem, 'images' | 'media' | 'mixMediaInfo'> & {
  retweetedStatus?: SearchMediaCarrier | null
}

export function isOriginalSearchStatus(item: Pick<FeedItem, 'retweetedStatus'>): boolean {
  return !item.retweetedStatus
}

export function hasSearchVideo(item: SearchMediaCarrier): boolean {
  return Boolean(
    item.media?.type === 'video' ||
    item.mixMediaInfo?.some((media) => media.type === 'video') ||
    (item.retweetedStatus && hasSearchVideo(item.retweetedStatus)),
  )
}

export function hasSearchImage(item: SearchMediaCarrier): boolean {
  return Boolean(
    item.images.length > 0 ||
    item.mixMediaInfo?.some((media) => media.type === 'pic') ||
    (item.retweetedStatus && hasSearchImage(item.retweetedStatus)),
  )
}

/** 用于本地时间筛选和「最新」排序，兼容微博时间串与 ISO 串。 */
export function searchStatusTimestamp(item: Pick<FeedItem, 'createdAt'>): number {
  const parsed = parseWeiboDate(item.createdAt)?.getTime() ?? Date.parse(item.createdAt)
  return Number.isFinite(parsed) ? parsed : 0
}

const TIME_WINDOW_MS: Record<Exclude<SearchStatusTime, 'all'>, number> = {
  day: 24 * 60 * 60 * 1000,
  week: 7 * 24 * 60 * 60 * 1000,
  month: 30 * 24 * 60 * 60 * 1000,
  year: 365 * 24 * 60 * 60 * 1000,
}

function searchStatusHeat(item: Pick<FeedItem, 'stats'>): number {
  return item.stats.likes + item.stats.comments * 2 + item.stats.reposts * 3
}

/** 对当前已加载结果应用高级筛选；不改动传入数组，相同输入保持稳定顺序。 */
export function filterAndSortSearchStatuses(
  items: readonly FeedItem[],
  filters: AdvancedSearchFilters,
  now = Date.now(),
): FeedItem[] {
  const cutoff = filters.time === 'all' ? null : now - TIME_WINDOW_MS[filters.time]
  const filtered = items.filter((item) => {
    if (filters.kind === 'original' && !isOriginalSearchStatus(item)) return false
    if (filters.kind === 'image' && !hasSearchImage(item)) return false
    if (filters.kind === 'video' && !hasSearchVideo(item)) return false
    if (cutoff !== null) {
      const timestamp = searchStatusTimestamp(item)
      if (timestamp < cutoff || timestamp > now + 5 * 60 * 1000) return false
    }
    return true
  })
  if (filters.sort === 'latest') {
    return filtered.sort((a, b) => searchStatusTimestamp(b) - searchStatusTimestamp(a))
  }
  if (filters.sort === 'hot') {
    return filtered.sort((a, b) => searchStatusHeat(b) - searchStatusHeat(a))
  }
  return filtered
}
