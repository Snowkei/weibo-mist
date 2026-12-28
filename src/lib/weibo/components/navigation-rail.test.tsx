import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { cleanup, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { APP_SETTINGS_STORAGE_KEY } from '@/lib/app-settings'
import { getAppSettingsStore, resetAppSettingsStoreForTest } from '@/lib/app-settings-store'
import { NavigationRail } from '@/lib/weibo/components/navigation-rail'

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
  }: {
    pageKind?: 'home' | 'profile' | 'status' | 'unsupported'
    viewingProfileUserId?: string | null
    rewriteEnabled?: boolean
    onRewriteEnabledChange?: (enabled: boolean) => void
    onHomeTabChange?: (tab: 'for-you' | 'following' | 'special-follow' | 'friend-circle') => void
    onFollowGroupChange?: (gid: string | null) => void
  } = {}) {
    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    })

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

  it('keeps timeline groups out of the sidebar and exposes one follow-groups entry', () => {
    mockMatchMedia(true)
    renderNavigationRail()

    const followGroups = screen.getByRole('link', { name: '分组' })
    expect(followGroups).toHaveAttribute('href', '/mygroups?view=groups')
    expect(followGroups).not.toHaveAttribute('aria-current')
    expect(screen.queryByRole('tablist')).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /^自定义分组$/ })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: '列管理' })).not.toBeInTheDocument()
  })

  it('marks only the follow-groups entry active on its route', () => {
    const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } })
    render(
      <QueryClientProvider client={queryClient}>
        <MemoryRouter initialEntries={['/mygroups?view=groups&gid=g-2']}>
          <NavigationRail
            pageKind="home"
            viewingProfileUserId={null}
            rewriteEnabled={false}
            theme="system"
            onRewriteEnabledChange={vi.fn()}
            onThemeChange={vi.fn()}
            onSettingsOpen={vi.fn()}
            onComposeOpen={vi.fn()}
            onSidebarCollapsedChange={vi.fn()}
          />
        </MemoryRouter>
      </QueryClientProvider>,
    )

    expect(screen.getByRole('link', { name: '分组' })).toHaveAttribute('aria-current', 'page')
    expect(screen.getByRole('link', { name: '主页' })).not.toHaveAttribute('aria-current')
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

  it('keeps the bottom controls separated from the primary navigation', () => {
    mockMatchMedia(true)
    renderNavigationRail()

    const rail = screen.getByRole('complementary')
    const navigation = screen.getByRole('navigation', { name: '主导航' })
    const controls = screen.getByRole('group', { name: '界面控制' })
    const scrollableItems = screen.getByTestId('primary-navigation-scroll')

    expect(rail).toHaveClass('min-h-0', 'overflow-hidden')
    expect(navigation).toHaveClass('min-h-0', 'flex-1', 'overflow-hidden')
    expect(scrollableItems).toHaveClass(
      'min-h-0',
      'flex-1',
      'overflow-y-auto',
      'overscroll-contain',
    )
    expect(scrollableItems.parentElement).toBe(navigation)
    expect(controls.parentElement).toBe(navigation)
    expect(controls).toHaveClass('shrink-0')
    expect(controls).not.toHaveClass('mt-auto')
    expect(navigation.querySelector('[role="tablist"]')).toBeNull()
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
