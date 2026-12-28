import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes, useLocation } from 'react-router'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { APP_SETTINGS_STORAGE_KEY } from '@/lib/app-settings'
import { getAppSettingsStore, resetAppSettingsStoreForTest } from '@/lib/app-settings-store'
import { AppShell } from '@/lib/weibo/app/app-shell'
import { resolveColumnWidthPx } from '@/lib/weibo/app/column-width'
import { usePageRuntime } from '@/lib/weibo/app/page-runtime'
import {
  loadFollowGroups,
  loadGroupTimeline,
  loadProfileHoverCard,
  loadHomeTimeline,
  loadProfilePosts,
  loadStatusComments,
  loadStatusDetail,
} from '@/lib/weibo/data/weibo-io'
import { HomeTimelinePage } from '@/lib/weibo/pages/home-timeline-page'
import { ProfilePage } from '@/lib/weibo/pages/profile-page'
import { StatusDetailPage } from '@/lib/weibo/pages/status-detail-page'
import {
  getWorkspaceStore,
  resetWorkspaceStoreForTest,
} from '@/lib/weibo/workspace/workspace-store'

vi.mock('@/lib/weibo/components/emoticon-picker', () => ({
  EmoticonPicker: () => null,
}))

vi.mock('@/lib/weibo/components/comment-modal', () => ({
  CommentModal: ({ open, target }: { open: boolean; target: unknown }) =>
    open && target ? <div role="dialog" aria-label="回复微博" /> : null,
}))

vi.mock('@/lib/weibo/data/weibo-io', async () => {
  const actual = await vi.importActual<typeof import('@/lib/weibo/data/weibo-io')>(
    '@/lib/weibo/data/weibo-io',
  )

  return {
    ...actual,
    loadHomeTimeline: vi.fn(async () => ({
      items: [],
      nextCursor: null,
    })),
    loadFollowGroups: vi.fn(async () => ({
      groups: [],
      defaultGroups: {
        specialFollow: { gid: 'special-dynamic', title: '特别关注' },
        friendCircle: { gid: 'friend-dynamic', title: '互相关注' },
      },
    })),
    loadGroupTimeline: vi.fn(async () => ({
      items: [],
      nextCursor: null,
    })),
    loadProfileHoverCard: vi.fn(async () => ({
      id: '1969776354',
      name: 'Alice',
      bio: '',
      avatarUrl: null,
      bannerUrl: null,
      followersCount: null,
      friendsCount: null,
      ipLocation: null,
      descText: null,
      createdAt: null,
      mutualFollowers: [],
      mutualFollowerTotal: null,
      following: false,
      followMe: false,
    })),
    loadProfilePosts: vi.fn(async () => ({
      items: [],
      nextCursor: null,
    })),
    loadStatusDetail: vi.fn(),
    loadStatusComments: vi.fn(),
    loadHotSearchByType: vi.fn(async (type: string) => ({
      items: [
        {
          type,
          word: '热搜甲',
          num: 100,
          realpos: 1,
          labelName: '',
          icon: null,
          iconDesc: '',
          iconDescColor: '',
          topicFlag: 1,
        },
        {
          type,
          word: '热搜乙',
          num: 90,
          realpos: 2,
          labelName: '',
          icon: null,
          iconDesc: '',
          iconDescColor: '',
          topicFlag: 1,
        },
      ],
    })),
    loadFollowedSuperTopics: vi.fn(async () => ({
      name: '我关注的超话',
      items: [],
      totalNumber: 0,
    })),
  }
})

let activeQueryClient: QueryClient | undefined

function TopicRouteStub() {
  const runtime = usePageRuntime()
  const location = useLocation()
  return (
    <div>
      <span data-testid="topic-search">{new URLSearchParams(location.search).get('q')}</span>
      <button type="button" aria-label="返回上一页" onClick={runtime.back}>
        返回
      </button>
    </div>
  )
}

function renderWeiboShell(initialEntries: string[]) {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  })
  activeQueryClient = queryClient
  return {
    queryClient,
    ...render(
      <QueryClientProvider client={queryClient}>
        <MemoryRouter initialEntries={initialEntries}>
          <Routes>
            <Route path="*" element={<AppShell />}>
              <Route index element={<HomeTimelinePage />} />
              <Route path="mygroups" element={<HomeTimelinePage />} />
              <Route path=":authorId/:statusId" element={<StatusDetailPage />} />
              <Route path="u/:uid" element={<ProfilePage />} />
              <Route path="n/:uname" element={<ProfilePage />} />
              <Route path="topic" element={<TopicRouteStub />} />
            </Route>
          </Routes>
        </MemoryRouter>
      </QueryClientProvider>,
    ),
  }
}

describe('AppShell', () => {
  afterEach(() => {
    activeQueryClient?.clear()
    activeQueryClient = undefined
    cleanup()
  })

  beforeEach(() => {
    vi.clearAllMocks()
    resetAppSettingsStoreForTest()
    resetWorkspaceStoreForTest()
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
    const store = getAppSettingsStore({
      get: async () => ({ [APP_SETTINGS_STORAGE_KEY]: undefined }),
      set: async () => {},
    })

    store.setState({
      ...store.getState(),
      isHydrated: true,
      appearance: { ...store.getState().appearance, theme: 'system', rewriteEnabled: true },
    })
    const workspaceStore = getWorkspaceStore({
      get: async () => ({}),
      set: async () => {},
    })
    workspaceStore.setState({ ...workspaceStore.getState(), isHydrated: true })
  })

  it('navigates to the following timeline when the home tab changes', async () => {
    renderWeiboShell(['/'])

    fireEvent.click(await screen.findByRole('tab', { name: '正在关注' }))

    await waitFor(() => {
      expect(vi.mocked(loadHomeTimeline)).toHaveBeenLastCalledWith('following', { cursor: null })
    })
  })

  it('renders primary and auxiliary columns at the configured column width', async () => {
    const user = userEvent.setup()
    getAppSettingsStore().setState({
      navigation: {
        ...getAppSettingsStore().getState().navigation,
        shellLayout: 'x',
        columnWidth: 'custom',
        customColumnWidth: 500,
      },
    })
    getWorkspaceStore().setState({
      isHydrated: true,
      auxiliaryColumns: [
        {
          id: 'following-column',
          source: { kind: 'home', tab: 'following' },
        },
      ],
      focusedColumnId: 'following-column',
    })

    renderWeiboShell(['/'])

    expect(screen.queryByRole('button', { name: '列管理' })).not.toBeInTheDocument()
    expect(screen.queryByRole('menuitem', { name: '删除列' })).not.toBeInTheDocument()
    expect(screen.getByRole('heading', { name: '正在关注', level: 1 })).toBeInTheDocument()
    expect(document.querySelector('[data-column-canvas]')).toHaveClass('overflow-x-hidden')
    expect(document.querySelector('[data-primary-column] .xb-column-scroll')).toBeInTheDocument()
    expect(
      document.querySelector('[data-auxiliary-column="following-column"] .xb-column-scroll'),
    ).toBeInTheDocument()
    expect(document.querySelector('[data-primary-column]')).toHaveStyle({ width: '500px' })
    expect(document.querySelector('[data-auxiliary-column="following-column"]')).toHaveStyle({
      width: '500px',
    })
    expect(document.querySelector('[data-primary-column]')).toHaveClass('border-x')
    expect(document.querySelector('[data-primary-column]')).not.toHaveClass('rounded-lg')
    expect(document.querySelector('[data-auxiliary-column="following-column"]')).toHaveClass(
      'border-x',
    )
    expect(document.querySelector('[data-auxiliary-column="following-column"]')).not.toHaveClass(
      'rounded-lg',
    )
    expect(document.querySelector('[data-column-header]')).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: '列管理' })).not.toBeInTheDocument()
    const auxiliaryColumnControl = screen.queryByRole('button', { name: '我关注的列操作' })
    if (auxiliaryColumnControl) await user.click(auxiliaryColumnControl)
    expect(screen.queryByRole('menuitem', { name: '向左移' })).not.toBeInTheDocument()
  })

  it('keeps a dragged primary column width after the shell reads settings again', () => {
    getAppSettingsStore().setState({
      navigation: {
        ...getAppSettingsStore().getState().navigation,
        columnWidth: 'standard',
        customColumnWidth: 480,
      },
    })
    renderWeiboShell(['/'])

    const handle = screen.getByRole('separator', { name: '调整主列宽' })
    fireEvent.pointerDown(handle, { button: 0, isPrimary: true, pointerId: 1, clientX: 100 })
    fireEvent.pointerMove(handle, { pointerId: 1, clientX: 220 })
    fireEvent.pointerUp(handle, { pointerId: 1 })

    const navigation = getAppSettingsStore().getState().navigation
    expect(navigation.columnWidth).toBe('custom')
    expect(navigation.customColumnWidth).toBe(600)
    expect(resolveColumnWidthPx(navigation.columnWidth, navigation.customColumnWidth)).toBe(600)
  })

  it('navigates to the special-follow timeline with the gid from allGroups', async () => {
    renderWeiboShell(['/'])

    fireEvent.click(await screen.findByRole('tab', { name: '特别关注' }))

    await waitFor(() => {
      expect(vi.mocked(loadFollowGroups)).toHaveBeenCalled()
      expect(vi.mocked(loadGroupTimeline)).toHaveBeenCalledWith('special-dynamic', {
        cursor: null,
      })
    })
  })

  it('does not trigger status queries on profile pages', async () => {
    renderWeiboShell(['/u/1969776354'])

    await waitFor(() => {
      expect(vi.mocked(loadProfileHoverCard)).toHaveBeenCalledWith({ uid: '1969776354' })
    })

    await waitFor(() => {
      expect(vi.mocked(loadProfilePosts)).toHaveBeenCalledWith('1969776354', 1)
    })

    expect(vi.mocked(loadStatusDetail)).not.toHaveBeenCalled()
    expect(vi.mocked(loadStatusComments)).not.toHaveBeenCalled()
  })

  it('opens the compose modal from a status-detail reply action', async () => {
    getAppSettingsStore().setState({
      feed: { ...getAppSettingsStore().getState().feed, detailOriginalComposer: false },
    })
    vi.mocked(loadStatusDetail).mockResolvedValue({
      status: {
        id: '501',
        mblogId: '501',
        isLongText: false,
        text: 'main post',
        createdAt: '2024-01-01',
        createdAtLabel: 'today',
        author: { id: '1', name: 'Alice', avatarUrl: null },
        stats: { likes: 1, comments: 1, reposts: 0 },
        images: [],
        media: null,
        regionName: '',
        source: '',
      },
    })
    vi.mocked(loadStatusComments).mockResolvedValue({
      items: [],
      nextCursor: null,
    })

    renderWeiboShell(['/1/501'])

    await waitFor(() => {
      expect(loadStatusDetail).toHaveBeenCalledTimes(1)
      expect(loadStatusComments).toHaveBeenCalledTimes(1)
    })

    fireEvent.click(screen.getAllByRole('button', { name: /^回复微博，/ })[0]!)
    await waitFor(() => {
      expect(screen.getByRole('dialog', { name: '回复微博' })).toBeInTheDocument()
    })
  })

  it('returns to the home timeline instead of the previous rail hot search', async () => {
    renderWeiboShell(['/'])

    fireEvent.click(await screen.findByRole('link', { name: /热搜甲/ }))
    await waitFor(() => {
      expect(screen.getByTestId('topic-search')).toHaveTextContent('热搜甲')
    })

    fireEvent.click(await screen.findByRole('link', { name: /热搜乙/ }))
    await waitFor(() => {
      expect(screen.getByTestId('topic-search')).toHaveTextContent('热搜乙')
    })

    fireEvent.click(screen.getByRole('button', { name: '返回上一页' }))
    await waitFor(() => {
      expect(screen.queryByTestId('topic-search')).not.toBeInTheDocument()
      expect(screen.getByRole('tab', { name: '正在关注' })).toBeInTheDocument()
    })
  })
})
