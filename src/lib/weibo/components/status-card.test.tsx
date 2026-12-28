import { QueryClient, QueryClientProvider, useQuery } from '@tanstack/react-query'
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { toast } from 'sonner'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { APP_SETTINGS_STORAGE_KEY } from '@/lib/app-settings'
import { getAppSettingsStore, resetAppSettingsStoreForTest } from '@/lib/app-settings-store'
import { GenImageDialogProvider } from '@/lib/weibo/components/gen-image-dialog-context'
import {
  DetailStatusCard,
  StatusCard,
  StatusCardHostProvider,
} from '@/lib/weibo/components/status-card'
import {
  cancelStatusLike,
  createFavorite,
  destroyFavorite,
  loadStatusLongText,
  setStatusLike,
} from '@/lib/weibo/data/weibo-data'
import type { FeedItem } from '@/lib/weibo/models/feed'

const loadStatusLongTextMock = vi.hoisted(() => vi.fn())
const loadStatusLikersMock = vi.hoisted(() => vi.fn())

vi.mock('sonner', () => ({
  toast: {
    success: vi.fn(),
    error: vi.fn(),
    info: vi.fn(),
    warning: vi.fn(),
    message: vi.fn(),
    loading: vi.fn(),
    dismiss: vi.fn(),
  },
}))

vi.mock('@/lib/weibo/data/io/likers', () => ({
  loadStatusLikers: loadStatusLikersMock,
}))

vi.mock('@/lib/weibo/data/weibo-data', async () => {
  const actual = await vi.importActual<typeof import('@/lib/weibo/data/weibo-data')>(
    '@/lib/weibo/data/weibo-data',
  )
  return {
    ...actual,
    loadStatusLongText: loadStatusLongTextMock,
    longTextQueryOptions: (mblogId: string | null, enabled: boolean) => ({
      queryKey: ['weibo', 'status', 'long-text', mblogId],
      queryFn: () => loadStatusLongTextMock(mblogId),
      enabled,
    }),
    setStatusLike: vi.fn().mockResolvedValue(undefined),
    cancelStatusLike: vi.fn().mockResolvedValue(undefined),
    createFavorite: vi.fn().mockResolvedValue(undefined),
    destroyFavorite: vi.fn().mockResolvedValue(undefined),
    deleteWeiboStatus: vi.fn().mockResolvedValue(undefined),
    loadFeedComments: vi.fn().mockResolvedValue({ items: [], totalNumber: 0 }),
  }
})

vi.mock('@/lib/weibo/hooks/use-font-settings', () => ({
  useFontSettings: () => ({
    textClassName: 'xb-status-text font-normal tracking-normal leading-relaxed font-sans',
  }),
}))

vi.mock('@/lib/weibo/components/gen-image-dialog-context', async () => {
  const actual = await vi.importActual<
    typeof import('@/lib/weibo/components/gen-image-dialog-context')
  >('@/lib/weibo/components/gen-image-dialog-context')
  return {
    ...actual,
    useGenImageDialog: () => ({
      openGenImage: vi.fn(),
      closeGenImage: vi.fn(),
      genImageItem: null,
    }),
  }
})

vi.mock('@/lib/weibo/app/page-runtime', () => ({
  usePageRuntime: () => ({ back: vi.fn() }),
  PageRuntimeProvider: ({ children }: { children: React.ReactNode }) => children,
}))

function createStatus(id: string, overrides: Partial<FeedItem> = {}): FeedItem {
  return {
    id,
    mblogId: `m${id}`,
    isLongText: false,
    text: `status ${id}`,
    createdAt: '2024-01-01',
    createdAtLabel: '今天',
    author: { id: `author-${id}`, name: `Author ${id}`, avatarUrl: null },
    stats: { likes: 1, comments: 2, reposts: 3 },
    images: [],
    media: null,
    regionName: '',
    source: '',
    ...overrides,
  }
}

function createDeferred() {
  let resolve!: () => void
  let reject!: (reason?: unknown) => void
  const promise = new Promise<void>((res, rej) => {
    resolve = () => res()
    reject = rej
  })
  return { promise, resolve, reject }
}

/** 订阅共享缓存的多副本列表：同一份数据渲染两张卡片，模拟多列同时展示同一条微博。 */
function StatusTimeline({ items }: { items: FeedItem[] }) {
  const query = useQuery({
    queryKey: ['weibo', 'timeline'],
    queryFn: () => ({ pages: [{ items }] }),
    initialData: { pages: [{ items }] },
    staleTime: Infinity,
  })

  return (
    <>
      {query.data.pages[0]?.items.map((item, index) => (
        <StatusCard key={index} status={item} index={index} />
      ))}
    </>
  )
}

function readTimeline(queryClient: QueryClient): FeedItem[] {
  return (
    queryClient.getQueryData<{ pages: Array<{ items: FeedItem[] }> }>(['weibo', 'timeline'])
      ?.pages[0]?.items ?? []
  )
}

describe('StatusCard module', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    vi.mocked(setStatusLike).mockReset().mockResolvedValue(undefined)
    vi.mocked(cancelStatusLike).mockReset().mockResolvedValue(undefined)
    vi.mocked(createFavorite).mockReset().mockResolvedValue(undefined)
    vi.mocked(destroyFavorite).mockReset().mockResolvedValue(undefined)
    Object.defineProperty(globalThis, 'browser', {
      writable: true,
      value: {
        storage: {
          local: {
            get: vi.fn(async () => ({})),
            set: vi.fn(async () => {}),
          },
        },
      },
    })
    resetAppSettingsStoreForTest()
    const store = getAppSettingsStore({
      get: async () => ({ [APP_SETTINGS_STORAGE_KEY]: undefined }),
      set: async () => {},
    })
    store.setState({
      ...store.getState(),
      isHydrated: true,
      feed: {
        ...getAppSettingsStore().getState().feed,
        feedInteractionMode: 'x',
        feedPrimaryActionOrder: ['comment', 'repost', 'like'],
        feedToolbarButtonIds: [],
        autoLoadLongText: false,
      },
    })
  })

  afterEach(() => cleanup())

  function renderCard(
    status: FeedItem,
    host: {
      openStatus: (item: FeedItem) => void
      composeStatus: (item: FeedItem, mode: 'comment' | 'repost') => void
    } = { openStatus: vi.fn(), composeStatus: vi.fn() },
    detail = false,
    index = 0,
  ) {
    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
    })
    render(
      <QueryClientProvider client={queryClient}>
        <MemoryRouter>
          <GenImageDialogProvider>
            <StatusCardHostProvider host={host}>
              {detail ? (
                <DetailStatusCard status={status} />
              ) : (
                <StatusCard status={status} index={index} />
              )}
            </StatusCardHostProvider>
          </GenImageDialogProvider>
        </MemoryRouter>
      </QueryClientProvider>,
    )
    return host
  }

  function renderTimeline(items: FeedItem[]) {
    const host = { openStatus: vi.fn(), composeStatus: vi.fn() }
    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
    })
    render(
      <QueryClientProvider client={queryClient}>
        <MemoryRouter>
          <GenImageDialogProvider>
            <StatusCardHostProvider host={host}>
              <StatusTimeline items={items} />
            </StatusCardHostProvider>
          </GenImageDialogProvider>
        </MemoryRouter>
      </QueryClientProvider>,
    )
    return { host, queryClient }
  }

  it('routes root body navigation through the host', () => {
    const host = { openStatus: vi.fn(), composeStatus: vi.fn() }
    const status = createStatus('root')
    renderCard(status, host)

    fireEvent.click(screen.getByTestId('status-card-body'))
    expect(host.openStatus).toHaveBeenCalledWith(expect.objectContaining({ id: 'root' }))
  })

  it('uses the quoted status as the navigation target', () => {
    const host = { openStatus: vi.fn(), composeStatus: vi.fn() }
    const quoted = createStatus('quoted')
    renderCard(createStatus('root', { retweetedStatus: quoted }), host)

    const quotedCard = screen.getAllByTestId('status-card-body')[1]!
    fireEvent.click(quotedCard)

    expect(host.openStatus).toHaveBeenCalledWith(expect.objectContaining({ id: 'quoted' }))
    expect(host.openStatus).not.toHaveBeenCalledWith(expect.objectContaining({ id: 'root' }))
    expect(quotedCard).toHaveClass('border-0', 'shadow-none', 'bg-muted/55')
    expect(screen.getAllByTestId('status-card-body')[0]).toHaveClass('border-x-0', 'bg-transparent')
  })

  it('keeps a detail status flush with the column', () => {
    renderCard(createStatus('root'), { openStatus: vi.fn(), composeStatus: vi.fn() }, true)
    expect(screen.getByTestId('status-card-body')).toHaveClass('border-x-0', 'bg-transparent')
  })

  it('caps the entrance stagger slot so later pages stay responsive', () => {
    renderCard(createStatus('late'), { openStatus: vi.fn(), composeStatus: vi.fn() }, false, 23)
    expect(screen.getByTestId('status-card-body').style.getPropertyValue('--mist-feed-index')).toBe(
      '7',
    )
  })

  it('composes against the action target', () => {
    const host = { openStatus: vi.fn(), composeStatus: vi.fn() }
    const status = createStatus('root')
    renderCard(status, host)

    fireEvent.click(screen.getByRole('button', { name: '回复微博，2 条评论' }))
    fireEvent.click(screen.getByRole('button', { name: '转发微博，3 次转发' }))

    expect(host.composeStatus).toHaveBeenNthCalledWith(
      1,
      expect.objectContaining({ id: 'root' }),
      'comment',
    )
    expect(host.composeStatus).toHaveBeenNthCalledWith(
      2,
      expect.objectContaining({ id: 'root' }),
      'repost',
    )
  })

  it('gives the primary action buttons a larger touch target', () => {
    renderCard(createStatus('root'))

    for (const label of ['回复微博，2 条评论', '转发微博，3 次转发', '点赞微博，1 次点赞']) {
      expect(screen.getByRole('button', { name: label })).toHaveClass('h-10')
    }
  })

  it('opens a quoted comment in Weibo mode without changing the root target', () => {
    getAppSettingsStore().setState({
      feed: { ...getAppSettingsStore().getState().feed, feedInteractionMode: 'weibo' },
    })
    const host = { openStatus: vi.fn(), composeStatus: vi.fn() }
    const quoted = createStatus('quoted')
    renderCard(createStatus('root', { retweetedStatus: quoted }), host)

    const quotedCard = screen.getAllByTestId('status-card-body')[1]!
    fireEvent.click(within(quotedCard).getByRole('button', { name: '回复微博，2 条评论' }))

    expect(host.openStatus).toHaveBeenCalledWith(expect.objectContaining({ id: 'quoted' }))
    expect(host.composeStatus).not.toHaveBeenCalled()
  })

  it('loads long text through the public data seam', async () => {
    vi.mocked(loadStatusLongText).mockResolvedValueOnce({ longTextContent: 'expanded body' })
    const status = createStatus('long', { isLongText: true, text: 'preview body' })
    renderCard(status)

    fireEvent.click(screen.getByRole('button', { name: '阅读全文' }))
    await waitFor(() => expect(screen.getByText('expanded body')).toBeInTheDocument())
    expect(loadStatusLongText).toHaveBeenCalledWith('mlong')
  })

  it('uses the public mutation seam for likes', async () => {
    renderCard(createStatus('like', { liked: false }))

    fireEvent.click(screen.getByRole('button', { name: '点赞微博，1 次点赞' }))
    await waitFor(() => expect(setStatusLike).toHaveBeenCalledWith('like'))
  })

  it('serializes rapid likes on two copies of one status into a single write', async () => {
    const gate = createDeferred()
    vi.mocked(setStatusLike).mockReturnValueOnce(gate.promise)
    const shared = createStatus('shared', {
      liked: false,
      stats: { likes: 1, comments: 2, reposts: 3 },
    })
    const { queryClient } = renderTimeline([shared, shared])

    const buttons = screen.getAllByRole('button', { name: '点赞微博，1 次点赞' })
    expect(buttons).toHaveLength(2)
    fireEvent.click(buttons[0]!)
    fireEvent.click(buttons[1]!)

    await waitFor(() => {
      expect(readTimeline(queryClient).map((item) => [item.liked, item.stats.likes])).toEqual([
        [true, 2],
        [true, 2],
      ])
    })
    // 第二次点击排队等待第一次写入落定；共享缓存已是目标态，不再重复请求
    expect(setStatusLike).toHaveBeenCalledTimes(1)
    expect(setStatusLike).toHaveBeenCalledWith('shared')
    expect(cancelStatusLike).not.toHaveBeenCalled()

    // 两个副本的 pending 状态都正确
    const pendingButtons = screen.getAllByRole('button', { name: '取消点赞，2 次点赞' })
    expect(pendingButtons).toHaveLength(2)
    for (const button of pendingButtons) {
      expect(button).toBeDisabled()
      expect(button).toHaveAttribute('aria-busy', 'true')
    }

    await act(async () => {
      gate.resolve()
    })

    await waitFor(() => {
      for (const button of screen.getAllByRole('button', { name: '取消点赞，2 次点赞' })) {
        expect(button).toBeEnabled()
        expect(button).not.toHaveAttribute('aria-busy')
      }
    })
    expect(setStatusLike).toHaveBeenCalledTimes(1)
    expect(readTimeline(queryClient).map((item) => [item.liked, item.stats.likes])).toEqual([
      [true, 2],
      [true, 2],
    ])

    // 落定后再点一次 → 取消点赞
    const unlikeGate = createDeferred()
    vi.mocked(cancelStatusLike).mockReturnValueOnce(unlikeGate.promise)
    fireEvent.click(screen.getAllByRole('button', { name: '取消点赞，2 次点赞' })[0]!)
    await waitFor(() => expect(cancelStatusLike).toHaveBeenCalledWith('shared'))
    await waitFor(() => {
      expect(readTimeline(queryClient).map((item) => [item.liked, item.stats.likes])).toEqual([
        [false, 1],
        [false, 1],
      ])
    })
    await act(async () => {
      unlikeGate.resolve()
    })
    await waitFor(() => {
      expect(screen.getAllByRole('button', { name: '点赞微博，1 次点赞' })).toHaveLength(2)
    })
    expect(setStatusLike).toHaveBeenCalledTimes(1)
    expect(cancelStatusLike).toHaveBeenCalledTimes(1)
  })

  it('serializes a like and an unlike clicked on copies in different states', async () => {
    const likeGate = createDeferred()
    vi.mocked(setStatusLike).mockReturnValueOnce(likeGate.promise)
    const unlikeGate = createDeferred()
    vi.mocked(cancelStatusLike).mockReturnValueOnce(unlikeGate.promise)

    const unlikedCopy = createStatus('shared', {
      liked: false,
      stats: { likes: 1, comments: 2, reposts: 3 },
    })
    const likedCopy = createStatus('shared', {
      liked: true,
      stats: { likes: 2, comments: 2, reposts: 3 },
    })
    const { queryClient } = renderTimeline([unlikedCopy, likedCopy])

    fireEvent.click(screen.getByRole('button', { name: '点赞微博，1 次点赞' }))
    fireEvent.click(screen.getByRole('button', { name: '取消点赞，2 次点赞' }))

    await waitFor(() => expect(setStatusLike).toHaveBeenCalledWith('shared'))
    // 第一次写入未完成前，取消点赞仍在排队
    expect(cancelStatusLike).not.toHaveBeenCalled()
    await waitFor(() => {
      expect(readTimeline(queryClient).every((item) => item.liked === true)).toBe(true)
    })

    await act(async () => {
      likeGate.resolve()
    })
    await waitFor(() => expect(cancelStatusLike).toHaveBeenCalledWith('shared'))
    await waitFor(() => {
      expect(readTimeline(queryClient).map((item) => [item.liked, item.stats.likes])).toEqual([
        [false, 1],
        [false, 1],
      ])
    })
    await act(async () => {
      unlikeGate.resolve()
    })
    await waitFor(() => {
      expect(screen.getAllByRole('button', { name: '点赞微博，1 次点赞' })).toHaveLength(2)
    })
    expect(setStatusLike).toHaveBeenCalledTimes(1)
    expect(cancelStatusLike).toHaveBeenCalledTimes(1)
  })

  it('rolls back a failed favorite, retries the queued click, and toasts once', async () => {
    getAppSettingsStore().setState({
      feed: { ...getAppSettingsStore().getState().feed, feedToolbarButtonIds: ['favorite'] },
    })
    vi.mocked(createFavorite)
      .mockRejectedValueOnce(new Error('收藏失败'))
      .mockResolvedValueOnce(undefined)
    const shared = createStatus('shared', { favorited: false })
    const { queryClient } = renderTimeline([shared, shared])

    const buttons = screen.getAllByRole('button', { name: '收藏' })
    expect(buttons).toHaveLength(2)
    fireEvent.click(buttons[0]!)
    fireEvent.click(buttons[1]!)

    await waitFor(() => {
      expect(createFavorite).toHaveBeenCalledTimes(2)
      expect(readTimeline(queryClient).every((item) => item.favorited === true)).toBe(true)
    })
    expect(createFavorite).toHaveBeenNthCalledWith(1, 'shared')
    expect(createFavorite).toHaveBeenNthCalledWith(2, 'shared')
    // 第一次失败回滚并提示一次；排队中的第二次基于回滚后的缓存重试成功，只提示一次
    expect(toast.error).toHaveBeenCalledTimes(1)
    expect(toast.error).toHaveBeenCalledWith('收藏失败')
    expect(toast.success).toHaveBeenCalledTimes(1)
    expect(toast.success).toHaveBeenCalledWith('收藏成功')
    expect(destroyFavorite).not.toHaveBeenCalled()
    await waitFor(() => {
      for (const button of screen.getAllByRole('button', { name: '取消收藏' })) {
        expect(button).toBeEnabled()
      }
    })
  })

  it('writes and toasts once when two copies are favorited rapidly', async () => {
    getAppSettingsStore().setState({
      feed: { ...getAppSettingsStore().getState().feed, feedToolbarButtonIds: ['favorite'] },
    })
    const favoriteGate = createDeferred()
    vi.mocked(createFavorite).mockReturnValueOnce(favoriteGate.promise)
    const shared = createStatus('shared', { favorited: false })
    const { queryClient } = renderTimeline([shared, shared])

    const buttons = screen.getAllByRole('button', { name: '收藏' })
    expect(buttons).toHaveLength(2)
    fireEvent.click(buttons[0]!)
    fireEvent.click(buttons[1]!)

    await waitFor(() => {
      expect(readTimeline(queryClient).every((item) => item.favorited === true)).toBe(true)
    })
    expect(createFavorite).toHaveBeenCalledTimes(1)
    expect(createFavorite).toHaveBeenCalledWith('shared')
    expect(toast.success).not.toHaveBeenCalled()
    for (const button of screen.getAllByRole('button', { name: '取消收藏' })) {
      expect(button).toBeDisabled()
      expect(button).toHaveAttribute('aria-busy', 'true')
    }

    await act(async () => {
      favoriteGate.resolve()
    })
    await waitFor(() => {
      for (const button of screen.getAllByRole('button', { name: '取消收藏' })) {
        expect(button).toBeEnabled()
      }
    })
    expect(createFavorite).toHaveBeenCalledTimes(1)
    expect(destroyFavorite).not.toHaveBeenCalled()
    expect(toast.success).toHaveBeenCalledTimes(1)
    expect(toast.success).toHaveBeenCalledWith('收藏成功')
    expect(toast.error).not.toHaveBeenCalled()
    expect(readTimeline(queryClient).every((item) => item.favorited === true)).toBe(true)

    // 落定后再取消收藏
    const unfavoriteGate = createDeferred()
    vi.mocked(destroyFavorite).mockReturnValueOnce(unfavoriteGate.promise)
    fireEvent.click(screen.getAllByRole('button', { name: '取消收藏' })[0]!)
    await waitFor(() => expect(destroyFavorite).toHaveBeenCalledWith('shared'))
    await waitFor(() => {
      expect(readTimeline(queryClient).every((item) => item.favorited === false)).toBe(true)
    })
    await act(async () => {
      unfavoriteGate.resolve()
    })
    await waitFor(() => {
      for (const button of screen.getAllByRole('button', { name: '收藏' })) {
        expect(button).toBeEnabled()
      }
    })
    expect(createFavorite).toHaveBeenCalledTimes(1)
    expect(destroyFavorite).toHaveBeenCalledTimes(1)
    expect(toast.success).toHaveBeenCalledTimes(2)
    expect(toast.success).toHaveBeenLastCalledWith('取消收藏成功')
  })

  it('keeps the timeline card out of the link role and exposes a real detail link', () => {
    const host = { openStatus: vi.fn(), composeStatus: vi.fn() }
    renderCard(createStatus('root'), host)

    const card = screen.getByTestId('status-card-body')
    expect(card).not.toHaveAttribute('role', 'link')
    expect(card).not.toHaveAttribute('tabindex')

    // 卡片内的按钮独立可访问
    expect(screen.getByRole('button', { name: '回复微博，2 条评论' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: '转发微博，3 次转发' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: '点赞微博，1 次点赞' })).toBeInTheDocument()

    const detailLink = screen.getByRole('link', { name: '查看微博详情' })
    expect(detailLink).toHaveAttribute('href', '/author-root/mroot')
    expect(detailLink).not.toHaveAttribute('aria-hidden')
    // 真实链接直接挂在卡片下，不嵌套在按钮或其他链接里
    expect(detailLink.parentElement).toBe(card)
    expect(card).toContainElement(detailLink)

    detailLink.focus()
    expect(detailLink).toHaveFocus()

    // 旧的外层键盘导航已移除，链接自身触发时不重复走 host
    fireEvent.keyDown(card, { key: 'Enter' })
    fireEvent.keyDown(card, { key: ' ' })
    fireEvent.click(detailLink)
    expect(host.openStatus).not.toHaveBeenCalled()
  })

  it('gives quoted cards their own detail link in X mode', () => {
    const quoted = createStatus('quoted')
    renderCard(createStatus('root', { retweetedStatus: quoted }))

    const links = screen.getAllByRole('link', { name: '查看微博详情' })
    expect(links.map((link) => link.getAttribute('href'))).toEqual([
      '/author-root/mroot',
      '/author-quoted/mquoted',
    ])
    for (const link of links) {
      expect(link.closest('[role="link"]')).toBeNull()
    }
  })

  it('omits the detail link on detail cards', () => {
    renderCard(createStatus('detail'), undefined, true)

    expect(screen.queryByRole('link', { name: '查看微博详情' })).not.toBeInTheDocument()
    expect(screen.getByTestId('status-card-body')).not.toHaveAttribute('role', 'link')
    expect(screen.getByRole('button', { name: '点赞微博，1 次点赞' })).toBeInTheDocument()
  })

  it('allows a deleted favorite to be removed', async () => {
    renderCard(createStatus('deleted-favorite', { deleted: true, favorited: true }))

    expect(screen.getByText('此微博已被删除')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: '取消收藏' }))

    await waitFor(() => expect(destroyFavorite).toHaveBeenCalledWith('deleted-favorite'))
  })

  it('keeps inline comments local to root cards in Weibo mode', () => {
    getAppSettingsStore().setState({
      feed: { ...getAppSettingsStore().getState().feed, feedInteractionMode: 'weibo' },
    })
    renderCard(createStatus('root'))

    const button = screen.getByRole('button', { name: '展开精选评论，2 条评论' })
    fireEvent.click(button)
    expect(button).toHaveAttribute('aria-expanded', 'true')
  })

  it('adapts detail presentation without exposing a surface prop', () => {
    getAppSettingsStore().setState({
      feed: { ...getAppSettingsStore().getState().feed, detailOriginalComposer: false },
    })
    const host = { openStatus: vi.fn(), composeStatus: vi.fn() }
    renderCard(createStatus('detail'), host, true)

    expect(screen.getByTestId('status-card-body')).not.toHaveAttribute('role', 'link')
    fireEvent.click(screen.getByRole('button', { name: '回复微博，2 条评论' }))
    expect(host.composeStatus).toHaveBeenCalledWith(
      expect.objectContaining({ id: 'detail' }),
      'comment',
    )
  })

  it('keeps one bottom composer and switches between commenting and reposting', () => {
    const host = { openStatus: vi.fn(), composeStatus: vi.fn() }
    renderCard(createStatus('detail'), host, true)

    expect(screen.getAllByTestId('detail-original-composer')).toHaveLength(1)
    const comment = screen.getByRole('textbox', { name: '评论内容' })
    expect(comment).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: '回复微博，2 条评论' }))
    expect(screen.getByRole('textbox', { name: '评论内容' })).toHaveFocus()

    fireEvent.click(screen.getByRole('button', { name: '转发微博，3 次转发' }))
    expect(screen.getByRole('textbox', { name: '转发内容' })).toBeInTheDocument()
    expect(screen.queryByRole('textbox', { name: '评论内容' })).not.toBeInTheDocument()
    expect(host.composeStatus).not.toHaveBeenCalled()

    fireEvent.click(screen.getByRole('button', { name: '回复微博，2 条评论' }))
    expect(screen.getByRole('textbox', { name: '评论内容' })).toBeInTheDocument()
  })

  it('opens the list of users who liked a detail status from its like count', async () => {
    loadStatusLikersMock.mockResolvedValue({
      items: [{ id: 'u-9', name: '点赞的小明', avatarUrl: null, verified: false }],
      total: 2,
      page: 1,
      hasMore: false,
    })
    renderCard(
      createStatus('detail', { stats: { likes: 2, comments: 2, reposts: 3 } }),
      undefined,
      true,
    )

    fireEvent.click(screen.getByRole('button', { name: '查看 2 位点赞用户' }))

    expect(await screen.findByText('点赞的小明')).toBeInTheDocument()
    expect(loadStatusLikersMock).toHaveBeenCalledWith('detail', 1)
    expect(screen.getByText(/共 2 人觉得很赞/)).toBeInTheDocument()
  })

  it('keeps the interactive like icon and count inside one full-width pill', () => {
    renderCard(
      createStatus('detail', { stats: { likes: 2, comments: 2, reposts: 3 } }),
      undefined,
      true,
    )

    const likeButton = screen.getByRole('button', { name: '点赞微博，2 次点赞' })
    const countButton = screen.getByRole('button', { name: '查看 2 位点赞用户' })
    const pill = likeButton.parentElement

    expect(pill).toHaveAttribute('data-glass-control')
    expect(pill).toHaveClass('h-10', 'w-full', 'rounded-full')
    expect(pill?.parentElement).toHaveClass('grid')
    expect(pill).toContainElement(countButton)
    expect(countButton).toHaveTextContent('2')
  })

  it('shows reading reach only on the author’s own status when the API provides it', () => {
    const nav = document.createElement('div')
    nav.className = 'woo-box-flex woo-tab-nav woo-tab-nav'
    for (let index = 0; index < 5; index += 1) {
      const anchor = document.createElement('a')
      anchor.href = index === 4 ? '/u/888888' : `/u/10${index}`
      nav.appendChild(anchor)
    }
    document.body.appendChild(nav)
    try {
      renderCard(
        createStatus('mine', {
          author: { id: '888888', name: 'Me', avatarUrl: null },
          stats: { likes: 1, comments: 2, reposts: 3, reads: 12800 },
        }),
        undefined,
        true,
      )
      expect(screen.getByTestId('status-reads-count')).toHaveTextContent('阅读（流量）')
      expect(screen.getByTestId('status-reads-count')).toHaveTextContent('1.3万')

      cleanup()
      renderCard(
        createStatus('other', { stats: { likes: 1, comments: 2, reposts: 3, reads: 12800 } }),
        undefined,
        true,
      )
      expect(screen.queryByTestId('status-reads-count')).not.toBeInTheDocument()
    } finally {
      nav.remove()
    }
  })
})
