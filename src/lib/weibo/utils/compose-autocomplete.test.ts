import { describe, expect, it } from 'vitest'

import type { SuperTopicItem } from '@/lib/weibo/models/super-topic'
import {
  collectTopicSuggestions,
  detectComposeTrigger,
  filterSuperTopicSuggestions,
  replaceComposeTrigger,
} from '@/lib/weibo/utils/compose-autocomplete'

function superTopic(title: string): SuperTopicItem {
  return {
    id: title,
    title,
    intro: '',
    fansText: '1万粉丝',
    link: '',
    pic: '',
    oid: '',
    topicName: title,
    statusCount: 0,
    followCount: 0,
    checkedInToday: false,
  }
}

describe('detectComposeTrigger', () => {
  it('detects an in-progress mention fragment', () => {
    expect(detectComposeTrigger('今天偶遇 @千酱', 8)).toEqual({
      kind: 'mentions',
      query: '千酱',
      start: 5,
      end: 8,
    })
    expect(detectComposeTrigger('hello @ ', 8)).toBeNull()
  })

  it('detects only an unclosed hashtag, not a completed topic', () => {
    expect(detectComposeTrigger('想聊 #胶片', 6)).toEqual({
      kind: 'topics',
      query: '胶片',
      start: 3,
      end: 6,
    })
    expect(detectComposeTrigger('想聊 #胶片# ', 9)).toBeNull()
    expect(detectComposeTrigger('#摄影# 想聊 #胶片', 11)).toEqual({
      kind: 'topics',
      query: '胶片',
      start: 8,
      end: 11,
    })
  })

  it('detects a fresh marker and respects a caret inside earlier text', () => {
    expect(detectComposeTrigger('#', 1)).toMatchObject({ kind: 'topics', query: '', start: 0 })
    expect(detectComposeTrigger('@', 1)).toMatchObject({ kind: 'mentions', query: '', start: 0 })
    expect(detectComposeTrigger('#胶片相机# 记录', 2)).toMatchObject({
      kind: 'topics',
      query: '胶',
      start: 0,
      end: 2,
    })
  })

  it('does not keep a hashtag open across a newline', () => {
    expect(detectComposeTrigger('#胶片\n普通文本', 10)).toBeNull()
  })
})

describe('replaceComposeTrigger', () => {
  it('replaces the typed fragment and returns the new caret', () => {
    const trigger = detectComposeTrigger('想聊 #胶片', 6)!
    expect(replaceComposeTrigger('想聊 #胶片', trigger, '#胶片摄影# ')).toEqual({
      text: '想聊 #胶片摄影# ',
      caret: 10,
    })
  })

  it('supports inserting a mention after existing text', () => {
    const trigger = detectComposeTrigger('@千酱', 3)!
    expect(replaceComposeTrigger('@千酱', trigger, '@千酱大笨蛋 ')).toEqual({
      text: '@千酱大笨蛋 ',
      caret: 7,
    })
  })
})

describe('collectTopicSuggestions', () => {
  const hot = [
    { word: '胶片摄影', heat: 520000 },
    { word: '今日胶片', heat: 120000 },
    { word: '年度总结', heat: 300000 },
  ]

  it('uses hot topics when the query is empty', () => {
    expect(collectTopicSuggestions('', [], hot)).toEqual([
      { word: '胶片摄影', heat: 520000 },
      { word: '今日胶片', heat: 120000 },
      { word: '年度总结', heat: 300000 },
    ])
  })

  it('puts the exact keyword first, then deduplicated server and hot matches', () => {
    expect(collectTopicSuggestions('胶片', ['胶片相机', '#胶片摄影#', '胶片冲洗'], hot)).toEqual([
      { word: '胶片', heat: undefined },
      { word: '胶片相机', heat: undefined },
      { word: '胶片摄影', heat: 520000 },
      { word: '胶片冲洗', heat: undefined },
      { word: '今日胶片', heat: 120000 },
    ])
  })

  it('respects the result limit even if it is shorter than the server list', () => {
    const long = Array.from({ length: 30 }, (_, index) => `胶片词条${index}`)
    expect(collectTopicSuggestions('胶片', long, hot, 4)).toHaveLength(4)
  })
})

describe('filterSuperTopicSuggestions', () => {
  const items = [
    superTopic('今日摄影'),
    superTopic('胶片摄影'),
    superTopic('CSGO'),
    superTopic('胶片相机'),
  ]

  it('matches either title or topic name and keeps empty queries useful', () => {
    expect(filterSuperTopicSuggestions(items, '胶片').map((item) => item.title)).toEqual([
      '胶片摄影',
      '胶片相机',
    ])
    expect(filterSuperTopicSuggestions(items, '').map((item) => item.title)).toEqual([
      '今日摄影',
      '胶片摄影',
      'CSGO',
      '胶片相机',
    ])
  })

  it('prioritizes titles that start with the query', () => {
    const withPrefix = [superTopic('我的胶片'), ...items]
    expect(filterSuperTopicSuggestions(withPrefix, '胶片').map((item) => item.title)).toEqual([
      '胶片摄影',
      '胶片相机',
      '我的胶片',
    ])
  })
})
