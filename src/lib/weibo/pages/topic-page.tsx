import { useInfiniteQuery } from '@tanstack/react-query'
import { cn } from 'cn'
import { ArrowLeft } from 'lucide-react'
import { useCallback, useMemo, useRef, useState } from 'react'

import { useAppSettings } from '@/lib/app-settings-store'
import { useAppShellContext } from '@/lib/weibo/app/app-shell-context'
import { useImmersiveHeaderClassName } from '@/lib/weibo/app/immersive-header'
import { usePageRuntime } from '@/lib/weibo/app/page-runtime'
import { InfiniteFeedList } from '@/lib/weibo/components/infinite-feed-list'
import { MweiboTopicRecoveryPrompt } from '@/lib/weibo/components/mweibo-topic-recovery-prompt'
import { TopicComposeButton } from '@/lib/weibo/components/topic-compose-button'
import {
  extractTopicChannels,
  extractTopicHeadData,
  getMweiboTopicRecoveryState,
  topicSearchInfiniteOptions,
} from '@/lib/weibo/data/weibo-data'
import type { TimelinePage, TopicChannel } from '@/lib/weibo/models/feed'
import {
  ColumnToolbarDragRegion,
  isColumnToolbarControlTarget,
  useColumnControls,
} from '@/lib/weibo/workspace/column-controls'
import { ColumnRefreshButton } from '@/lib/weibo/workspace/column-page-toolbar'
import { useColumnPageRefresh } from '@/lib/weibo/workspace/column-page-toolbar'

function TopicChannelBar({
  channels,
  selectedId,
  onSelect,
}: {
  channels: TopicChannel[]
  selectedId: string
  onSelect: (id: string) => void
}) {
  const scrollRef = useRef<HTMLDivElement | null>(null)

  return (
    <div
      ref={scrollRef}
      className="border-border/40 flex w-full scrollbar-none gap-1.5 overflow-x-auto border-b px-1 py-2"
    >
      {channels.map((ch) => (
        <TopicChannelPill
          key={ch.id}
          label={ch.name}
          isActive={selectedId === ch.id}
          onClick={() => onSelect(ch.id)}
        />
      ))}
    </div>
  )
}

function TopicChannelPill({
  label,
  isActive,
  onClick,
}: {
  label: string
  isActive: boolean
  onClick: () => void
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        'inline-flex shrink-0 items-center rounded-full px-3 py-1 text-xs font-medium transition-colors',
        isActive
          ? 'bg-foreground text-background'
          : 'bg-muted text-muted-foreground hover:bg-muted/80 hover:text-foreground',
      )}
    >
      {label}
    </button>
  )
}

export function TopicPage({
  source,
}: {
  source?: { topic: string; channelType?: string }
} = {}) {
  const runtime = usePageRuntime()
  const { openComposeDraft } = useAppShellContext()
  const page = runtime.page
  const rewriteEnabled = useAppSettings((s) => s.appearance.rewriteEnabled)
  const columnControls = useColumnControls()
  const headerClassName = useImmersiveHeaderClassName('bg-muted/80 sticky top-0 z-10 backdrop-blur')

  const topic = source?.topic ?? (page.kind === 'topic' ? page.topic : '')
  const isEnabled =
    rewriteEnabled && (source !== undefined || page.kind === 'topic') && topic !== ''

  const requestedChannelId = source?.channelType?.trim() || '1'
  const [channelSelection, setChannelSelection] = useState({
    topic,
    requestedChannelId,
    selectedChannelId: requestedChannelId,
  })
  if (
    channelSelection.topic !== topic ||
    channelSelection.requestedChannelId !== requestedChannelId
  ) {
    setChannelSelection({ topic, requestedChannelId, selectedChannelId: requestedChannelId })
  }
  const selectedChannelId =
    channelSelection.topic === topic && channelSelection.requestedChannelId === requestedChannelId
      ? channelSelection.selectedChannelId
      : requestedChannelId

  const topicQuery = useInfiniteQuery({
    ...topicSearchInfiniteOptions(topic, selectedChannelId),
    enabled: isEnabled,
  })

  const channels = useMemo(
    () => extractTopicChannels(topicQuery.data?.pages as TimelinePage[] | undefined),
    [topicQuery.data?.pages],
  )

  const headData = useMemo(
    () => extractTopicHeadData(topicQuery.data?.pages as TimelinePage[] | undefined),
    [topicQuery.data?.pages],
  )

  if (channels.length > 0 && !channels.some((channel) => channel.id === selectedChannelId)) {
    const fallbackId = channels.find((channel) => channel.id === '1')?.id ?? channels[0]?.id
    if (fallbackId && fallbackId !== selectedChannelId) {
      setChannelSelection({
        topic,
        requestedChannelId,
        selectedChannelId: fallbackId,
      })
    }
  }

  const handleChannelSelect = useCallback((id: string) => {
    setChannelSelection((current) => ({ ...current, selectedChannelId: id }))
  }, [])

  const isInitialError = topicQuery.error instanceof Error && !topicQuery.isFetchNextPageError
  const isLoadMoreError = topicQuery.error instanceof Error && topicQuery.isFetchNextPageError
  const errorMessage = isInitialError ? '话题内容加载失败，请稍后重试。' : null
  const loadMoreErrorMessage = isLoadMoreError ? '微博暂时无法加载更多话题内容。' : null
  const hasNextPage = Boolean(topicQuery.hasNextPage)
  const isFetchingNextPage = topicQuery.isFetchingNextPage
  const isLoading = topicQuery.isLoading

  const recovery = isInitialError ? getMweiboTopicRecoveryState(topicQuery.error) : null
  const refetchTopic = topicQuery.refetch
  const refreshTopic = useCallback(() => {
    void refetchTopic()
  }, [refetchTopic])
  useColumnPageRefresh(
    refreshTopic,
    topicQuery.isFetching && !topicQuery.isFetchingNextPage && !topicQuery.isLoading,
  )

  return (
    <div className="flex flex-col gap-3">
      <ColumnToolbarDragRegion>
        <div
          className={headerClassName}
          onClick={(event) => {
            if (isColumnToolbarControlTarget(event.target)) return
            runtime.scrollToTop()
          }}
        >
          <div className="flex items-start gap-1 px-2 py-3">
            <button
              type="button"
              aria-label="返回上一页"
              title="返回"
              className="hover:bg-muted mt-0.5 grid size-8 shrink-0 place-items-center rounded-full transition-colors"
              onClick={(event) => {
                event.stopPropagation()
                runtime.back()
              }}
            >
              <ArrowLeft className="size-4" />
            </button>
            {columnControls}
            <div className="min-w-0 flex-1 gap-0.5">
              <h2 className="truncate text-lg font-semibold">#{topic}#</h2>
              {headData ? (
                <div className="text-muted-foreground flex gap-2 text-xs">
                  {headData.midtext ? (
                    <span>{headData.midtext.replace(/\s+详情\s*>/g, '')}</span>
                  ) : null}
                  {headData.downtext ? <span>{headData.downtext}</span> : null}
                </div>
              ) : null}
            </div>
            <ColumnRefreshButton />
          </div>
          {!source && channels.length > 0 ? (
            <TopicChannelBar
              channels={channels}
              selectedId={selectedChannelId}
              onSelect={handleChannelSelect}
            />
          ) : null}
        </div>
      </ColumnToolbarDragRegion>

      <TopicComposeButton topic={topic} onCompose={(text) => openComposeDraft?.(text)} />

      {recovery ? (
        <MweiboTopicRecoveryPrompt recovery={recovery} onRetry={() => void topicQuery.refetch()} />
      ) : (
        <InfiniteFeedList
          scrollRootRef={runtime.scrollRootRef}
          pages={topicQuery.data?.pages as TimelinePage[] | undefined}
          emptyLabel="暂无话题内容"
          loadingLabel="正在加载话题内容…"
          errorMessage={errorMessage}
          loadMoreErrorMessage={loadMoreErrorMessage}
          isLoading={isLoading}
          hasNextPage={hasNextPage}
          isFetchingNextPage={isFetchingNextPage}
          fetchNextPage={topicQuery.fetchNextPage}
          onRetry={() => void topicQuery.refetch()}
        />
      )}
    </div>
  )
}
