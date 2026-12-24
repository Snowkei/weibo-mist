import { describe, expect, it } from 'vitest'

import {
  exploreTabOptions,
  moveTabOrder,
  orderTabsByPreference,
  savedListTabOptions,
} from '@/lib/weibo/tab-order'

describe('排序标签工具', () => {
  it('按保存顺序排列，并把新出现的标签追加在后面', () => {
    const options = [
      { value: 'a', label: 'A' },
      { value: 'new', label: 'New' },
      { value: 'b', label: 'B' },
      { value: 'c', label: 'C' },
    ]

    expect(
      orderTabsByPreference(options, ['c', 'removed', 'a', 'c']).map((item) => item.value),
    ).toEqual(['c', 'a', 'new', 'b'])
  })

  it('相邻交换生成新数组，边界移动保留原引用', () => {
    const order = ['favorites', 'liked']

    expect(moveTabOrder(order, 'liked', -1)).toEqual(['liked', 'favorites'])
    expect(moveTabOrder(order, 'favorites', -1)).toBe(order)
    expect(moveTabOrder(order, 'liked', 1)).toBe(order)
    expect(moveTabOrder(order, 'missing', 1)).toBe(order)
  })

  it('收藏与探索选项都遵循规范化后的偏好顺序', () => {
    expect(savedListTabOptions(['liked', 'favorites'])).toEqual([
      { value: 'liked', label: '我的赞' },
      { value: 'favorites', label: '我的收藏' },
    ])

    const groups = [
      { gid: '102803', title: '热门', containerid: '102803' },
      { gid: '200', title: '同城', containerid: '200' },
      { gid: '300', title: '文娱', containerid: '300' },
    ]
    expect(exploreTabOptions(groups, ['300', '102803'])).toEqual([
      { value: '300', label: '文娱' },
      { value: '102803', label: '热门' },
      { value: '200', label: '同城' },
    ])
  })
})
