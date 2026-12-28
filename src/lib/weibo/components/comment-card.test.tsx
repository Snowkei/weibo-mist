import { QueryClient, QueryClientProvider, useQuery } from '@tanstack/react-query'
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { toast } from 'sonner'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { APP_SETTINGS_STORAGE_KEY } from '@/lib/app-settings'
import { getAppSettingsStore, resetAppSettingsStoreForTest } from '@/lib/app-settings-store'
import { CommentCard } from '@/lib/weibo/components/comment-card'
import { cancelCommentLike, loadNestedComments, setCommentLike } from '@/lib/weibo/data/weibo-io'
import type { CommentItem } from '@/lib/weibo/models/status'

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

vi.mock('@/lib/weibo/data/weibo-io', () => ({
  cancelCommentLike: vi.fn(),
  deleteWeiboComment: vi.fn(),
  loadEmoticonConfig: vi.fn(async () => ({ groups: [], phraseMap: {} })),
  loadNestedComments: vi.fn(),
  setCommentLike: vi.fn(),
  submitComposeAction: vi.fn(),
}))

vi.mock('@/lib/weibo/hooks/use-font-settings', () => ({
  useFontSettings: () => ({
    contentFontSize: 14,
    fontWeightClass: 'font-normal',
    letterSpacingClass: 'tracking-normal',
    lineHeightClass: 'leading-relaxed',
    fontFamilyClass: 'font-sans',
    textClassName: 'xb-status-text font-normal tracking-normal leading-relaxed font-sans',
    loadStatus: 'idle' as const,
    isRemote: false,
  }),
}))

const thumb = 'https://example.com/t.jpg'
const large = 'https://example.com/l.jpg'

function createDeferred() {
  let resolve!: () => void
  let reject!: (reason?: unknown) => void
  const promise = new Promise<void>((res, rej) => {
    resolve = () => res()
    reject = rej
  })
  return { promise, resolve, reject }
}

/** 订阅评论缓存的两张副本：模拟同一评论同时出现在多个列/弹层里。 */
function CommentThread({ initial }: { initial: CommentItem }) {
  const query = useQuery({
    queryKey: ['weibo', 'status-comments', 's1'],
    queryFn: () => ({ pages: [{ items: [initial] }] }),
    initialData: { pages: [{ items: [initial] }] },
    staleTime: Infinity,
  })
  const item = query.data.pages[0]?.items[0]
  if (!item) {
    return null
  }

  return (
    <>
      <CommentCard item={item} rootStatusId="s1" authorUid="root-author" />
      <CommentCard item={item} rootStatusId="s1" authorUid="root-author" />
    </>
  )
}

function createThreadComment(overrides: Partial<CommentItem> = {}): CommentItem {
  return {
    id: 'c1',
    text: 'shared comment',
    createdAtLabel: 'now',
    author: { id: '1', name: 'A', avatarUrl: null },
    likeCount: 1,
    liked: false,
    images: [],
    replyComment: null,
    comments: [],
    ...overrides,
  }
}

function readThreadComment(queryClient: QueryClient): CommentItem | undefined {
  const data = queryClient.getQueryData<{ pages: Array<{ items: CommentItem[] }> }>([
    'weibo',
    'status-comments',
    's1',
  ])
  return data?.pages[0]?.items[0]
}

function renderCommentThread(initial: CommentItem) {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  })
  render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter>
        <CommentThread initial={initial} />
      </MemoryRouter>
    </QueryClientProvider>,
  )
  return queryClient
}

describe('CommentCard', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    vi.mocked(setCommentLike).mockReset()
    vi.mocked(cancelCommentLike).mockReset()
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
    Object.defineProperty(window, 'matchMedia', {
      writable: true,
      value: vi.fn().mockImplementation(() => ({
        matches: false,
        media: '',
        onchange: null,
        addListener: vi.fn(),
        removeListener: vi.fn(),
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
        dispatchEvent: vi.fn(),
      })),
    })
    resetAppSettingsStoreForTest()
    const store = getAppSettingsStore({
      get: async () => ({ [APP_SETTINGS_STORAGE_KEY]: undefined }),
      set: async () => {},
    })
    store.setState({
      ...store.getState(),
      isHydrated: true,
    })
  })

  afterEach(() => {
    cleanup()
    resetAppSettingsStoreForTest()
  })

  it('renders comment images once (no duplicate carousels)', () => {
    const queryClient = new QueryClient()
    const item: CommentItem = {
      id: 'c1',
      text: 'hi',
      createdAtLabel: 'now',
      author: { id: '1', name: 'A', avatarUrl: null },
      likeCount: 0,
      images: [
        { id: 'i1', thumbnailUrl: thumb, largeUrl: large },
        { id: 'i2', thumbnailUrl: thumb, largeUrl: large },
      ],
      replyComment: null,
      comments: [],
    }

    const { container } = render(
      <QueryClientProvider client={queryClient}>
        <MemoryRouter>
          <CommentCard item={item} rootStatusId="s1" authorUid="u1" />
        </MemoryRouter>
      </QueryClientProvider>,
    )

    expect(container.querySelectorAll('img.aspect-square')).toHaveLength(2)
  })

  it('uses the configured single image maximum width for one comment image', () => {
    getAppSettingsStore().setState({
      feed: { ...getAppSettingsStore().getState().feed, weiboCardSingleImageMaxWidth: 620 },
    })
    const queryClient = new QueryClient()
    const item: CommentItem = {
      id: 'c1',
      text: 'hi',
      createdAtLabel: 'now',
      author: { id: '1', name: 'A', avatarUrl: null },
      likeCount: 0,
      images: [{ id: 'i1', thumbnailUrl: thumb, largeUrl: large }],
      replyComment: null,
      comments: [],
    }

    const { container } = render(
      <QueryClientProvider client={queryClient}>
        <MemoryRouter>
          <CommentCard item={item} rootStatusId="s1" authorUid="u1" />
        </MemoryRouter>
      </QueryClientProvider>,
    )

    expect(container.querySelector('.grid')).toHaveStyle({ maxWidth: '620px' })
  })

  it('hides reply-to preview and keeps publish info for replies', () => {
    getAppSettingsStore().setState({
      feed: { ...getAppSettingsStore().getState().feed, commentCardShowPublishInfo: true },
    })
    const queryClient = new QueryClient()
    const item: CommentItem = {
      id: 'c1',
      text: 'my reply',
      createdAtLabel: 'now',
      source: '来自 iPhone 客户端',
      author: { id: '1', name: 'A', avatarUrl: null },
      likeCount: 0,
      images: [],
      replyComment: {
        id: 'c0',
        text: 'original thought',
        author: { id: '9', name: 'Orig', avatarUrl: null },
        images: [],
      },
      comments: [],
    }

    render(
      <QueryClientProvider client={queryClient}>
        <MemoryRouter>
          <CommentCard item={item} rootStatusId="s1" authorUid="u1" />
        </MemoryRouter>
      </QueryClientProvider>,
    )

    expect(screen.getByText('my reply')).toBeInTheDocument()
    expect(screen.getByText('来自 iPhone 客户端')).toBeInTheDocument()
    expect(screen.queryByText('回复')).not.toBeInTheDocument()
    expect(screen.queryByText('@Orig')).not.toBeInTheDocument()
    expect(screen.queryByText('original thought')).not.toBeInTheDocument()
  })

  it('loads more nested replies in a dialog and opens inline reply for child', async () => {
    const queryClient = new QueryClient()
    const item: CommentItem = {
      id: 'c1',
      text: 'parent',
      createdAtLabel: 'now',
      author: { id: '2', name: 'A', avatarUrl: null },
      likeCount: 0,
      images: [],
      replyComment: null,
      comments: [
        {
          id: 'c-preview',
          text: 'preview reply',
          createdAtLabel: 'now',
          author: { id: '4', name: 'C', avatarUrl: null },
          likeCount: 0,
          images: [],
          replyComment: null,
          comments: [],
        },
      ],
      moreInfoText: '查看更多回复',
    }
    vi.mocked(loadNestedComments).mockResolvedValue({
      items: [
        {
          id: 'c2',
          text: 'child reply',
          createdAtLabel: 'now',
          author: { id: '3', name: 'B', avatarUrl: null },
          likeCount: 0,
          images: [],
          replyComment: null,
          comments: [],
        },
      ],
      nextCursor: null,
    })

    render(
      <QueryClientProvider client={queryClient}>
        <MemoryRouter>
          <CommentCard item={item} rootStatusId="status-1" authorUid="root-author" />
        </MemoryRouter>
      </QueryClientProvider>,
    )

    fireEvent.click(screen.getByRole('button', { name: '查看更多回复' }))
    expect(await screen.findByRole('dialog')).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: '评论详情' })).toBeInTheDocument()
    expect(await screen.findByText('child reply')).toBeInTheDocument()

    const replyButtons = screen.getAllByRole('button', { name: '回复评论' })
    fireEvent.click(replyButtons[replyButtons.length - 1]!)

    expect(await screen.findByPlaceholderText('回复 @B')).toBeInTheDocument()
  })

  it('marks the status author with a 博主 badge', () => {
    const queryClient = new QueryClient()
    const item: CommentItem = {
      id: 'c1',
      text: 'from author',
      createdAtLabel: 'now',
      author: { id: 'root-author', name: 'Author', avatarUrl: null },
      likeCount: 0,
      images: [],
      replyComment: null,
      comments: [],
    }

    render(
      <QueryClientProvider client={queryClient}>
        <MemoryRouter>
          <CommentCard item={item} rootStatusId="s1" authorUid="root-author" />
        </MemoryRouter>
      </QueryClientProvider>,
    )

    expect(screen.getByText('博主')).toBeInTheDocument()
  })

  it('auto-expands and highlights the reply targeted by a notification deep link', () => {
    const queryClient = new QueryClient()
    const item: CommentItem = {
      id: 'root-1',
      text: 'root notification comment',
      createdAtLabel: 'now',
      author: { id: '2', name: 'Root', avatarUrl: null },
      likeCount: 0,
      images: [],
      replyComment: null,
      comments: [
        {
          id: 'reply-602',
          text: 'deep-linked nested reply',
          createdAtLabel: 'now',
          author: { id: '3', name: 'Reply', avatarUrl: null },
          likeCount: 0,
          images: [],
          replyComment: null,
          comments: [],
        },
      ],
      moreInfoText: '查看更多回复',
    }

    const { container } = render(
      <QueryClientProvider client={queryClient}>
        <MemoryRouter>
          <CommentCard
            item={item}
            rootStatusId="s1"
            authorUid="author"
            focusCommentId="reply-602"
          />
        </MemoryRouter>
      </QueryClientProvider>,
    )

    const focused = container.querySelector('[data-comment-focus="true"]')
    expect(focused).toHaveAttribute('data-mist-comment-id', 'reply-602')
    expect(focused).toHaveClass('mist-comment-focus')
    expect(screen.getByText('deep-linked nested reply')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /查看 \d+ 条回复/ })).toBeNull()
    expect(screen.getByRole('button', { name: '查看更多回复' })).toBeInTheDocument()
    expect(loadNestedComments).not.toHaveBeenCalled()
  })

  it('applies comment metadata and image display settings', () => {
    getAppSettingsStore().setState({
      feed: {
        ...getAppSettingsStore().getState().feed,
        commentCardShowAvatar: false,
        commentCardShowTimestamp: false,
        commentCardShowPublishInfo: true,
        commentCardShowAuthorBadge: false,
        commentCardShowLikeCount: false,
        commentCardImageDisplay: 'collapsed',
      },
    })
    const queryClient = new QueryClient()
    const item: CommentItem = {
      id: 'c1',
      text: 'from author',
      createdAtLabel: '刚刚',
      source: 'iPhone 客户端',
      author: {
        id: 'root-author',
        name: 'Author',
        avatarUrl: 'https://example.com/avatar.jpg',
      },
      likeCount: 8,
      images: [{ id: 'i1', thumbnailUrl: thumb, largeUrl: large }],
      replyComment: null,
      comments: [],
    }

    render(
      <QueryClientProvider client={queryClient}>
        <MemoryRouter>
          <CommentCard item={item} rootStatusId="s1" authorUid="root-author" />
        </MemoryRouter>
      </QueryClientProvider>,
    )

    expect(screen.queryByRole('img', { name: 'Author' })).not.toBeInTheDocument()
    expect(screen.queryByText('刚刚')).not.toBeInTheDocument()
    expect(screen.getByText('iPhone 客户端')).toBeInTheDocument()
    expect(screen.queryByText('博主')).not.toBeInTheDocument()
    expect(screen.queryByText('8')).not.toBeInTheDocument()
    expect(
      screen.getByRole('button', { name: '此评论包含 1 张图片，点击显示' }),
    ).toBeInTheDocument()
  })

  it('collapses nested replies by default and allows a temporary reveal', () => {
    getAppSettingsStore().setState({
      feed: { ...getAppSettingsStore().getState().feed, commentCardCollapseRepliesByDefault: true },
    })
    const queryClient = new QueryClient()
    const item: CommentItem = {
      id: 'c1',
      text: 'parent',
      createdAtLabel: 'now',
      author: { id: '1', name: 'A', avatarUrl: null },
      likeCount: 0,
      images: [],
      replyComment: null,
      comments: [
        {
          id: 'c2',
          text: 'nested reply',
          createdAtLabel: 'now',
          author: { id: '2', name: 'B', avatarUrl: null },
          likeCount: 0,
          images: [],
          replyComment: null,
          comments: [],
        },
      ],
    }

    render(
      <QueryClientProvider client={queryClient}>
        <MemoryRouter>
          <CommentCard item={item} rootStatusId="s1" authorUid="root-author" />
        </MemoryRouter>
      </QueryClientProvider>,
    )

    expect(screen.queryByText('nested reply')).not.toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: '查看 1 条回复' }))
    expect(screen.getByText('nested reply')).toBeInTheDocument()
  })

  it('uses the same pill geometry and icon size for reply and like actions', () => {
    const queryClient = new QueryClient()
    const item: CommentItem = {
      id: 'c1',
      text: 'uniform actions',
      createdAtLabel: 'now',
      author: { id: '1', name: 'A', avatarUrl: null },
      likeCount: 8,
      images: [],
      replyComment: null,
      comments: [],
    }

    render(
      <QueryClientProvider client={queryClient}>
        <MemoryRouter>
          <CommentCard item={item} rootStatusId="s1" authorUid="root-author" />
        </MemoryRouter>
      </QueryClientProvider>,
    )

    const reply = screen.getByRole('button', { name: '回复评论' })
    const like = screen.getByRole('button', { name: '点赞评论' })
    for (const button of [reply, like]) {
      expect(button).toHaveClass('h-8', 'min-h-8', 'rounded-full', 'text-xs')
      expect(button).not.toHaveClass('min-h-10')
      expect(button.querySelector('svg')).toHaveClass('size-4')
      expect(button.querySelector('svg')).not.toHaveClass('size-3.5')
    }
  })

  it('serializes rapid likes on two copies of one comment into a single write', async () => {
    const gate = createDeferred()
    vi.mocked(setCommentLike).mockReturnValueOnce(gate.promise)
    const queryClient = renderCommentThread(createThreadComment())

    const buttons = screen.getAllByRole('button', { name: '点赞评论' })
    expect(buttons).toHaveLength(2)
    fireEvent.click(buttons[0]!)
    fireEvent.click(buttons[1]!)

    await waitFor(() => {
      const comment = readThreadComment(queryClient)
      expect(comment?.liked).toBe(true)
      expect(comment?.likeCount).toBe(2)
    })
    // 第二次点击排队等待第一次写入落定；缓存已是目标态，不再重复请求
    expect(setCommentLike).toHaveBeenCalledTimes(1)
    expect(setCommentLike).toHaveBeenCalledWith('c1')
    expect(cancelCommentLike).not.toHaveBeenCalled()

    const pendingButtons = screen.getAllByRole('button', { name: '取消点赞' })
    expect(pendingButtons).toHaveLength(2)
    for (const button of pendingButtons) {
      expect(button).toBeDisabled()
      expect(button).toHaveAttribute('aria-busy', 'true')
    }

    await act(async () => {
      gate.resolve()
    })
    await waitFor(() => {
      for (const button of screen.getAllByRole('button', { name: '取消点赞' })) {
        expect(button).toBeEnabled()
        expect(button).not.toHaveAttribute('aria-busy')
      }
    })
    expect(setCommentLike).toHaveBeenCalledTimes(1)
    expect(readThreadComment(queryClient)?.likeCount).toBe(2)

    // 落定后再点一次 → 取消点赞
    vi.mocked(cancelCommentLike).mockResolvedValueOnce(undefined)
    fireEvent.click(screen.getAllByRole('button', { name: '取消点赞' })[0]!)
    await waitFor(() => {
      expect(cancelCommentLike).toHaveBeenCalledWith('c1')
      expect(readThreadComment(queryClient)?.liked).toBe(false)
      expect(readThreadComment(queryClient)?.likeCount).toBe(1)
    })
    await waitFor(() => expect(screen.getAllByRole('button', { name: '点赞评论' })).toHaveLength(2))
    expect(setCommentLike).toHaveBeenCalledTimes(1)
    expect(cancelCommentLike).toHaveBeenCalledTimes(1)
  })

  it('rolls back a failed comment like and retries the queued click once', async () => {
    vi.mocked(setCommentLike)
      .mockRejectedValueOnce(new Error('点赞失败'))
      .mockResolvedValueOnce(undefined)
    const queryClient = renderCommentThread(createThreadComment())

    const buttons = screen.getAllByRole('button', { name: '点赞评论' })
    expect(buttons).toHaveLength(2)
    fireEvent.click(buttons[0]!)
    fireEvent.click(buttons[1]!)

    await waitFor(() => {
      expect(setCommentLike).toHaveBeenCalledTimes(2)
      const comment = readThreadComment(queryClient)
      expect(comment?.liked).toBe(true)
      expect(comment?.likeCount).toBe(2)
    })
    expect(setCommentLike).toHaveBeenNthCalledWith(1, 'c1')
    expect(setCommentLike).toHaveBeenNthCalledWith(2, 'c1')
    expect(cancelCommentLike).not.toHaveBeenCalled()
    // 第一次失败回滚并提示一次；排队中的第二次重试成功，不再额外提示
    expect(toast.error).toHaveBeenCalledTimes(1)
    expect(toast.error).toHaveBeenCalledWith('点赞失败')
    expect(toast.success).not.toHaveBeenCalled()
    await waitFor(() => {
      for (const button of screen.getAllByRole('button', { name: '取消点赞' })) {
        expect(button).toBeEnabled()
      }
    })
  })
})
