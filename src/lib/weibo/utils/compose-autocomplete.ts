import type { SuperTopicItem } from '@/lib/weibo/models/super-topic'

export type ComposeTriggerKind = 'mentions' | 'topics'

export interface ComposeTrigger {
  kind: ComposeTriggerKind
  /** 光标前、触发符后的已输入文本。 */
  query: string
  /** 触发符所在下标。 */
  start: number
  /** 用于替换片段的结束位置（原光标）。 */
  end: number
}

export interface ComposeTopicSuggestion {
  word: string
  heat?: number
}

function normalizeTopicWord(value: string): string {
  return value
    .trim()
    .replace(/^#+|#+$/g, '')
    .trim()
}

/**
 * 根据文本与光标位置识别正在输入的 @ / # 片段。
 *
 * 微博话题总是成对出现：连续未闭合的 # 才表示用户正在输入话题；
 * 已完成的 #话题# 不应在光标移到后面时继续弹出面板。
 */
export function detectComposeTrigger(text: string, caret = text.length): ComposeTrigger | null {
  const end = Math.max(0, Math.min(caret, text.length))
  const before = text.slice(0, end)

  const at = before.lastIndexOf('@')
  if (at >= 0) {
    const fragment = before.slice(at + 1)
    if (fragment.length <= 30 && !/[\s@#]/.test(fragment)) {
      return { kind: 'mentions', query: fragment, start: at, end }
    }
  }

  let open = false
  let start = -1
  for (let index = 0; index < before.length; index += 1) {
    const char = before[index]
    if (char === '\n') {
      open = false
      start = -1
      continue
    }
    if (char !== '#') continue
    if (open) {
      open = false
      start = -1
    } else {
      open = true
      start = index
    }
  }

  if (!open || start < 0) return null
  const query = before.slice(start + 1)
  if (query.length > 40 || query.includes('@')) return null
  return { kind: 'topics', query, start, end }
}

/** 用选中的建议替换正在输入的 @/# 片段。 */
export function replaceComposeTrigger(
  text: string,
  trigger: ComposeTrigger,
  inserted: string,
): { text: string; caret: number } {
  const next = `${text.slice(0, trigger.start)}${inserted}${text.slice(trigger.end)}`
  return { text: next, caret: trigger.start + inserted.length }
}

/**
 * 汇总话题候选：直接使用当前关键词、搜索联想、与关键词相关的热搜。
 * 关键词为空时返回热搜；保证每个候选只出现一次。
 */
export function collectTopicSuggestions(
  query: string,
  searchedWords: readonly string[],
  hotItems: readonly ComposeTopicSuggestion[],
  limit = 10,
): ComposeTopicSuggestion[] {
  const normalizedQuery = normalizeTopicWord(query)
  const heatByWord = new Map<string, number>()
  for (const item of hotItems) {
    const word = normalizeTopicWord(item.word)
    if (word && typeof item.heat === 'number' && item.heat > 0) heatByWord.set(word, item.heat)
  }

  const result: ComposeTopicSuggestion[] = []
  const seen = new Set<string>()
  const push = (raw: string) => {
    const word = normalizeTopicWord(raw)
    if (!word || seen.has(word) || result.length >= limit) return
    seen.add(word)
    result.push({ word, heat: heatByWord.get(word) })
  }

  if (normalizedQuery) push(normalizedQuery)
  for (const word of searchedWords) push(word)

  if (!normalizedQuery) {
    for (const item of hotItems) push(item.word)
  } else {
    const needle = normalizedQuery.toLocaleLowerCase()
    for (const item of hotItems) {
      if (normalizeTopicWord(item.word).toLocaleLowerCase().includes(needle)) push(item.word)
    }
  }
  return result
}

/** 从已关注的超话中按名称筛选；空关键词时提供常用候选。 */
export function filterSuperTopicSuggestions(
  items: readonly SuperTopicItem[],
  query: string,
  limit = 8,
): SuperTopicItem[] {
  const needle = normalizeTopicWord(query).toLocaleLowerCase()
  if (!needle) return items.filter((item) => item.title.trim()).slice(0, limit)
  return items
    .filter((item) => {
      const title = item.title.toLocaleLowerCase()
      const topicName = item.topicName.toLocaleLowerCase()
      return title.includes(needle) || topicName.includes(needle)
    })
    .sort((a, b) => {
      const aStarts = a.title.toLocaleLowerCase().startsWith(needle) ? 0 : 1
      const bStarts = b.title.toLocaleLowerCase().startsWith(needle) ? 0 : 1
      return aStarts - bStarts
    })
    .slice(0, limit)
}
