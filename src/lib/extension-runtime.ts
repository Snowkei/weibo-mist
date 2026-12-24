/**
 * Chrome marks content scripts from a previous extension build as orphaned
 * after the extension is reloaded. Their `browser.*` calls then reject with
 * "Extension context invalidated." and the stale page can keep throwing until
 * it is reloaded. Treat that specific condition as a soft stop, never as app
 * data loss or a user-facing error.
 */
export interface ExtensionStorageArea {
  get: (keys?: string | string[] | Record<string, unknown>) => Promise<Record<string, unknown>>
  set: (items: Record<string, unknown>) => Promise<void>
}

const INVALIDATED_PATTERN =
  /extension context invalidated|extension context is no longer valid|context invalidated/i

export class ExtensionContextInvalidatedError extends Error {
  constructor(cause: unknown) {
    super('Extension context invalidated.', { cause })
    this.name = 'ExtensionContextInvalidatedError'
  }
}

export function isExtensionContextInvalidated(error: unknown): boolean {
  if (error instanceof Error) return INVALIDATED_PATTERN.test(error.message)
  if (typeof error === 'string') return INVALIDATED_PATTERN.test(error)
  if (error && typeof error === 'object' && 'message' in error) {
    return INVALIDATED_PATTERN.test(String((error as { message?: unknown }).message ?? ''))
  }
  return false
}

export function createNoopExtensionStorage(): ExtensionStorageArea {
  return {
    get: async () => ({}),
    set: async () => {},
  }
}

/** Storage adapter whose calls become harmless after the extension reloads. */
export function guardExtensionStorageArea(storageArea: ExtensionStorageArea): ExtensionStorageArea {
  return {
    async get(keys) {
      try {
        return await storageArea.get(keys)
      } catch (error) {
        if (isExtensionContextInvalidated(error)) return {}
        throw error
      }
    },
    async set(items) {
      try {
        await storageArea.set(items)
      } catch (error) {
        if (isExtensionContextInvalidated(error)) return
        throw error
      }
    },
  }
}

export function getExtensionStorageArea(): ExtensionStorageArea {
  try {
    if (typeof browser !== 'undefined' && browser.storage?.local) {
      return guardExtensionStorageArea(browser.storage.local)
    }
  } catch (error) {
    if (!isExtensionContextInvalidated(error)) throw error
  }
  return createNoopExtensionStorage()
}

export function getExtensionStorageChangesEvent(): typeof browser.storage.onChanged | undefined {
  try {
    if (typeof browser !== 'undefined' && browser.storage?.onChanged) {
      return browser.storage.onChanged
    }
  } catch (error) {
    if (!isExtensionContextInvalidated(error)) throw error
  }
  return undefined
}

/**
 * Send a message to the background worker. Orphaned content scripts get a
 * named error so UI can stop retrying instead of spinning on a dead context.
 */
export async function sendExtensionRuntimeMessage<Response>(message: unknown): Promise<Response> {
  if (!hasExtensionRuntimeMessaging()) {
    throw new Error('Extension runtime unavailable')
  }
  try {
    return (await browser.runtime.sendMessage(message)) as Response
  } catch (error) {
    if (isExtensionContextInvalidated(error)) {
      throw new ExtensionContextInvalidatedError(error)
    }
    throw error
  }
}

export function hasExtensionRuntimeMessaging(): boolean {
  try {
    return typeof browser !== 'undefined' && typeof browser.runtime?.sendMessage === 'function'
  } catch (error) {
    if (isExtensionContextInvalidated(error)) return false
    throw error
  }
}

/** Registered at the very start of the content script. */
export function installExtensionContextGuard(
  target: Pick<Window, 'addEventListener' | 'removeEventListener'> = window,
): () => void {
  const onRejection = (event: PromiseRejectionEvent) => {
    if (!isExtensionContextInvalidated(event.reason)) return
    event.preventDefault()
  }
  const onError = (event: ErrorEvent) => {
    if (!isExtensionContextInvalidated(event.error ?? event.message)) return
    event.preventDefault()
  }
  target.addEventListener('unhandledrejection', onRejection, true)
  target.addEventListener('error', onError, true)
  return () => {
    target.removeEventListener('unhandledrejection', onRejection, true)
    target.removeEventListener('error', onError, true)
  }
}
