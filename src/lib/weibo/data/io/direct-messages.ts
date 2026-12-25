import type { DirectMessageNotification, NotificationsPage } from '@/lib/weibo/models/notification'
import { mweiboFetch } from '@/lib/weibo/services/m-weibo-client'

type UnknownRecord = Record<string, unknown>

const DM_CONTACTS_URL =
  'https://api.weibo.com/webim/2/direct_messages/contacts.json?special_source=3&add_virtual_user=3,4&is_include_group=0&need_back=0,0&is_include_folder=1&count=50&source=209678993'

function asRecord(value: unknown): UnknownRecord | null {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
    ? (value as UnknownRecord)
    : null
}

function textField(record: UnknownRecord, keys: string[]): string {
  for (const key of keys) {
    const value = record[key]
    if (typeof value === 'string' && value.trim()) return value.trim()
    if (typeof value === 'number' && Number.isFinite(value)) return String(value)
  }
  return ''
}

function looksLikeMessage(record: UnknownRecord): boolean {
  return Boolean(
    textField(record, [
      'text',
      'text_raw',
      'content',
      'message',
      'msg',
      'body',
      'last_message',
      'last_msg',
      'latest_message',
      'message_text',
      'id',
      'idstr',
      'mid',
    ]),
  )
}

/** Weibo has changed this payload shape several times; find the message array without relying on one wrapper. */
export function findDirectMessageEntries(payload: unknown): UnknownRecord[] {
  const root = asRecord(payload)
  if (!root) return []

  const preferredKeys = [
    'dm_list',
    'direct_messages',
    'recent_messages',
    'messages',
    'msg_list',
    'conversations',
    'conversation_list',
    'contacts',
    'list',
    'items',
  ]
  const seen = new Set<unknown>()
  const queue: Array<{ value: unknown; depth: number }> = [{ value: root, depth: 0 }]

  while (queue.length > 0) {
    const { value, depth } = queue.shift()!
    if (depth > 6 || value === null || typeof value !== 'object' || seen.has(value)) continue
    seen.add(value)

    if (Array.isArray(value)) {
      const records = value.map(asRecord).filter((item): item is UnknownRecord => item !== null)
      const messages = records.filter(looksLikeMessage)
      if (messages.length > 0) return messages
      // A list of conversation objects can wrap the latest message in `last_message` etc.
      const wrapped = records.filter((record) =>
        ['last_message', 'last_msg', 'latest_message', 'message', 'lastMessage'].some((key) =>
          asRecord(record[key]),
        ),
      )
      if (wrapped.length > 0) return wrapped
      continue
    }

    const record = value as UnknownRecord
    for (const key of preferredKeys) {
      const child = record[key]
      if (child !== undefined) queue.push({ value: child, depth: depth + 1 })
    }
    for (const [key, child] of Object.entries(record)) {
      if (preferredKeys.includes(key)) continue
      if (child && typeof child === 'object') queue.push({ value: child, depth: depth + 1 })
    }
  }
  return []
}

function adaptDmUser(raw: unknown): DirectMessageNotification['user'] {
  const record = asRecord(raw) ?? {}
  const id = textField(record, ['idstr', 'id', 'uid', 'user_id', 'userId']) || '0'
  const name =
    textField(record, [
      'screen_name',
      'name',
      'nickname',
      'nick',
      'user_name',
      'userName',
      'remark',
    ]) || '微博用户'
  const avatar =
    textField(record, [
      'profile_image_url',
      'avatar_large',
      'avatar_hd',
      'avatar_url',
      'avatar',
      'portrait',
      'head_url',
    ]) || null
  return {
    id,
    name,
    avatarUrl: avatar ?? undefined,
    verified: record.verified === true || record.verified === 1,
  } as DirectMessageNotification['user']
}

function formatCreatedAt(raw: unknown): string {
  if (typeof raw === 'string' && raw.trim()) {
    const trimmed = raw.trim()
    if (/^\d{10,13}$/.test(trimmed)) return formatCreatedAt(Number(trimmed))
    // WebIM contacts use RFC-like timestamps:
    // "Thu Dec 24 19:16:35 +0800 2026". Date.parse handles them, while the
    // old adapter showed the raw server string in every private-message row.
    const parsed = Date.parse(trimmed)
    if (Number.isFinite(parsed)) return formatCreatedAt(parsed)
    return trimmed
  }
  if (typeof raw !== 'number' || !Number.isFinite(raw)) return ''
  const ms = raw < 10_000_000_000 ? raw * 1000 : raw
  const date = new Date(ms)
  if (Number.isNaN(date.getTime())) return ''
  const now = Date.now()
  const diff = Math.max(0, now - ms)
  if (diff < 60_000) return '刚刚'
  if (diff < 3_600_000) return `${Math.floor(diff / 60_000)} 分钟前`
  if (diff < 86_400_000) return `${Math.floor(diff / 3_600_000)} 小时前`
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${date.getMonth() + 1}-${pad(date.getDate())} ${pad(date.getHours())}:${pad(date.getMinutes())}`
}

function pickDmSender(item: UnknownRecord, myUid?: string): unknown {
  const sender = item.sender ?? item.from_user ?? item.fromUser ?? item.user ?? item.user_info
  const recipient = item.recipient ?? item.to_user ?? item.receiver ?? item.to_user_info
  const senderRecord = asRecord(sender)
  const senderId = senderRecord ? textField(senderRecord, ['idstr', 'id', 'uid']) : ''
  if (myUid && senderId && senderId === myUid && recipient) return recipient
  return sender ?? recipient ?? item.sender_info ?? item.contact ?? item.user
}

export function adaptDirectMessagesResponse(payload: unknown, myUid?: string): NotificationsPage {
  const root = asRecord(payload)
  const entries = findDirectMessageEntries(payload)
  const items: DirectMessageNotification[] = []
  const seenIds = new Set<string>()

  const contactsPayload = Array.isArray(root?.contacts)
  entries.forEach((item, index) => {
    // contacts.json mixes people (type 1), group chats (type 2) and system
    // notification folders (type 12). The 私信 list should only contain chats.
    if (contactsPayload && asRecord(item.user)?.type === 12) return
    const wrapped = asRecord(
      item.last_message ?? item.last_msg ?? item.latest_message ?? item.message ?? item.lastMessage,
    )
    const message = wrapped ? { ...item, ...wrapped } : item
    const userRaw = pickDmSender(message, myUid) ?? pickDmSender(item, myUid)
    const user = adaptDmUser(userRaw)
    const text = textField(message, [
      'text',
      'text_raw',
      'content',
      'message',
      'msg',
      'body',
      'message_text',
    ])
    const rawId =
      textField(message, ['idstr', 'mid', 'id', 'msg_id', 'message_id', 'conversation_id']) ||
      textField(item, ['conversation_id', 'idstr', 'id', 'uid', 'user_id'])
    const idBase = rawId || `${user.id}-${text.slice(0, 24)}-${index}`
    let id = `dm-${idBase}`
    let suffix = 1
    while (seenIds.has(id)) id = `dm-${idBase}-${suffix++}`
    seenIds.add(id)

    const createdAtLabel = formatCreatedAt(
      message.created_at ?? message.createdAt ?? message.timestamp ?? message.time ?? message.date,
    )
    const unread = Number(
      message.unread ?? message.unread_count ?? item.unread_count ?? item.unread,
    )
    const contactRecord = asRecord(item.user)
    const conversationType = contactsPayload && contactRecord?.type === 2 ? 'group' : 'user'
    const conversationId =
      conversationType === 'group'
        ? textField(item, ['idstr', 'id', 'conversation_id']) || user.id
        : user.id
    items.push({
      kind: 'dm',
      id,
      text: text || '（图片或表情消息）',
      user,
      createdAtLabel,
      source: textField(message, ['source', 'from_source']) || '私信',
      unread: Number.isFinite(unread) ? unread : 0,
      conversationId,
      conversationType,
    })
    if (contactsPayload && asRecord(item.user)?.type === 2) {
      const last = items[items.length - 1]
      if (last) last.source = '群聊'
    }
  })

  const data = asRecord(root?.data)
  const nextCursorValue = data?.next_cursor ?? root?.next_cursor
  return {
    items,
    nextCursor: typeof nextCursorValue === 'string' && nextCursorValue ? nextCursorValue : null,
  }
}

export async function loadDirectMessages(cursor?: string | null): Promise<NotificationsPage> {
  if (cursor) {
    // contacts.json is the latest 50 conversations; it has no page-through contract.
    return { items: [], nextCursor: null }
  }
  const payload = await mweiboFetch<unknown>(`${DM_CONTACTS_URL}&t=${Date.now()}`)
  const root = asRecord(payload)
  if (root && (root.error_code || root.error || root.msg === '服务异常')) {
    const code = textField(root, ['error_code', 'errno'])
    const detail = textField(root, ['error', 'msg', 'message']) || '私信加载失败'
    throw new Error(code ? `WebIM ${code}：${detail}` : detail)
  }
  return adaptDirectMessagesResponse(payload)
}

/**
 * 清除单个会话的未读计数。使用微博 WebIM 自身调用的接口与参数：
 * 单聊 set_unread_count（type=2），群聊 groupchat/clear_unread。
 */
export async function clearDirectMessageUnread(
  item: Pick<DirectMessageNotification, 'conversationId' | 'conversationType'>,
): Promise<void> {
  const id = item.conversationId?.trim()
  if (!id) throw new Error('缺少会话标识，无法标记已读')
  const isGroup = item.conversationType === 'group'
  const url = isGroup
    ? 'https://api.weibo.com/webim/groupchat/clear_unread.json'
    : 'https://api.weibo.com/webim/2/direct_messages/set_unread_count.json'
  const body: Record<string, string> = isGroup
    ? { id, source: '209678993' }
    : { type: '2', is_folder: '1', uid: id, source: '209678993' }
  const payload = await mweiboFetch<UnknownRecord>(url, { method: 'POST', body })
  const code = payload.error_code ?? payload.error ?? payload.errno
  if (code || payload.msg === '服务异常' || payload.ok === 0) {
    const detail = textField(payload, ['msg', 'message', 'error']) || '标记已读失败'
    throw new Error(
      typeof code === 'string' || typeof code === 'number' ? `${code}：${detail}` : detail,
    )
  }
}

/** 逐个标记未读会话，串行并留出间隔，避免瞬时并发触发 WebIM 限频。 */
export async function markAllDirectMessagesRead(items: DirectMessageNotification[]): Promise<{
  cleared: number
  total: number
  failed: number
  unreadCleared: number
  clearedIds: string[]
}> {
  const targets = items
    .filter((item) => (item.unread ?? 0) > 0)
    .slice(0, 50)
    .sort(
      (a, b) => (a.conversationType === 'group' ? 1 : 0) - (b.conversationType === 'group' ? 1 : 0),
    )
  let cleared = 0
  let failed = 0
  let unreadCleared = 0
  const clearedIds: string[] = []
  for (const [index, item] of targets.entries()) {
    try {
      await clearDirectMessageUnread(item)
      cleared += 1
      unreadCleared += item.unread ?? 0
      clearedIds.push(item.id)
    } catch {
      failed += 1
    }
    if (index < targets.length - 1) {
      await new Promise((resolve) => setTimeout(resolve, 140))
    }
  }
  return { cleared, total: targets.length, failed, unreadCleared, clearedIds }
}
