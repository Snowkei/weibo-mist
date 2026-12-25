import { useQuery, useQueryClient } from '@tanstack/react-query'
import { cn } from 'cn'
import { Check, CheckCheck } from 'lucide-react'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { toast } from 'sonner'

import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar'
import { Button } from '@/components/ui/button'
import { RefreshCWIcon } from '@/components/ui/refresh-cw'
import { Spinner } from '@/components/ui/spinner'
import {
  followedSuperTopicsQueryOptions,
  runSuperTopicCheckInBatch,
  type SuperTopicCheckInOutcome,
} from '@/lib/weibo/data/weibo-data'
import type { SuperTopicItem, SuperTopicPage } from '@/lib/weibo/models/super-topic'
import { useColumnPageRefresh } from '@/lib/weibo/workspace/column-page-toolbar'

function SuperTopicItemLink({ item }: { item: SuperTopicItem }) {
  const fallback = item.title.trim().slice(0, 1) || '#'
  const className =
    'mist-topic-item group hover:bg-accent/80 focus-visible:bg-accent/80 focus-visible:ring-ring/50 flex min-w-0 items-center gap-2 rounded-2xl px-2 py-2 transition-colors focus-visible:ring-2 focus-visible:outline-none'
  const content = (
    <>
      <Avatar size="sm">
        <AvatarImage src={item.pic} alt={item.title} />
        <AvatarFallback>{fallback}</AvatarFallback>
      </Avatar>
      <span className="flex min-w-0 flex-1 flex-col gap-0.5">
        <span className="text-foreground truncate text-sm leading-tight font-medium">
          {item.title}
        </span>
        <span className="text-muted-foreground truncate text-xs leading-tight">
          {item.fansText || item.intro || '超话'}
        </span>
      </span>
      {item.checkedInToday ? (
        <span className="text-primary bg-primary/10 flex shrink-0 items-center gap-0.5 rounded-full px-1.5 py-0.5 text-[10px] leading-none font-medium">
          <Check className="size-2.5" aria-hidden="true" />
          已签
        </span>
      ) : null}
    </>
  )

  if (!item.link) {
    return (
      <div className={className} title={item.title}>
        {content}
      </div>
    )
  }

  return (
    <a
      href={item.link}
      target="_blank"
      rel="noopener noreferrer"
      className={className}
      title={item.title}
    >
      {content}
    </a>
  )
}

interface SuperTopicCardProps {
  className?: string
  variant?: 'rail' | 'column'
}

export function SuperTopicCard({ className, variant = 'rail' }: SuperTopicCardProps) {
  const superTopicsQuery = useQuery(followedSuperTopicsQueryOptions)
  const queryClient = useQueryClient()
  const items = useMemo(() => superTopicsQuery.data?.items ?? [], [superTopicsQuery.data?.items])
  const title = superTopicsQuery.data?.name ?? '我关注的超话'
  const [checkingIn, setCheckingIn] = useState(false)
  const [progress, setProgress] = useState({ done: 0, total: 0 })
  const abortRef = useRef<AbortController | null>(null)
  const refetchSuperTopics = superTopicsQuery.refetch
  const refreshSuperTopics = useCallback(() => {
    void refetchSuperTopics()
  }, [refetchSuperTopics])
  useColumnPageRefresh(
    refreshSuperTopics,
    superTopicsQuery.isFetching && !superTopicsQuery.isLoading,
  )
  useEffect(() => () => abortRef.current?.abort(), [])

  const markChecked = useCallback(
    (ids: string[]) => {
      if (ids.length === 0) return
      const idSet = new Set(ids)
      queryClient.setQueryData<SuperTopicPage>(
        followedSuperTopicsQueryOptions.queryKey,
        (current) =>
          current
            ? {
                ...current,
                items: current.items.map((item) =>
                  idSet.has(item.id) ? { ...item, checkedInToday: true } : item,
                ),
              }
            : current,
      )
    },
    [queryClient],
  )

  const handleCheckIn = useCallback(async () => {
    if (checkingIn) {
      abortRef.current?.abort()
      return
    }
    const pendingCount = new Set(
      items.filter((item) => item.id && !item.checkedInToday).map((item) => item.id),
    ).size
    if (pendingCount === 0) {
      toast.info('关注的超话今天已全部签到')
      return
    }
    const controller = new AbortController()
    abortRef.current = controller
    setCheckingIn(true)
    setProgress({ done: 0, total: Math.min(pendingCount, 30) })
    try {
      const summary = await runSuperTopicCheckInBatch(items, {
        signal: controller.signal,
        maxTopics: 30,
        onProgress: (outcome: SuperTopicCheckInOutcome, processed, total) => {
          setProgress({ done: processed, total })
          if (outcome.result.kind === 'success' || outcome.result.kind === 'already') {
            markChecked([outcome.id])
          }
        },
      })
      const succeeded = summary.outcomes
        .filter((outcome) => outcome.result.kind === 'success')
        .map((outcome) => outcome.id)
      const already = summary.outcomes
        .filter((outcome) => outcome.result.kind === 'already')
        .map((outcome) => outcome.id)
      markChecked([...succeeded, ...already])
      if (summary.stopped) {
        toast.warning(
          `${summary.stopReason ?? '签到已停止'}。本次新签 ${summary.checked} 个，已签 ${summary.already} 个，未处理 ${summary.skipped} 个`,
        )
      } else if (summary.checked > 0 || summary.already > 0) {
        toast.success(
          `签到完成：新签 ${summary.checked} 个，已签 ${summary.already} 个${summary.failed > 0 ? `，失败 ${summary.failed} 个` : ''}`,
        )
      } else {
        toast.error(
          `本次签到未成功${summary.failed > 0 ? `（${summary.failed} 个）` : ''}，请稍后重试`,
        )
      }
    } catch (error) {
      toast.error(error instanceof Error ? error.message : '签到失败，请稍后重试')
    } finally {
      abortRef.current = null
      setCheckingIn(false)
      setProgress({ done: 0, total: 0 })
    }
  }, [checkingIn, items, markChecked])

  const checkInButton = (
    <Button
      type="button"
      variant="outline"
      size="xs"
      className="h-7 shrink-0 gap-1 rounded-full px-2 text-[11px]"
      disabled={items.length === 0 || superTopicsQuery.isLoading}
      onClick={() => void handleCheckIn()}
      title="逐项间隔 1.8 秒签到；遇到安全验证、登录失效或频率限制立即停止"
    >
      <CheckCheck className={cn('size-3.5', checkingIn && 'animate-pulse')} aria-hidden="true" />
      {checkingIn ? `停止 ${progress.done}/${progress.total}` : '一键签到'}
    </Button>
  )

  const shellClassName = cn(
    'flex flex-col',
    variant === 'rail' &&
      'mist-topic-card gap-1.5 rounded-2xl border bg-card py-2 text-card-foreground',
    variant === 'column' && 'min-h-0 flex-1',
    className,
  )
  const statusClassName = 'text-muted-foreground px-2 pb-2 text-sm'

  return (
    <div data-slot={variant === 'rail' ? 'card' : undefined} className={shellClassName}>
      {variant === 'column' ? (
        items.length > 0 ? (
          <div className="flex items-center justify-between gap-2 px-1">
            <p className="text-muted-foreground text-xs">{items.length} 个</p>
            {checkInButton}
          </div>
        ) : null
      ) : (
        <div className="flex items-center justify-between gap-2 px-1">
          <div className="flex min-w-0 items-center gap-1">
            <div className="min-w-0">
              <h2 className="truncate text-sm leading-tight font-semibold">{title}</h2>
              {items.length > 0 && (
                <p className="text-muted-foreground mt-0.5 text-xs leading-tight">
                  {items.length} 个
                </p>
              )}
            </div>
          </div>
          <div className="flex shrink-0 items-center gap-1">
            {checkInButton}
            <Button
              variant="ghost"
              size="icon-xs"
              onClick={() => superTopicsQuery.refetch()}
              disabled={superTopicsQuery.isFetching}
              title="刷新超话"
              className="mist-icon-button rounded-full"
            >
              <RefreshCWIcon className={cn(superTopicsQuery.isFetching && 'animate-spin')} />
            </Button>
          </div>
        </div>
      )}
      {superTopicsQuery.isLoading ? (
        <div className="flex justify-center py-4">
          <Spinner />
        </div>
      ) : superTopicsQuery.isError ? (
        <p className={statusClassName}>超话加载失败</p>
      ) : items.length === 0 ? (
        <p className={statusClassName}>暂无关注的超话</p>
      ) : (
        <div
          className={cn(
            'w-full',
            variant === 'rail' && 'scrollbar-none max-h-[180px] overflow-x-hidden overflow-y-auto',
          )}
        >
          {items.map((item) => (
            <SuperTopicItemLink key={item.oid || item.link || item.title} item={item} />
          ))}
        </div>
      )}
    </div>
  )
}
