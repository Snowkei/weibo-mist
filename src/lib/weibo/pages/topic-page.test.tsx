import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { APP_SETTINGS_STORAGE_KEY } from '@/lib/app-settings'
import { getAppSettingsStore, resetAppSettingsStoreForTest } from '@/lib/app-settings-store'
import { AppShell } from '@/lib/weibo/app/app-shell'
import { loadTopicSearch } from '@/lib/weibo/data/weibo-io'
import { TopicPage } from '@/lib/weibo/pages/topic-page'

vi.mock('@/lib/weibo/data/weibo-io', async () => {
  const actual = await vi.importActual<typeof import('@/lib/weibo/data/weibo-io')>(
    '@/lib/weibo/data/weibo-io',
  )

  return {
    ...actual,
    loadTopicSearch: vi.fn(),
  }
})

function renderTopicPage() {
  const queryClient = new QueryClient({
    defaultOptions: {
      queries: { retry: false },
    },
  })

  return render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter initialEntries={['/topic?q=%E6%B5%8B%E8%AF%95%E8%AF%9D%E9%A2%98']}>
        <Routes>
          <Route path="*" element={<AppShell />}>
            <Route path="topic" element={<TopicPage />} />
          </Route>
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  )
}

type TopicSource = { topic: string; channelType?: string } | undefined

function renderSourcedTopicPage(source: TopicSource) {
  const queryClient = new QueryClient({
    defaultOptions: {
      queries: { retry: false },
    },
  })
  const tree = (nextSource: TopicSource) => (
    <QueryClientProvider client={queryClient}>
      <MemoryRouter initialEntries={['/topic?q=%E6%B5%8B%E8%AF%95%E8%AF%9D%E9%A2%98']}>
        <Routes>
          <Route path="*" element={<AppShell />}>
            <Route path="topic" element={<TopicPage source={nextSource} />} />
          </Route>
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>
  )
  const rendered = render(tree(source))
  return {
    rerenderSource: (nextSource: TopicSource) => rendered.rerender(tree(nextSource)),
  }
}

function topicRecoveryError(kind: 'captcha' | 'unavailable') {
  return Object.assign(new Error('topic recovery required'), {
    kind: 'mweibo-topic-recovery',
    recovery: {
      kind,
      originalTopicUrl:
        'https://m.weibo.cn/search?containerid=231522type%3D1%26q%3D%23%E6%B5%8B%E8%AF%95%E8%AF%9D%E9%A2%98%23&v_p=42',
    },
  })
}

describe('TopicPage', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    Object.defineProperty(globalThis, 'browser', {
      writable: true,
      configurable: true,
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
      appearance: { ...getAppSettingsStore().getState().appearance, rewriteEnabled: true },
    })
  })

  it('shows the normal empty state for a successful empty topic', async () => {
    vi.mocked(loadTopicSearch).mockResolvedValue({ items: [], nextCursor: null })

    renderTopicPage()

    expect(await screen.findByText('暂无话题内容')).toBeInTheDocument()
    expect(screen.queryByText('话题内容暂时不可用')).not.toBeInTheDocument()
  })

  it('shows the recovery prompt for non-success topic responses', async () => {
    vi.mocked(loadTopicSearch).mockRejectedValue(topicRecoveryError('unavailable'))

    renderTopicPage()

    expect(await screen.findByText('话题内容暂时不可用')).toBeInTheDocument()
    const link = screen.getByRole('link', { name: '打开微博原话题页' })
    const url = new URL(link.getAttribute('href') ?? '')
    expect(url.searchParams.get('containerid')).toBe('231522type=1&q=#测试话题#')
    expect(screen.queryByText('暂无话题内容')).not.toBeInTheDocument()
  })

  it('keeps the dedicated captcha recovery prompt', async () => {
    vi.mocked(loadTopicSearch).mockRejectedValue(topicRecoveryError('captcha'))

    renderTopicPage()

    expect(await screen.findByText('需要人机验证')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: '打开微博原话题页' })).toBeInTheDocument()
  })

  it('uses a friendly message for ordinary request failures', async () => {
    vi.mocked(loadTopicSearch).mockRejectedValue(new Error('mweibo-fetch-no-response'))

    renderTopicPage()

    expect(await screen.findByText('页面加载失败')).toBeInTheDocument()
    expect(screen.getByText('话题内容加载失败，请稍后重试。')).toBeInTheDocument()
    expect(screen.queryByText('mweibo-fetch-no-response')).not.toBeInTheDocument()
  })

  it('resets the channel when the topic or requested channel changes', async () => {
    vi.mocked(loadTopicSearch).mockResolvedValue({
      items: [],
      nextCursor: null,
      channels: [
        { id: '1', name: '全部' },
        { id: '2', name: '文娱' },
      ],
    })

    const { rerenderSource } = renderSourcedTopicPage({ topic: '话题A', channelType: '2' })
    await waitFor(() => expect(loadTopicSearch).toHaveBeenCalledWith('话题A', 1, '2'))

    rerenderSource({ topic: '话题B' })
    await waitFor(() => expect(loadTopicSearch).toHaveBeenCalledWith('话题B', 1, '1'))
    expect(loadTopicSearch).not.toHaveBeenCalledWith('话题B', 1, '2')

    rerenderSource({ topic: '话题B', channelType: '2' })
    await waitFor(() => expect(loadTopicSearch).toHaveBeenCalledWith('话题B', 1, '2'))
  })

  it('falls back to a channel returned by the current topic when the selected channel is missing', async () => {
    vi.mocked(loadTopicSearch).mockResolvedValue({
      items: [],
      nextCursor: null,
      channels: [{ id: '1', name: '全部' }],
    })

    renderSourcedTopicPage({ topic: '话题A', channelType: '2' })
    await waitFor(() => expect(loadTopicSearch).toHaveBeenCalledWith('话题A', 1, '2'))
    await waitFor(() => expect(loadTopicSearch).toHaveBeenCalledWith('话题A', 1, '1'))
  })
})
