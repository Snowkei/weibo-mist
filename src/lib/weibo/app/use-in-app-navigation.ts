import { useCallback, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { useLocation, useNavigate, useNavigationType } from 'react-router'

import type { InAppNavigateOptions } from '@/lib/weibo/app/page-runtime'
import { getCurrentUserUid } from '@/lib/weibo/platform/current-user'
import {
  applyLateralNavigation,
  createInitialNavigationStack,
  isPrimaryWeiboPage,
  normalizeNavigationPath,
  reduceNavigationStack,
} from '@/lib/weibo/route/navigation-stack'
import { parseWeiboUrl } from '@/lib/weibo/route/parse-weibo-url'

export interface InAppNavigation {
  navigate: (to: string, options?: InAppNavigateOptions) => void
  back: () => void
  canGoBack: boolean
}

/**
 * 主列的站内导航模型。
 *
 * - 一级栏目之间使用 replace，不积累浏览器历史，也不显示返回；
 * - 进入详情页才压入站内栈；
 * - 右栏热搜、搜索弹窗等全局入口的 `lateral` 跳转只保留「一级栏目 + 目标详情」，
 *   不会把之前浏览过的热搜/微博串成返回链；
 * - 返回按钮只弹出站内栈并用 replace 回到上一页，绝不调用 navigate(-1)，
 *   因此不会把事件交还给微博宿主路由后落到原版页面。
 */
export function useInAppNavigation(): InAppNavigation {
  const routerNavigate = useNavigate()
  const location = useLocation()
  const navigationType = useNavigationType()
  const currentUserId = useMemo(() => getCurrentUserUid(), [])
  const currentPath = normalizeNavigationPath(`${location.pathname}${location.search}`)

  const [stack, setStack] = useState<string[]>(() =>
    createInitialNavigationStack(currentPath, currentUserId),
  )
  const stackRef = useRef(stack)
  const handledLocationKeyRef = useRef(location.key)
  const pendingBackTargetRef = useRef<string | null>(null)
  const pendingLateralTargetRef = useRef<string | null>(null)

  const commitStack = useCallback((next: string[]) => {
    stackRef.current = next
    setStack(next)
  }, [])

  useLayoutEffect(() => {
    if (handledLocationKeyRef.current === location.key) return
    handledLocationKeyRef.current = location.key

    const pendingBackTarget = pendingBackTargetRef.current
    if (pendingBackTarget !== null) {
      pendingBackTargetRef.current = null
      pendingLateralTargetRef.current = null
      if (normalizeNavigationPath(pendingBackTarget) === currentPath) return
    }

    const pendingLateralTarget = pendingLateralTargetRef.current
    pendingLateralTargetRef.current = null
    if (pendingLateralTarget === currentPath) {
      const next = applyLateralNavigation(stackRef.current, currentPath, currentUserId)
      if (next !== stackRef.current) commitStack(next)
      return
    }

    const next = reduceNavigationStack(stackRef.current, currentPath, navigationType, currentUserId)
    if (next !== stackRef.current) commitStack(next)
  }, [commitStack, currentPath, currentUserId, location.key, navigationType])

  const navigate = useCallback(
    (to: string, options?: InAppNavigateOptions) => {
      const { lateral = false, ...routerOptions } = options ?? {}
      const destination = normalizeNavigationPath(to)
      const destinationPage = parseWeiboUrl(new URL(destination, 'https://weibo.com').href)
      if (isPrimaryWeiboPage(destinationPage, currentUserId)) {
        pendingLateralTargetRef.current = null
        routerNavigate(to, { ...routerOptions, replace: true })
      } else if (lateral) {
        pendingLateralTargetRef.current = destination
        routerNavigate(to, { ...routerOptions, replace: true })
      } else {
        pendingLateralTargetRef.current = null
        routerNavigate(to, routerOptions)
      }
    },
    [currentUserId, routerNavigate],
  )

  const back = useCallback(() => {
    const currentStack = stackRef.current
    if (currentStack.length <= 1) return
    const nextStack = currentStack.slice(0, -1)
    const target = nextStack[nextStack.length - 1]
    if (!target) return
    pendingBackTargetRef.current = target
    commitStack(nextStack)
    routerNavigate(target, { replace: true })
  }, [commitStack, routerNavigate])

  return { navigate, back, canGoBack: stack.length > 1 }
}
