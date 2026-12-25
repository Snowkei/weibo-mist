import { useInfiniteQuery, useQuery } from '@tanstack/react-query'
import { FolderHeart } from 'lucide-react'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'

import { Button } from '@/components/ui/button'
import { Spinner } from '@/components/ui/spinner'
import { useAppSettings } from '@/lib/app-settings-store'
import { usePageRuntime } from '@/lib/weibo/app/page-runtime'
import { HomeGroupDialog } from '@/lib/weibo/components/home-group-dialog'
import {
  HomeTimelineHeader,
  type HomeTimelineHeaderOption,
} from '@/lib/weibo/components/home-timeline-header'
import { InfiniteFeedList } from '@/lib/weibo/components/infinite-feed-list'
import {
  flattenInfiniteItems,
  followGroupsQueryOptions,
  homeTimelineInfiniteOptions,
} from '@/lib/weibo/data/weibo-data'
import { resolveOrderedFollowGroups } from '@/lib/weibo/home-group-tabs'
import type { FeedItem, TimelinePage } from '@/lib/weibo/models/feed'

function timelineErrorMessage(error: unknown, phase: 'initial' | 'load-more') {
  if (!(error instanceof Error)) return null
  if (error.message.includes('timeout')) return '请求超时，请检查网络后重试。'
  if (/401|403|unauthorized/i.test(error.message)) {
    return '登录状态可能已失效，请重新登录微博后重试。'
  }
  return phase === 'initial'
    ? '这个分组的微博加载失败，请稍后重试。'
    : '暂时无法加载更多微博，请稍后重试。'
}

/**
 * 左栏一级“关注分组”页面。
 *
 * 顶部的每一个标签都是微博账号里真实存在的关注分组；顺序来自 homeGroupOrder，
 * 每个标签下面就是该分组关注用户的微博列表。
 */
export function FollowGroupsPage() {
  const runtime = usePageRuntime()
  const rewriteEnabled = useAppSettings((state) => state.appearance.rewriteEnabled)
  const homeGroupOrder = useAppSettings((state) => state.home.homeGroupOrder)
  const [dialogOpen, setDialogOpen] = useState(false)

  const groupsQuery = useQuery({ ...followGroupsQueryOptions, enabled: rewriteEnabled })
  const orderedGroups = useMemo(
    () => resolveOrderedFollowGroups(groupsQuery.data?.groups ?? [], homeGroupOrder),
    [groupsQuery.data?.groups, homeGroupOrder],
  )
  const urlGid =
    runtime.page.kind === 'home' && runtime.page.followGroups ? runtime.page.groupId : undefined
  const activeGroup = orderedGroups.find((group) => group.gid === urlGid) ?? orderedGroups[0]
  const activeGid = activeGroup?.gid ?? null

  useEffect(() => {
    if (!rewriteEnabled || !groupsQuery.isSuccess) return
    if (!activeGid) return
    if (urlGid === activeGid) return
    runtime.navigate(`/mygroups?view=groups&gid=${encodeURIComponent(activeGid)}`, {
      replace: true,
    })
  }, [activeGid, groupsQuery.isSuccess, rewriteEnabled, runtime, urlGid])

  const timelineQuery = useInfiniteQuery({
    ...homeTimelineInfiniteOptions('following', activeGid),
    enabled: rewriteEnabled && groupsQuery.isSuccess && Boolean(activeGid),
  })

  const items = timelineQuery.data
    ? flattenInfiniteItems<FeedItem>(timelineQuery.data.pages as TimelinePage[])
    : []
  const errorMessage = timelineQuery.isFetchNextPageError
    ? null
    : timelineErrorMessage(timelineQuery.error, 'initial')
  const loadMoreErrorMessage = timelineQuery.isFetchNextPageError
    ? timelineErrorMessage(timelineQuery.error, 'load-more')
    : null
  const isTimelineLoading =
    timelineQuery.isLoading || (Boolean(activeGid) && timelineQuery.isPending)

  const manualRefreshRef = useRef(false)
  const isRefreshing =
    timelineQuery.isFetching && !timelineQuery.isFetchingNextPage && !isTimelineLoading
  useEffect(() => {
    if (manualRefreshRef.current && !isRefreshing) {
      manualRefreshRef.current = false
      runtime.scrollToTop()
    }
  }, [isRefreshing, runtime])

  const handleRefresh = useCallback(() => {
    manualRefreshRef.current = true
    void timelineQuery.refetch()
  }, [timelineQuery])

  const handleTabChange = useCallback(
    (value: string) => {
      if (!value.startsWith('group:')) return
      const gid = value.slice('group:'.length)
      if (!gid || gid === activeGid) return
      runtime.navigate(`/mygroups?view=groups&gid=${encodeURIComponent(gid)}`, { replace: true })
      requestAnimationFrame(runtime.resetScroll)
    },
    [activeGid, runtime],
  )

  const groupOptions: HomeTimelineHeaderOption[] = orderedGroups.map((group) => ({
    value: `group:${group.gid}`,
    label: group.title || '未命名分组',
  }))

  return (
    <div className="relative">
      <HomeTimelineHeader
        title="分组"
        tabListLabel="我的分组"
        manageLabel="管理分组标签"
        activeTitle={activeGroup?.title || '分组'}
        tabs={groupOptions}
        groups={[]}
        activeTabValue={activeGid ? `group:${activeGid}` : 'tab:following'}
        onChange={handleTabChange}
        onManage={() => setDialogOpen(true)}
        onRefresh={handleRefresh}
        isRefreshing={isRefreshing}
      />

      {groupsQuery.isPending ? (
        <div className="text-muted-foreground flex min-h-52 flex-col items-center justify-center gap-3 text-sm">
          <Spinner size="sm" />
          正在读取分组…
        </div>
      ) : groupsQuery.isError ? (
        <div className="flex min-h-52 flex-col items-center justify-center gap-3 px-6 text-center">
          <div className="text-foreground text-[15px] font-semibold">分组加载失败</div>
          <div className="text-muted-foreground text-sm">
            {groupsQuery.error instanceof Error
              ? groupsQuery.error.message
              : '请稍后重试或检查微博登录状态。'}
          </div>
          <Button
            type="button"
            size="sm"
            variant="secondary"
            className="rounded-full"
            onClick={() => void groupsQuery.refetch()}
          >
            重新加载
          </Button>
        </div>
      ) : orderedGroups.length === 0 ? (
        <div className="flex min-h-60 flex-col items-center justify-center gap-3 px-8 text-center">
          <div className="bg-muted/70 text-muted-foreground grid size-12 place-items-center rounded-2xl">
            <FolderHeart aria-hidden="true" className="size-5" />
          </div>
          <div className="text-foreground text-[16px] font-semibold">还没有自定义分组</div>
          <div className="text-muted-foreground max-w-[320px] text-sm leading-6">
            新建一个分组后，它会出现在这里和首页顶部，方便随时查看该分组里的微博。
          </div>
          <Button
            type="button"
            size="sm"
            className="mt-1 rounded-full"
            onClick={() => setDialogOpen(true)}
          >
            新建分组
          </Button>
        </div>
      ) : (
        <InfiniteFeedList
          key={activeGid ?? 'empty-group'}
          scrollRootRef={runtime.scrollRootRef}
          pages={
            items.length > 0 ? (timelineQuery.data?.pages as TimelinePage[] | undefined) : undefined
          }
          emptyLabel="这个分组暂时没有微博"
          loadingLabel="正在加载分组微博…"
          errorMessage={errorMessage}
          loadMoreErrorMessage={loadMoreErrorMessage}
          isLoading={isTimelineLoading}
          hasNextPage={Boolean(timelineQuery.hasNextPage)}
          isFetchingNextPage={timelineQuery.isFetchingNextPage}
          fetchNextPage={timelineQuery.fetchNextPage}
          onRetry={() => void timelineQuery.refetch()}
        />
      )}

      <HomeGroupDialog
        open={dialogOpen}
        onOpenChange={setDialogOpen}
        customGroups={groupsQuery.data?.groups ?? []}
        mode="follow-groups"
      />
    </div>
  )
}
