import type { HomeTab } from '@/lib/app-settings'
import type { FollowGroup } from '@/lib/weibo/models/explore'

export interface HomeGroupTab {
  key: string
  label: string
  kind: 'builtin' | 'custom'
  tab?: HomeTab
  gid?: string
}

export const BUILTIN_HOME_GROUP_TABS: readonly HomeGroupTab[] = [
  { key: 'tab:for-you', label: '为你推荐', kind: 'builtin', tab: 'for-you' },
  { key: 'tab:following', label: '正在关注', kind: 'builtin', tab: 'following' },
  { key: 'tab:special-follow', label: '特别关注', kind: 'builtin', tab: 'special-follow' },
  { key: 'tab:friend-circle', label: '好友圈', kind: 'builtin', tab: 'friend-circle' },
]

export function customGroupTabKey(gid: string) {
  return `group:${gid}`
}

export function allHomeGroupTabs(customGroups: FollowGroup[] = []): HomeGroupTab[] {
  const builtinKeys = new Set(BUILTIN_HOME_GROUP_TABS.map((tab) => tab.key))
  const seen = new Set<string>()
  const custom: HomeGroupTab[] = []
  for (const group of customGroups) {
    const key = customGroupTabKey(group.gid)
    if (seen.has(key) || builtinKeys.has(key)) continue
    seen.add(key)
    custom.push({
      key,
      label: group.title || '未命名分组',
      kind: 'custom',
      gid: group.gid,
    })
  }
  return [...BUILTIN_HOME_GROUP_TABS, ...custom]
}

/** 把用户保存的顺序与当前微博账号真实存在的分组对齐，再应用隐藏偏好。 */
export function resolveHomeGroupTabs(
  customGroups: FollowGroup[] = [],
  order: string[] = [],
  hidden: string[] = [],
): HomeGroupTab[] {
  const all = allHomeGroupTabs(customGroups)
  const byKey = new Map(all.map((tab) => [tab.key, tab]))
  const hiddenSet = new Set(hidden)
  const ordered: HomeGroupTab[] = []
  const used = new Set<string>()

  for (const key of order) {
    const tab = byKey.get(key)
    if (!tab || used.has(key)) continue
    used.add(key)
    if (!hiddenSet.has(key)) ordered.push(tab)
  }
  for (const tab of all) {
    if (used.has(tab.key)) continue
    if (!hiddenSet.has(tab.key)) ordered.push(tab)
  }
  return ordered
}

/** 将完整的自定义顺序补齐为所有现有分组，便于编辑与换位。 */
export function completeHomeGroupOrder(availableKeys: string[], order: string[] = []): string[] {
  const valid = new Set(availableKeys)
  const used = new Set<string>()
  const result: string[] = []
  for (const key of order) {
    if (!valid.has(key) || used.has(key)) continue
    used.add(key)
    result.push(key)
  }
  for (const key of availableKeys) {
    if (!used.has(key)) result.push(key)
  }
  return result
}

export function activeHomeTabKey(homeTab: HomeTab, activeCustomGid: string | null): string {
  return activeCustomGid ? customGroupTabKey(activeCustomGid) : `tab:${homeTab}`
}

/** 首页顶部只渲染手动固定的自定义分组，顺序由 homePinnedGroups 决定。 */
export function resolvePinnedHomeGroups(
  customGroups: FollowGroup[] = [],
  pinned: string[] = [],
): HomeGroupTab[] {
  const byKey = new Map(
    allHomeGroupTabs(customGroups)
      .filter((tab) => tab.kind === 'custom')
      .map((tab) => [tab.key, tab]),
  )
  const result: HomeGroupTab[] = []
  const seen = new Set<string>()
  for (const key of pinned) {
    if (seen.has(key)) continue
    const tab = byKey.get(key)
    if (tab) {
      seen.add(key)
      result.push(tab)
    }
  }
  return result
}

/** 关注分组页顶部：所有真实存在的自定义分组，按 homeGroupOrder 排序。 */
export function resolveOrderedFollowGroups(
  customGroups: FollowGroup[] = [],
  order: string[] = [],
): FollowGroup[] {
  const byKey = new Map<string, FollowGroup>()
  const available: string[] = []
  for (const group of allHomeGroupTabs(customGroups)) {
    if (group.kind !== 'custom' || !group.gid) continue
    byKey.set(group.key, { gid: group.gid, title: group.label })
    available.push(group.key)
  }
  return completeHomeGroupOrder(available, order)
    .map((key) => byKey.get(key))
    .filter((group): group is FollowGroup => Boolean(group))
}
