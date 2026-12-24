import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { APP_SETTINGS_STORAGE_KEY } from '@/lib/app-settings'
import { getAppSettingsStore, resetAppSettingsStoreForTest } from '@/lib/app-settings-store'
import { GenImageDialogProvider } from '@/lib/weibo/components/gen-image-dialog-context'
import {
  DetailStatusCard,
  StatusCard,
  StatusCardHostProvider,
} from '@/lib/weibo/components/status-card'
import { destroyFavorite, loadStatusLongText, setStatusLike } from '@/lib/weibo/data/weibo-data'
import type { FeedItem } from '@/lib/weibo/models/feed'

const loadStatusLongTextMock = vi.hoisted(() => vi.fn())
const loadStatusLikersMock = vi.hoisted(() => vi.fn())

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

describe('StatusCard module', () => {
  beforeEach(() => {
    vi.clearAllMocks()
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
