import { mweiboFetch } from '@/lib/weibo/services/m-weibo-client'

export interface StatusLiker {
  id: string
  name: string
  avatarUrl: string | null
  verified: boolean
}

export interface StatusLikersPage {
  items: StatusLiker[]
  total: number
  page: number
  hasMore: boolean
}

interface RawLikersPayload {
  ok?: number | string
  msg?: string
  data?: {
    max?: number
    total_number?: number
    data?: Array<{
      id?: number | string
      user?: {
        id?: number | string
        idstr?: string
        screen_name?: string
        name?: string
        profile_image_url?: string
        avatar_hd?: string
        avatar_large?: string
        verified?: boolean
        verified_type?: number
      }
    }> | null
  } | null
}

/** m 站点赞者接口可返回用户；网页端 likeShow 的 data 经常为空数组。 */
export async function loadStatusLikers(
  statusId: string,
  page = 1,
  limit = 20,
): Promise<StatusLikersPage> {
  const safePage = Math.max(1, Math.floor(page))
  const url = new URL('https://m.weibo.cn/api/attitudes/show')
  url.searchParams.set('id', statusId)
  url.searchParams.set('page', String(safePage))
  const payload = await mweiboFetch<RawLikersPayload>(url.toString())
  const numericOk = Number(payload?.ok)
  // 空列表约定：{ ok: 0, msg: '还没有人赞过' }，响应没有 data。
  if (numericOk === 0) {
    return { items: [], total: 0, page: safePage, hasMore: false }
  }
  if (numericOk !== 1) {
    throw new Error(payload?.msg?.trim() || '暂时无法读取点赞用户')
  }
  const rows = Array.isArray(payload.data?.data) ? payload.data.data : []
  const items = rows.flatMap((row): StatusLiker[] => {
    const user = row.user
    const id = String(user?.idstr ?? user?.id ?? '')
    const name = (user?.screen_name ?? user?.name ?? '').trim()
    if (!id || !name) return []
    return [
      {
        id,
        name,
        avatarUrl: user?.avatar_hd || user?.avatar_large || user?.profile_image_url || null,
        verified: Boolean(
          user?.verified || (user?.verified_type !== undefined && user.verified_type >= 0),
        ),
      },
    ]
  })
  const total = Math.max(0, Number(payload.data?.total_number ?? items.length) || 0)
  return {
    items,
    total,
    page: safePage,
    hasMore: items.length > 0 && rows.length >= limit && safePage * limit < total,
  }
}
