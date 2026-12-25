import { useInfiniteQuery, useQuery } from '@tanstack/react-query'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'

import type { HomeTab } from '@/lib/app-settings'
import { useAppSettings } from '@/lib/app-settings-store'
import { useAppShellContext } from '@/lib/weibo/app/app-shell-layout'
import { usePageRuntime } from '@/lib/weibo/app/page-runtime'
import { HomeGroupDialog } from '@/lib/weibo/components/home-group-dialog'
import {
  HomeTimelineHeader,
  type HomeTimelineHeaderOption,
  type HomeTimelineMenuValue,
} from '@/lib/weibo/components/home-timeline-header'
import { InfiniteFeedList } from '@/lib/weibo/components/infinite-feed-list'
import { NewPostsBubble } from '@/lib/weibo/components/new-posts-bubble'
import {
  flattenInfiniteItems,
  followingNewPostsCheckOptions,
  followGroupsQueryOptions,
  homeTimelineInfiniteOptions,
} from '@/lib/weibo/data/weibo-data'
import { resolvePinnedHomeGroups } from '@/lib/weibo/home-group-tabs'
import {
  getDefaultFollowGroupForHomeTab,
  getHomeTabForDefaultFollowGroupId,
} from '@/lib/weibo/models/explore-utils'
import type { FeedItem, TimelinePage } from '@/lib/weibo/models/feed'
import { homeTimelinePathFromTab } from '@/lib/weibo/route/home-timeline-path'

export interface HomeTimelinePageProps {
  source?: { tab: HomeTab; groupId?: string }
}

function tabMenuValue(tab: HomeTab): HomeTimelineMenuValue {
  return `tab:${tab}`
}

function groupMenuValue(gid: string): HomeTimelineMenuValue {
  return `group:${gid}`
}

const HOME_TIMELINE_OPTIONS: HomeTimelineHeaderOption[] = [
  { value: tabMenuValue('for-you'), label: '为你推荐' },
  { value: tabMenuValue('following'), label: '正在关注' },
  { value: tabMenuValue('special-follow'), label: '特别关注' },
  { value: tabMenuValue('friend-circle'), label: '好友圈' },
]

function resetMainScrollAfterRouteChange(resetMainScroll: () => void) {
  requestAnimationFrame(resetMainScroll)
}

function getTimelineErrorMessage(error: unknown, phase: 'initial' | 'load-more') {
  if (!(error instanceof Error)) return null
  if (error.message.includes('timeout')) return '请求超时，请检查网络后重试。'
  if (/401|403|unauthorized/i.test(error.message)) {
    return '登录状态可能已失效，请重新登录微博后重试。'
  }
  return phase === 'initial'
    ? '微博时间线加载失败，请稍后重试。'
    : '暂时无法加载更多微博，请稍后重试。'
}

export function HomeTimelinePage({ source }: HomeTimelinePageProps = {}) {
  const ctx = useAppShellContext()
  const runtime = usePageRuntime()
  const page = source ? { kind: 'home' as const, ...source } : runtime.page
  const rewriteEnabled = useAppSettings((s) => s.appearance.rewriteEnabled)
  const homePinnedGroups = useAppSettings((s) => s.home.homePinnedGroups)
  const [groupDialogOpen, setGroupDialogOpen] = useState(false)

  const pageTab = page.kind === 'home' ? page.tab : 'for-you'
  const isEnabled = rewriteEnabled && (source !== undefined || page.kind === 'home')

  const groupIdFromUrl = page.kind === 'home' && page.groupId ? page.groupId : null
  const selectedGroupGid = groupIdFromUrl ?? 'default'

  const groupsQuery = useQuery({
    ...followGroupsQueryOptions,
    enabled: isEnabled,
  })

  const defaultGroups = groupsQuery.data?.defaultGroups
  const activeTab = getHomeTabForDefaultFollowGroupId(defaultGroups, groupIdFromUrl) ?? pageTab
  const defaultTimelineGroup =
    activeTab === 'special-follow' || activeTab === 'friend-circle'
      ? getDefaultFollowGroupForHomeTab(defaultGroups, activeTab)
      : null
  const groupListId =
    activeTab === 'following'
      ? selectedGroupGid !== 'default'
        ? selectedGroupGid
        : null
      : (defaultTimelineGroup?.gid ?? null)
  const followingNewPostsGroupKey = groupListId ?? 'default'
  const isResolvingGroupIdFromUrl =
    pageTab === 'following' && groupIdFromUrl !== null && groupsQuery.isPending

  const timelineQuery = useInfiniteQuery({
    ...homeTimelineInfiniteOptions(activeTab, groupListId),
    enabled: isEnabled && !isResolvingGroupIdFromUrl,
  })

  const items = useMemo(
    () => flattenInfiniteItems<FeedItem>(timelineQuery.data?.pages as TimelinePage[] | undefined),
    [timelineQuery.data?.pages],
  )

  const errorMessage = !timelineQuery.isFetchNextPageError
    ? getTimelineErrorMessage(timelineQuery.error, 'initial')
    : null
  const loadMoreErrorMessage = timelineQuery.isFetchNextPageError
    ? getTimelineErrorMessage(timelineQuery.error, 'load-more')
    : null
  const hasNextPage = Boolean(timelineQuery.hasNextPage)
  const isFetchingNextPage = timelineQuery.isFetchingNextPage
  const isLoading = timelineQuery.isLoading || isResolvingGroupIdFromUrl
  const isRefreshing = timelineQuery.isFetching && !isFetchingNextPage && !isLoading

  // ─── New posts check (following tab only) ───
  const followingFirstItemId =
    items.length > 0 && activeTab === 'following' ? (items[0]?.id ?? null) : null

  const newPostsCheckQuery = useQuery({
    ...followingNewPostsCheckOptions(followingFirstItemId, groupListId),
    enabled: isEnabled && activeTab === 'following' && followingFirstItemId !== null,
    refetchOnWindowFocus: true,
  })

  const [dismissedNewPostsCheckAtByGroup, setDismissedNewPostsCheckAtByGroup] = useState<
    Record<string, number>
  >({})
  const dismissedForGroup = dismissedNewPostsCheckAtByGroup[followingNewPostsGroupKey] ?? 0
  const showNewPostsBubble =
    activeTab === 'following' &&
    Boolean(newPostsCheckQuery.data) &&
    !newPostsCheckQuery.isFetching &&
    newPostsCheckQuery.dataUpdatedAt > dismissedForGroup

  // Scroll to top only after a triggered refresh completes, mirroring
  // explore / notifications / favorites. The trigger itself (refetch + bubble
  // dismissal) stays synchronous so the spinner shows immediately.
  const manualRefreshRef = useRef(false)
  useEffect(() => {
    if (manualRefreshRef.current && !isRefreshing) {
      manualRefreshRef.current = false
      runtime.scrollToTop()
    }
  }, [isRefreshing, runtime])

  const handleTimelineRefresh = useCallback(() => {
    manualRefreshRef.current = true
    setDismissedNewPostsCheckAtByGroup((current) => ({
      ...current,
      [followingNewPostsGroupKey]: Date.now(),
    }))
    void timelineQuery.refetch()
  }, [timelineQuery, followingNewPostsGroupKey])

  const isCustomGroupRoute = activeTab === 'following' && selectedGroupGid !== 'default'
  const handleTimelineMenuChange = useCallback(
    (value: HomeTimelineMenuValue) => {
      if (value.startsWith('group:')) {
        const gid = value.slice('group:'.length)
        if (gid === selectedGroupGid) return
        if (runtime.navigationMode === 'column') {
          runtime.navigate(`/mygroups?gid=${gid}`, { replace: true })
        } else {
          ctx.onFollowGroupChange(gid)
        }
        resetMainScrollAfterRouteChange(runtime.resetScroll)
        return
      }

      const tab = value.slice('tab:'.length) as HomeTab
      if (!isCustomGroupRoute && tab === activeTab) return
      if (runtime.navigationMode === 'column') {
        runtime.navigate(homeTimelinePathFromTab(tab, defaultGroups), { replace: true })
      } else {
        ctx.onHomeTabChange(tab)
      }
      resetMainScrollAfterRouteChange(runtime.resetScroll)
    },
    [activeTab, ctx, defaultGroups, isCustomGroupRoute, runtime, selectedGroupGid],
  )

  const groups = groupsQuery.data?.groups ?? []
  const allCustomGroupOptions: HomeTimelineHeaderOption[] = groups.map((group) => ({
    value: groupMenuValue(group.gid),
    label: group.title,
  }))
  const pinnedGroups = resolvePinnedHomeGroups(groups, homePinnedGroups)
  const pinnedGroupOptions: HomeTimelineHeaderOption[] = pinnedGroups.map((group) => ({
    value: groupMenuValue(group.gid ?? ''),
    label: group.label,
  }))
  const activeCustomOption = isCustomGroupRoute
    ? allCustomGroupOptions.find((option) => option.value === groupMenuValue(selectedGroupGid))
    : undefined
  const customGroupOptions =
    activeCustomOption &&
    !pinnedGroupOptions.some((option) => option.value === activeCustomOption.value)
      ? [...pinnedGroupOptions, activeCustomOption]
      : pinnedGroupOptions
  const activeGroup = isCustomGroupRoute
    ? allCustomGroupOptions.find((option) => option.value === groupMenuValue(selectedGroupGid))
    : undefined
  const activeTitle = isCustomGroupRoute
    ? (activeGroup?.label ?? '自定义分组')
    : (HOME_TIMELINE_OPTIONS.find((option) => option.value === tabMenuValue(activeTab))?.label ??
      '为你推荐')

  return (
    <div className="relative">
      <HomeTimelineHeader
        activeTitle={activeTitle}
        tabs={HOME_TIMELINE_OPTIONS}
        groups={customGroupOptions}
        activeTabValue={tabMenuValue(activeTab)}
        activeGroupValue={isCustomGroupRoute ? groupMenuValue(selectedGroupGid) : undefined}
        onChange={handleTimelineMenuChange}
        onManage={() => setGroupDialogOpen(true)}
        onRefresh={handleTimelineRefresh}
        isRefreshing={isRefreshing}
        rightAction={
          showNewPostsBubble ? (
            <NewPostsBubble
              key={newPostsCheckQuery.dataUpdatedAt}
              authors={newPostsCheckQuery.data?.authors ?? []}
              count={newPostsCheckQuery.data?.count ?? 0}
            />
          ) : undefined
        }
      />
      <HomeGroupDialog
        open={groupDialogOpen}
        onOpenChange={setGroupDialogOpen}
        customGroups={groups}
        mode="home"
      />

      <div className="flex flex-col">
        <InfiniteFeedList
          scrollRootRef={runtime.scrollRootRef}
          pages={timelineQuery.data?.pages as TimelinePage[] | undefined}
          emptyLabel="此时间线暂无内容"
          loadingLabel="正在加载微博时间线…"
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
