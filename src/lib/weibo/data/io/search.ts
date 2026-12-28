export interface SearchHotQueryItem {
  suggestion: string
  count: number
  discuss: number
  discuss_arae: number
  discuss_num: number
  top_flag: number
  topic_flag: number
  type: number
}

export interface SearchUserItem {
  uid: string
  idstr: string
  screen_name: string
  name: string
  location: string
  description: string
  profile_image_url: string
  followers_count: number
  followers_count_str: string
  following: boolean
  verified: boolean
  verified_type: number
  verified_reason: string
  follow_me: boolean
  followers: number
  friends: number
  statuses: number
  favourities: number
  avatar_large: string
  cover_image_phone: string
  status?: { text?: string }
}

export interface SearchPayload {
  ok: number
  data?: {
    hotquery?: SearchHotQueryItem[]
    history?: string[]
    real_hot?: unknown[]
    query_relates?: unknown[]
    user?: SearchUserItem
    users?: SearchUserItem[]
  }
}

export interface SearchResult {
  hotQueries: SearchHotQueryItem[]
  users: SearchUserItem[]
  /** 与原博搜索下拉对应的联想词，合并 hotquery、query_relates 与 real_hot。 */
  suggestions: string[]
  /** 服务端返回的历史词（若登录态提供）。 */
  history: string[]
}

function suggestionText(item: unknown): string | null {
  if (typeof item === 'string') {
    const text = item.trim()
    return text || null
  }
  if (!item || typeof item !== 'object') return null
  const record = item as Record<string, unknown>
  for (const key of ['suggestion', 'query', 'word', 'keyword', 'title', 'text', 'name']) {
    const value = record[key]
    if (typeof value === 'string' && value.trim()) return value.trim()
  }
  return null
}

export function adaptSearchResponse(payload: SearchPayload): SearchResult {
  const hotQueries = payload.data?.hotquery ?? []
  const seen = new Set<string>()
  const suggestions: string[] = []
  for (const item of [
    ...hotQueries,
    ...(payload.data?.query_relates ?? []),
    ...(payload.data?.real_hot ?? []),
  ]) {
    const text = suggestionText(item)
    if (!text || seen.has(text)) continue
    seen.add(text)
    suggestions.push(text)
  }
  const history = (payload.data?.history ?? [])
    .map((item) => suggestionText(item))
    .filter((item): item is string => Boolean(item))

  return {
    hotQueries,
    users: payload.data?.users ?? [],
    suggestions,
    history,
  }
}
