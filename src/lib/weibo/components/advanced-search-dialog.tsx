import { useInfiniteQuery } from '@tanstack/react-query'
import { cn } from 'cn'
import {
  Clock,
  FileText,
  Flame,
  Image as ImageIcon,
  Pencil,
  RotateCcw,
  Search,
  SlidersHorizontal,
  Sparkles,
  Video,
  type LucideIcon,
} from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'

import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { useOptionalAppShellContext } from '@/lib/weibo/app/app-shell-context'
import { cleanTopicName } from '@/lib/weibo/components/topic-compose-button'
import {
  DEFAULT_ADVANCED_SEARCH_FILTERS,
  filterAndSortSearchStatuses,
  statusSearchInfiniteOptions,
  type AdvancedSearchFilters,
  type SearchStatusKind,
  type SearchStatusSort,
  type SearchStatusTime,
} from '@/lib/weibo/data/weibo-data'
import type { FeedItem } from '@/lib/weibo/models/feed'
import { useWeiboPage } from '@/lib/weibo/route/use-weibo-page'

import { StatusCard } from './status-card'

interface AdvancedSearchDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  initialQuery?: string
}

interface FilterOption<T extends string> {
  value: T
  label: string
  icon?: LucideIcon
}

const KIND_OPTIONS: ReadonlyArray<FilterOption<SearchStatusKind>> = [
  { value: 'all', label: '全部', icon: Sparkles },
  { value: 'original', label: '原创', icon: FileText },
  { value: 'image', label: '含图', icon: ImageIcon },
  { value: 'video', label: '视频', icon: Video },
]
const TIME_OPTIONS: ReadonlyArray<FilterOption<SearchStatusTime>> = [
  { value: 'all', label: '不限时间' },
  { value: 'day', label: '一天内' },
  { value: 'week', label: '一周内' },
  { value: 'month', label: '一月内' },
  { value: 'year', label: '一年内' },
]
const SORT_OPTIONS: ReadonlyArray<FilterOption<SearchStatusSort>> = [
  { value: 'relevance', label: '综合' },
  { value: 'latest', label: '最新', icon: Clock },
  { value: 'hot', label: '最热', icon: Flame },
]

function SegmentedFilter<T extends string>({
  label,
  value,
  options,
  onChange,
}: {
  label: string
  value: T
  options: ReadonlyArray<FilterOption<T>>
  onChange: (value: T) => void
}) {
  return (
    <div className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1.5">
      <span className="text-muted-foreground w-9 shrink-0 text-[11px] font-medium">{label}</span>
      <div
        role="group"
        aria-label={label}
        className="bg-muted/55 inline-flex min-w-0 flex-wrap gap-0.5 rounded-full p-0.5"
      >
        {options.map((option) => {
          const Icon = option.icon
          const active = value === option.value
          return (
            <button
              key={option.value}
              type="button"
              aria-pressed={active}
              onClick={() => onChange(option.value)}
              className={cn(
                'inline-flex h-7 items-center gap-1 rounded-full px-2.5 text-xs font-medium whitespace-nowrap transition-all duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/50',
                active
                  ? 'bg-background text-foreground shadow-[0_1px_3px_rgba(0,0,0,0.12),0_0_0_0.5px_rgba(0,0,0,0.04)]'
                  : 'text-muted-foreground hover:text-foreground',
              )}
            >
              {Icon ? <Icon aria-hidden="true" className="size-3.5" /> : null}
              {option.label}
            </button>
          )
        })}
      </div>
    </div>
  )
}

function mergeSearchPages(pages: Array<{ items: FeedItem[] }> | undefined): FeedItem[] {
  if (!pages) return []
  const seen = new Set<string>()
  const merged: FeedItem[] = []
  for (const page of pages) {
    for (const item of page.items) {
      if (seen.has(item.id)) continue
      seen.add(item.id)
      merged.push(item)
    }
  }
  return merged
}

function ResultSkeleton() {
  return (
    <div aria-label="正在搜索微博" role="status" className="space-y-3 py-1">
      {[0, 1, 2].map((index) => (
        <div key={index} className="bg-card/65 animate-pulse rounded-2xl border p-4">
          <div className="flex items-center gap-3">
            <div className="bg-muted size-10 rounded-full" />
            <div className="space-y-2">
              <div className="bg-muted h-3 w-28 rounded-full" />
              <div className="bg-muted/70 h-2.5 w-20 rounded-full" />
            </div>
          </div>
          <div className="bg-muted/70 mt-4 h-3 w-[92%] rounded-full" />
          <div className="bg-muted/55 mt-2 h-3 w-3/5 rounded-full" />
        </div>
      ))}
    </div>
  )
}

/**
 * Mist 站内高级搜索。结果用现有的 StatusCard 渲染，点击直接进入详情并可返回。
 * 微博 PC 搜索接口是实时流；所有筛选和排序都明确作用于当前已加载结果。
 */
export function AdvancedSearchDialog({
  open,
  onOpenChange,
  initialQuery = '',
}: AdvancedSearchDialogProps) {
  const [draft, setDraft] = useState('')
  const [submitted, setSubmitted] = useState('')
  const [filters, setFilters] = useState<AdvancedSearchFilters>(DEFAULT_ADVANCED_SEARCH_FILTERS)
  // 打开结果中的微博时先让出详情页；浏览器返回后自动恢复原搜索窗口与结果。
  const page = useWeiboPage()
  const shell = useOptionalAppShellContext()
  const contextualTopic = cleanTopicName(submitted)
  const dialogVisible = open && page.kind !== 'status'

  useEffect(() => {
    if (!open) return
    const next = initialQuery.trim()
    // 每次打开按当前搜索词重置草稿与筛选，是弹层与外部查询状态的显式同步。
    // oxlint-disable-next-line react/set-state-in-effect
    setDraft(next)
    // oxlint-disable-next-line react/set-state-in-effect
    setSubmitted(next)
    // oxlint-disable-next-line react/set-state-in-effect
    setFilters(DEFAULT_ADVANCED_SEARCH_FILTERS)
  }, [open, initialQuery])

  const query = useInfiniteQuery(statusSearchInfiniteOptions(submitted))
  const loadedItems = useMemo(() => mergeSearchPages(query.data?.pages), [query.data])
  const visibleItems = useMemo(
    () => filterAndSortSearchStatuses(loadedItems, filters),
    [loadedItems, filters],
  )
  const total = query.data?.pages[0]?.total ?? 0
  const filtersDirty =
    filters.kind !== DEFAULT_ADVANCED_SEARCH_FILTERS.kind ||
    filters.time !== DEFAULT_ADVANCED_SEARCH_FILTERS.time ||
    filters.sort !== DEFAULT_ADVANCED_SEARCH_FILTERS.sort
  const setFilter = <K extends keyof AdvancedSearchFilters>(
    key: K,
    value: AdvancedSearchFilters[K],
  ) => setFilters((current) => ({ ...current, [key]: value }))

  const submit = () => {
    const next = draft.trim()
    if (!next) return
    if (next === submitted) {
      void query.refetch()
    } else {
      setSubmitted(next)
    }
  }

  return (
    <Dialog open={dialogVisible} onOpenChange={onOpenChange}>
      <DialogContent className="mist-advanced-search bg-background relative flex max-h-[min(860px,calc(100dvh-40px))] max-w-[min(760px,calc(100vw-28px))] flex-col gap-0 overflow-hidden rounded-[28px] border p-0 shadow-[0_28px_90px_-24px_rgba(0,0,0,0.5)] sm:max-w-[760px]">
        <DialogHeader className="flex shrink-0 flex-row items-center gap-3 border-b px-5 py-4 pe-12 text-left">
          <div className="flex size-10 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-sky-400 to-indigo-500 text-white shadow-md shadow-indigo-500/20">
            <SlidersHorizontal aria-hidden="true" className="size-[18px]" />
          </div>
          <div className="min-w-0">
            <DialogTitle className="text-base font-semibold tracking-tight">高级搜索</DialogTitle>
            <DialogDescription className="mt-0.5 text-xs">
              结果留在这里，点击任意微博可直接查看详情并返回
            </DialogDescription>
          </div>
        </DialogHeader>

        <form
          role="search"
          className="border-border/60 flex shrink-0 items-center gap-2 border-b px-5 py-3"
          onSubmit={(event) => {
            event.preventDefault()
            submit()
          }}
        >
          <div className="relative min-w-0 flex-1">
            <Search
              aria-hidden="true"
              className="text-muted-foreground pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2"
            />
            <Input
              autoFocus
              aria-label="关键词"
              placeholder="输入关键词，搜索微博正文"
              value={draft}
              onChange={(event) => setDraft(event.target.value)}
              className="h-10 rounded-full pr-9 pl-9"
            />
            {draft ? (
              <button
                type="button"
                onClick={() => setDraft('')}
                className="text-muted-foreground hover:text-foreground absolute top-1/2 right-3 -translate-y-1/2 text-xs"
              >
                清空
              </button>
            ) : null}
          </div>
          <Button
            type="submit"
            disabled={!draft.trim() || query.isFetching}
            className="h-10 rounded-full px-5"
          >
            {query.isFetching && submitted ? '搜索中…' : '搜索'}
          </Button>
        </form>

        <div className="bg-muted/15 border-border/60 grid shrink-0 gap-2 border-b px-5 py-3">
          <SegmentedFilter
            label="类型"
            value={filters.kind}
            options={KIND_OPTIONS}
            onChange={(value) => setFilter('kind', value)}
          />
          <SegmentedFilter
            label="时间"
            value={filters.time}
            options={TIME_OPTIONS}
            onChange={(value) => setFilter('time', value)}
          />
          <div className="flex items-center justify-between gap-3">
            <SegmentedFilter
              label="排序"
              value={filters.sort}
              options={SORT_OPTIONS}
              onChange={(value) => setFilter('sort', value)}
            />
            {filtersDirty ? (
              <button
                type="button"
                onClick={() => setFilters(DEFAULT_ADVANCED_SEARCH_FILTERS)}
                className="text-muted-foreground hover:text-foreground inline-flex shrink-0 items-center gap-1 rounded-full px-2 py-1 text-xs transition-colors"
              >
                <RotateCcw aria-hidden="true" className="size-3" />
                重置
              </button>
            ) : null}
          </div>
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 pt-4 pb-24">
          {!submitted ? (
            <div className="flex min-h-[300px] flex-col items-center justify-center px-6 text-center">
              <div className="bg-muted/70 text-muted-foreground mb-4 flex size-16 items-center justify-center rounded-[22px]">
                <Search aria-hidden="true" className="size-7" />
              </div>
              <p className="text-sm font-semibold">搜索你想了解的微博</p>
              <p className="text-muted-foreground mt-1.5 max-w-sm text-xs leading-relaxed">
                输入关键词后，可按原创、含图、视频、时间范围筛选，也可以切换综合、最新、最热排序。
              </p>
              <div className="mt-5 flex flex-wrap justify-center gap-1.5">
                {['摄影', '城市漫步', '设计', '电影'].map((suggestion) => (
                  <button
                    key={suggestion}
                    type="button"
                    onClick={() => {
                      setDraft(suggestion)
                      setSubmitted(suggestion)
                    }}
                    className="bg-card hover:bg-accent rounded-full border px-3 py-1.5 text-xs transition-colors"
                  >
                    {suggestion}
                  </button>
                ))}
              </div>
            </div>
          ) : query.isError && loadedItems.length === 0 ? (
            <div
              role="alert"
              className="flex min-h-[280px] flex-col items-center justify-center text-center"
            >
              <p className="text-sm font-semibold">暂时没拿到搜索结果</p>
              <p className="text-muted-foreground mt-1 text-xs">
                可能是网络波动或登录态过期，可以重试一次。
              </p>
              <Button
                variant="outline"
                size="sm"
                className="mt-4 rounded-full"
                onClick={() => void query.refetch()}
              >
                重新搜索
              </Button>
            </div>
          ) : query.isPending ? (
            <ResultSkeleton />
          ) : visibleItems.length === 0 ? (
            <div className="flex min-h-[260px] flex-col items-center justify-center text-center">
              <div className="bg-muted/70 text-muted-foreground mb-3 flex size-12 items-center justify-center rounded-2xl">
                <SlidersHorizontal aria-hidden="true" className="size-5" />
              </div>
              <p className="text-sm font-semibold">没有符合条件的微博</p>
              <p className="text-muted-foreground mt-1 text-xs">
                {filtersDirty ? '放宽筛选条件，或换一个关键词再试试。' : '换一个关键词再试试。'}
              </p>
              {filtersDirty ? (
                <Button
                  variant="outline"
                  size="sm"
                  className="mt-4 rounded-full"
                  onClick={() => setFilters(DEFAULT_ADVANCED_SEARCH_FILTERS)}
                >
                  清除筛选条件
                </Button>
              ) : null}
            </div>
          ) : (
            <>
              <div className="text-muted-foreground mb-3 flex flex-wrap items-center justify-between gap-2 px-1 text-xs">
                <span>
                  “<span className="text-foreground font-medium">{submitted}</span>”的搜索结果
                </span>
                <span>
                  {filtersDirty
                    ? `符合条件 ${visibleItems.length} 条 · 已加载 ${loadedItems.length} 条`
                    : total > 0
                      ? `找到约 ${total.toLocaleString('zh-CN')} 条`
                      : `已加载 ${loadedItems.length} 条`}
                </span>
              </div>
              <div className="mist-advanced-results space-y-3">
                {visibleItems.map((item, index) => (
                  <StatusCard key={item.id} status={item} index={index} />
                ))}
              </div>
              <p className="text-muted-foreground/80 mt-4 text-center text-[11px] leading-relaxed">
                微博 PC 接口按实时结果返回；类型、时间和排序作用于已加载内容。
              </p>
              {query.hasNextPage && !filtersDirty ? (
                <div className="mt-4 flex justify-center">
                  <Button
                    variant="outline"
                    size="sm"
                    className="rounded-full px-5"
                    disabled={query.isFetchingNextPage}
                    onClick={() => void query.fetchNextPage()}
                  >
                    {query.isFetchingNextPage ? '加载中…' : '加载更多'}
                  </Button>
                </div>
              ) : filtersDirty && query.hasNextPage ? (
                <p className="text-muted-foreground mt-4 text-center text-[11px]">
                  清除筛选条件后可以继续加载更多实时结果。
                </p>
              ) : null}
            </>
          )}
        </div>
        {submitted && contextualTopic ? (
          <button
            type="button"
            data-glass-control="true"
            data-testid="search-topic-compose"
            aria-label={`带上话题 #${contextualTopic}# 发微博`}
            title={`带 #${contextualTopic}# 发微博`}
            onClick={() => shell?.openComposeDraft?.(`#${contextualTopic}# `)}
            className="mist-topic-compose bg-foreground text-background absolute right-5 bottom-5 z-30 grid size-12 place-items-center rounded-full shadow-[0_10px_30px_rgba(0,0,0,.24),inset_0_1px_0_rgba(255,255,255,.25)] transition-[transform,box-shadow] duration-200 hover:scale-105 active:scale-95 motion-reduce:transition-none"
          >
            <Pencil className="size-[18px]" strokeWidth={2} aria-hidden="true" />
          </button>
        ) : null}
      </DialogContent>
    </Dialog>
  )
}
