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

/** 将 activeId 拖到 overId 的位置；无法定位或位置未变化时返回原数组引用。 */
export function reorderTabOrder(
  order: readonly string[],
  activeId: string,
  overId: string,
): string[] {
  const fromIndex = order.indexOf(activeId)
  const toIndex = order.indexOf(overId)
  if (fromIndex < 0 || toIndex < 0 || fromIndex === toIndex) return order as string[]
  const next = [...order]
  const [moved] = next.splice(fromIndex, 1)
  if (moved === undefined) return order as string[]
  next.splice(toIndex, 0, moved)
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
