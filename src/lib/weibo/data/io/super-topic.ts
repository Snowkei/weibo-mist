import type { SuperTopicItem, SuperTopicPage } from '@/lib/weibo/models/super-topic'
import { wbGet, wbPostForm } from '@/lib/weibo/services/client'
import { WEIBO_ENDPOINTS } from '@/lib/weibo/services/endpoints'
import { normalizeSafeExternalUrl } from '@/lib/weibo/utils/safe-url'

const DESKTOP_UA =
  'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36'
const SUPER_TOPIC_ID_PATTERN = /^[0-9a-zA-Z_-]{6,128}$/

export interface SuperTopicPayloadItem {
  title?: unknown
  content1?: unknown
  content2?: unknown
  link?: unknown
  pic?: unknown
  oid?: unknown
  topic_name?: unknown
  status_count?: unknown
  follow_count?: unknown
  intro?: unknown
  is_sign?: unknown
  sign_status?: unknown
  check_in?: unknown
  sign_in?: unknown
  is_checked?: unknown
  is_checkin?: unknown
  sign_btn_text?: unknown
  button?: { name?: unknown }
}

export interface SuperTopicPayload {
  ok?: unknown
  data?: {
    name?: unknown
    list?: SuperTopicPayloadItem[]
    total_number?: unknown
    max_page?: unknown
  }
}

function asString(value: unknown): string {
  return typeof value === 'string' ? value : ''
}

function asNumber(value: unknown): number {
  return typeof value === 'number' && Number.isFinite(value) ? value : 0
}

function isCheckedFlag(value: unknown): boolean {
  return value === true || value === 1 || value === '1'
}

function isAlreadyCheckedInText(text: string): boolean {
  return /已签|已经签|签过|重复签到/.test(text)
}

/** 保留真实超话 page_id，过滤异常值，避免把任意字符串带入签到接口。 */
export function normalizeSuperTopicId(rawOid: unknown, link: unknown): string {
  let id = asString(rawOid)
    .trim()
    .replace(/^1022:/, '')
  if (!SUPER_TOPIC_ID_PATTERN.test(id)) {
    const safeLink = normalizeSafeExternalUrl(asString(link))
    if (safeLink) {
      try {
        const pathname = new URL(safeLink).pathname
        const match = pathname.match(/\/p\/([0-9a-zA-Z_-]{6,128})(?:\/|$)/)
        id = match?.[1] ?? ''
      } catch {
        id = ''
      }
    } else {
      id = ''
    }
  }
  return SUPER_TOPIC_ID_PATTERN.test(id) ? id : ''
}

export function adaptSuperTopicResponse(payload: SuperTopicPayload): SuperTopicPage {
  const list = payload.data?.list ?? []

  return {
    name: asString(payload.data?.name) || '我关注的超话',
    totalNumber: asNumber(payload.data?.total_number),
    items: list.map((item) => {
      const intro = asString(item.intro) || asString(item.content1)
      const link = normalizeSafeExternalUrl(asString(item.link)) ?? ''
      const checkedText = [item.sign_btn_text, item.button?.name].map(asString).join(' ')
      return {
        id: normalizeSuperTopicId(item.oid, item.link),
        title: asString(item.title),
        intro,
        fansText: asString(item.content2),
        link,
        pic: asString(item.pic),
        oid: asString(item.oid),
        topicName: asString(item.topic_name) || asString(item.title),
        statusCount: asNumber(item.status_count),
        followCount: asNumber(item.follow_count),
        checkedInToday:
          isCheckedFlag(item.is_sign) ||
          isCheckedFlag(item.sign_status) ||
          isCheckedFlag(item.check_in) ||
          isCheckedFlag(item.sign_in) ||
          isCheckedFlag(item.is_checked) ||
          isCheckedFlag(item.is_checkin) ||
          isAlreadyCheckedInText(checkedText),
      } satisfies SuperTopicItem
    }),
  }
}

/** 桌面端超话页状态接口是否表示“今日已签到”。 */
export function isSuperTopicCheckedInPayload(payload: unknown): boolean {
  const check = (value: unknown): boolean => {
    if (!value || typeof value !== 'object') return false
    const record = value as Record<string, unknown>
    return (
      isCheckedFlag(record.is_checked) ||
      isCheckedFlag(record.is_sign) ||
      isCheckedFlag(record.sign_status) ||
      isAlreadyCheckedInText(asString(record.sign_btn_text))
    )
  }
  if (!payload || typeof payload !== 'object') return false
  const root = payload as Record<string, unknown>
  return check(root) || check(root.data)
}

export type SuperTopicCheckInResult =
  | { kind: 'success'; message: string }
  | { kind: 'already'; message: string }
  | { kind: 'verify'; message: string }
  | { kind: 'auth'; message: string }
  | { kind: 'limited'; message: string }
  | { kind: 'failed'; message: string }

const RISK_VERIFY_CODES = new Set(['20034', '388000', '-1005', '-1007'])

function normalizeRiskText(text: string): boolean {
  return /验证|滑块|风控|安全校验|操作频繁|请求过于频繁|稍后再试|请稍后|verify|captcha/i.test(text)
}

/** 解析桌面端 `ajax_proxy/chaohua/page/checkin` 单次响应，不推断、不自动重试。 */
export function parseSuperTopicCheckInResponse(payload: unknown): SuperTopicCheckInResult {
  if (!payload || typeof payload !== 'object') {
    return { kind: 'failed', message: '签到返回内容异常' }
  }
  const root = payload as Record<string, unknown>
  const data = (root.data && typeof root.data === 'object' ? root.data : {}) as Record<
    string,
    unknown
  >
  const code = String(root.code ?? root.errno ?? '').trim()
  const ok = root.ok
  const msg = [root.msg, root.errmsg, root.message].map(asString).find(Boolean) ?? ''
  const detail =
    [data.alert_title, data.tipMessage, data.toast_msg, data.tip_msg, root.title, root.sub_title]
      .map(asString)
      .find(Boolean) ?? msg
  const text = `${detail} ${msg}`.trim()
  const scheme = asString(root.scheme) || asString(data.scheme)

  if (code === '100003' || ok === -100 || text.includes('请先登录')) {
    return { kind: 'auth', message: '登录状态已失效，请重新登录微博' }
  }
  if (code === '382004' || isAlreadyCheckedInText(text)) {
    return { kind: 'already', message: detail || '今天已签到' }
  }
  if (RISK_VERIFY_CODES.has(code) || normalizeRiskText(text) || scheme) {
    return { kind: 'verify', message: detail || '微博要求完成安全验证，已停止自动签到' }
  }
  if (code === '100000' || ok === 1 || ok === '1' || root.result === true) {
    return { kind: 'success', message: detail || '签到成功' }
  }
  if (code === '382006') {
    return { kind: 'limited', message: detail || '当前超话签到受限' }
  }
  return { kind: 'failed', message: detail || msg || '签到失败' }
}

function resultFromError(error: unknown): SuperTopicCheckInResult {
  const message = error instanceof Error ? error.message : '签到失败，请稍后重试'
  if (isAlreadyCheckedInText(message)) return { kind: 'already', message }
  if (/HTTP\s*(401|403|432)|登录.*失效|未登录|unauthorized/i.test(message)) {
    return { kind: 'auth', message: '登录状态已失效，请重新登录微博' }
  }
  if (/HTTP\s*(418|429)|频率|频繁|风控|限流|too many/i.test(message)) {
    return { kind: 'limited', message: '微博提示操作频繁，已停止签到，请稍后再试' }
  }
  if (normalizeRiskText(message)) {
    return { kind: 'verify', message: '微博要求完成安全验证，已停止自动签到' }
  }
  return { kind: 'failed', message }
}

export function superTopicCheckInForm(pageId: string): Record<string, string> {
  return {
    scene_id: 'pc_checkin',
    page_id: pageId,
    timezone: 'Asia/Shanghai',
    lang: 'zh-cn',
    plat: 'MacIntel',
    ua: DESKTOP_UA,
  }
}

/** 只读查询：签到前确认是否已签，避免重复请求。 */
export async function loadSuperTopicCheckInState(pageId: string): Promise<boolean> {
  const id = normalizeSuperTopicId(pageId, '')
  if (!id) throw new Error('无效的超话编号')
  const payload = await wbGet<unknown>(WEIBO_ENDPOINTS.superTopicExtend, {
    page_id: id,
    show_recommend: '1',
  })
  return isSuperTopicCheckedInPayload(payload)
}

/**
 * 对单个超话执行一次保守签到：
 * 先查询今日状态 → 未签才 POST 一次 → 风控/验证/限流立即停止，不重试、不绕过验证。
 */
export async function checkInSuperTopicOnce(pageId: string): Promise<SuperTopicCheckInResult> {
  const id = normalizeSuperTopicId(pageId, '')
  if (!id) return { kind: 'failed', message: '无效的超话编号' }
  try {
    const checkedIn = await loadSuperTopicCheckInState(id)
    if (checkedIn) return { kind: 'already', message: '今天已签到' }
    const response = await wbPostForm<unknown>(
      WEIBO_ENDPOINTS.superTopicCheckIn,
      superTopicCheckInForm(id),
    )
    return parseSuperTopicCheckInResponse(response)
  } catch (error) {
    return resultFromError(error)
  }
}

export interface SuperTopicCheckInOutcome {
  id: string
  title: string
  result: SuperTopicCheckInResult
}

export interface SuperTopicCheckInBatchOptions {
  /** 每次写操作之间至少等待的毫秒数；默认 1800ms，降低短时间集中请求。 */
  delayMs?: number
  /** 单次最多处理的未签到超话数；默认 30。 */
  maxTopics?: number
  signal?: AbortSignal
  onProgress?: (outcome: SuperTopicCheckInOutcome, processed: number, total: number) => void
  wait?: (ms: number, signal?: AbortSignal) => Promise<void>
}

export interface SuperTopicCheckInBatchSummary {
  outcomes: SuperTopicCheckInOutcome[]
  checked: number
  already: number
  failed: number
  skipped: number
  stopped: boolean
  stopReason?: string
}

function waitWithAbort(ms: number, signal?: AbortSignal): Promise<void> {
  return new Promise((resolve) => {
    if (ms <= 0 || signal?.aborted) {
      resolve()
      return
    }
    const timer = setTimeout(resolve, ms)
    signal?.addEventListener(
      'abort',
      () => {
        clearTimeout(timer)
        resolve()
      },
      { once: true },
    )
  })
}

/**
 * 顺序签到并礼貌限速。不会并发请求；一旦遇到验证、登录失效或频率限制，
 * 立即停止整个批次，后续条目保留为 skipped，稍后由用户自己决定是否继续。
 */
export async function runSuperTopicCheckInBatch(
  items: Pick<SuperTopicItem, 'id' | 'title' | 'checkedInToday'>[],
  options: SuperTopicCheckInBatchOptions = {},
): Promise<SuperTopicCheckInBatchSummary> {
  const delayMs = Math.max(0, options.delayMs ?? 1800)
  const maxTopics = Math.max(1, options.maxTopics ?? 30)
  const wait = options.wait ?? waitWithAbort
  const unique = Array.from(
    new Map(items.filter((item) => item.id).map((item) => [item.id, item])).values(),
  )
  const outcomes: SuperTopicCheckInOutcome[] = []
  const pending = unique.filter((item) => !item.checkedInToday).slice(0, maxTopics)
  let stopped = false
  let stopReason: string | undefined
  let checked = 0
  let already = 0
  let failed = 0

  for (let index = 0; index < pending.length; index += 1) {
    const item = pending[index]!
    if (options.signal?.aborted) {
      stopped = true
      stopReason = '已停止签到'
      break
    }
    if (index > 0 && delayMs > 0) {
      await wait(delayMs, options.signal)
      if (options.signal?.aborted) {
        stopped = true
        stopReason = '已停止签到'
        break
      }
    }
    const result = await checkInSuperTopicOnce(item.id)
    if (result.kind === 'success') {
      checked += 1
    } else if (result.kind === 'already') {
      already += 1
    } else if (result.kind === 'failed' || result.kind === 'limited') {
      failed += 1
      if (result.kind === 'limited') {
        outcomes.push({ id: item.id, title: item.title, result })
        options.onProgress?.(outcomes.at(-1)!, outcomes.length, pending.length)
        stopped = true
        stopReason = result.message
        break
      }
    } else {
      // 验证 / 登录失效：立即停止，不重试也不进入下一条。
      outcomes.push({ id: item.id, title: item.title, result })
      options.onProgress?.(outcomes.at(-1)!, outcomes.length, pending.length)
      stopped = true
      stopReason = result.message
      break
    }
    outcomes.push({ id: item.id, title: item.title, result })
    options.onProgress?.(outcomes.at(-1)!, outcomes.length, pending.length)
  }

  const preChecked = unique.filter((item) => item.checkedInToday)
  const skipped = unique.length - outcomes.length - preChecked.length
  return {
    outcomes,
    checked,
    already: already + preChecked.length,
    failed,
    skipped: Math.max(0, skipped),
    stopped,
    stopReason,
  }
}
