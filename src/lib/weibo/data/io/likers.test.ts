import { beforeEach, describe, expect, it, vi } from 'vitest'

const { mweiboFetchMock } = vi.hoisted(() => ({ mweiboFetchMock: vi.fn() }))

vi.mock('@/lib/weibo/services/m-weibo-client', () => ({
  mweiboFetch: mweiboFetchMock,
}))

import { loadStatusLikers } from '@/lib/weibo/data/io/likers'

describe('loadStatusLikers', () => {
  beforeEach(() => {
    mweiboFetchMock.mockReset()
  })

  it('normalizes liker rows and detects further pages', async () => {
    mweiboFetchMock.mockResolvedValue({
      ok: 1,
      data: {
        total_number: 45,
        data: [
          {
            id: 1,
            user: {
              id: 42,
              screen_name: 'Alice',
              avatar_hd: 'https://example.com/a.jpg',
              verified: true,
            },
          },
          {
            id: 2,
            user: { idstr: 'u-2', name: 'Bob', verified_type: 0 },
          },
        ],
      },
    })

    await expect(loadStatusLikers('501', 1, 2)).resolves.toEqual({
      items: [
        {
          id: '42',
          name: 'Alice',
          avatarUrl: 'https://example.com/a.jpg',
          verified: true,
        },
        {
          id: 'u-2',
          name: 'Bob',
          avatarUrl: null,
          verified: true,
        },
      ],
      total: 45,
      page: 1,
      hasMore: true,
    })
    const url = new URL(mweiboFetchMock.mock.calls[0]?.[0] as string)
    expect(url.pathname).toBe('/api/attitudes/show')
    expect(url.searchParams.get('id')).toBe('501')
    expect(url.searchParams.get('page')).toBe('1')
  })

  it('treats the explicit empty payload as an empty list', async () => {
    mweiboFetchMock.mockResolvedValue({ ok: 0, msg: '还没有人赞过' })
    await expect(loadStatusLikers('501')).resolves.toEqual({
      items: [],
      total: 0,
      page: 1,
      hasMore: false,
    })
  })

  it('surfaces API errors so the dialog can offer a retry', async () => {
    mweiboFetchMock.mockResolvedValue({ ok: -100, msg: '就先到这里吧' })
    await expect(loadStatusLikers('501')).rejects.toThrow('就先到这里吧')
  })
})
