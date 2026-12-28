import { fireEvent, render, screen } from '@testing-library/react'
import { Link, MemoryRouter, useLocation } from 'react-router'
import { describe, expect, it, vi } from 'vitest'

import { useInAppNavigation } from '@/lib/weibo/app/use-in-app-navigation'

vi.mock('@/lib/weibo/platform/current-user', () => ({
  getCurrentUserUid: () => '42',
}))

function NavigationHarness() {
  const navigation = useInAppNavigation()
  const location = useLocation()
  return (
    <div>
      <output data-testid="path">{`${location.pathname}${location.search}`}</output>
      <output data-testid="backable">{String(navigation.canGoBack)}</output>
      <button type="button" onClick={() => navigation.navigate('/history')}>
        历史
      </button>
      <button type="button" onClick={() => navigation.navigate('/chat/inbox')}>
        通知
      </button>
      <button type="button" onClick={() => navigation.navigate('/u/42')}>
        我的
      </button>
      <button
        type="button"
        onClick={() => navigation.navigate('/topic?q=first', { lateral: true })}
      >
        横向热搜一
      </button>
      <button
        type="button"
        onClick={() => navigation.navigate('/topic?q=second', { lateral: true })}
      >
        横向热搜二
      </button>
      <button type="button" onClick={navigation.back}>
        返回
      </button>
      <Link to="/topic?q=abc">话题链接</Link>
      <Link to="/123/456">微博详情</Link>
    </div>
  )
}

function renderAt(path: string) {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <NavigationHarness />
    </MemoryRouter>,
  )
}

const path = () => screen.getByTestId('path').textContent
const backable = () => screen.getByTestId('backable').textContent === 'true'
const click = (name: string) => fireEvent.click(screen.getByRole('button', { name }))

describe('useInAppNavigation', () => {
  it('keeps primary sidebar switches flat and never shows back', () => {
    renderAt('/history')
    expect(backable()).toBe(false)

    click('通知')
    expect(path()).toBe('/chat/inbox')
    expect(backable()).toBe(false)

    click('我的')
    expect(path()).toBe('/u/42')
    expect(backable()).toBe(false)

    click('历史')
    expect(path()).toBe('/history')
    expect(backable()).toBe(false)
  })

  it('returns from a topic to the exact primary section it was opened from', () => {
    renderAt('/chat/inbox')
    fireEvent.click(screen.getByRole('link', { name: '话题链接' }))
    expect(path()).toBe('/topic?q=abc')
    expect(backable()).toBe(true)

    click('返回')
    expect(path()).toBe('/chat/inbox')
    expect(backable()).toBe(false)
  })

  it('unwinds nested details one level at a time', () => {
    renderAt('/hot/weibo/102803')
    fireEvent.click(screen.getByRole('link', { name: '话题链接' }))
    expect(path()).toBe('/topic?q=abc')
    expect(backable()).toBe(true)

    fireEvent.click(screen.getByRole('link', { name: '微博详情' }))
    expect(path()).toBe('/123/456')
    expect(backable()).toBe(true)

    click('返回')
    expect(path()).toBe('/topic?q=abc')
    expect(backable()).toBe(true)

    click('返回')
    expect(path()).toBe('/hot/weibo/102803')
    expect(backable()).toBe(false)
  })

  it('gives direct detail loads a sensible in-app parent', () => {
    renderAt('/topic?q=abc')
    expect(path()).toBe('/topic?q=abc')
    expect(backable()).toBe(true)

    click('返回')
    expect(path()).toBe('/')
    expect(backable()).toBe(false)
  })

  it('a primary switch from a detail clears the detail stack', () => {
    renderAt('/history')
    fireEvent.click(screen.getByRole('link', { name: '话题链接' }))
    expect(backable()).toBe(true)

    click('通知')
    expect(path()).toBe('/chat/inbox')
    expect(backable()).toBe(false)
  })

  it('switching between hot searches returns straight to the primary section', () => {
    renderAt('/hot/weibo/102803')
    click('横向热搜一')
    expect(path()).toBe('/topic?q=first')
    expect(backable()).toBe(true)

    click('横向热搜二')
    expect(path()).toBe('/topic?q=second')
    expect(backable()).toBe(true)

    click('返回')
    expect(path()).toBe('/hot/weibo/102803')
    expect(backable()).toBe(false)
  })

  it('a lateral jump from nested details does not keep the old topic or status in history', () => {
    renderAt('/history')
    fireEvent.click(screen.getByRole('link', { name: '话题链接' }))
    fireEvent.click(screen.getByRole('link', { name: '微博详情' }))
    expect(path()).toBe('/123/456')

    click('横向热搜二')
    expect(path()).toBe('/topic?q=second')
    expect(backable()).toBe(true)

    click('返回')
    expect(path()).toBe('/history')
    expect(backable()).toBe(false)
  })
})
