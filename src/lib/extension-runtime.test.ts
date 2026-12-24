import { afterEach, describe, expect, it, vi } from 'vitest'

import {
  createNoopExtensionStorage,
  ExtensionContextInvalidatedError,
  guardExtensionStorageArea,
  installExtensionContextGuard,
  isExtensionContextInvalidated,
  sendExtensionRuntimeMessage,
} from '@/lib/extension-runtime'

afterEach(() => {
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

describe('extension runtime guard', () => {
  it('recognizes only orphaned extension contexts', () => {
    expect(isExtensionContextInvalidated(new Error('Extension context invalidated.'))).toBe(true)
    expect(isExtensionContextInvalidated({ message: 'Extension context is no longer valid' })).toBe(
      true,
    )
    expect(isExtensionContextInvalidated(new Error('network down'))).toBe(false)
    expect(isExtensionContextInvalidated('quota exceeded')).toBe(false)
  })

  it('turns late storage reads and writes into no-ops, but preserves real errors', async () => {
    const get = vi.fn(async () => {
      throw new Error('Extension context invalidated.')
    })
    const set = vi.fn(async () => {
      throw new Error('Extension context invalidated.')
    })
    const lateArea = guardExtensionStorageArea({ get, set })

    await expect(lateArea.get('key')).resolves.toEqual({})
    await expect(lateArea.set({ key: 1 })).resolves.toBeUndefined()
    expect(get).toHaveBeenCalledTimes(1)
    expect(set).toHaveBeenCalledTimes(1)

    const quotaArea = guardExtensionStorageArea({
      get: async () => {
        throw new Error('QUOTA_BYTES exceeded')
      },
      set: async () => {
        throw new Error('QUOTA_BYTES exceeded')
      },
    })
    await expect(quotaArea.get()).rejects.toThrow('QUOTA_BYTES')
    await expect(quotaArea.set({})).rejects.toThrow('QUOTA_BYTES')
    expect(createNoopExtensionStorage()).toBeDefined()
  })

  it('wraps runtime messaging with a named invalidation error', async () => {
    vi.stubGlobal('browser', {
      runtime: {
        sendMessage: vi.fn(async () => {
          throw new Error('Extension context invalidated.')
        }),
      },
    })
    await expect(sendExtensionRuntimeMessage({ type: 'ping' })).rejects.toBeInstanceOf(
      ExtensionContextInvalidatedError,
    )
  })

  it('swallows orphaned rejections without hiding unrelated failures', () => {
    const uninstall = installExtensionContextGuard(window)
    const stale = new Event('unhandledrejection', { cancelable: true })
    Object.defineProperty(stale, 'reason', { value: new Error('Extension context invalidated.') })
    expect(window.dispatchEvent(stale)).toBe(false)

    const unrelated = new Event('unhandledrejection', { cancelable: true })
    Object.defineProperty(unrelated, 'reason', { value: new Error('real bug') })
    expect(window.dispatchEvent(unrelated)).toBe(true)
    uninstall()
  })
})
