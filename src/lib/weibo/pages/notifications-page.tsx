import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { cn } from 'cn'
import { Bell, CheckCheck, Heart, MessageCircle, MessageSquareText } from 'lucide-react'
import { useEffect, useMemo, useRef, useState, type RefObject } from 'react'

import { Button } from '@/components/ui/button'
import { Spinner } from '@/components/ui/spinner'
import { useAppSettings } from '@/lib/app-settings-store'
import { usePageRuntime } from '@/lib/weibo/app/page-runtime'
import { NotificationList } from '@/lib/weibo/components/notification-list'
import { PageErrorState, PageLoadingState } from '@/lib/weibo/components/page-state'
import { TimelineTopBar } from '@/lib/weibo/components/timeline-top-bar'
import { UnreadBadge } from '@/lib/weibo/components/unread-badge'
import {
  NOTIFICATION_INFINITE_QUERY_MAX_PAGES,
  markAllDirectMessagesRead,
  unreadNotificationsQueryOptions,
} from '@/lib/weibo/data/weibo-data'
import type { UnreadCounts } from '@/lib/weibo/data/weibo-data'
import type { DirectMessageNotification, NotificationItem } from '@/lib/weibo/models/notification'
import type { NotificationTab } from '@/lib/weibo/route/page-descriptor'

const NOTIFICATION_TABS: Array<{
  value: NotificationTab
  label: string
  icon: typeof Bell
}> = [
  { value: 'mentions', label: '@我', icon: Bell },
  { value: 'comments', label: '评论', icon: MessageSquareText },
  { value: 'likes', label: '赞', icon: Heart },
  { value: 'dms', label: '私信', icon: MessageCircle },
]

const TAB_ROUTES: Record<NotificationTab, string> = {
  dms: '/chat/inbox',
  mentions: '/at/weibo',
  comments: '/comment/inbox',
  likes: '/like/inbox',
}

function resetMainScrollAfterRouteChange(resetMainScroll: () => void) {
  requestAnimationFrame(resetMainScroll)
}

function NotificationTabContent({
  items,
  hasNextPage,
  isFetchingNextPage,
  isLoading,
  errorMessage,
  onFetchNextPage,
  onRefetch,
  emptyLabel,
  scrollRootRef,
}: {
  items: NotificationItem[]
  hasNextPage: boolean
  isFetchingNextPage: boolean
  isLoading: boolean
  errorMessage: string | null
  onFetchNextPage: () => void
  onRefetch: () => void
  emptyLabel: string
  scrollRootRef: RefObject<HTMLElement | null>
}) {
  const loadMoreRef = useRef<HTMLDivElement | null>(null)
  const onFetchNextPageRef = useRef(onFetchNextPage)
  const isFetchingNextPageRef = useRef(isFetchingNextPage)

  useEffect(() => {
    onFetchNextPageRef.current = onFetchNextPage
    isFetchingNextPageRef.current = isFetchingNextPage
  }, [isFetchingNextPage, onFetchNextPage])

  useEffect(() => {
    const el = loadMoreRef.current
    if (!el || !hasNextPage) return

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0]?.isIntersecting && !isFetchingNextPageRef.current) {
          onFetchNextPageRef.current()
        }
      },
      { root: scrollRootRef.current, threshold: 0.2 },
    )

    observer.observe(el)
    return () => observer.disconnect()
  }, [hasNextPage, scrollRootRef])

  if (isLoading) {
    return <PageLoadingState label="正在加载…" />
  }

  if (errorMessage) {
    return <PageErrorState description={errorMessage} onRetry={onRefetch} />
  }

  return (
    <>
      <NotificationList items={items} emptyLabel={emptyLabel} />
      {hasNextPage && (
        <div ref={loadMoreRef} className="flex justify-center py-3">
          {isFetchingNextPage ? <Spinner size="sm" /> : null}
        </div>
      )}
      {hasNextPage && !isFetchingNextPage && (
        <Button variant="outline" onClick={onFetchNextPage}>
          加载下一页
        </Button>
      )}
    </>
  )
}

export function NotificationsPage({ source }: { source?: { tab: NotificationTab } } = {}) {
  const runtime = usePageRuntime()
  const page = runtime.page
  const rewriteEnabled = useAppSettings((s) => s.appearance.rewriteEnabled)
  const activeTab = source?.tab ?? (page.kind === 'notifications' ? page.tab : 'dms')
  const isEnabled = rewriteEnabled && (source !== undefined || page.kind === 'notifications')
  const queryClient = useQueryClient()
  const [readNotice, setReadNotice] = useState<string | null>(null)

  const handleTabChange = (tab: string) => {
    if (tab === activeTab) return
    runtime.navigate(TAB_ROUTES[tab as NotificationTab], {
      replace: runtime.navigationMode === 'column',
    })
    resetMainScrollAfterRouteChange(runtime.resetScroll)
  }

  const notificationsQuery = useInfiniteQuery({
    queryKey: ['weibo', 'notifications', activeTab],
    queryFn: async ({ pageParam }) => {
      if (activeTab === 'dms') {
        const { loadDirectMessages } = await import('@/lib/weibo/data/weibo-data')
        return loadDirectMessages(pageParam)
      }
      if (activeTab === 'mentions') {
        const { loadMentions } = await import('@/lib/weibo/data/weibo-data')
        return loadMentions(pageParam)
      }
      if (activeTab === 'comments') {
        const { loadComments } = await import('@/lib/weibo/data/weibo-data')
        return loadComments(pageParam)
      }
      if (activeTab === 'likes') {
        const { loadLikes } = await import('@/lib/weibo/data/weibo-data')
        return loadLikes(pageParam)
      }
      return { items: [], nextCursor: null }
    },
    initialPageParam: null as string | null,
    getNextPageParam: (lastPage) => lastPage.nextCursor ?? undefined,
    maxPages: NOTIFICATION_INFINITE_QUERY_MAX_PAGES,
    staleTime: 30 * 60 * 1000,
    enabled: isEnabled,
  })

  const isRefreshing = notificationsQuery.isFetching && !notificationsQuery.isFetchingNextPage

  const manualRefreshRef = useRef(false)
  useEffect(() => {
    if (manualRefreshRef.current && !isRefreshing) {
      manualRefreshRef.current = false
      runtime.scrollToTop()
    }
  }, [isRefreshing, runtime])

  const handleRefresh = () => {
    manualRefreshRef.current = true
    void notificationsQuery.refetch()
  }

  const { data: unreadCounts } = useQuery<UnreadCounts>({
    ...unreadNotificationsQueryOptions,
    enabled: isEnabled,
  })

  const items = useMemo(
    () => notificationsQuery.data?.pages.flatMap((p) => p.items) ?? [],
    [notificationsQuery.data?.pages],
  )
  const dmUnreadOnPage = useMemo(
    () =>
      items.reduce(
        (total, item) => total + ('kind' in item && item.kind === 'dm' ? (item.unread ?? 0) : 0),
        0,
      ),
    [items],
  )
  const tabCount = (tab: NotificationTab): number => {
    if (tab === 'dms') return activeTab === 'dms' ? dmUnreadOnPage : (unreadCounts?.dm ?? 0)
    return unreadCounts?.[tab] ?? 0
  }

  const markReadMutation = useMutation({
    mutationFn: () =>
      markAllDirectMessagesRead(
        items.filter(
          (item): item is DirectMessageNotification => 'kind' in item && item.kind === 'dm',
        ),
      ),
    onSuccess: (result) => {
      if (result.total === 0) {
        setReadNotice('当前没有未读会话')
        return
      }
      queryClient.setQueriesData(
        { queryKey: ['weibo', 'notifications', 'dms'] },
        (current: unknown) => {
          if (!current || typeof current !== 'object' || !('pages' in current)) return current
          const data = current as { pages: Array<{ items: NotificationItem[] }> }
          return {
            ...data,
            pages: data.pages.map((pageData) => ({
              ...pageData,
              items: pageData.items.map((item) =>
                'kind' in item && item.kind === 'dm' && result.clearedIds.includes(item.id)
                  ? { ...item, unread: 0 }
                  : item,
              ),
            })),
          }
        },
      )
      queryClient.setQueryData<UnreadCounts>(unreadNotificationsQueryOptions.queryKey, (current) =>
        current
          ? { ...current, dm: Math.max(0, (current.dm ?? 0) - result.unreadCleared) }
          : current,
      )
      setReadNotice(
        result.failed > 0
          ? `已读 ${result.cleared}/${result.total} 个会话，${result.failed} 个未能标记`
          : `已将 ${result.cleared} 个会话标为已读`,
      )
      void queryClient.invalidateQueries({
        queryKey: ['weibo', 'notifications', 'dms'],
        refetchType: 'none',
      })
    },
    onError: (error) => {
      setReadNotice(`标记已读失败：${error instanceof Error ? error.message : '请稍后重试'}`)
    },
  })

  const errorMessage =
    notificationsQuery.error instanceof Error ? notificationsQuery.error.message : null
  return (
    <div className="flex flex-col">
      <TimelineTopBar title="通知" onRefresh={handleRefresh} isRefreshing={isRefreshing} />

      <div className="border-border/45 bg-card/65 sticky top-0 z-10 border-b px-3 py-2 backdrop-blur-xl">
        <div
          role="tablist"
          aria-label="通知分类"
          data-liquid-tabs="grid"
          className="grid grid-cols-4 gap-0.5"
        >
          {NOTIFICATION_TABS.map(({ value, label, icon: Icon }) => {
            const active = activeTab === value
            return (
              <button
                key={value}
                type="button"
                role="tab"
                aria-selected={active}
                aria-controls={`notification-panel-${value}`}
                onClick={() => handleTabChange(value)}
                className={cn(
                  'relative inline-flex h-9 items-center justify-center gap-1.5 rounded-full text-[13px] font-medium transition-all duration-200',
                  active
                    ? 'bg-foreground text-background shadow-sm'
                    : 'text-muted-foreground hover:bg-muted/70 hover:text-foreground',
                )}
              >
                <Icon className="size-3.5" aria-hidden="true" />
                {label}
                {tabCount(value) > 0 && (
                  <UnreadBadge
                    count={tabCount(value)}
                    label={`${tabCount(value)} 条未读`}
                    className="mist-unread-badge--inline"
                  />
                )}
              </button>
            )
          })}
        </div>
      </div>

      {activeTab === 'dms' && (
        <div className="border-border/45 flex flex-wrap items-center justify-between gap-2 border-b px-4 py-2.5">
          <span aria-live="polite" className="text-muted-foreground text-xs">
            {readNotice ??
              (dmUnreadOnPage > 0
                ? `有 ${dmUnreadOnPage} 条私信未读，可逐个或一键标为已读`
                : '当前私信均已读')}
          </span>
          <Button
            type="button"
            size="sm"
            variant="outline"
            className="h-8 gap-1.5 rounded-full px-3 text-xs"
            disabled={dmUnreadOnPage === 0 || markReadMutation.isPending}
            onClick={() => {
              setReadNotice(null)
              markReadMutation.mutate()
            }}
          >
            <CheckCheck aria-hidden="true" className="size-3.5" />
            {markReadMutation.isPending ? '正在标记已读…' : '一键已读'}
          </Button>
        </div>
      )}

      <div id={`notification-panel-${activeTab}`} role="tabpanel" className="flex flex-col">
        <NotificationTabContent
          items={items}
          hasNextPage={Boolean(notificationsQuery.hasNextPage)}
          isFetchingNextPage={notificationsQuery.isFetchingNextPage}
          isLoading={notificationsQuery.isLoading}
          errorMessage={errorMessage}
          onFetchNextPage={() => void notificationsQuery.fetchNextPage()}
          onRefetch={handleRefresh}
          scrollRootRef={runtime.scrollRootRef}
          emptyLabel={
            activeTab === 'dms'
              ? '暂无私信'
              : activeTab === 'mentions'
                ? '暂无@内容'
                : activeTab === 'comments'
                  ? '暂无评论'
                  : '暂无赞'
          }
        />
      </div>
    </div>
  )
}
