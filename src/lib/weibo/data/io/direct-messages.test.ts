import { describe, expect, it } from 'vitest'

import {
  adaptDirectMessagesResponse,
  findDirectMessageEntries,
} from '@/lib/weibo/data/io/direct-messages'

describe('direct message adapter', () => {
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
