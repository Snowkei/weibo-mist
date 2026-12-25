import { useInfiniteQuery } from '@tanstack/react-query'
import { useState } from 'react'

import { SAVED_LIST_TAB_IDS, type SavedListTabId } from '@/lib/app-settings'
import { useAppSettings } from '@/lib/app-settings-store'
import { usePageRuntime } from '@/lib/weibo/app/page-runtime'
import { InfiniteFeedList } from '@/lib/weibo/components/infinite-feed-list'
import { SectionTabsHeader, TabOrderDialog } from '@/lib/weibo/components/sortable-section-tabs'
import { likedStatusesInfiniteOptions } from '@/lib/weibo/data/weibo-data'
import type { TimelinePage } from '@/lib/weibo/models/feed'
import { SAVED_LIST_LABELS, savedListTabOptions } from '@/lib/weibo/tab-order'

export function LikedStatusesPage({
  source,
  onSavedListChange,
}: {
  source?: { uid: string }
  onSavedListChange?: (value: 'favorites' | 'liked') => void
} = {}) {
  const runtime = usePageRuntime()
  const page = runtime.page
  const rewriteEnabled = useAppSettings((s) => s.appearance.rewriteEnabled)
  const savedListOrder = useAppSettings((s) => s.tabs.savedListOrder)
  const updateSettings = useAppSettings((s) => s.updateSettings)
  const [orderDialogOpen, setOrderDialogOpen] = useState(false)
  const options = savedListTabOptions(savedListOrder)

  const uid = source?.uid ?? (page.kind === 'liked' ? page.uid : '')
  const isEnabled = rewriteEnabled && (source !== undefined || page.kind === 'liked')

  const likedStatusesQuery = useInfiniteQuery({
    ...likedStatusesInfiniteOptions(uid),
    enabled: isEnabled && uid !== '',
  })

  const errorMessage =
    likedStatusesQuery.error instanceof Error && !likedStatusesQuery.isFetchNextPageError
      ? likedStatusesQuery.error.message
      : null
  const loadMoreErrorMessage =
    likedStatusesQuery.error instanceof Error && likedStatusesQuery.isFetchNextPageError
      ? likedStatusesQuery.error.message
      : null
  const hasNextPage = Boolean(likedStatusesQuery.hasNextPage)
  const isFetchingNextPage = likedStatusesQuery.isFetchingNextPage
  const isLoading = likedStatusesQuery.isLoading
  const isRefreshing = likedStatusesQuery.isFetching && !isFetchingNextPage && !isLoading
  const handleSavedListChange = (value: string) => {
    if (value === 'favorites' && uid !== '') {
      runtime.navigate(`/u/page/fav/${uid}`, {
        replace: runtime.navigationMode === 'column',
      })
    }
  }

  const reorderSavedList = (nextOrder: string[]) => {
    const currentOrder = options.map((option) => option.value)
    if (nextOrder.some((value, index) => value !== currentOrder[index])) {
      void updateSettings({ tabs: { savedListOrder: nextOrder as SavedListTabId[] } })
    }
  }

  return (
    <div className="flex flex-col">
      <SectionTabsHeader
        title="我的收藏"
        activeTitle={`我的收藏 · ${SAVED_LIST_LABELS.liked}`}
        tabListLabel="收藏标签"
        manageLabel="调整收藏标签顺序"
        options={options}
        value="liked"
        onChange={(value) => {
          if (value === 'liked') return
          if (onSavedListChange) onSavedListChange(value)
          else handleSavedListChange(value)
        }}
        onManage={() => setOrderDialogOpen(true)}
        onRefresh={() => void likedStatusesQuery.refetch()}
        isRefreshing={isRefreshing}
      />
      <TabOrderDialog
        open={orderDialogOpen}
        onOpenChange={setOrderDialogOpen}
        title="收藏标签排序"
        description="调整“我的收藏”和“我的赞”在页面顶部的先后顺序，点击标签即可在两类内容之间切换。"
        listLabel="收藏标签顺序"
        items={options}
        onReorder={reorderSavedList}
        onReset={() => void updateSettings({ tabs: { savedListOrder: [...SAVED_LIST_TAB_IDS] } })}
      />

      <InfiniteFeedList
        scrollRootRef={runtime.scrollRootRef}
        pages={likedStatusesQuery.data?.pages as TimelinePage[] | undefined}
        emptyLabel="暂无点赞内容"
        loadingLabel="正在加载我的赞…"
        errorMessage={errorMessage}
        loadMoreErrorMessage={loadMoreErrorMessage}
        isLoading={isLoading}
        hasNextPage={hasNextPage}
        isFetchingNextPage={isFetchingNextPage}
        fetchNextPage={likedStatusesQuery.fetchNextPage}
        onRetry={() => void likedStatusesQuery.refetch()}
      />
    </div>
  )
}
