import { afterEach, describe, expect, it } from 'vitest'

import {
  applyPageTakeover,
  clearPageTakeover,
  WEIBO_SHADOW_HOST_ATTR,
} from '@/lib/weibo/content/page-takeover'

describe('applyPageTakeover', () => {
  afterEach(() => {
    document.body.innerHTML = ''
  })

  it('marks the original host app root as hidden and restores it', () => {
    const node = document.createElement('div')
    node.style.display = 'grid'

    applyPageTakeover(node)

    expect(node.getAttribute('data-xb-hidden')).toBe('true')
    expect(node.getAttribute('aria-hidden')).toBe('true')
    expect(node.style.display).toBe('none')

    clearPageTakeover(node)

    expect(node.hasAttribute('data-xb-hidden')).toBe(false)
    expect(node.hasAttribute('aria-hidden')).toBe(false)
    expect(node.style.display).toBe('grid')
  })

  it('isolates native body portals but keeps the Mist shadow host visible', () => {
    const node = document.createElement('div')
    const host = document.createElement('div')
    host.setAttribute(WEIBO_SHADOW_HOST_ATTR, '')
    const mistLayer = document.createElement('div')
    host.append(mistLayer)
    const nativePortal = document.createElement('div')
    nativePortal.style.display = 'flex'
    document.body.append(node, host, nativePortal)

    applyPageTakeover(node)

    expect(node.style.display).toBe('none')
    expect(nativePortal.style.display).toBe('none')
    expect(nativePortal.getAttribute('aria-hidden')).toBe('true')
    expect(host.style.display).not.toBe('none')
    expect(mistLayer.style.display).not.toBe('none')

    clearPageTakeover(node)

    expect(nativePortal.style.display).toBe('flex')
    expect(nativePortal.hasAttribute('aria-hidden')).toBe(false)
    expect(node.style.display).toBe('')
  })

  it('hides a native portal appended after entering rewrite mode and restores it later', async () => {
    const node = document.createElement('div')
    document.body.append(node)

    applyPageTakeover(node)
    const latePortal = document.createElement('div')
    latePortal.style.display = 'block'
    document.body.append(latePortal)
    await new Promise((resolve) => setTimeout(resolve, 0))

    expect(latePortal.style.display).toBe('none')

    clearPageTakeover(node)
    expect(latePortal.style.display).toBe('block')
  })
})
