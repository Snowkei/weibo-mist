import { useInfiniteQuery, useQuery } from '@tanstack/react-query'
import { useEffect, useMemo, useRef, useState } from 'react'

import { Spinner } from '@/components/ui/spinner'
import { useAppSettings } from '@/lib/app-settings-store'
import { usePageRuntime } from '@/lib/weibo/app/page-runtime'
import { InfiniteFeedList } from '@/lib/weibo/components/infinite-feed-list'
import { PageErrorState } from '@/lib/weibo/components/page-state'
import { SectionTabsHeader, TabOrderDialog } from '@/lib/weibo/components/sortable-section-tabs'
import {
  exploreGroupsQueryOptions,
  exploreTimelineInfiniteOptions,
} from '@/lib/weibo/data/weibo-data'
import type { ExploreGroup } from '@/lib/weibo/models/explore'
import type { TimelinePage } from '@/lib/weibo/models/feed'
import { exploreTabOptions, type TabOption } from '@/lib/weibo/tab-order'

function resetMainScrollAfterRouteChange(resetMainScroll: () => void) {
  requestAnimationFrame(resetMainScroll)
}

export interface ExplorePageProps {
  source?: { groupId: string }
}

export function ExplorePage({ source }: ExplorePageProps = {}) {
  const runtime = usePageRuntime()
  const page = source ? { kind: 'explore' as const, ...source } : runtime.page
  const rewriteEnabled = useAppSettings((s) => s.appearance.rewriteEnabled)
  const exploreGroupOrder = useAppSettings((s) => s.tabs.exploreGroupOrder)
  const updateSettings = useAppSettings((s) => s.updateSettings)
  const [orderDialogOpen, setOrderDialogOpen] = useState(false)

  const groupId = page.kind === 'explore' ? page.groupId : '102803'
  const isEnabled = rewriteEnabled && (source !== undefined || page.kind === 'explore')

  const groupsQuery = useQuery(exploreGroupsQueryOptions)
  const groups = useMemo(() => groupsQuery.data ?? [], [groupsQuery.data])
  const groupOptions: TabOption[] = useMemo(
    () =>
      groups.length > 0
        ? exploreTabOptions(groups, exploreGroupOrder)
        : [{ value: '102803', label: '热门' }],
    [exploreGroupOrder, groups],
  )
  const activeGroup = groups.find((g) => g.gid === groupId) ?? groups[0]

  const timelineQuery = useInfiniteQuery({
    ...exploreTimelineInfiniteOptions(
      activeGroup ?? {
        gid: groupId,
        containerid: groupId,
        title: '',
      },
    ),
    enabled: isEnabled && Boolean(activeGroup),
  })

  const errorMessage =
    timelineQuery.error instanceof Error && !timelineQuery.isFetchNextPageError
      ? timelineQuery.error.message
      : null
  const loadMoreErrorMessage =
    timelineQuery.error instanceof Error && timelineQuery.isFetchNextPageError
      ? timelineQuery.error.message
      : null
  const hasNextPage = Boolean(timelineQuery.hasNextPage)
  const isFetchingNextPage = timelineQuery.isFetchingNextPage
  const isLoading = timelineQuery.isLoading
  const isRefreshing = timelineQuery.isFetching && !isFetchingNextPage && !isLoading

  const manualRefreshRef = useRef(false)

  useEffect(() => {
    if (manualRefreshRef.current && !isRefreshing) {
      manualRefreshRef.current = false
      runtime.scrollToTop()
    }
  }, [isRefreshing, runtime])

  const handleGroupClick = (group: ExploreGroup) => {
    if (group.gid === groupId) return
    runtime.navigate(`/hot/weibo/${group.gid}`, {
      replace: runtime.navigationMode === 'column',
    })
    resetMainScrollAfterRouteChange(runtime.resetScroll)
  }

  const activeGroupLabel =
    activeGroup?.title ?? groupOptions.find((option) => option.value === groupId)?.label ?? '热门'

  const reorderGroups = (nextOrder: string[]) => {
    const currentOrder = groupOptions.map((option) => option.value)
    if (nextOrder.some((value, index) => value !== currentOrder[index])) {
      void updateSettings({ tabs: { exploreGroupOrder: nextOrder } })
    }
  }

  return (
    <div className="flex flex-col">
      <SectionTabsHeader
        title="探索"
        activeTitle={`探索 · ${activeGroupLabel}`}
        tabListLabel="探索标签"
        manageLabel="调整探索标签顺序"
        options={groupOptions}
        value={groupId}
        onChange={(value) => {
          const group = groups.find((g) => g.gid === value)
          if (group) {
            handleGroupClick(group)
          }
        }}
        onManage={() => setOrderDialogOpen(true)}
        onRefresh={() => {
          manualRefreshRef.current = true
          void timelineQuery.refetch()
        }}
        isRefreshing={isRefreshing}
      />
      <TabOrderDialog
        open={orderDialogOpen}
        onOpenChange={setOrderDialogOpen}
        title="探索标签排序"
        description="调整探索页顶部标签的排列顺序。每个标签都会打开对应的探索频道，调整后立即生效。"
        listLabel="探索标签顺序"
        items={groupOptions}
        onReorder={reorderGroups}
        onReset={() => void updateSettings({ tabs: { exploreGroupOrder: [] } })}
      />

      <div className="flex flex-col gap-3">
        {groupsQuery.isLoading ? (
          <div className="flex justify-center py-4">
            <Spinner size="sm" />
          </div>
        ) : null}
        {groupsQuery.error ? (
          <PageErrorState description="加载分组失败" onRetry={() => void groupsQuery.refetch()} />
        ) : null}
        <InfiniteFeedList
          scrollRootRef={runtime.scrollRootRef}
          pages={timelineQuery.data?.pages as TimelinePage[] | undefined}
          emptyLabel="暂无内容"
          loadingLabel="正在加载探索内容…"
          errorMessage={errorMessage}
          loadMoreErrorMessage={loadMoreErrorMessage}
          isLoading={isLoading}
          hasNextPage={hasNextPage}
          isFetchingNextPage={isFetchingNextPage}
          fetchNextPage={timelineQuery.fetchNextPage}
          onRetry={() => void timelineQuery.refetch()}
        />
      </div>
    </div>
  )
}
