import { createContext, type ReactNode, type RefObject, useContext } from 'react'
import type { NavigateOptions } from 'react-router'

import type { StatusDetailNavigationItem } from '@/lib/weibo/models/feed'
import type { WeiboPageDescriptor } from '@/lib/weibo/route/page-descriptor'

export interface InAppNavigateOptions extends NavigateOptions {
  /**
   * 从全局入口横向跳转：保留当前一级栏目作为返回落点，
   * 不把中间浏览过的热搜/微博详情累积成返回链。
   */
  lateral?: boolean
}

export interface PageRuntime {
  page: WeiboPageDescriptor
  navigationMode: 'browser' | 'column'
  scrollRootRef: RefObject<HTMLDivElement | null>
  navigate: (to: string, options?: InAppNavigateOptions) => void
  openStatus: (item: StatusDetailNavigationItem, options?: OpenStatusOptions) => void
  canGoBack: boolean
  back: () => void
  resetScroll: () => void
  scrollToTop: () => void
}

export interface OpenStatusOptions {
  commentId?: string
  rootCommentId?: string
  lateral?: boolean
}

interface BrowserPageRuntimeInput {
  page: WeiboPageDescriptor
  navigate: (to: string, options?: InAppNavigateOptions) => void
  getScrollRoot: () => HTMLDivElement | null
  canGoBack?: boolean
  goBack?: () => void
}

export function createBrowserPageRuntime({
  page,
  navigate,
  getScrollRoot,
  canGoBack = false,
  goBack,
}: BrowserPageRuntimeInput): PageRuntime {
  const scrollRootRef = {
    get current() {
      return getScrollRoot()
    },
  }
  return {
    page,
    navigationMode: 'browser',
    scrollRootRef,
    navigate: (to, options) => navigate(to, options),
    openStatus(item, options) {
      const statusId = item.mblogId ?? item.id
      if (item.author.id && statusId) {
        const params = new URLSearchParams()
        const commentId = options?.commentId?.trim()
        if (commentId && /^\d+$/.test(commentId)) {
          params.set('comment_id', commentId)
          const rootId = options?.rootCommentId?.trim()
          if (rootId && /^\d+$/.test(rootId)) params.set('root_comment_id', rootId)
        }
        const query = params.toString()
        const path = `/${item.author.id}/${statusId}${query ? `?${query}` : ''}`
        if (options?.lateral) {
          navigate(path, { lateral: true })
        } else {
          navigate(path)
        }
      }
    },
    canGoBack,
    back: () => {
      if (!canGoBack) return
      if (goBack) {
        goBack()
        return
      }
      // 独立使用时的安全默认：留在站内主页，不把控制权交回宿主路由。
      navigate('/', { replace: true })
    },
    resetScroll() {
      if (scrollRootRef.current) {
        scrollRootRef.current.scrollTop = 0
        return
      }
      window.scrollTo?.({ top: 0, behavior: 'instant' })
      if (document.scrollingElement) {
        document.scrollingElement.scrollTop = 0
      } else {
        document.documentElement.scrollTop = 0
      }
    },
    scrollToTop() {
      if (scrollRootRef.current) {
        scrollRootRef.current.scrollTo({ top: 0, behavior: 'smooth' })
        return
      }
      window.scrollTo?.({ top: 0, behavior: 'smooth' })
    },
  }
}

const PageRuntimeContext = createContext<PageRuntime | null>(null)

export function PageRuntimeProvider({
  children,
  runtime,
}: {
  children: ReactNode
  runtime: PageRuntime
}) {
  return <PageRuntimeContext.Provider value={runtime}>{children}</PageRuntimeContext.Provider>
}

export function usePageRuntime(): PageRuntime {
  const runtime = useContext(PageRuntimeContext)
  if (!runtime) {
    throw new Error('页面内容必须位于 PageRuntimeProvider 内')
  }
  return runtime
}

/** 供同时会在独立测试/故事里渲染的卡片使用。 */
export function useOptionalPageRuntime(): PageRuntime | null {
  return useContext(PageRuntimeContext)
}
