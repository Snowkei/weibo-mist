import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { cleanup, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { APP_SETTINGS_STORAGE_KEY } from '@/lib/app-settings'
import { getAppSettingsStore, resetAppSettingsStoreForTest } from '@/lib/app-settings-store'
import { NavigationRail } from '@/lib/weibo/components/navigation-rail'
import { followGroupsQueryOptions } from '@/lib/weibo/data/weibo-data'

const getCurrentUserUidMock = vi.fn<() => string | null>()
const checkUnreadNotificationsMock = vi.fn()

vi.mock('@/lib/weibo/platform/current-user', () => ({
  getCurrentUserUid: () => getCurrentUserUidMock(),
}))

vi.mock('@/lib/weibo/data/weibo-io', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/weibo/data/weibo-io')>()
  return {
    ...actual,
    checkUnreadNotifications: () => checkUnreadNotificationsMock(),
  }
})

function mockMatchMedia(matches: boolean) {
  Object.defineProperty(window, 'matchMedia', {
    writable: true,
    value: vi.fn().mockImplementation(() => ({
      matches,
      media: '',
      onchange: null,
      addListener: vi.fn(),
      removeListener: vi.fn(),
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      dispatchEvent: vi.fn(),
    })),
  })
}

describe('NavigationRail', () => {
  beforeEach(() => {
    getCurrentUserUidMock.mockReset()
    getCurrentUserUidMock.mockReturnValue('1001')
    checkUnreadNotificationsMock.mockReset()
    checkUnreadNotificationsMock.mockResolvedValue({
      mentions: 0,
      comments: 0,
      likes: 0,
      dm: 0,
    })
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
    mockMatchMedia(false)
    resetAppSettingsStoreForTest()
    const store = getAppSettingsStore({
      get: async () => ({ [APP_SETTINGS_STORAGE_KEY]: undefined }),
      set: async () => {},
    })
    store.setState({
      ...store.getState(),
      isHydrated: true,
      home: { ...store.getState().home, homeTab: 'for-you' },
    })
  })
  afterEach(() => {
    cleanup()
  })

  function renderNavigationRail({
    pageKind = 'home',
    viewingProfileUserId = null,
    rewriteEnabled = false,
    onRewriteEnabledChange = vi.fn(),
    onHomeTabChange,
    onFollowGroupChange,
    groups = [],
  }: {
    pageKind?: 'home' | 'profile' | 'status' | 'unsupported'
    viewingProfileUserId?: string | null
    rewriteEnabled?: boolean
    onRewriteEnabledChange?: (enabled: boolean) => void
    onHomeTabChange?: (tab: 'for-you' | 'following' | 'special-follow' | 'friend-circle') => void
    onFollowGroupChange?: (gid: string | null) => void
    groups?: Array<{ gid: string; title: string }>
  } = {}) {
    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    })
    if (onHomeTabChange || onFollowGroupChange) {
      queryClient.setQueryData(followGroupsQueryOptions.queryKey, {
        groups,
        defaultGroups: { specialFollow: null, friendCircle: null },
      })
    }

    const rendered = render(
      <QueryClientProvider client={queryClient}>
        <MemoryRouter>
          <NavigationRail
            pageKind={pageKind}
            viewingProfileUserId={viewingProfileUserId}
            rewriteEnabled={rewriteEnabled}
            theme="system"
            onRewriteEnabledChange={onRewriteEnabledChange}
            onThemeChange={vi.fn()}
            onSettingsOpen={vi.fn()}
            onComposeOpen={vi.fn()}
            onHomeTabChange={onHomeTabChange}
            onFollowGroupChange={onFollowGroupChange}
            onSidebarCollapsedChange={vi.fn()}
          />
        </MemoryRouter>
      </QueryClientProvider>,
    )
    return { ...rendered, onRewriteEnabledChange }
  }

  it('centers both menus when the rail collapses below the xl breakpoint', () => {
    renderNavigationRail()

    expect(screen.getByRole('navigation', { name: '主导航' })).toHaveClass('items-center')
    expect(screen.getByRole('group', { name: '界面控制' })).toHaveClass('justify-center')
  })

  it('renders an accessible navigation landmark', () => {
    renderNavigationRail()
    expect(screen.getByRole('navigation', { name: '主导航' })).toBeInTheDocument()
    expect(screen.getByRole('group', { name: '界面控制' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: '设置' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: '返回主页' })).toHaveAttribute('href', '/')
  })

  it('uses real links for internal destinations', () => {
    renderNavigationRail()

    expect(screen.getByRole('link', { name: '主页' })).toHaveAttribute('href', '/')
    expect(screen.getByRole('link', { name: '探索' })).toHaveAttribute('href', '/hot/weibo/102803')
    expect(screen.getByRole('link', { name: '收藏' })).toHaveAttribute('href', '/u/page/fav/1001')
  })

  it('switches built-in timelines and custom groups from the left tab list and opens its editor', async () => {
    mockMatchMedia(true)
    const user = userEvent.setup()
    const onHomeTabChange = vi.fn()
    const onFollowGroupChange = vi.fn()
    renderNavigationRail({
      onHomeTabChange,
      onFollowGroupChange,
      groups: [{ gid: 'g-1', title: '摄影' }],
    })

    const forYou = screen.getByRole('tab', { name: '为你推荐' })
    expect(forYou).toHaveAttribute('aria-selected', 'true')
    expect(screen.getByRole('tab', { name: '摄影' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: '列管理' })).not.toBeInTheDocument()

    await user.click(screen.getByRole('tab', { name: '正在关注' }))
    expect(onHomeTabChange).toHaveBeenCalledWith('following')
    await user.click(screen.getByRole('tab', { name: '摄影' }))
    expect(onFollowGroupChange).toHaveBeenCalledWith('g-1')
    await user.click(screen.getByRole('button', { name: '自定义分组' }))
    expect(screen.getByRole('dialog', { name: '自定义分组' })).toBeInTheDocument()
  })

  it('keeps custom group tabs operable on the collapsed icon rail', async () => {
    mockMatchMedia(false)
    const user = userEvent.setup()
    const onFollowGroupChange = vi.fn()
    renderNavigationRail({
      onHomeTabChange: vi.fn(),
      onFollowGroupChange,
      groups: [{ gid: 'g-2', title: 'AI' }],
    })

    expect(screen.getByRole('tab', { name: 'AI' })).toBeInTheDocument()
    await user.click(screen.getByRole('tab', { name: 'AI' }))
    expect(onFollowGroupChange).toHaveBeenCalledWith('g-2')
  })

  it('routes the single notifications entry to the unified inbox with four tabs', () => {
    renderNavigationRail()

    const link = screen.getByRole('link', { name: '通知' })
    expect(link).toHaveAttribute('href', '/chat/inbox')
    expect(screen.queryByRole('link', { name: '私信' })).not.toBeInTheDocument()
  })

  it('marks active items through aria-current', () => {
    mockMatchMedia(true)
    renderNavigationRail()
    const activeLink = screen.getByRole('link', { name: '主页' })
    expect(activeLink).toHaveAttribute('aria-current', 'page')
    expect(activeLink).toHaveClass('font-semibold')
    // The moving pill sits at z-0; the label must stay readable above it.
    expect(activeLink.querySelector('.mist-nav-label')).toHaveClass('relative', 'z-[1]')
    expect(screen.getByRole('link', { name: '我的' })).not.toHaveAttribute('aria-current')
  })

  it('marks profile as active when viewing current user profile', () => {
    renderNavigationRail({ pageKind: 'profile', viewingProfileUserId: '1001' })
    expect(screen.getByRole('link', { name: '我的' })).toHaveAttribute('aria-current', 'page')
  })

  it('disables account-specific destinations when current user id is missing', () => {
    getCurrentUserUidMock.mockReturnValue(null)
    renderNavigationRail()
    expect(screen.getByRole('button', { name: '我的，登录后可用' })).toBeDisabled()
    expect(screen.getByRole('button', { name: '收藏，登录后可用' })).toBeDisabled()
    expect(screen.queryByRole('link', { name: '我的' })).not.toBeInTheDocument()
  })

  it('does not render the old card description text', () => {
    renderNavigationRail()
    expect(screen.queryByText('随时随地发现新鲜事')).not.toBeInTheDocument()
  })

  it('exposes rewrite toggle state through aria-pressed', () => {
    renderNavigationRail({ rewriteEnabled: true })
    expect(screen.getByRole('button', { name: '切换 Mist 重写' })).toHaveAttribute(
      'aria-pressed',
      'true',
    )
  })

  it('triggers a bottom control from its whole row, including the text label', async () => {
    mockMatchMedia(true)
    const user = userEvent.setup()
    const { onRewriteEnabledChange } = renderNavigationRail()

    const rewriteLabel = screen.getByText('切换 Mist 重写')
    expect(rewriteLabel.parentElement).toHaveClass('justify-end')
    expect(rewriteLabel).toHaveClass('pointer-events-none')
    await user.click(rewriteLabel)
    expect(onRewriteEnabledChange).toHaveBeenCalledWith(true)
    expect(screen.getByRole('complementary')).toHaveClass('overflow-hidden')
    expect(screen.getByRole('complementary')).toHaveStyle({ width: '204px' })
  })

  it('keeps the timeline tabs in their own scroll area above the fixed controls', () => {
    mockMatchMedia(true)
    renderNavigationRail({
      onHomeTabChange: vi.fn(),
      onFollowGroupChange: vi.fn(),
      groups: [{ gid: 'g-1', title: '摄影' }],
    })

    const rail = screen.getByRole('complementary')
    const navigation = screen.getByRole('navigation', { name: '主导航' })
    const tabList = screen.getByRole('tablist', { name: '首页时间线分组' })
    const controls = screen.getByRole('group', { name: '界面控制' })

    expect(rail).toHaveClass('min-h-0', 'overflow-hidden')
    expect(navigation).toHaveClass('min-h-0', 'flex-1', 'overflow-hidden')
    expect(tabList).toHaveClass('min-h-0', 'flex-1', 'overflow-y-auto')
    expect(controls).toHaveClass('shrink-0')
    expect(tabList.contains(controls)).toBe(false)
  })

  it('collects notification and DM unread badges on the unified inbox entry', async () => {
    checkUnreadNotificationsMock.mockResolvedValue({
      mentions: 0,
      comments: 0,
      likes: 0,
      dm: 1,
    })

    renderNavigationRail()

    const inbox = await screen.findByRole('link', { name: '通知，有未读' })
    const badge = inbox.querySelector('[data-unread-badge="1"]')
    expect(badge).toHaveClass('mist-unread-badge')
    expect(badge?.parentElement).toHaveClass('mist-nav-icon')
    expect(badge).toHaveAttribute('aria-hidden', 'true')
    expect(inbox).toHaveAttribute('aria-label', '通知，有未读')
  })

  it('does not poll unread counts when notifications and DMs are hidden', async () => {
    getAppSettingsStore().setState({
      ...getAppSettingsStore().getState(),
      navigation: {
        ...getAppSettingsStore().getState().navigation,
        showNotifications: false,
        showDMs: false,
      },
    })

    renderNavigationRail()

    await waitFor(() => {
      expect(checkUnreadNotificationsMock).not.toHaveBeenCalled()
    })
  })

  it('polls unread counts when either notification entry point is visible', async () => {
    getAppSettingsStore().setState({
      ...getAppSettingsStore().getState(),
      navigation: {
        ...getAppSettingsStore().getState().navigation,
        showNotifications: false,
        showDMs: true,
      },
    })

    renderNavigationRail()

    await waitFor(() => {
      expect(checkUnreadNotificationsMock).toHaveBeenCalledTimes(1)
    })
  })
})
