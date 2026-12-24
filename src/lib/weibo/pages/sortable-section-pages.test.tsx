import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { APP_SETTINGS_STORAGE_KEY } from '@/lib/app-settings'
import { getAppSettingsStore, resetAppSettingsStoreForTest } from '@/lib/app-settings-store'
import { PageRuntimeProvider, type PageRuntime } from '@/lib/weibo/app/page-runtime'
import { ExplorePage } from '@/lib/weibo/pages/explore-page'
import { FavoritesPage } from '@/lib/weibo/pages/favorites-page'
import { LikedStatusesPage } from '@/lib/weibo/pages/liked-statuses-page'

vi.mock('@/lib/weibo/components/infinite-feed-list', () => ({
  InfiniteFeedList: () => <div>微博列表内容</div>,
}))

vi.mock('@/lib/weibo/data/weibo-data', () => {
  const infinite = (key: string) => ({
    queryKey: [key],
    queryFn: async () => ({ items: [], nextCursor: null }),
    initialPageParam: null,
    getNextPageParam: () => undefined,
  })
  return {
    exploreGroupsQueryOptions: {
      queryKey: ['test-explore-groups'],
      queryFn: async () => [
        { gid: '102803', title: '热门', containerid: '102803' },
        { gid: '200', title: '同城', containerid: '200' },
        { gid: '300', title: '文娱', containerid: '300' },
      ],
    },
    exploreTimelineInfiniteOptions: (group: { gid: string }) => infinite(`explore-${group.gid}`),
    favoritesInfiniteOptions: (uid: string) => infinite(`favorites-${uid}`),
    likedStatusesInfiniteOptions: (uid: string) => infinite(`liked-${uid}`),
  }
})

function makeRuntime(page: PageRuntime['page']): PageRuntime {
  return {
    page,
    navigationMode: 'browser',
    scrollRootRef: { current: document.createElement('div') },
    navigate: vi.fn(),
    openStatus: vi.fn(),
    canGoBack: false,
    back: vi.fn(),
    resetScroll: vi.fn(),
    scrollToTop: vi.fn(),
  }
}

function renderWithProviders(node: React.ReactNode, runtime: PageRuntime) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return render(
    <QueryClientProvider client={client}>
      <PageRuntimeProvider runtime={runtime}>{node}</PageRuntimeProvider>
    </QueryClientProvider>,
  )
}

describe('可排序的单排标签页面', () => {
  beforeEach(() => {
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
    store.setState({ ...store.getState(), isHydrated: true })
  })

  it('探索页用横向 Tab 切换分组，排序写入设置并可恢复默认', async () => {
    const runtime = makeRuntime({ kind: 'explore', groupId: '102803' })
    renderWithProviders(<ExplorePage />, runtime)

    const getTablist = () => screen.getByRole('tablist', { name: '探索标签', hidden: true })
    await waitFor(() => {
      expect(
        within(getTablist())
          .getAllByRole('tab', { hidden: true })
          .map((tab) => tab.textContent),
      ).toEqual(['热门', '同城', '文娱'])
    })
    expect(screen.queryByRole('button', { name: /热门/ })).not.toBeInTheDocument()
    expect(within(getTablist()).getByRole('tab', { name: '热门' })).toHaveAttribute(
      'aria-selected',
      'true',
    )

    fireEvent.click(within(getTablist()).getByRole('tab', { name: '同城' }))
    expect(runtime.navigate).toHaveBeenCalledWith('/hot/weibo/200', { replace: false })

    fireEvent.click(screen.getByRole('button', { name: '调整探索标签顺序' }))
    const dialog = await screen.findByRole('dialog', { name: '探索标签排序' })
    fireEvent.click(within(dialog).getByRole('button', { name: '文娱 左移' }))
    await waitFor(() => {
      expect(getAppSettingsStore().getState().tabs.exploreGroupOrder).toEqual([
        '102803',
        '300',
        '200',
      ])
    })
    expect(
      within(getTablist())
        .getAllByRole('tab', { hidden: true })
        .map((tab) => tab.textContent),
    ).toEqual(['热门', '文娱', '同城'])

    fireEvent.click(within(dialog).getByRole('button', { name: '恢复默认' }))
    await waitFor(() => {
      expect(getAppSettingsStore().getState().tabs.exploreGroupOrder).toEqual([])
    })
    expect(
      within(getTablist())
        .getAllByRole('tab', { hidden: true })
        .map((tab) => tab.textContent),
    ).toEqual(['热门', '同城', '文娱'])
  })

  it('收藏页默认选中我的收藏，点击我的赞会交给外部列切换回调', async () => {
    const onSavedListChange = vi.fn()
    renderWithProviders(
      <FavoritesPage onSavedListChange={onSavedListChange} />,
      makeRuntime({ kind: 'favorites', uid: '1001' }),
    )
    const tablist = screen.getByRole('tablist', { name: '收藏标签' })
    expect(within(tablist).getByRole('tab', { name: '我的收藏' })).toHaveAttribute(
      'aria-selected',
      'true',
    )
    fireEvent.click(within(tablist).getByRole('tab', { name: '我的赞' }))
    expect(onSavedListChange).toHaveBeenCalledWith('liked')
    expect(screen.queryByRole('combobox', { name: '我的收藏' })).not.toBeInTheDocument()
  })

  it('我的赞页切回收藏会导航到收藏路由，排序同步到两个页面', async () => {
    const runtime = makeRuntime({ kind: 'liked', uid: '1001' })
    renderWithProviders(<LikedStatusesPage />, runtime)

    const getTablist = () => screen.getByRole('tablist', { name: '收藏标签', hidden: true })
    expect(within(getTablist()).getByRole('tab', { name: '我的赞' })).toHaveAttribute(
      'aria-selected',
      'true',
    )
    fireEvent.click(within(getTablist()).getByRole('tab', { name: '我的收藏' }))
    expect(runtime.navigate).toHaveBeenCalledWith('/u/page/fav/1001', { replace: false })

    fireEvent.click(screen.getByRole('button', { name: '调整收藏标签顺序' }))
    const dialog = await screen.findByRole('dialog', { name: '收藏标签排序' })
    fireEvent.click(within(dialog).getByRole('button', { name: '我的赞 左移' }))
    await waitFor(() => {
      expect(getAppSettingsStore().getState().tabs.savedListOrder).toEqual(['liked', 'favorites'])
    })
    expect(
      within(getTablist())
        .getAllByRole('tab', { hidden: true })
        .map((tab) => tab.textContent),
    ).toEqual(['我的赞', '我的收藏'])
  })
})
