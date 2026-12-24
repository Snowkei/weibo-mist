import { renderHook } from '@testing-library/react'
import { createRef, type ReactNode } from 'react'
import { describe, expect, it, vi } from 'vitest'

import {
  createBrowserPageRuntime,
  PageRuntimeProvider,
  usePageRuntime,
} from '@/lib/weibo/app/page-runtime'

describe('page runtime', () => {
  it('routes status navigation and back through the in-app navigator', () => {
    const navigate = vi.fn()
    const goBack = vi.fn()
    const scrollRootRef = createRef<HTMLDivElement>()
    const scrollTo = vi.fn()
    scrollRootRef.current = { scrollTop: 36, scrollTo } as unknown as HTMLDivElement
    const runtime = createBrowserPageRuntime({
      navigate,
      goBack,
      page: { kind: 'home', tab: 'for-you' },
      getScrollRoot: () => scrollRootRef.current,
      canGoBack: true,
    })

    runtime.openStatus({
      id: 'fallback-id',
      mblogId: 'status-id',
      author: { id: 'author-id' },
    } as never)
    runtime.back()
    runtime.resetScroll()
    runtime.scrollToTop()

    expect(navigate).toHaveBeenCalledTimes(1)
    expect(navigate).toHaveBeenCalledWith('/author-id/status-id')
    expect(goBack).toHaveBeenCalledTimes(1)
    expect(scrollRootRef.current.scrollTop).toBe(0)
    expect(scrollTo).toHaveBeenCalledWith({ top: 0, behavior: 'smooth' })
  })

  it('never delegates back to browser history and falls back to the in-app home', () => {
    const navigate = vi.fn()
    const runtime = createBrowserPageRuntime({
      navigate,
      page: { kind: 'status', authorId: 'author-id', statusId: 'status-id' },
      getScrollRoot: () => null,
      canGoBack: true,
    })

    runtime.back()

    expect(navigate).toHaveBeenCalledWith('/', { replace: true })
    expect(navigate).not.toHaveBeenCalledWith(-1)
  })

  it('does nothing on back when the page is not allowed to go back', () => {
    const navigate = vi.fn()
    const goBack = vi.fn()
    const runtime = createBrowserPageRuntime({
      navigate,
      goBack,
      page: { kind: 'history' },
      getScrollRoot: () => null,
      canGoBack: false,
    })

    runtime.back()

    expect(goBack).not.toHaveBeenCalled()
    expect(navigate).not.toHaveBeenCalled()
  })

  it('falls back to window scrolling when no inner scroll root is attached', () => {
    const scrollTo = vi.spyOn(window, 'scrollTo').mockImplementation(() => {})
    document.documentElement.scrollTop = 120
    const runtime = createBrowserPageRuntime({
      navigate: vi.fn(),
      page: { kind: 'home', tab: 'for-you' },
      getScrollRoot: () => null,
    })

    runtime.resetScroll()
    runtime.scrollToTop()

    expect(scrollTo).toHaveBeenNthCalledWith(1, { top: 0, behavior: 'instant' })
    expect(document.documentElement.scrollTop).toBe(0)
    expect(scrollTo).toHaveBeenNthCalledWith(2, { top: 0, behavior: 'smooth' })
    scrollTo.mockRestore()
  })

  it('provides a page runtime independently from the application shell context', () => {
    const runtime = createBrowserPageRuntime({
      navigate: vi.fn(),
      page: { kind: 'explore', groupId: '102803' },
      getScrollRoot: () => null,
    })
    const wrapper = ({ children }: { children: ReactNode }) => (
      <PageRuntimeProvider runtime={runtime}>{children}</PageRuntimeProvider>
    )

    const { result } = renderHook(() => usePageRuntime(), { wrapper })

    expect(result.current.page).toEqual({ kind: 'explore', groupId: '102803' })
    expect(result.current.navigationMode).toBe('browser')
  })
})
