import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { cleanup, render, screen, waitFor } from '@testing-library/react'
import { Outlet } from 'react-router'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { AppRoot } from '@/lib/weibo/app/app-root'
import * as repositoryModule from '@/lib/weibo/data/weibo-io'

vi.mock('@/lib/weibo/app/app-shell', () => ({
  AppShell: () => <Outlet />,
}))

vi.mock('@/lib/weibo/app/error-boundary', () => ({
  AppErrorBoundary: ({ children }: { children: React.ReactNode }) => children,
}))

vi.mock('@/lib/app-settings-store', () => ({
  useAppSettings: vi.fn((selector) => selector({ appearance: { motionPreference: 'system' } })),
}))

vi.mock('@/lib/weibo/data/weibo-io', async () => {
  const actual = await vi.importActual<typeof import('@/lib/weibo/data/weibo-io')>(
    '@/lib/weibo/data/weibo-io',
  )

  return {
    ...actual,
    loadEmoticonConfig: vi.fn(async () => ({ groups: [], phraseMap: {} })),
  }
})

vi.mock('@/lib/weibo/pages/notifications-page', () => ({
  NotificationsPage: () => <div>notifications-route</div>,
}))

vi.mock('@/lib/weibo/pages/status-detail-page', () => ({
  StatusDetailPage: () => <div>status-detail-route</div>,
}))

describe('AppRoot', () => {
  afterEach(() => {
    cleanup()
    window.history.replaceState({}, '', '/')
  })

  it('prewarms emoticon config once on mount', async () => {
    const queryClient = new QueryClient()

    render(
      <QueryClientProvider client={queryClient}>
        <AppRoot />
      </QueryClientProvider>,
    )

    await waitFor(() => {
      expect(vi.mocked(repositoryModule.loadEmoticonConfig)).toHaveBeenCalledTimes(1)
    })
  })

  it.each(['/chat/inbox', '/at/weibo', '/comment/inbox', '/like/inbox'])(
    'routes %s to the notifications page',
    async (pathname) => {
      window.history.replaceState({}, '', pathname)

      render(<AppRoot />)

      expect(await screen.findByText('notifications-route')).toBeInTheDocument()
      expect(screen.queryByText('status-detail-route')).not.toBeInTheDocument()
    },
  )
})
