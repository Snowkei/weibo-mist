import { useSyncExternalStore } from 'react'

import type { FeedAuthor, FeedItem } from '@/lib/weibo/models/feed'
import type { CommentItem } from '@/lib/weibo/models/status'

export const CONTENT_FILTER_STORAGE_KEY = 'mist.content-filter.v1'

export interface BlockedUser {
  id: string
  name: string
  avatarUrl?: string | null
  blockedAt: number
}

export interface BlockedStatus {
  id: string
  mblogId?: string | null
  text: string
  authorName: string
  blockedAt: number
}

export interface ContentFilterState {
  enabled: boolean
  filterComments: boolean
  keywords: string[]
  blockedUsers: BlockedUser[]
  blockedStatuses: BlockedStatus[]
}

const DEFAULT_STATE: ContentFilterState = {
  enabled: true,
  filterComments: true,
  keywords: [],
  blockedUsers: [],
  blockedStatuses: [],
}

const listeners = new Set<() => void>()

function normalize(value: unknown): ContentFilterState {
  if (!value || typeof value !== 'object') return DEFAULT_STATE
  const raw = value as Partial<ContentFilterState>
  return {
    enabled: typeof raw.enabled === 'boolean' ? raw.enabled : true,
    filterComments: typeof raw.filterComments === 'boolean' ? raw.filterComments : true,
    keywords: Array.isArray(raw.keywords)
      ? Array.from(
          new Set(
            raw.keywords.filter(
              (keyword): keyword is string =>
                typeof keyword === 'string' && keyword.trim().length > 0,
            ),
          ),
        ).slice(0, 200)
      : [],
    blockedUsers: Array.isArray(raw.blockedUsers)
      ? raw.blockedUsers
          .filter((user): user is BlockedUser =>
            Boolean(user && typeof user.id === 'string' && user.id),
          )
          .slice(0, 1000)
          .map((user) => ({
            id: String(user.id),
            name: typeof user.name === 'string' && user.name ? user.name : `用户 ${user.id}`,
            avatarUrl: user.avatarUrl ?? null,
            blockedAt: typeof user.blockedAt === 'number' ? user.blockedAt : Date.now(),
          }))
      : [],
    blockedStatuses: Array.isArray(raw.blockedStatuses)
      ? raw.blockedStatuses
          .filter((status): status is BlockedStatus =>
            Boolean(status && typeof status.id === 'string' && status.id),
          )
          .slice(0, 2000)
          .map((status) => ({
            id: String(status.id),
            mblogId: status.mblogId ? String(status.mblogId) : null,
            text: typeof status.text === 'string' ? status.text : '',
            authorName: typeof status.authorName === 'string' ? status.authorName : '',
            blockedAt: typeof status.blockedAt === 'number' ? status.blockedAt : Date.now(),
          }))
      : [],
  }
}

function load(): ContentFilterState {
  try {
    const raw = globalThis.localStorage?.getItem(CONTENT_FILTER_STORAGE_KEY)
    return raw ? normalize(JSON.parse(raw)) : DEFAULT_STATE
  } catch {
    return DEFAULT_STATE
  }
}

let state: ContentFilterState = load()

function persist(next: ContentFilterState) {
  try {
    globalThis.localStorage?.setItem(CONTENT_FILTER_STORAGE_KEY, JSON.stringify(next))
  } catch {
    // Storage can be unavailable in private mode; the in-memory filter still works.
  }
}

function commit(next: ContentFilterState) {
  state = normalize(next)
  persist(state)
  listeners.forEach((listener) => listener())
}

function subscribe(listener: () => void) {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

export function getContentFilterState(): ContentFilterState {
  return state
}

export function useContentFilter(): ContentFilterState {
  return useSyncExternalStore(subscribe, getContentFilterState, getContentFilterState)
}

export function updateContentFilter(patch: Partial<ContentFilterState>) {
  commit({ ...state, ...patch })
}

export function setContentFilterEnabled(enabled: boolean) {
  updateContentFilter({ enabled })
}

export function addBlockedKeyword(rawKeyword: string): boolean {
  const keyword = rawKeyword.trim()
  if (!keyword) return false
  if (state.keywords.some((item) => item.toLowerCase() === keyword.toLowerCase())) return false
  commit({ ...state, enabled: true, keywords: [...state.keywords, keyword.slice(0, 200)] })
  return true
}

export function removeBlockedKeyword(keyword: string) {
  commit({ ...state, keywords: state.keywords.filter((item) => item !== keyword) })
}

export function blockUser(author: Pick<FeedAuthor, 'id' | 'name' | 'avatarUrl'>) {
  if (!author.id) return
  if (state.blockedUsers.some((user) => user.id === String(author.id))) return
  commit({
    ...state,
    enabled: true,
    blockedUsers: [
      {
        id: String(author.id),
        name: author.name || `用户 ${author.id}`,
        avatarUrl: author.avatarUrl ?? null,
        blockedAt: Date.now(),
      },
      ...state.blockedUsers,
    ],
  })
}

export function unblockUser(userId: string) {
  commit({ ...state, blockedUsers: state.blockedUsers.filter((user) => user.id !== userId) })
}

function statusExcerpt(item: FeedItem): string {
  const text = (item.text || '').replace(/\s+/g, ' ').trim()
  return text.length > 72 ? `${text.slice(0, 72)}…` : text || '（无正文）'
}

export function blockStatus(item: FeedItem) {
  const id = String(item.id || item.mblogId || '')
  if (!id) return
  if (state.blockedStatuses.some((blocked) => blocked.id === id)) return
  commit({
    ...state,
    enabled: true,
    blockedStatuses: [
      {
        id,
        mblogId: item.mblogId ?? null,
        text: statusExcerpt(item),
        authorName: item.author.name,
        blockedAt: Date.now(),
      },
      ...state.blockedStatuses,
    ],
  })
}

export function unblockStatus(id: string) {
  commit({
    ...state,
    blockedStatuses: state.blockedStatuses.filter((blocked) => blocked.id !== id),
  })
}

/** `/pattern/flags` is a regex rule; any other entry is a case-insensitive literal. */
export function keywordMatches(text: string, keyword: string): boolean {
  if (!text || !keyword) return false
  const regexRule = /^\/(.+)\/([dgimsuvy]*)$/.exec(keyword)
  if (regexRule) {
    const pattern = regexRule[1]
    const flags = regexRule[2] ?? ''
    if (!pattern) return text.toLowerCase().includes(keyword.toLowerCase())
    try {
      return new RegExp(pattern, flags.replace(/g/g, '')).test(text)
    } catch {
      return text.toLowerCase().includes(keyword.toLowerCase())
    }
  }
  return text.toLowerCase().includes(keyword.toLowerCase())
}

function textBlockedByKeyword(texts: Array<string | undefined>, keywords: string[]): boolean {
  if (keywords.length === 0) return false
  return texts.some(
    (text) => Boolean(text) && keywords.some((keyword) => keywordMatches(text!, keyword)),
  )
}

/** Whether a timeline Weibo (including a quoted original) should be hidden. */
export function isFeedItemBlocked(item: FeedItem, filter: ContentFilterState = state): boolean {
  if (!filter.enabled) return false
  const nodes = [item, item.retweetedStatus].filter(Boolean) as Array<
    FeedItem | NonNullable<FeedItem['retweetedStatus']>
  >
  const blockedUserIds = new Set(filter.blockedUsers.map((user) => user.id))
  const blockedStatusIds = new Set(
    filter.blockedStatuses.flatMap(
      (blocked) => [blocked.id, blocked.mblogId].filter(Boolean) as string[],
    ),
  )

  for (const node of nodes) {
    if (
      blockedStatusIds.has(String(node.id)) ||
      (node.mblogId && blockedStatusIds.has(String(node.mblogId)))
    ) {
      return true
    }
    if (blockedUserIds.has(String(node.author.id))) return true
  }

  return textBlockedByKeyword(
    nodes.flatMap((node) => [node.text, node.title?.text]),
    filter.keywords,
  )
}

export function isCommentBlocked(
  comment: CommentItem,
  filter: ContentFilterState = state,
): boolean {
  if (!filter.enabled || !filter.filterComments) return false
  const blockedUserIds = new Set(filter.blockedUsers.map((user) => user.id))
  if (blockedUserIds.has(String(comment.author.id))) return true
  if (comment.replyComment && blockedUserIds.has(String(comment.replyComment.author.id)))
    return true
  return textBlockedByKeyword([comment.text, comment.replyComment?.text], filter.keywords)
}

/** Removes blocked comments/replies while preserving the reply tree. */
export function filterCommentTree(
  comments: CommentItem[],
  filter: ContentFilterState = state,
): CommentItem[] {
  return comments
    .filter((comment) => !isCommentBlocked(comment, filter))
    .map((comment) => ({
      ...comment,
      comments: comment.comments?.length
        ? filterCommentTree(comment.comments, filter)
        : comment.comments,
    }))
}

/** Test helper: replace state and storage as if reloading the page. */
export function replaceContentFilterForTests(next: Partial<ContentFilterState> = {}) {
  commit({ ...DEFAULT_STATE, ...next })
}
