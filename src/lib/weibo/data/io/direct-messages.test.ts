import { beforeEach, describe, expect, it, vi } from 'vitest'

const { mweiboFetchMock } = vi.hoisted(() => ({ mweiboFetchMock: vi.fn() }))
vi.mock('@/lib/weibo/services/m-weibo-client', () => ({ mweiboFetch: mweiboFetchMock }))
import {
  adaptDirectMessagesResponse,
  clearDirectMessageUnread,
  findDirectMessageEntries,
  markAllDirectMessagesRead,
} from '@/lib/weibo/data/io/direct-messages'
import type { DirectMessageNotification } from '@/lib/weibo/models/notification'

describe('direct message adapter', () => {
  beforeEach(() => mweiboFetchMock.mockReset())
  it('finds and adapts recent_messages from the WebIM payload', () => {
    const payload = {
      data: {
        recent_messages: [
          {
            id: 101,
            text: '晚上一起吃饭吗？',
            created_at: 1_700_000_000,
            unread: 2,
            sender: {
              idstr: '88',
              screen_name: '小明',
              profile_image_url: 'https://tvax1.sinaimg.cn/avatar.jpg',
            },
          },
        ],
      },
    }
    expect(findDirectMessageEntries(payload)).toHaveLength(1)
    const page = adaptDirectMessagesResponse(payload, '1')
    expect(page.items).toHaveLength(1)
    expect(page.items[0]).toMatchObject({
      kind: 'dm',
      id: 'dm-101',
      text: '晚上一起吃饭吗？',
      unread: 2,
      user: {
        id: '88',
        name: '小明',
        avatarUrl: 'https://tvax1.sinaimg.cn/avatar.jpg',
      },
    })
    expect(page.items[0]?.createdAtLabel).toBeTruthy()
    expect(page.nextCursor).toBeNull()
  })

  it('supports conversation wrappers with last_message and lists', () => {
    const payload = {
      data: {
        conversations: [
          {
            conversation_id: 'c-9',
            user: { id: '7', nickname: '小红', avatar: 'https://example.com/a.png' },
            last_message: { text: '收到啦', timestamp: 1_700_000_000_000 },
          },
        ],
      },
    }
    const page = adaptDirectMessagesResponse(payload)
    expect(page.items[0]).toMatchObject({
      kind: 'dm',
      id: 'dm-c-9',
      text: '收到啦',
      user: { id: '7', name: '小红', avatarUrl: 'https://example.com/a.png' },
    })
  })

  it('uses the recipient as the visible conversation partner when I sent the last message', () => {
    const page = adaptDirectMessagesResponse(
      {
        dm_list: [
          {
            id: '5',
            text: '明天见',
            sender: { id: 'me', screen_name: '我' },
            recipient: { id: 'friend', screen_name: '朋友' },
          },
        ],
      },
      'me',
    )
    expect(page.items[0]?.user).toMatchObject({ id: 'friend', name: '朋友' })
  })

  it('adapts real WebIM contacts.json entries, formats RFC dates and skips system folders', () => {
    const payload = {
      totalNumber: 4,
      next_cursor: 0,
      contacts: [
        {
          unread_count: 3,
          user: {
            idstr: '7001',
            type: 1,
            name: '真实联系人',
            profile_image_url: 'https://tvax.example/a.jpg',
            verified: true,
          },
          message: {
            idstr: 'mid-1',
            created_at: 'Thu Dec 24 19:16:35 +0800 2026',
            text: '今晚一起吃饭吗 [微笑]',
            sender_screen_name: '对方',
          },
        },
        {
          unread_count: 5,
          user: {
            idstr: '8001',
            type: 2,
            name: '测试群聊',
            profile_image_url: 'https://tvax.example/g.jpg',
          },
          message: { idstr: 'mid-2', created_at: 'Thu Dec 24 18:00:00 +0800 2026', text: '[图片]' },
        },
        {
          unread_count: 9,
          user: { idstr: '9001', type: 12, name: '系统通知' },
          message: {
            idstr: 'mid-3',
            created_at: 'Wed Dec 23 20:28:16 +0800 2026',
            text: '系统消息',
          },
        },
      ],
    }
    const page = adaptDirectMessagesResponse(payload)
    expect(page.items).toHaveLength(2)
    expect(page.items[0]).toMatchObject({
      id: 'dm-mid-1',
      text: '今晚一起吃饭吗 [微笑]',
      source: '私信',
      unread: 3,
      user: {
        id: '7001',
        name: '真实联系人',
        verified: true,
        avatarUrl: 'https://tvax.example/a.jpg',
      },
    })
    expect(page.items[0]?.createdAtLabel).not.toContain('Thu Dec')
    expect(page.items[1]).toMatchObject({ source: '群聊', unread: 5, text: '[图片]' })
    expect(page.items.some((item) => item.user.name === '系统通知')).toBe(false)
    expect(page.nextCursor).toBeNull()
  })

  it('normalizes arrays nested under data.band_list and returns an empty page for unknown payloads', () => {
    expect(findDirectMessageEntries({ data: { band_list: [] } })).toEqual([])
    expect(adaptDirectMessagesResponse(null).items).toEqual([])
    expect(
      adaptDirectMessagesResponse({ data: { msg_list: [{ text: 'hi', user: { id: 3 } }] } })
        .items[0],
    ).toMatchObject({
      text: 'hi',
      user: { id: '3', name: '微博用户' },
    })
  })
})

describe('direct message read state', () => {
  it('uses the official WebIM form for direct and group conversations', async () => {
    mweiboFetchMock.mockResolvedValue({ result: true })

    await clearDirectMessageUnread({ conversationId: '7001', conversationType: 'user' })
    expect(mweiboFetchMock.mock.calls[0]?.[0]).toBe(
      'https://api.weibo.com/webim/2/direct_messages/set_unread_count.json',
    )
    expect(mweiboFetchMock.mock.calls[0]?.[1]).toEqual({
      method: 'POST',
      body: { type: '2', is_folder: '1', uid: '7001', source: '209678993' },
    })

    await clearDirectMessageUnread({ conversationId: 'g-9', conversationType: 'group' })
    expect(mweiboFetchMock.mock.calls[1]?.[0]).toBe(
      'https://api.weibo.com/webim/groupchat/clear_unread.json',
    )
    expect(mweiboFetchMock.mock.calls[1]?.[1]).toEqual({
      method: 'POST',
      body: { id: 'g-9', source: '209678993' },
    })
  })

  it('reports only conversations that were actually cleared', async () => {
    mweiboFetchMock
      .mockResolvedValueOnce({ result: true })
      .mockRejectedValueOnce(new Error('network'))
    const items = [
      { kind: 'dm', id: 'dm-a', conversationId: 'a', conversationType: 'user', unread: 2 },
      { kind: 'dm', id: 'dm-b', conversationId: 'b', conversationType: 'user', unread: 3 },
    ] as DirectMessageNotification[]

    const result = await markAllDirectMessagesRead(items)
    expect(result).toMatchObject({
      cleared: 1,
      total: 2,
      failed: 1,
      unreadCleared: 2,
      clearedIds: ['dm-a'],
    })
  })
})
