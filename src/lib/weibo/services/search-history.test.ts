import { beforeEach, describe, expect, it } from 'vitest'

import {
  SEARCH_HISTORY_LIMIT,
  SEARCH_HISTORY_STORAGE_KEY,
  clearSearchHistory,
  forgetSearchQuery,
  readSearchHistory,
  rememberSearchQuery,
} from '@/lib/weibo/services/search-history'

describe('search history', () => {
  beforeEach(() => {
    localStorage.clear()
  })

  it('normalizes, deduplicates and persists recent queries', () => {
    rememberSearchQuery('  苹果   发布会  ')
    rememberSearchQuery('微博')
    const history = rememberSearchQuery('苹果 发布会')
    expect(history).toEqual(['苹果 发布会', '微博'])
    expect(readSearchHistory()).toEqual(['苹果 发布会', '微博'])
    expect(JSON.parse(localStorage.getItem(SEARCH_HISTORY_STORAGE_KEY) || '[]')).toEqual(history)
  })

  it('keeps only the newest ten unique entries', () => {
    let history: string[] = []
    for (let index = 0; index < 14; index += 1) {
      history = rememberSearchQuery(`关键词 ${index}`, history)
    }
    expect(history).toHaveLength(SEARCH_HISTORY_LIMIT)
    expect(history[0]).toBe('关键词 13')
    expect(history.at(-1)).toBe('关键词 4')
  })

  it('forgets one item and clears all history', () => {
    const initial = ['苹果', '微博', '摄影']
    expect(forgetSearchQuery(' 微博 ', initial)).toEqual(['苹果', '摄影'])
    expect(readSearchHistory()).toEqual(['苹果', '摄影'])
    clearSearchHistory()
    expect(readSearchHistory()).toEqual([])
    expect(localStorage.getItem(SEARCH_HISTORY_STORAGE_KEY)).toBeNull()
  })

  it('ignores malformed or non-string storage values', () => {
    localStorage.setItem(SEARCH_HISTORY_STORAGE_KEY, '{bad json')
    expect(readSearchHistory()).toEqual([])
    localStorage.setItem(SEARCH_HISTORY_STORAGE_KEY, JSON.stringify(['苹果', 3, '', null, '苹果']))
    expect(readSearchHistory()).toEqual(['苹果'])
  })
})
