import { defineBackground } from 'wxt/utils/define-background'

import type { MweiboFetchResponse } from '@/lib/weibo/platform/messages'

export default defineBackground(() => {
  void ensureMediaRequestHeaderRules()

  browser.runtime.onMessage.addListener((message, sender, sendResponse) => {
    if (message?.type === 'mweibo-fetch') {
      handleMweiboFetch(message as MweiboFetchMessage)
        .then(sendResponse)
        .catch((err: unknown) => {
          sendResponse({
            ok: false,
            error: err instanceof Error ? err.message : 'Unknown error',
          })
        })
      return true // async sendResponse
    }

    if (message?.type === 'weibo-image-upload') {
      handleWeiboImageUpload(message as WeiboImageUploadMessage)
        .then(sendResponse)
        .catch((err: unknown) => {
          sendResponse({
            ok: false,
            error: err instanceof Error ? err.message : 'Unknown error',
          })
        })
      return true
    }

    if (message?.type === 'media-head') {
      handleMediaHead(message as MediaHeadMessage, getMediaReferrer(sender.url))
        .then(sendResponse)
        .catch((err: unknown) => {
          sendResponse({
            ok: false,
            error: err instanceof Error ? err.message : 'Unknown error',
          })
        })
      return true
    }

    if (message?.type === 'media-fetch') {
      handleMediaFetch(message as MediaFetchMessage, getMediaReferrer(sender.url))
        .then(sendResponse)
        .catch((err: unknown) => {
          sendResponse({
            ok: false,
            error: err instanceof Error ? err.message : 'Unknown error',
          })
        })
      return true
    }
  })
})

// ─── m.weibo.cn fetch ───

interface MweiboFetchMessage {
  type: 'mweibo-fetch'
  url: string
  method?: 'GET' | 'POST'
  body?: Record<string, string>
}

export function assertAllowedMweiboFetchUrl(url: string): void {
  const parsed = new URL(url)
  if (parsed.protocol !== 'https:') throw new Error('unsupported-mweibo-url')

  // Private messages live on the WebIM service and still use weibo.com cookies.
  if (parsed.hostname === 'api.weibo.com') {
    const directMessageEndpoints = new Set([
      '/webim/2/direct_messages/contacts.json',
      '/webim/2/direct_messages/recent_messages.json',
      '/webim/2/direct_messages/set_unread_count.json',
      '/webim/groupchat/clear_unread.json',
    ])
    if (directMessageEndpoints.has(parsed.pathname)) return
    throw new Error('unsupported-mweibo-endpoint')
  }

  if (parsed.hostname !== 'm.weibo.cn') throw new Error('unsupported-mweibo-url')

  const allowed =
    parsed.pathname === '/api/remind/unread' ||
    parsed.pathname === '/api/attitudes/show' ||
    (parsed.pathname === '/api/container/getIndex' &&
      parsed.searchParams.get('page_type') === 'searchall')

  if (!allowed) {
    throw new Error('unsupported-mweibo-endpoint')
  }
}

function getResponseContentType(response: Response): string | undefined {
  return response.headers.get('content-type')?.split(';', 1)[0]?.trim().toLowerCase() || undefined
}

export async function handleMweiboFetch(message: MweiboFetchMessage): Promise<MweiboFetchResponse> {
  assertAllowedMweiboFetchUrl(message.url)
  const method = message.method === 'POST' ? 'POST' : 'GET'
  if (method === 'POST') {
    const endpoint = new URL(message.url).pathname
    if (
      endpoint !== '/webim/2/direct_messages/set_unread_count.json' &&
      endpoint !== '/webim/groupchat/clear_unread.json'
    ) {
      throw new Error('unsupported-mweibo-write-endpoint')
    }
  }

  const apiHost = new URL(message.url).hostname
  const xsrfCookie =
    apiHost === 'api.weibo.com'
      ? await browser.cookies.get({ url: 'https://weibo.com', name: 'XSRF-TOKEN' })
      : await browser.cookies.get({ url: 'https://m.weibo.cn', name: 'XSRF-TOKEN' })

  const headers: Record<string, string> = {
    accept: 'application/json, text/plain, */*',
    // The WebIM SPA sends neither X-Requested-With nor X-XSRF-Token. Mirror it
    // exactly; the session rule below supplies the API Referer it requires.
    ...(apiHost === 'm.weibo.cn' ? { 'x-requested-with': 'XMLHttpRequest' } : {}),
    ...(apiHost === 'm.weibo.cn' && xsrfCookie?.value ? { 'x-xsrf-token': xsrfCookie.value } : {}),
    ...(method === 'POST' ? { 'content-type': 'application/x-www-form-urlencoded' } : {}),
  }

  await ensureMediaRequestHeaderRules()
  const response = await fetch(message.url, {
    method,
    credentials: 'include',
    headers,
    ...(method === 'POST' ? { body: new URLSearchParams(message.body ?? {}).toString() } : {}),
  })
  const contentType = getResponseContentType(response)

  if (!response.ok) {
    return {
      ok: false,
      error: `mweibo-fetch-failed:${response.status}`,
      status: response.status,
      contentType,
    }
  }

  if (contentType === 'text/html' || contentType === 'application/xhtml+xml') {
    return {
      ok: false,
      error: 'mweibo-fetch-unexpected-content',
      status: response.status,
      contentType,
    }
  }

  try {
    const data = await response.json()
    return { ok: true, data, status: response.status, contentType }
  } catch {
    return {
      ok: false,
      error: 'mweibo-fetch-unexpected-content',
      status: response.status,
      contentType,
    }
  }
}

// ─── media fetch proxy ───

interface MediaHeadMessage {
  type: 'media-head'
  url: string
}

interface MediaHeadResponse {
  ok: boolean
  size?: number
  error?: string
}

interface MediaFetchMessage {
  type: 'media-fetch'
  url: string
}

interface MediaFetchResponse {
  ok: boolean
  data?: string
  contentType?: string
  error?: string
}

const allowedMediaHostSuffixes = ['sinaimg.cn', 'sinajs.cn', 'weibocdn.com']
export const maxBackgroundMediaBytes = 150 * 1024 * 1024
const mediaRequestHeaderRuleId = 10_401
export const mweiboRequestHeaderRuleId = 10_402
const backgroundRequestTabId = -1

let mediaRequestHeaderRulesPromise: Promise<void> | null = null

export function createMediaRequestHeaderRule(): Browser.declarativeNetRequest.Rule {
  return {
    id: mediaRequestHeaderRuleId,
    priority: 1,
    action: {
      type: 'modifyHeaders',
      requestHeaders: [
        {
          header: 'referer',
          operation: 'set',
          value: 'https://weibo.com/',
        },
        {
          header: 'Origin',
          operation: 'remove',
        },
      ],
    },
    condition: {
      regexFilter: '^https://[^/]+\\.(sinaimg\\.cn|sinajs\\.cn|weibocdn\\.com)/',
      resourceTypes: ['xmlhttprequest'],
      tabIds: [backgroundRequestTabId],
    },
  }
}

export function createMweiboRequestHeaderRule(): Browser.declarativeNetRequest.Rule {
  return {
    id: mweiboRequestHeaderRuleId,
    priority: 1,
    action: {
      type: 'modifyHeaders',
      requestHeaders: [
        // api.weibo.com rejects WebIM queries with error 10012 without the
        // chat SPA's Referer. A service-worker fetch cannot set it directly,
        // so the session rule injects the exact header the page sends.
        {
          header: 'Referer',
          operation: 'set',
          value: 'https://api.weibo.com/chat',
        },
        { header: 'Origin', operation: 'remove' },
      ],
    },
    condition: {
      regexFilter: '^https://api\\.weibo\\.com/webim/',
      resourceTypes: ['xmlhttprequest'],
      tabIds: [backgroundRequestTabId],
    },
  }
}

async function ensureMediaRequestHeaderRules(): Promise<void> {
  if (!mediaRequestHeaderRulesPromise) {
    mediaRequestHeaderRulesPromise = installMediaRequestHeaderRules()
  }

  await mediaRequestHeaderRulesPromise
}

async function installMediaRequestHeaderRules(): Promise<void> {
  if (!browser.declarativeNetRequest?.updateSessionRules) return

  try {
    await browser.declarativeNetRequest.updateDynamicRules?.({
      removeRuleIds: [mediaRequestHeaderRuleId, mweiboRequestHeaderRuleId],
    })
  } catch (error) {
    console.warn('清理旧媒体下载动态请求头规则失败', error)
  }

  try {
    await browser.declarativeNetRequest.updateSessionRules({
      removeRuleIds: [mediaRequestHeaderRuleId, mweiboRequestHeaderRuleId],
      addRules: [createMediaRequestHeaderRule(), createMweiboRequestHeaderRule()],
    })
  } catch (error) {
    console.warn('安装媒体下载请求头规则失败', error)
  }
}

function getMediaReferrer(senderUrl: string | undefined): string {
  if (!senderUrl) return 'https://weibo.com/'

  try {
    const parsed = new URL(senderUrl)
    const isWeiboPage =
      parsed.protocol === 'https:' &&
      (parsed.hostname === 'weibo.com' || parsed.hostname === 'www.weibo.com')

    if (isWeiboPage) {
      return `${parsed.origin}/`
    }
  } catch {
    // Fall back to the canonical Weibo origin below.
  }

  return 'https://weibo.com/'
}

function isAllowedMediaHost(hostname: string): boolean {
  return allowedMediaHostSuffixes.some(
    (suffix) => hostname === suffix || hostname.endsWith(`.${suffix}`),
  )
}

export function assertAllowedMediaUrl(url: string): void {
  const parsed = new URL(url)

  if (parsed.protocol !== 'https:') {
    throw new Error('unsupported-media-url')
  }

  if (!isAllowedMediaHost(parsed.hostname)) {
    throw new Error('unsupported-media-host')
  }
}

function arrayBufferToBase64(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer)
  const chunks: string[] = []
  const chunkSize = 0x8000

  for (let i = 0; i < bytes.length; i += chunkSize) {
    chunks.push(String.fromCharCode(...bytes.subarray(i, i + chunkSize)))
  }

  return btoa(chunks.join(''))
}

function getMediaRequestInit(
  referrer: string,
): Pick<RequestInit, 'credentials' | 'headers' | 'referrer' | 'referrerPolicy'> {
  return {
    credentials: 'include',
    headers: {
      accept: 'image/avif,image/webp,image/apng,image/svg+xml,image/*,video/*',
    },
    referrer,
    referrerPolicy: 'unsafe-url',
  }
}

function isMediaContentType(contentType: string | null): contentType is string {
  return (
    contentType?.startsWith('image/') === true ||
    contentType?.startsWith('video/') === true ||
    contentType === 'application/octet-stream'
  )
}

function getMediaContentType(response: Response): string | null {
  return response.headers.get('content-type')?.split(';', 1)[0]?.trim().toLowerCase() || null
}

function getResponseContentLength(response: Response): number | null {
  const value = response.headers.get('content-length')
  if (!value) return null

  const size = Number.parseInt(value, 10)
  return Number.isFinite(size) && size >= 0 ? size : null
}

function concatenateChunks(chunks: Uint8Array[], totalLength: number): ArrayBuffer {
  const bytes = new Uint8Array(totalLength)
  let offset = 0

  for (const chunk of chunks) {
    bytes.set(chunk, offset)
    offset += chunk.byteLength
  }

  return bytes.buffer
}

async function readArrayBufferWithLimit(
  response: Response,
): Promise<{ ok: true; data: ArrayBuffer } | { ok: false; error: string }> {
  const contentLength = getResponseContentLength(response)

  if (contentLength !== null && contentLength > maxBackgroundMediaBytes) {
    return { ok: false, error: 'media-fetch-too-large' }
  }

  if (!response.body) {
    if (contentLength === null) {
      return { ok: false, error: 'media-fetch-size-unknown' }
    }

    const data = await response.arrayBuffer()
    return data.byteLength > maxBackgroundMediaBytes
      ? { ok: false, error: 'media-fetch-too-large' }
      : { ok: true, data }
  }

  const reader = response.body.getReader()
  const chunks: Uint8Array[] = []
  let totalLength = 0

  try {
    while (true) {
      const { done, value } = await reader.read()
      if (done) break

      totalLength += value.byteLength
      if (totalLength > maxBackgroundMediaBytes) {
        await reader.cancel()
        return { ok: false, error: 'media-fetch-too-large' }
      }
      chunks.push(value)
    }
  } finally {
    reader.releaseLock()
  }

  return { ok: true, data: concatenateChunks(chunks, totalLength) }
}

export async function handleMediaHead(
  message: MediaHeadMessage,
  referrer: string,
): Promise<MediaHeadResponse> {
  assertAllowedMediaUrl(message.url)
  await ensureMediaRequestHeaderRules()

  const response = await fetch(message.url, {
    ...getMediaRequestInit(referrer),
    method: 'HEAD',
  })

  if (!response.ok) {
    return {
      ok: false,
      error: `media-head-failed:${response.status}`,
    }
  }

  if (!isMediaContentType(getMediaContentType(response))) {
    return {
      ok: false,
      error: 'unsupported-media-content-type',
    }
  }

  return {
    ok: true,
    size: Number.parseInt(response.headers.get('content-length') || '0', 10),
  }
}

export async function handleMediaFetch(
  message: MediaFetchMessage,
  referrer: string,
): Promise<MediaFetchResponse> {
  assertAllowedMediaUrl(message.url)
  await ensureMediaRequestHeaderRules()

  const response = await fetch(message.url, getMediaRequestInit(referrer))

  if (!response.ok) {
    return {
      ok: false,
      error: `media-fetch-failed:${response.status}`,
    }
  }

  const contentType = getMediaContentType(response)
  if (!isMediaContentType(contentType)) {
    return {
      ok: false,
      error: 'unsupported-media-content-type',
    }
  }
  const mediaContentType = contentType

  const data = await readArrayBufferWithLimit(response)
  if (!data.ok) {
    return data
  }

  return {
    ok: true,
    contentType: mediaContentType,
    data: arrayBufferToBase64(data.data),
  }
}

// ─── image upload ───

export interface WeiboImageUploadMessage {
  type: 'weibo-image-upload'
  base64: string
  md5: string
  crc32: string
  contentType: string
  uid: string
  nick: string
}

interface WeiboImageUploadResponse {
  ok: boolean
  pid?: string
  error?: string
}

function extractUploadedPid(payload: unknown): string | null {
  if (!payload || typeof payload !== 'object') return null
  const root = payload as Record<string, unknown>
  const data =
    root.data && typeof root.data === 'object' ? (root.data as Record<string, unknown>) : null
  const pic =
    root.pic && typeof root.pic === 'object' ? (root.pic as Record<string, unknown>) : null
  if (typeof pic?.pid === 'string' && pic.pid) return pic.pid
  const pics =
    (data?.pics && typeof data.pics === 'object' ? (data.pics as Record<string, unknown>) : null) ??
    (root.pics && typeof root.pics === 'object' ? (root.pics as Record<string, unknown>) : null)
  if (pics) {
    for (const value of Object.values(pics)) {
      if (value && typeof value === 'object') {
        const pid = (value as Record<string, unknown>).pid
        if (typeof pid === 'string' && pid) return pid
      }
    }
  }
  if (typeof data?.pid === 'string' && data.pid) return data.pid
  return null
}

function parseUploadJson(text: string): unknown {
  const start = text.indexOf('{')
  const end = text.lastIndexOf('}')
  if (start < 0 || end < start) throw new Error('图床上传返回格式异常')
  return JSON.parse(text.slice(start, end + 1)) as unknown
}

/** 图片在内容脚本内算好 MD5/CRC32，再由此处携带登录 Cookie 上传到微博图床。 */
export async function handleWeiboImageUpload(
  message: WeiboImageUploadMessage,
): Promise<WeiboImageUploadResponse> {
  if (!message.uid || !/^\d+$/.test(message.uid)) return { ok: false, error: '请先登录微博' }
  if (!message.base64 || message.base64.length > 30 * 1024 * 1024) {
    return { ok: false, error: '图片大小不合法' }
  }
  let binary: Uint8Array
  try {
    const binaryString = atob(message.base64)
    binary = new Uint8Array(new ArrayBuffer(binaryString.length))
    for (let i = 0; i < binaryString.length; i++) binary[i] = binaryString.charCodeAt(i)
  } catch {
    return { ok: false, error: '图片数据解析失败' }
  }

  const xsrf = await browser.cookies.get({ url: 'https://weibo.com', name: 'XSRF-TOKEN' })
  const headers: Record<string, string> = {
    Accept: 'application/json, text/plain, */*',
    'Content-Type': message.contentType || 'application/octet-stream',
    ...(xsrf?.value ? { 'x-xsrf-token': xsrf.value } : {}),
  }

  // 新版二进制上传（带 CRC32 + MD5 校验）。
  try {
    const query = new URLSearchParams({
      file_source: '1',
      cs: message.crc32,
      ent: 'miniblog',
      appid: '339644097',
      uid: message.uid,
      raw_md5: message.md5,
      ori: '1',
      mpos: '0',
      print_mark: '0',
      nick: message.nick || '',
      pri: '0',
      request_id: String(Date.now()),
      file_size: String(binary.byteLength),
    })
    const response = await fetch(`https://picupload.weibo.com/interface/upload.php?${query}`, {
      method: 'POST',
      credentials: 'include',
      headers,
      body: binary.buffer as ArrayBuffer,
    })
    if (response.ok) {
      const text = await response.text()
      const json = parseUploadJson(text)
      const pid = extractUploadedPid(json)
      if (pid) return { ok: true, pid }
    }
  } catch {
    // 旧版图床接口作为兼容回退。
  }

  try {
    const mime = encodeURIComponent(message.contentType || 'image/jpeg')
    const legacy = `https://picupload.weibo.com/interface/pic_upload.php?mime=${mime}&data=base64&url=0&markpos=0&logo=&nick=0&marks=0&app=miniblog`
    const response = await fetch(legacy, {
      method: 'POST',
      credentials: 'include',
      headers: {
        ...headers,
        'Content-Type': 'application/x-www-form-urlencoded; charset=UTF-8',
      },
      body: `b64_data=${encodeURIComponent(message.base64)}`,
    })
    if (!response.ok) return { ok: false, error: `图片上传失败（${response.status}）` }
    const json = parseUploadJson(await response.text())
    const pid = extractUploadedPid(json)
    if (pid) return { ok: true, pid }
    return { ok: false, error: '图片上传失败，请稍后重试' }
  } catch (error) {
    return {
      ok: false,
      error: error instanceof Error ? error.message : '图片上传失败',
    }
  }
}
