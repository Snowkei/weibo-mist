import { describe, expect, it } from 'vitest'

import {
  activeHomeTabKey,
  allHomeGroupTabs,
  completeHomeGroupOrder,
  customGroupTabKey,
  resolveOrderedFollowGroups,
  resolvePinnedHomeGroups,
  resolveHomeGroupTabs,
} from '@/lib/weibo/home-group-tabs'

describe('home group tabs', () => {
  const groups = [
    { gid: 'g-1', title: '摄影' },
    { gid: 'g-2', title: 'AI' },
    { gid: 'g-1', title: '重复' },
  ]

  it('merges built-in tabs with real custom follow groups, without duplicates', () => {
    expect(allHomeGroupTabs(groups).map((tab) => tab.key)).toEqual([
      'tab:for-you',
      'tab:following',
      'tab:special-follow',
      'tab:friend-circle',
      'group:g-1',
      'group:g-2',
    ])
    expect(allHomeGroupTabs(groups)[4]).toMatchObject({ label: '摄影', kind: 'custom', gid: 'g-1' })
  })

  it('applies saved order and hidden preferences while appending new groups', () => {
    const tabs = resolveHomeGroupTabs(
      groups,
      ['group:g-2', 'tab:for-you', 'group:stale', 'group:g-2'],
      ['tab:friend-circle'],
    )

    expect(tabs.map((tab) => tab.key)).toEqual([
      'group:g-2',
      'tab:for-you',
      'tab:following',
      'tab:special-follow',
      'group:g-1',
    ])
  })

  it('completes the order for the editor and preserves stable indices', () => {
    expect(
      completeHomeGroupOrder(['tab:for-you', 'tab:following', 'group:g-1'], ['group:g-1']),
    ).toEqual(['group:g-1', 'tab:for-you', 'tab:following'])
    expect(customGroupTabKey('g-1')).toBe('group:g-1')
    expect(activeHomeTabKey('following', 'g-1')).toBe('group:g-1')
    expect(activeHomeTabKey('following', null)).toBe('tab:following')
  })

  it('keeps only explicitly pinned custom groups in their saved homepage order', () => {
    expect(
      resolvePinnedHomeGroups(groups, ['group:g-2', 'group:missing', 'group:g-2', 'group:g-1']).map(
        (tab) => tab.key,
      ),
    ).toEqual(['group:g-2', 'group:g-1'])
    expect(resolvePinnedHomeGroups(groups, [])).toEqual([])
  })

  it('orders every real follow group for the dedicated follow-groups page', () => {
    expect(resolveOrderedFollowGroups(groups, ['group:g-2', 'group:missing'])).toEqual([
      { gid: 'g-2', title: 'AI' },
      { gid: 'g-1', title: '摄影' },
    ])
  })
})
