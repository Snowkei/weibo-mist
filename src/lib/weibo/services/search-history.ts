export const SEARCH_HISTORY_STORAGE_KEY = 'mist.weibo.search-history.v1'
export const SEARCH_HISTORY_LIMIT = 10

function normalizeQuery(query: string): string {
  return query.trim().replace(/\s+/g, ' ').slice(0, 80)
}

function persist(history: string[]) {
  try {
    if (history.length === 0) {
      localStorage.removeItem(SEARCH_HISTORY_STORAGE_KEY)
    } else {
      localStorage.setItem(SEARCH_HISTORY_STORAGE_KEY, JSON.stringify(history))
    }
  } catch {
    // Private mode or a blocked storage partition still keeps in-memory history working.
  }
}

export function readSearchHistory(): string[] {
  try {
    const parsed: unknown = JSON.parse(localStorage.getItem(SEARCH_HISTORY_STORAGE_KEY) || '[]')
    if (!Array.isArray(parsed)) return []
    const seen = new Set<string>()
    const history: string[] = []
    for (const item of parsed) {
      if (typeof item !== 'string') continue
      const query = normalizeQuery(item)
      if (!query || seen.has(query)) continue
      seen.add(query)
      history.push(query)
      if (history.length >= SEARCH_HISTORY_LIMIT) break
    }
    return history
  } catch {
    return []
  }
}

export function rememberSearchQuery(searchQuery: string, current = readSearchHistory()): string[] {
  const query = normalizeQuery(searchQuery)
  if (!query) return current
  const next = [query, ...current.filter((item) => item !== query)].slice(0, SEARCH_HISTORY_LIMIT)
  persist(next)
  return next
}

export function forgetSearchQuery(searchQuery: string, current: string[]): string[] {
  const query = normalizeQuery(searchQuery)
  const next = current.filter((item) => item !== query)
  persist(next)
  return next
}

export function clearSearchHistory() {
  persist([])
}
