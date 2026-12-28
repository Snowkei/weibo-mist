import { useInfiniteQuery, useQuery } from '@tanstack/react-query'
import { ArrowLeft } from 'lucide-react'
import { AnimatePresence, motion, useReducedMotion } from 'motion/react'
import { useEffect, useRef, useState } from 'react'
import { toast } from 'sonner'

import { Button } from '@/components/ui/button'
import { RefreshCWIcon } from '@/components/ui/refresh-cw'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { useAppSettings } from '@/lib/app-settings-store'
import { useImmersiveHeaderClassName } from '@/lib/weibo/app/immersive-header'
import { usePageRuntime } from '@/lib/weibo/app/page-runtime'
import { CommentList } from '@/lib/weibo/components/comment-list'
import { PageErrorState, PageLoadingState } from '@/lib/weibo/components/page-state'
import { DetailStatusCard } from '@/lib/weibo/components/status-card'
import {
  flattenInfiniteItems,
  statusCommentTargetQueryOptions,
  statusCommentsInfiniteOptions,
  statusDetailQueryOptions,
} from '@/lib/weibo/data/weibo-data'
import { browsingHistoryStore } from '@/lib/weibo/hooks/use-browsing-history'
import type { CommentItem } from '@/lib/weibo/models/status'
import { findCommentById } from '@/lib/weibo/utils/comment-thread-target'
import { formatWeiboCount } from '@/lib/weibo/utils/format-weibo-count'
import {
  ColumnToolbarDragRegion,
  ColumnToolbarMenuButton,
  isColumnToolbarControlTarget,
  useColumnControls,
} from '@/lib/weibo/workspace/column-controls'

function StatusCommentsSection({
  statusId,
  authorId,
  commentsCount,
  focusCommentId,
  rootCommentId,
}: {
  statusId: string
  authorId: string
  commentsCount: number
  focusCommentId?: string
  rootCommentId?: string
}) {
  const runtime = usePageRuntime()
  const [filter, setFilter] = useState<string | undefined>(undefined)
  const commentsQuery = useInfiniteQuery({
    ...statusCommentsInfiniteOptions(statusId, authorId, filter),
  })
  const targetQuery = useQuery(
    statusCommentTargetQueryOptions(statusId, authorId, focusCommentId ?? null, rootCommentId),
  )
  const sectionRef = useRef<HTMLElement | null>(null)

  const comments = flattenInfiniteItems<CommentItem>(commentsQuery.data?.pages)
  const focusedInCurrentList = focusCommentId
    ? findCommentById(comments, focusCommentId) !== null
    : false
  const resolvedTarget = targetQuery.data?.root ?? null

  // 定位结果不在当前热度评论页时，把命中线程放在评论区最上方；若同一线程
  // 已存在则原位替换为展开后的版本，避免重复显示。
  let displayedComments = comments
  if (focusCommentId && !focusedInCurrentList && resolvedTarget) {
    const hasExistingRoot = comments.some((comment) => comment.id === resolvedTarget.id)
    displayedComments = hasExistingRoot
      ? comments.map((comment) => (comment.id === resolvedTarget.id ? resolvedTarget : comment))
      : [resolvedTarget, ...comments]
  }
  const renderedTarget = focusCommentId ? findCommentById(displayedComments, focusCommentId) : null
  const locatingTarget = Boolean(
    focusCommentId && !renderedTarget && (targetQuery.isPending || targetQuery.isFetching),
  )
  const targetMissing = Boolean(
    focusCommentId &&
    !renderedTarget &&
    targetQuery.isSuccess &&
    (!resolvedTarget || resolvedTarget.id !== focusCommentId) &&
    !targetQuery.data?.target,
  )
  const targetFailed = Boolean(focusCommentId && !renderedTarget && targetQuery.isError)

  const scrollKey = focusCommentId ? `${statusId}:${focusCommentId}` : null
  const scrolledKeyRef = useRef<string | null>(null)
  const scrollTimerRef = useRef<number | null>(null)
  useEffect(() => {
    if (!scrollKey || !focusCommentId || !renderedTarget) return
    if (scrolledKeyRef.current === scrollKey) return
    scrolledKeyRef.current = scrollKey
    if (scrollTimerRef.current !== null) window.clearTimeout(scrollTimerRef.current)
    scrollTimerRef.current = window.setTimeout(() => {
      const node = sectionRef.current?.querySelector<HTMLElement>(
        `[data-mist-comment-id="${focusCommentId}"]`,
      )
      if (!node) return
      const reduceMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false
      const behavior: ScrollBehavior = reduceMotion ? 'auto' : 'smooth'
      const scroller = runtime.scrollRootRef.current
      if (scroller) {
        const scrollerRect = scroller.getBoundingClientRect()
        const nodeRect = node.getBoundingClientRect()
        const centeredOffset =
          nodeRect.top -
          scrollerRect.top +
          scroller.scrollTop -
          Math.max(72, (scroller.clientHeight - nodeRect.height) / 2)
        scroller.scrollTo({ top: Math.max(0, centeredOffset), behavior })
      } else {
        node.scrollIntoView({ behavior, block: 'center' })
      }
      node.focus({ preventScroll: true })
    }, 180)
  }, [focusCommentId, renderedTarget, runtime.scrollRootRef, scrollKey])
  useEffect(
    () => () => {
      if (scrollTimerRef.current !== null) window.clearTimeout(scrollTimerRef.current)
    },
    [],
  )
  const filterGroup = commentsQuery.data?.pages[0]?.filterGroup
  const selectedFilter = filterGroup?.find((item) => item.param === filter) ?? filterGroup?.[0]
  const errorMessage = commentsQuery.error instanceof Error ? commentsQuery.error.message : null

  return (
    <section ref={sectionRef} className="border-t">
      <div className="flex flex-col gap-3 px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex min-w-0 items-center gap-2.5">
          <div className="min-w-0">
            <h2 className="text-foreground text-base leading-5 font-semibold">评论</h2>
            <p className="text-muted-foreground truncate text-xs tabular-nums">
              {formatWeiboCount(commentsCount)} 条互动
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 sm:justify-end">
          {filterGroup && filterGroup.length > 0 && selectedFilter ? (
            <Select value={selectedFilter.param} onValueChange={(value) => setFilter(value)}>
              <SelectTrigger size="sm" className="min-w-32 sm:min-w-40">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {filterGroup.map((item) => (
                  <SelectItem key={item.param} value={item.param}>
                    {item.title}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          ) : null}
          <Button
            type="button"
            variant="ghost"
            size="icon"
            aria-label="刷新评论"
            data-column-control
            onPointerDown={(event) => event.stopPropagation()}
            onClick={async () => {
              const result = await commentsQuery.refetch()
              if (result.isError) {
                toast.error(result.error instanceof Error ? result.error.message : '评论刷新失败')
                return
              }
              toast.success('评论刷新成功')
            }}
            disabled={commentsQuery.isFetching}
          >
            <RefreshCWIcon className={`size-3 ${commentsQuery.isFetching ? 'animate-spin' : ''}`} />
          </Button>
        </div>
      </div>

      <div className="flex flex-col gap-4 p-4">
        {locatingTarget ? (
          <p className="text-muted-foreground text-xs" role="status">
            正在定位通知中的评论…
          </p>
        ) : null}
        {targetMissing ? (
          <p
            className="border-border/70 bg-muted/40 text-muted-foreground rounded-xl border px-3 py-2 text-xs"
            role="status"
          >
            这条评论可能已被删除，或当前暂不可见；已为你保留原微博内容。
          </p>
        ) : null}
        {targetFailed ? (
          <p
            className="border-border/70 bg-muted/40 text-muted-foreground rounded-xl border px-3 py-2 text-xs"
            role="status"
          >
            暂时没能定位到这条评论，可刷新评论后重试。
          </p>
        ) : null}
        <div className="pt-4">
          {commentsQuery.isLoading ? <PageLoadingState label="正在加载评论…" /> : null}
          {!commentsQuery.isLoading && errorMessage ? (
            <PageErrorState description={errorMessage} />
          ) : null}
          {!commentsQuery.isLoading && !errorMessage ? (
            <CommentList
              comments={displayedComments}
              emptyLabel="此微博暂无评论"
              rootStatusId={statusId}
              authorUid={authorId}
              focusCommentId={focusCommentId}
            />
          ) : null}
        </div>

        {commentsQuery.hasNextPage ? (
          <Button
            variant="outline"
            className="w-full"
            static
            onClick={() => void commentsQuery.fetchNextPage()}
            disabled={commentsQuery.isFetchingNextPage}
          >
            {commentsQuery.isFetchingNextPage ? '加载中…' : '加载更多评论'}
          </Button>
        ) : null}
      </div>
    </section>
  )
}

function StatusDetailTopBar({
  showStatusSummary,
  authorName,
  createdAtLabel,
  statusText,
  regionName,
  onBack,
  canGoBack,
}: {
  showStatusSummary: boolean
  authorName?: string
  createdAtLabel?: string
  statusText?: string
  source?: string
  regionName?: string
  onBack: () => void
  canGoBack: boolean
}) {
  const shouldReduceMotion = useReducedMotion()
  const columnControls = useColumnControls()
  const runtime = usePageRuntime()
  const headerClassName = useImmersiveHeaderClassName(
    'bg-background/85 border-border/45 sticky top-0 z-50 border-b backdrop-blur-lg',
  )
  const titleTransition = {
    duration: shouldReduceMotion ? 0.12 : 0.15,
    ease: [0.23, 1, 0.32, 1] as const,
  }

  return (
    <ColumnToolbarDragRegion>
      <div
        className={headerClassName}
        onClick={(event) => {
          if (isColumnToolbarControlTarget(event.target)) return
          runtime.scrollToTop()
        }}
      >
        <div className="relative flex min-h-16 items-center justify-between gap-3 px-3">
          <div className="flex min-w-0 items-center gap-2">
            {columnControls}
            {!columnControls && canGoBack ? (
              <Button
                type="button"
                variant="ghost"
                size="icon"
                aria-label="返回微博列表"
                data-column-control
                className="shrink-0"
                onClick={onBack}
              >
                <ArrowLeft />
              </Button>
            ) : null}
            <div className="relative min-w-0 flex-1 overflow-hidden">
              <AnimatePresence initial={false} mode="wait">
                {showStatusSummary ? (
                  <motion.div
                    key="status-summary"
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    exit={{ opacity: 0 }}
                    transition={titleTransition}
                    className="min-w-0"
                  >
                    <h1 className="text-foreground truncate text-lg leading-6 font-semibold">
                      {authorName ?? '正文'}{' '}
                      <span className="text-muted-foreground space-x-1 text-xs">
                        {createdAtLabel && <span>{createdAtLabel}</span>}
                        {regionName && <span>{regionName}</span>}
                      </span>
                    </h1>
                    <p className="text-muted-foreground line-clamp-1 truncate text-xs">
                      {statusText ? statusText : '详情页'}
                    </p>
                  </motion.div>
                ) : (
                  <motion.div
                    key="default-title"
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    exit={{ opacity: 0 }}
                    transition={titleTransition}
                    className="min-w-0"
                  >
                    <h1 className="text-foreground truncate text-lg leading-6 font-semibold">
                      微博正文
                    </h1>
                    <p className="text-muted-foreground truncate text-xs">详情页</p>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          </div>
          <ColumnToolbarMenuButton />
        </div>
      </div>
    </ColumnToolbarDragRegion>
  )
}

export function StatusDetailPage() {
  const runtime = usePageRuntime()
  const page = runtime.page
  const rewriteEnabled = useAppSettings((state) => state.appearance.rewriteEnabled)
  const statusArticleRef = useRef<HTMLElement | null>(null)

  const urlStatusId = page.kind === 'status' ? page.statusId : null
  const authorId = page.kind === 'status' ? page.authorId : null
  const focusCommentId = page.kind === 'status' ? page.commentId : undefined
  const focusRootCommentId = page.kind === 'status' ? page.rootCommentId : undefined
  const resetScrollRef = useRef(runtime.resetScroll)
  useEffect(() => {
    resetScrollRef.current = runtime.resetScroll
  }, [runtime.resetScroll])

  useEffect(() => {
    resetScrollRef.current()
  }, [authorId, focusCommentId, urlStatusId])
  const isEnabled = rewriteEnabled && page.kind === 'status'

  const detailQuery = useQuery({
    ...statusDetailQueryOptions(urlStatusId, isEnabled),
  })
  const detail = detailQuery.data
  const detailIdentity = detail?.status.id ?? null
  const [trackedDetailIdentity, setTrackedDetailIdentity] = useState(detailIdentity)
  const [articleHidden, setArticleHidden] = useState(false)
  if (detailIdentity !== trackedDetailIdentity) {
    setTrackedDetailIdentity(detailIdentity)
    setArticleHidden(false)
  }
  const showStatusSummary =
    Boolean(detail) && typeof IntersectionObserver !== 'undefined' && articleHidden

  useEffect(() => {
    if (detail) {
      browsingHistoryStore.getState().addEntry(detail.status)
    }
  }, [detail])

  useEffect(() => {
    const article = statusArticleRef.current
    if (!article || !detail || typeof IntersectionObserver === 'undefined') return

    const observer = new IntersectionObserver(
      (entries) => {
        setArticleHidden(entries[0]?.isIntersecting === false)
      },
      { threshold: 0 },
    )

    observer.observe(article)
    return () => observer.disconnect()
  }, [detail])

  return (
    <div className="relative pb-8">
      <StatusDetailTopBar
        showStatusSummary={showStatusSummary}
        authorName={detail?.status.author.name}
        createdAtLabel={detail?.status.createdAtLabel}
        statusText={detail?.status.text}
        source={detail?.status.source}
        regionName={detail?.status.regionName}
        onBack={runtime.back}
        canGoBack={runtime.canGoBack}
      />

      {detailQuery.isLoading ? <PageLoadingState label="正在加载此微博…" /> : null}
      {detailQuery.error instanceof Error ? (
        <PageErrorState description={detailQuery.error.message} />
      ) : null}
      {detail ? (
        <div className="flex w-full flex-col">
          <article ref={statusArticleRef} className="relative">
            <DetailStatusCard status={detail.status} />
          </article>
          {authorId ? (
            <StatusCommentsSection
              statusId={detail.status.id}
              authorId={authorId}
              commentsCount={detail.status.stats.comments}
              focusCommentId={focusCommentId}
              rootCommentId={focusRootCommentId}
            />
          ) : null}
        </div>
      ) : null}
    </div>
  )
}
