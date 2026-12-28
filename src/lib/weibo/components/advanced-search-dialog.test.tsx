import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { useState, type ReactNode } from 'react'
import { MemoryRouter, useLocation, useNavigate } from 'react-router'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { AdvancedSearchDialog } from '@/lib/weibo/components/advanced-search-dialog'
import { readSearchHistory, rememberSearchQuery } from '@/lib/weibo/services/search-history'

const searchMocks = vi.hoisted(() => ({
  hot: vi.fn(),
  suggest: vi.fn(),
  statuses: vi.fn(),
  navigate: vi.fn(),
}))

vi.mock('@/lib/weibo/app/page-runtime', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/weibo/app/page-runtime')>()
  return {
    ...actual,
    useOptionalPageRuntime: () => ({ navigate: searchMocks.navigate }),
  }
})

vi.mock('@/lib/weibo/data/weibo-data', async () => {
  const actual = await vi.importActual<typeof import('@/lib/weibo/data/weibo-data')>(
    '@/lib/weibo/data/weibo-data',
  )
  return {
    ...actual,
    hotSearchQueryOptions: (type: string) => ({
      queryKey: ['test-hot', type],
      queryFn: searchMocks.hot,
    }),
    searchQueryOptions: (query: string) => ({
      queryKey: ['test-suggest', query],
      queryFn: () => searchMocks.suggest(query),
      enabled: Boolean(query),
    }),
    statusSearchInfiniteOptions: (query: string) => ({
      queryKey: ['test-statuses', query],
      queryFn: () => searchMocks.statuses(query),
      initialPageParam: 1,
      getNextPageParam: () => undefined,
      enabled: Boolean(query),
    }),
  }
})

vi.mock('@/lib/weibo/components/status-card', () => ({
  StatusCard: ({ status }: { status: { text: string } }) => (
    <article>
      {status.text}
      <a href="/u/42">结果作者主页</a>
    </article>
  ),
  StatusCardHostProvider: ({ children }: { children: ReactNode }) => <>{children}</>,
}))

function renderDialog(initialQuery = '', onOpenChange: (open: boolean) => void = () => {}) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return render(
    <QueryClientProvider client={client}>
      <MemoryRouter>
        <AdvancedSearchDialog open onOpenChange={onOpenChange} initialQuery={initialQuery} />
      </MemoryRouter>
    </QueryClientProvider>,
  )
}

function StatefulDialogHarness() {
  const [open, setOpen] = useState(true)
  const navigate = useNavigate()
  const location = useLocation()
  return (
    <div>
      <output data-testid="dialog-route">{location.pathname}</output>
      <button type="button" onClick={() => setOpen(true)}>
        重新打开搜索
      </button>
      <button type="button" onClick={() => navigate('/u/42')}>
        去用户主页
      </button>
      <AdvancedSearchDialog open={open} onOpenChange={setOpen} />
    </div>
  )
}

describe('AdvancedSearchDialog', () => {
  beforeEach(() => {
    localStorage.clear()
    vi.clearAllMocks()
    searchMocks.hot.mockResolvedValue({
      items: [
        {
          type: 'hot',
          word: '#今日热搜#',
          num: 1230000,
          realpos: 1,
          labelName: '',
          icon: null,
          iconDesc: '',
          iconDescColor: '',
          topicFlag: 1,
        },
      ],
    })
    searchMocks.suggest.mockImplementation(async (query: string) => ({
      suggestions: [`${query} 摄影指南`],
      users: [
        {
          uid: '42',
          idstr: '42',
          screen_name: '摄影师',
          name: '摄影师',
          followers_count_str: '1.2万',
          profile_image_url: '',
          avatar_large: '',
        },
      ],
      hotQueries: [],
    }))
    searchMocks.statuses.mockImplementation(async (query: string) => ({
      items: [
        {
          id: 'status-1',
          mblogId: 'mblog-1',
          text: `${query} 的真实微博结果`,
          createdAt: new Date().toISOString(),
          images: [],
          stats: { likes: 10, comments: 1, reposts: 2 },
        },
      ],
      page: 1,
      total: 1,
      hasMore: false,
    }))
  })

  it('shows local history and hot searches, then loads a clicked history query', async () => {
    rememberSearchQuery('胶片摄影')
    renderDialog()

    const dialog = await screen.findByRole('dialog', { name: '搜索' })
    expect(dialog).toBeInTheDocument()
    expect(await screen.findByRole('button', { name: /今日热搜/ })).toBeInTheDocument()
    const history = screen.getByRole('button', { name: '胶片摄影' })
    fireEvent.click(history)

    expect(await screen.findByText('胶片摄影 的真实微博结果')).toBeInTheDocument()
    expect(searchMocks.statuses).toHaveBeenCalledWith('胶片摄影')
    expect(readSearchHistory()[0]).toBe('胶片摄影')
  })

  it('offers contextual suggestions and related users while typing', async () => {
    renderDialog()
    const input = screen.getByRole('textbox', { name: '关键词' })
    fireEvent.change(input, { target: { value: '胶片' } })

    const suggestion = await screen.findByRole('button', { name: /胶片 摄影指南/ })
    expect(suggestion).toBeInTheDocument()
    expect(screen.getByRole('link', { name: /摄影师.*@摄影师/ })).toBeInTheDocument()
    expect(searchMocks.statuses).not.toHaveBeenCalled()

    fireEvent.click(suggestion)
    expect(await screen.findByText('胶片 摄影指南 的真实微博结果')).toBeInTheDocument()
    await waitFor(() => expect(readSearchHistory()[0]).toBe('胶片 摄影指南'))
  })

  it('clears search history from the modal', async () => {
    rememberSearchQuery('旧记录')
    renderDialog()
    await screen.findByRole('button', { name: '旧记录' })
    fireEvent.click(screen.getByRole('button', { name: '清空历史' }))
    expect(screen.queryByRole('button', { name: '旧记录' })).not.toBeInTheDocument()
    expect(readSearchHistory()).toEqual([])
  })

  it('closes for real when the route changes and stays closed after leaving a status page', async () => {
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
    render(
      <QueryClientProvider client={client}>
        <MemoryRouter initialEntries={['/123/456']}>
          <StatefulDialogHarness />
        </MemoryRouter>
      </QueryClientProvider>,
    )
    expect(await screen.findByRole('dialog', { name: '搜索' })).toBeInTheDocument()

    // Radix 模态弹窗会把背景设为 aria-hidden，这里直接按文本点击背景里的测试按钮。
    fireEvent.click(screen.getByText('去用户主页'))

    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    expect(screen.getByTestId('dialog-route')).toHaveTextContent('/u/42')
    fireEvent.click(screen.getByText('重新打开搜索'))
    expect(await screen.findByRole('dialog', { name: '搜索' })).toBeInTheDocument()
  })

  it('closes and navigates laterally when a link inside a search result is clicked', async () => {
    const onOpenChange = vi.fn()
    renderDialog('', onOpenChange)
    fireEvent.change(screen.getByRole('textbox', { name: '关键词' }), {
      target: { value: '胶片' },
    })
    fireEvent.click(await screen.findByRole('button', { name: /胶片 摄影指南/ }))
    await screen.findByText('胶片 摄影指南 的真实微博结果')

    fireEvent.click(screen.getByRole('link', { name: '结果作者主页' }))

    expect(onOpenChange).toHaveBeenCalledWith(false)
    expect(searchMocks.navigate).toHaveBeenCalledWith('/u/42', { lateral: true })
  })
})
