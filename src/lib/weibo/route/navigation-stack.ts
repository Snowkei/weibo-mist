import type { WeiboPageDescriptor } from '@/lib/weibo/route/page-descriptor'
import { parseWeiboUrl } from '@/lib/weibo/route/parse-weibo-url'

export type InAppNavigationType = 'POP' | 'PUSH' | 'REPLACE'

const WEIBO_ORIGIN = 'https://weibo.com'

/**
 * 左侧导航对应的一级页面。它们之间是“平级切换”，不构成返回层级：
 * 切换一级栏目只替换当前入口，不显示返回按钮。
 */
export function isPrimaryWeiboPage(
  page: WeiboPageDescriptor,
  currentUserId?: string | null,
): boolean {
  switch (page.kind) {
    case 'home':
    case 'explore':
    case 'notifications':
    case 'history':
    case 'favorites':
    case 'liked':
      return true
    case 'profile':
      return (
        page.profileSource === 'u' && Boolean(currentUserId) && page.profileId === currentUserId
      )
    default:
      return false
  }
}

/** 规范化站内路径，保证栈里的路径和 useLocation 的 pathname + search 格式一致。 */
export function normalizeNavigationPath(to: string): string {
  try {
    const url = new URL(to, WEIBO_ORIGIN)
    return `${url.pathname}${url.search}`
  } catch {
    return to
  }
}

function parseNavigationPath(path: string): WeiboPageDescriptor {
  return parseWeiboUrl(new URL(path, WEIBO_ORIGIN).href)
}

/** 直接打开或刷新详情页时，为返回按钮准备一个站内上级，绝不回退到原版微博。 */
export function fallbackParentPath(
  page: WeiboPageDescriptor,
  currentUserId?: string | null,
): string {
  if (page.kind === 'follow') {
    return `/u/${encodeURIComponent(page.uid)}`
  }
  if (page.kind === 'profile' && !isPrimaryWeiboPage(page, currentUserId)) {
    return '/'
  }
  return '/'
}

/**
 * 新打开/刷新时构造站内层级。当前页作为栈顶：
 * - 一级页：[一级页]
 * - 详情页：[站内上级, 当前详情]
 * 例如直接打开他人关注列表：["/", "/u/other", "/u/page/follow/other?tab=following"]。
 */
export function createInitialNavigationStack(
  path: string,
  currentUserId?: string | null,
): string[] {
  const currentPath = normalizeNavigationPath(path)
  const page = parseNavigationPath(currentPath)
  if (page.kind === 'unsupported' || isPrimaryWeiboPage(page, currentUserId)) {
    return [currentPath]
  }
  const parent = normalizeNavigationPath(fallbackParentPath(page, currentUserId))
  if (parent === currentPath) return [currentPath]
  const parentPage = parseNavigationPath(parent)
  if (isPrimaryWeiboPage(parentPage, currentUserId)) {
    return [parent, currentPath]
  }
  return [...createInitialNavigationStack(parent, currentUserId), currentPath]
}

/**
 * 维护纯站内的浏览栈，不依赖 window.history.length / referrer / navigate(-1)。
 * - 一级页：重置为单元素栈；
 * - 详情页 PUSH：压栈；
 * - 详情页 REPLACE：替换栈顶（保留上级）；
 * - 浏览器 POP：回到栈中已有位置，或把前进到的详情压栈。
 */
export function reduceNavigationStack(
  stack: string[],
  destination: string,
  type: InAppNavigationType,
  currentUserId?: string | null,
): string[] {
  const path = normalizeNavigationPath(destination)
  const page = parseNavigationPath(path)
  if (page.kind === 'unsupported') return stack
  if (isPrimaryWeiboPage(page, currentUserId)) return [path]

  if (type === 'POP') {
    if (stack.at(-1) === path) return stack
    const index = stack.lastIndexOf(path)
    if (index >= 0) return stack.slice(0, index + 1)
    return [...stack, path]
  }

  if (type === 'REPLACE') {
    if (stack.length <= 1) return createInitialNavigationStack(path, currentUserId)
    return [...stack.slice(0, -1), path]
  }

  if (stack.at(-1) === path) return stack
  return [...stack, path]
}

/**
 * 全局入口（右栏热搜、搜索弹窗等）横向切换到另一个详情时的栈变换。
 *
 * 这类跳转不是从当前详情逐层下钻，因此不保留中间详情页：
 * - 保留一级栏目作为返回落点，例如首页 → 热搜 A → 热搜 B，返回直接回首页；
 * - 无论之前看过多少条微博，只留下「一级栏目 + 本次目标」两层；
 * - 目标本身就是一级栏目时按一级切换处理。
 */
export function applyLateralNavigation(
  stack: string[],
  destination: string,
  currentUserId?: string | null,
): string[] {
  const path = normalizeNavigationPath(destination)
  const page = parseNavigationPath(path)
  if (page.kind === 'unsupported') return stack
  if (isPrimaryWeiboPage(page, currentUserId)) return [path]

  const root = stack[0]
  const base = root && isPrimaryWeiboPage(parseNavigationPath(root), currentUserId) ? root : '/'
  if (base === path) return [base]
  if (stack.length === 2 && stack[0] === base && stack[1] === path) return stack
  return [base, path]
}
