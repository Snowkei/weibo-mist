import { useInfiniteQuery, useQuery } from '@tanstack/react-query'
import { cn } from 'cn'
import {
  ArrowUpRight,
  Clock3,
  FileText,
  Flame,
  Image as ImageIcon,
  Pencil,
  RotateCcw,
  Search,
  SlidersHorizontal,
  Sparkles,
  TrendingUp,
  Video,
  X,
  type LucideIcon,
} from 'lucide-react'
import { useDeferredValue, useEffect, useMemo, useRef, useState, type MouseEvent } from 'react'
import { Link, useLocation } from 'react-router'

import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Spinner } from '@/components/ui/spinner'
import { useOptionalAppShellContext } from '@/lib/weibo/app/app-shell-context'
import { useOptionalPageRuntime } from '@/lib/weibo/app/page-runtime'
import { formatHotSearchHeat } from '@/lib/weibo/components/hotsearch-list'
import { cleanTopicName } from '@/lib/weibo/components/topic-compose-button'
import {
  DEFAULT_ADVANCED_SEARCH_FILTERS,
  filterAndSortSearchStatuses,
  hotSearchQueryOptions,
  searchQueryOptions,
  statusSearchInfiniteOptions,
  type AdvancedSearchFilters,
  type SearchStatusKind,
  type SearchStatusSort,
  type SearchStatusTime,
  type SearchUserItem,
} from '@/lib/weibo/data/weibo-data'
import { composeTargetFromFeedItem } from '@/lib/weibo/models/compose'
import type { FeedItem } from '@/lib/weibo/models/feed'
import {
  clearSearchHistory,
  forgetSearchQuery,
  readSearchHistory,
  rememberSearchQuery,
} from '@/lib/weibo/services/search-history'

import { StatusCard, StatusCardHostProvider, type StatusCardHost } from './status-card'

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
  { value: 'latest', label: '最新', icon: Clock3 },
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
                'inline-flex h-7 items-center gap-1 rounded-full px-2.5 text-xs font-medium whitespace-nowrap transition-all duration-200 focus-visible:ring-2 focus-visible:ring-ring/50 focus-visible:outline-none',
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

function normalizeHotWord(word: string) {
  return word.replace(/^#/, '').replace(/#$/, '')
}

function userProfilePath(user: SearchUserItem) {
  const id = user.idstr || user.uid
  return `/n/${encodeURIComponent(user.screen_name || id)}`
}

function SuggestionSkeleton() {
  return (
    <div role="status" aria-label="正在加载搜索联想" className="space-y-1.5">
      {[0, 1, 2, 3].map((index) => (
        <div key={index} className="flex h-11 items-center gap-3 rounded-xl px-3">
          <div className="bg-muted size-4 animate-pulse rounded-full" />
          <div
            className="bg-muted h-3 animate-pulse rounded-full"
            style={{ width: `${62 - index * 9}%` }}
          />
        </div>
      ))}
    </div>
  )
}

/**
 * Mist 的全局搜索中心：空白时展示本机历史与实时热搜，输入时给出联想词与相关用户，
 * 回车或点击搜索后在同一個居中窗口里展示可按类型、时间、排序筛选的真实微博结果。
 */
export function AdvancedSearchDialog({
  open,
  onOpenChange,
  initialQuery = '',
}: AdvancedSearchDialogProps) {
  const [draft, setDraft] = useState('')
  const [submitted, setSubmitted] = useState('')
  const [filters, setFilters] = useState<AdvancedSearchFilters>(DEFAULT_ADVANCED_SEARCH_FILTERS)
  const [history, setHistory] = useState<string[]>(() => readSearchHistory())
  const location = useLocation()
  const routeKey = `${location.pathname}${location.search}`
  const lastRouteKeyRef = useRef(routeKey)
  const runtime = useOptionalPageRuntime()
  const shell = useOptionalAppShellContext()
  const contextualTopic = cleanTopicName(submitted)
  const dialogVisible = open
  const trimmedDraft = draft.trim()
  const showingResults = Boolean(submitted) && trimmedDraft === submitted
  const deferredDraft = useDeferredValue(trimmedDraft)

  useEffect(() => {
    if (!open) return
    const next = initialQuery.trim()
    // 打开时恢复最近历史；每次以外部初始关键词重置本轮搜索与筛选。
    // oxlint-disable-next-line react/set-state-in-effect
    setHistory(readSearchHistory())
    // oxlint-disable-next-line react/set-state-in-effect
    setDraft(next)
    // oxlint-disable-next-line react/set-state-in-effect
    setSubmitted(next)
    // oxlint-disable-next-line react/set-state-in-effect
    setFilters(DEFAULT_ADVANCED_SEARCH_FILTERS)
  }, [open, initialQuery])

  // 弹窗打开期间只要路由发生变化就真正关闭弹窗；仅隐藏 Dialog 而不提交 open=false，
  // 返回时弹窗会“复活”，从搜索结果跳到用户主页等非微博详情页时也会悬在页面上。
  useEffect(() => {
    if (lastRouteKeyRef.current === routeKey) return
    lastRouteKeyRef.current = routeKey
    if (open) onOpenChange(false)
  }, [onOpenChange, open, routeKey])

  const query = useInfiniteQuery(statusSearchInfiniteOptions(submitted))
  const hotQuery = useQuery({
    ...hotSearchQueryOptions('hot'),
    enabled: dialogVisible && !trimmedDraft,
  })
  const suggestionsQuery = useQuery({
    ...searchQueryOptions(deferredDraft),
    enabled:
      dialogVisible && Boolean(deferredDraft) && (!showingResults || deferredDraft !== submitted),
  })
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

  const runSearch = (raw: string) => {
    const next = raw.trim().replace(/\s+/g, ' ')
    if (!next) return
    setDraft(next)
    setFilters(DEFAULT_ADVANCED_SEARCH_FILTERS)
    if (next === submitted) {
      void query.refetch()
    } else {
      setSubmitted(next)
    }
    setHistory((current) => rememberSearchQuery(next, current))
  }

  const clearDraft = () => {
    setDraft('')
    setSubmitted('')
    setFilters(DEFAULT_ADVANCED_SEARCH_FILTERS)
  }

  const removeHistoryItem = (item: string) => {
    setHistory((current) => forgetSearchQuery(item, current))
  }

  const clearHistory = () => {
    clearSearchHistory()
    setHistory([])
  }

  const searchStatusHost = useMemo<StatusCardHost>(
    () => ({
      openStatus(status) {
        onOpenChange(false)
        runtime?.openStatus(status, { lateral: true })
      },
      composeStatus(status, mode) {
        shell?.setComposeTarget(composeTargetFromFeedItem(status, mode))
      },
    }),
    [onOpenChange, runtime, shell],
  )

  // 搜索结果卡片内部还有作者、话题、引用微博等原生 Link。统一在捕获阶段接管，
  // 让每次从搜索弹窗发起的跳转都关闭弹窗并按横向切换处理。
  const handleDialogClickCapture = (event: MouseEvent<HTMLDivElement>) => {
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
    const target = event.target
    if (!(target instanceof Element)) return
    const anchor = target.closest('a[href]')
    if (!(anchor instanceof HTMLAnchorElement) || anchor.target === '_blank' || anchor.download) {
      return
    }
    const href = anchor.getAttribute('href')
    if (!href || href.startsWith('#')) return
    const url = new URL(href, window.location.origin)
    if (url.origin !== window.location.origin) return
    event.preventDefault()
    event.stopPropagation()
    onOpenChange(false)
    runtime.navigate(`${url.pathname}${url.search}`, { lateral: true })
  }

  const hotItems = hotQuery.data?.items ?? []
  const relatedQueries = (suggestionsQuery.data?.suggestions ?? [])
    .filter((item) => item.toLowerCase() !== deferredDraft.toLowerCase())
    .slice(0, 8)
  const matchingUsers = (suggestionsQuery.data?.users ?? []).slice(0, 3)

  return (
    <Dialog open={dialogVisible} onOpenChange={onOpenChange}>
      <DialogContent
        onClickCapture={handleDialogClickCapture}
        className="mist-advanced-search bg-background relative flex max-h-[min(800px,calc(100dvh-40px))] max-w-[min(720px,calc(100vw-28px))] flex-col gap-0 overflow-hidden rounded-[28px] border p-0 shadow-[0_28px_90px_-24px_rgba(0,0,0,0.5)] sm:max-w-[720px]"
      >
        <DialogHeader className="flex shrink-0 flex-row items-center gap-3 border-b px-5 py-4 pe-12 text-left">
          <div className="flex size-10 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-sky-400 to-indigo-500 text-white shadow-md shadow-indigo-500/20">
            <Search aria-hidden="true" className="size-[18px]" />
          </div>
          <div className="min-w-0">
            <DialogTitle className="text-base font-semibold tracking-tight">搜索</DialogTitle>
            <DialogDescription className="mt-0.5 text-xs">
              搜索历史、实时热搜、联想词与微博内容
            </DialogDescription>
          </div>
        </DialogHeader>

        <form
          role="search"
          className="flex shrink-0 items-center gap-2 px-4 pt-4 pb-3"
          onSubmit={(event) => {
            event.preventDefault()
            runSearch(draft)
          }}
        >
          <div className="relative min-w-0 flex-1">
            <Search
              aria-hidden="true"
              className="text-muted-foreground pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2"
            />
            <Input
              autoFocus
              aria-label="关键词"
              placeholder="搜索微博、用户或话题"
              value={draft}
              onChange={(event) => setDraft(event.target.value)}
              className="bg-muted/35 h-12 rounded-2xl pr-10 pl-10 text-[15px] shadow-[inset_0_1px_2px_rgba(0,0,0,0.04)]"
            />
            {draft ? (
              <button
                type="button"
                aria-label="清空关键词"
                onClick={clearDraft}
                className="text-muted-foreground hover:bg-muted hover:text-foreground absolute top-1/2 right-2 grid size-7 -translate-y-1/2 place-items-center rounded-full transition-colors"
              >
                <X className="size-3.5" />
              </button>
            ) : null}
          </div>
          <Button
            type="submit"
            disabled={!trimmedDraft || (showingResults && query.isFetching)}
            className="h-12 rounded-full px-5"
          >
            {showingResults && query.isFetching ? '搜索中…' : '搜索'}
          </Button>
        </form>

        {showingResults ? (
          <div className="bg-muted/15 border-border/60 grid shrink-0 gap-2 border-y px-5 py-3">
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
        ) : null}

        <div
          className={cn(
            'min-h-0 flex-1 overflow-y-auto overscroll-contain',
            showingResults ? 'px-5 pt-4 pb-24' : 'px-4 pt-1 pb-5',
          )}
        >
          {showingResults ? (
            query.isError && loadedItems.length === 0 ? (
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
                        : `已加载 ${visibleItems.length} 条`}
                  </span>
                </div>
                <StatusCardHostProvider host={searchStatusHost}>
                  <div className="mist-advanced-results space-y-3">
                    {visibleItems.map((item, index) => (
                      <StatusCard key={item.id} status={item} index={index} />
                    ))}
                  </div>
                </StatusCardHostProvider>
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
            )
          ) : trimmedDraft ? (
            <div className="space-y-3 py-1" aria-label="搜索建议">
              <button
                type="button"
                onClick={() => runSearch(draft)}
                className="from-primary/12 to-primary/5 hover:from-primary/16 group border-primary/15 flex w-full items-center gap-3 rounded-2xl border bg-gradient-to-r px-3.5 py-3 text-left transition-colors"
              >
                <span className="bg-primary/12 text-primary grid size-8 shrink-0 place-items-center rounded-xl">
                  <Search className="size-4" />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-semibold">搜索“{trimmedDraft}”</span>
                  <span className="text-muted-foreground mt-0.5 block text-[11px]">
                    查看相关微博，可按原创、含图、视频、时间筛选
                  </span>
                </span>
                <span className="text-muted-foreground hidden shrink-0 rounded-md border px-1.5 py-0.5 text-[10px] sm:inline">
                  ↵ Enter
                </span>
              </button>

              {suggestionsQuery.isPending || deferredDraft !== trimmedDraft ? (
                <SuggestionSkeleton />
              ) : suggestionsQuery.isError ? (
                <p className="text-muted-foreground rounded-xl px-3 py-2 text-xs">
                  联想词暂时没有加载出来，按 Enter 可直接搜索“{trimmedDraft}”。
                </p>
              ) : (
                <>
                  {relatedQueries.length > 0 ? (
                    <section aria-label="相关搜索">
                      <p className="text-muted-foreground px-3 pb-1.5 text-[11px] font-medium">
                        相关搜索
                      </p>
                      <div className="space-y-0.5">
                        {relatedQueries.map((item) => (
                          <button
                            key={item}
                            type="button"
                            onClick={() => runSearch(item)}
                            className="hover:bg-accent/70 group flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left transition-colors"
                          >
                            <Search className="text-muted-foreground size-3.5 shrink-0" />
                            <span className="min-w-0 flex-1 truncate text-sm">{item}</span>
                            <ArrowUpRight className="text-muted-foreground/60 size-3.5 shrink-0 opacity-0 transition-opacity group-hover:opacity-100" />
                          </button>
                        ))}
                      </div>
                    </section>
                  ) : null}
                  {matchingUsers.length > 0 ? (
                    <section aria-label="相关用户" className="border-t pt-2">
                      <p className="text-muted-foreground px-3 pb-1 text-[11px] font-medium">
                        相关用户
                      </p>
                      {matchingUsers.map((user) => (
                        <Link
                          key={user.uid || user.idstr}
                          to={userProfilePath(user)}
                          onClick={() => onOpenChange(false)}
                          className="hover:bg-accent/70 flex items-center gap-3 rounded-xl px-3 py-2 transition-colors"
                        >
                          <Avatar className="size-8 shrink-0">
                            <AvatarImage
                              src={user.avatar_large || user.profile_image_url}
                              alt={user.name || user.screen_name}
                            />
                            <AvatarFallback>
                              {(user.name || user.screen_name || '?').slice(0, 1)}
                            </AvatarFallback>
                          </Avatar>
                          <span className="min-w-0 flex-1">
                            <span className="block truncate text-sm font-medium">
                              {user.name || user.screen_name}
                            </span>
                            <span className="text-muted-foreground block truncate text-[11px]">
                              @{user.screen_name || user.idstr}
                              {user.followers_count_str
                                ? ` · ${user.followers_count_str} 粉丝`
                                : ''}
                            </span>
                          </span>
                        </Link>
                      ))}
                    </section>
                  ) : null}
                  {!suggestionsQuery.isFetching &&
                  relatedQueries.length === 0 &&
                  matchingUsers.length === 0 ? (
                    <p className="text-muted-foreground px-3 py-3 text-xs">
                      暂无联想词，按 Enter 搜索“{trimmedDraft}”。
                    </p>
                  ) : null}
                  {suggestionsQuery.isFetching && relatedQueries.length > 0 ? (
                    <div className="text-muted-foreground flex items-center justify-center gap-1.5 pt-1 text-[11px]">
                      <Spinner className="size-3" /> 正在更新联想…
                    </div>
                  ) : null}
                </>
              )}
            </div>
          ) : (
            <div className="space-y-5 py-2">
              {history.length > 0 ? (
                <section aria-label="搜索历史">
                  <div className="mb-2.5 flex items-center justify-between px-1">
                    <h2 className="text-muted-foreground flex items-center gap-1.5 text-xs font-medium">
                      <Clock3 className="size-3.5" aria-hidden="true" />
                      搜索历史
                    </h2>
                    <button
                      type="button"
                      onClick={clearHistory}
                      className="text-muted-foreground hover:text-foreground rounded-full px-2 py-1 text-[11px] transition-colors"
                    >
                      清空历史
                    </button>
                  </div>
                  <div className="flex flex-wrap gap-2 px-1">
                    {history.map((item) => (
                      <span
                        key={item}
                        className="bg-card/80 hover:border-foreground/15 inline-flex max-w-full items-center gap-0.5 rounded-full border shadow-[0_1px_2px_rgba(0,0,0,0.03)] transition-colors"
                      >
                        <button
                          type="button"
                          onClick={() => runSearch(item)}
                          className="max-w-64 truncate py-1.5 pr-1 pl-3 text-xs font-medium"
                        >
                          {item}
                        </button>
                        <button
                          type="button"
                          aria-label={`移除搜索记录 ${item}`}
                          onClick={() => removeHistoryItem(item)}
                          className="text-muted-foreground hover:text-foreground mr-1 grid size-6 place-items-center rounded-full transition-colors hover:bg-black/5 dark:hover:bg-white/10"
                        >
                          <X className="size-3" />
                        </button>
                      </span>
                    ))}
                  </div>
                </section>
              ) : null}

              <section aria-label="实时热搜">
                <div className="mb-1.5 flex items-center justify-between px-1">
                  <h2 className="flex items-center gap-1.5 text-xs font-semibold">
                    <TrendingUp className="size-3.5 text-orange-500" aria-hidden="true" />
                    微博热搜
                  </h2>
                  <span className="text-muted-foreground text-[11px]">实时热度</span>
                </div>
                {hotQuery.isPending ? (
                  <div className="text-muted-foreground flex items-center justify-center gap-2 py-8 text-xs">
                    <Spinner className="size-3.5" /> 正在加载热搜…
                  </div>
                ) : hotQuery.isError ? (
                  <p className="text-muted-foreground bg-muted/30 rounded-xl px-3 py-4 text-xs">
                    热搜暂时没有加载出来，输入关键词后按 Enter 可直接搜索。
                  </p>
                ) : (
                  <div className="space-y-0.5">
                    {hotItems.slice(0, 10).map((item, index) => {
                      const word = normalizeHotWord(item.word)
                      const heat = formatHotSearchHeat(item.num)
                      return (
                        <button
                          key={`${word}-${index}`}
                          type="button"
                          onClick={() => runSearch(word)}
                          className="hover:bg-accent/65 group flex w-full items-center gap-3 rounded-xl px-2 py-2 text-left transition-colors"
                        >
                          <span
                            className={cn(
                              'grid size-6 shrink-0 place-items-center rounded-lg text-[11px] font-semibold tabular-nums',
                              index === 0
                                ? 'bg-orange-500/15 text-orange-600 dark:text-orange-400'
                                : index === 1
                                  ? 'bg-amber-500/15 text-amber-700 dark:text-amber-400'
                                  : index === 2
                                    ? 'bg-rose-500/12 text-rose-600 dark:text-rose-400'
                                    : 'text-muted-foreground',
                            )}
                          >
                            {index + 1}
                          </span>
                          <span className="min-w-0 flex-1 truncate text-sm">{word}</span>
                          {heat ? (
                            <span className="text-muted-foreground bg-muted/55 shrink-0 rounded-full px-2 py-0.5 text-[11px] font-medium tabular-nums">
                              {heat}
                            </span>
                          ) : null}
                        </button>
                      )
                    })}
                  </div>
                )}
              </section>
            </div>
          )}
        </div>

        {showingResults && contextualTopic ? (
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
