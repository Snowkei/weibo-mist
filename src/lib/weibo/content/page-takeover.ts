const HIDDEN_ATTR = 'data-xb-hidden'
const PREVIOUS_DISPLAY_ATTR = 'data-xb-previous-display'

/** 标记 Mist 自己的影子宿主，重写模式隔离原生页面时保留它。 */
export const WEIBO_SHADOW_HOST_ATTR = 'data-xb-weibo-host'

/** Set on `<html>` once shell state is applied; paired with `weibo-hide.content.css`. */
const WEIBO_PAGE_READY_ATTR = 'data-xb-weibo-ready'

interface TakeoverSession {
  observer: MutationObserver
  hidden: Set<HTMLElement>
}

const sessions = new WeakMap<HTMLElement, TakeoverSession>()

export function markWeiboPageReady() {
  document.documentElement.setAttribute(WEIBO_PAGE_READY_ATTR, '')
}

function hideElement(node: HTMLElement) {
  if (!node.hasAttribute(HIDDEN_ATTR)) {
    node.setAttribute(PREVIOUS_DISPLAY_ATTR, node.style.display)
  }
  node.setAttribute(HIDDEN_ATTR, 'true')
  node.setAttribute('aria-hidden', 'true')
  node.style.display = 'none'
}

function restoreElement(node: HTMLElement) {
  if (!node.hasAttribute(HIDDEN_ATTR)) return
  const previousDisplay = node.getAttribute(PREVIOUS_DISPLAY_ATTR) ?? ''
  node.removeAttribute(HIDDEN_ATTR)
  node.removeAttribute(PREVIOUS_DISPLAY_ATTR)
  node.removeAttribute('aria-hidden')
  node.style.display = previousDisplay
}

function isIsolatedNativeLayer(node: HTMLElement, appRoot: HTMLElement): boolean {
  if (node === appRoot) return false
  if (node.hasAttribute(WEIBO_SHADOW_HOST_ATTR)) return false
  return !node.closest(`[${WEIBO_SHADOW_HOST_ATTR}]`)
}

/**
 * 重写模式不仅隐藏 Weibo 的 #app，也隔离页面后续挂到 body 的原生 Portal
 * （登录、发微博、图片预览等原生弹层）。原生脚本仍会继续创建节点，因此通过
 * MutationObserver 同步隐藏新挂载的兄弟节点；退出重写时逐个恢复原状。
 */
export function applyPageTakeover(node: HTMLElement) {
  hideElement(node)
  const documentRef = node.ownerDocument
  const body = documentRef.body
  if (!body) return

  const syncNativeLayers = (session: TakeoverSession) => {
    for (const child of Array.from(body.children)) {
      const element = child as HTMLElement
      if (!isIsolatedNativeLayer(element, node)) continue
      hideElement(element)
      session.hidden.add(element)
    }
  }

  let session = sessions.get(node)
  if (!session) {
    const observer = new MutationObserver(() => {
      const current = sessions.get(node)
      if (current) syncNativeLayers(current)
    })
    session = { observer, hidden: new Set() }
    sessions.set(node, session)
    observer.observe(body, { childList: true })
  }
  syncNativeLayers(session)
}

export function clearPageTakeover(node: HTMLElement) {
  const session = sessions.get(node)
  if (session) {
    session.observer.disconnect()
    for (const element of session.hidden) restoreElement(element)
    sessions.delete(node)
  }
  restoreElement(node)
}
