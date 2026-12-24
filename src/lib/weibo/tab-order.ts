import { normalizeSavedListOrder, type SavedListTabId } from '@/lib/app-settings'
import type { ExploreGroup } from '@/lib/weibo/models/explore'

export interface TabOption<Value extends string = string> {
  value: Value
  label: string
}

export const SAVED_LIST_LABELS: Record<SavedListTabId, string> = {
  favorites: '我的收藏',
  liked: '我的赞',
}

/** 按偏好顺序排列标签；偏好里没有的新标签保持服务端 / 默认顺序追加。 */
export function orderTabsByPreference<T extends { value: string }>(
  options: readonly T[],
  order: readonly string[],
): T[] {
  const byValue = new Map(options.map((option) => [option.value, option]))
  const used = new Set<string>()
  const ordered: T[] = []
  for (const value of order) {
    const option = byValue.get(value)
    if (!option || used.has(value)) continue
    used.add(value)
    ordered.push(option)
  }
  for (const option of options) {
    if (used.has(option.value)) continue
    used.add(option.value)
    ordered.push(option)
  }
  return ordered
}

/** 交换相邻标签；越界时返回原数组引用，调用方据此跳过持久化。 */
export function moveTabOrder(order: readonly string[], value: string, direction: -1 | 1): string[] {
  const index = order.indexOf(value)
  const target = index + direction
  if (index < 0 || target < 0 || target >= order.length) return order as string[]
  const next = [...order]
  const current = next[index]
  const neighbor = next[target]
  if (current === undefined || neighbor === undefined) return order as string[]
  next[index] = neighbor
  next[target] = current
  return next
}

export function savedListTabOptions(order: readonly SavedListTabId[]): TabOption<SavedListTabId>[] {
  return normalizeSavedListOrder(order).map((value) => ({
    value,
    label: SAVED_LIST_LABELS[value],
  }))
}

export function exploreTabOptions(
  groups: readonly ExploreGroup[],
  order: readonly string[],
): TabOption[] {
  const options = groups.map((group) => ({ value: group.gid, label: group.title }))
  return orderTabsByPreference(options, order)
}
