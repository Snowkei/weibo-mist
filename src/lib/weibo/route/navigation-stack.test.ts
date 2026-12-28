import { describe, expect, it } from 'vitest'

import {
  applyLateralNavigation,
  createInitialNavigationStack,
  isPrimaryWeiboPage,
  normalizeNavigationPath,
  reduceNavigationStack,
} from '@/lib/weibo/route/navigation-stack'
import { parseWeiboUrl } from '@/lib/weibo/route/parse-weibo-url'

const UID = '6016209681'
const page = (path: string) => parseWeiboUrl(`https://weibo.com${path}`)

describe('in-app navigation hierarchy', () => {
  it.each([
    ['/', 'home'],
    ['/mygroups?view=groups', 'home'],
    ['/hot/weibo/102803', 'explore'],
    ['/u/page/fav/6016209681', 'favorites'],
    ['/u/page/like/6016209681', 'liked'],
    ['/history', 'history'],
    ['/chat/inbox', 'notifications'],
    ['/at/weibo', 'notifications'],
    ['/comment/inbox', 'notifications'],
    ['/like/inbox', 'notifications'],
    [`/u/${UID}`, 'profile'],
  ])('treats %s as a primary section without back', (path) => {
    expect(isPrimaryWeiboPage(page(path), UID)).toBe(true)
    expect(createInitialNavigationStack(path, UID)).toEqual([path])
  })

  it.each([
    ['/topic?q=测试', ['/', '/topic?q=%E6%B5%8B%E8%AF%95']],
    ['/123/456', ['/', '/123/456']],
    ['/u/other', ['/', '/u/other']],
    ['/n/someone', ['/', '/n/someone']],
    ['/u/page/follow/other?tab=fans', ['/', '/u/other', '/u/page/follow/other?tab=fans']],
    [`/u/page/follow/${UID}?tab=following`, [`/u/${UID}`, `/u/page/follow/${UID}?tab=following`]],
  ])('builds an in-app parent chain for direct detail load %s', (path, expected) => {
    expect(createInitialNavigationStack(path, UID)).toEqual(expected)
  })

  it('pushes nested details over their actual origin section', () => {
    let stack = createInitialNavigationStack('/mygroups?view=groups', UID)
    stack = reduceNavigationStack(stack, '/topic?q=abc', 'PUSH', UID)
    stack = reduceNavigationStack(stack, '/123/456', 'PUSH', UID)

    expect(stack).toEqual(['/mygroups?view=groups', '/topic?q=abc', '/123/456'])
  })

  it('treats every primary switch as a reset rather than a back layer', () => {
    const stack = ['/history', '/topic?q=abc', '/123/456']
    for (const destination of ['/chat/inbox', '/at/weibo', '/hot/weibo/102803', '/']) {
      expect(reduceNavigationStack(stack, destination, 'PUSH', UID)).toEqual([destination])
    }
  })

  it('ignores duplicate pushes and replaces only the current detail', () => {
    const base = ['/history', '/topic?q=abc']
    expect(reduceNavigationStack(base, '/topic?q=abc', 'PUSH', UID)).toBe(base)
    expect(reduceNavigationStack(base, '/123/456', 'REPLACE', UID)).toEqual([
      '/history',
      '/123/456',
    ])
  })

  it('truncates to the existing entry on browser pop and pushes forward targets', () => {
    const stack = ['/explore', '/topic?q=abc', '/123/456']
    expect(reduceNavigationStack(stack, '/topic?q=abc', 'POP', UID)).toEqual([
      '/explore',
      '/topic?q=abc',
    ])
    expect(reduceNavigationStack(stack, '/123/456', 'POP', UID)).toEqual([
      '/explore',
      '/topic?q=abc',
      '/123/456',
    ])
    expect(reduceNavigationStack(['/explore', '/topic?q=abc'], '/chat/inbox', 'POP', UID)).toEqual([
      '/chat/inbox',
    ])
  })

  it('normalizes absolute paths and search for stable stack comparisons', () => {
    expect(normalizeNavigationPath('https://weibo.com/topic?q=abc#feed')).toBe('/topic?q=abc')
  })

  it('collapses lateral hot-search switches to the primary section and the latest target', () => {
    let stack = ['/hot/weibo/102803']
    stack = applyLateralNavigation(stack, '/topic?q=first', UID)
    stack = applyLateralNavigation(stack, '/topic?q=second', UID)
    stack = applyLateralNavigation(stack, '/123/456', UID)

    expect(stack).toEqual(['/hot/weibo/102803', '/123/456'])
  })

  it('drops intermediate detail pages when a search result links to a profile', () => {
    const stack = ['/history', '/topic?q=abc', '/123/456']
    expect(applyLateralNavigation(stack, '/u/42', UID)).toEqual(['/history', '/u/42'])
    expect(applyLateralNavigation(stack, '/chat/inbox', UID)).toEqual(['/chat/inbox'])
  })

  it('keeps a home base when a lateral jump is opened from a bare detail stack', () => {
    expect(applyLateralNavigation(['/topic?q=abc'], '/topic?q=abc', UID)).toEqual([
      '/',
      '/topic?q=abc',
    ])
    expect(applyLateralNavigation(['/history', '/topic?q=abc'], '/history', UID)).toEqual([
      '/history',
    ])
  })
})
