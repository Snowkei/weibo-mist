import { useQuery } from '@tanstack/react-query'
import { cn } from 'cn'
import { useCallback } from 'react'
import { Link } from 'react-router'

import { Button } from '@/components/ui/button'
import { RefreshCWIcon } from '@/components/ui/refresh-cw'
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { Spinner } from '@/components/ui/spinner'
import type { HotSearchType } from '@/lib/app-settings'
import { useAppSettings, useShallow } from '@/lib/app-settings-store'
import { useOptionalPageRuntime } from '@/lib/weibo/app/page-runtime'
import { hotSearchQueryOptions } from '@/lib/weibo/data/weibo-data'
import { useColumnPageRefresh } from '@/lib/weibo/workspace/column-page-toolbar'

export const HOT_SEARCH_TYPES: { value: HotSearchType; label: string }[] = [
  { value: 'hot', label: '热搜' },
  { value: 'mine', label: '我的' },
  { value: 'entertainment', label: '文娱' },
  { value: 'life', label: '生活' },
  { value: 'social', label: '社会' },
]

interface HotSearchListData {
  type: HotSearchType
  word: string
  num: number
  realpos: number
  labelName: string
}

function normalizeWord(word: string): string {
  return word.replace(/^#/, '').replace(/#$/, '')
}

/** 将微博返回的热度数值格式化为紧凑、易扫读的中文单位。 */
export function formatHotSearchHeat(num: number): string {
  if (!Number.isFinite(num) || num <= 0) return ''
  if (num >= 100_000_000) return `${(num / 100_000_000).toFixed(1).replace(/\.0$/, '')}亿`
  if (num >= 10_000) return `${(num / 10_000).toFixed(1).replace(/\.0$/, '')}万`
  return Math.round(num).toLocaleString('zh-CN')
}

function getRankClassName(index: number): string {
  if (index < 3) return 'text-white'
  return 'text-muted-foreground'
}

function HotSearchItemComponent({ item, index }: { item: HotSearchListData; index: number }) {
  const word = normalizeWord(item.word)
  const xbTopicPage = useAppSettings((s) => s.features.xbTopicPage)
  const runtime = useOptionalPageRuntime()
  const topicPath = `/topic?q=${encodeURIComponent(word)}`

  const className =
    'mist-trend-item group hover:bg-accent/80 focus-visible:bg-accent/80 focus-visible:ring-ring/50 flex w-full min-w-0 items-center gap-2 rounded-2xl px-2 py-2 transition-colors focus-visible:ring-2 focus-visible:outline-none'
  const heat = formatHotSearchHeat(item.num)
  const heatBadge = heat ? (
    <span
      className="mist-trend-heat ml-auto shrink-0 pl-2 text-[11px] font-medium tabular-nums"
      title={`热度 ${item.num.toLocaleString('zh-CN')}`}
    >
      {heat}
    </span>
  ) : null

  if (!xbTopicPage) {
    const url = `https://s.weibo.com/weibo?q=${encodeURIComponent(`#${word}#`)}`
    return (
      <a href={url} target="_blank" rel="noopener noreferrer" className={className}>
        <span
          className={cn(
            getRankClassName(index),
            'mist-trend-rank grid size-6 shrink-0 place-items-center rounded-full text-center text-[11px] font-semibold tabular-nums',
          )}
          data-rank={index + 1}
        >
          {index + 1}
        </span>
        <span className="mist-trend-word text-foreground group-hover:text-foreground min-w-0 flex-1 truncate text-sm transition-colors">
          {word}
        </span>
        {heatBadge}
      </a>
    )
  }

  return (
    <Link
      to={topicPath}
      data-mist-nav="lateral"
      className={className}
      onClick={(event) => {
        if (
          !runtime ||
          event.defaultPrevented ||
          event.button !== 0 ||
          event.metaKey ||
          event.ctrlKey ||
          event.shiftKey ||
          event.altKey
        ) {
          return
        }
        // 热搜是全局入口：切换话题属于并列浏览，不应把上一个热搜压成返回层级。
        event.preventDefault()
        runtime.navigate(topicPath, { lateral: true })
      }}
    >
      <span
        className={cn(
          getRankClassName(index),
          'mist-trend-rank grid size-6 shrink-0 place-items-center rounded-full text-center text-[11px] font-semibold tabular-nums',
        )}
        data-rank={index + 1}
      >
        {index + 1}
      </span>
      <span className="mist-trend-word text-foreground group-hover:text-foreground min-w-0 flex-1 truncate text-sm transition-colors">
        {word}
      </span>
      {heatBadge}
    </Link>
  )
}

interface HotSearchCardProps {
  className?: string
  type?: HotSearchType
  showTypeSelector?: boolean
  variant?: 'rail' | 'column'
}

export function HotSearchCard({
  className,
  type,
  showTypeSelector = type === undefined,
  variant = 'rail',
}: HotSearchCardProps) {
  const { hotSearchType, updateSettings } = useAppSettings(
    useShallow((s) => ({
      hotSearchType: s.feed.hotSearchType,
      updateSettings: s.updateSettings,
    })),
  )
  const selectedType = type ?? hotSearchType

  const currentQuery = useQuery(hotSearchQueryOptions(selectedType))
  const items =
    currentQuery.data?.items.map((item) => ({
      type: item.type,
      word: item.word,
      num: item.num,
      realpos: item.realpos,
      labelName: item.labelName,
    })) ?? []

  const refetchHotSearch = currentQuery.refetch
  const refreshHotSearch = useCallback(() => {
    void refetchHotSearch()
  }, [refetchHotSearch])
  useColumnPageRefresh(refreshHotSearch, currentQuery.isFetching && !currentQuery.isLoading)

  const shellClassName = cn(
    'flex flex-col',
    variant === 'rail' &&
      'mist-trend-card gap-1.5 rounded-2xl border bg-card py-2 text-card-foreground',
    variant === 'column' && 'min-h-0 flex-1',
    className,
  )
  const statusClassName = 'text-muted-foreground px-2 pb-2 text-sm'

  return (
    <div data-slot={variant === 'rail' ? 'card' : undefined} className={shellClassName}>
      {variant === 'column' ? null : (
        <div className="mist-trend-header flex items-center justify-between gap-2 pt-0.5">
          <div className="flex min-w-0 items-center gap-1">
            {showTypeSelector ? (
              <Select
                value={selectedType}
                onValueChange={(value) =>
                  void updateSettings({
                    feed: { hotSearchType: value as HotSearchType },
                  })
                }
              >
                <SelectTrigger size="sm" className="w-fit">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent align="start">
                  <SelectGroup>
                    {HOT_SEARCH_TYPES.map((typeOption) => (
                      <SelectItem key={typeOption.value} value={typeOption.value}>
                        {typeOption.label}
                      </SelectItem>
                    ))}
                  </SelectGroup>
                </SelectContent>
              </Select>
            ) : (
              <h2 className="truncate px-1 text-sm font-semibold">
                {HOT_SEARCH_TYPES.find((typeOption) => typeOption.value === selectedType)?.label ??
                  '热搜'}
              </h2>
            )}
          </div>
          <Button
            variant="ghost"
            size="icon-xs"
            onClick={() => currentQuery.refetch()}
            disabled={currentQuery.isFetching}
            title="刷新热搜"
            className="mist-icon-button rounded-full"
          >
            <RefreshCWIcon className={cn(currentQuery.isFetching && 'animate-spin')} />
          </Button>
        </div>
      )}
      {currentQuery.isLoading ? (
        <div className="flex justify-center py-4">
          <Spinner />
        </div>
      ) : currentQuery.isError ? (
        <div className="flex items-center justify-between gap-2 px-2">
          <p className={statusClassName}>热搜加载失败</p>
          <Button variant="outline" size="sm" onClick={() => currentQuery.refetch()}>
            重试
          </Button>
        </div>
      ) : items.length === 0 ? (
        <p className={statusClassName}>暂无热搜</p>
      ) : (
        <div
          className={cn(
            'mist-trend-list w-full',
            variant === 'rail' && 'scrollbar-none h-[380px] overflow-x-hidden overflow-y-auto',
          )}
        >
          {items.map((item, index) => (
            <HotSearchItemComponent key={`${item.type}-${item.word}`} item={item} index={index} />
          ))}
        </div>
      )}
    </div>
  )
}
