import { cn } from 'cn'
import { ArrowLeft } from 'lucide-react'
import type { ReactNode } from 'react'

import { Button } from '@/components/ui/button'
import { RefreshCWIcon } from '@/components/ui/refresh-cw'
import type { HomeTab } from '@/lib/app-settings'
import { useImmersiveHeaderClassName } from '@/lib/weibo/app/immersive-header'
import { usePageRuntime } from '@/lib/weibo/app/page-runtime'
import {
  ColumnToolbarDragRegion,
  ColumnToolbarMenuButton,
  useColumnControls,
} from '@/lib/weibo/workspace/column-controls'

export type HomeTimelineMenuValue = `tab:${HomeTab}` | `group:${string}`

export interface HomeTimelineHeaderOption {
  value: HomeTimelineMenuValue
  label: string
}

interface HomeTimelineHeaderProps {
  /** The active timeline, exposed as the page heading for assistive tech. */
  activeTitle: string
  tabs: HomeTimelineHeaderOption[]
  groups: HomeTimelineHeaderOption[]
  activeTabValue: HomeTimelineMenuValue
  activeGroupValue?: HomeTimelineMenuValue
  onChange: (value: HomeTimelineMenuValue) => void
  onRefresh: () => void
  isRefreshing: boolean
  rightAction?: ReactNode
}

/**
 * X-style timeline chrome, rebuilt for Weibo's real home state.
 *
 * The four default timelines are direct tabs instead of a dropdown, so switching
 * takes one click. Custom follow groups live in a single compact switcher —
 * Weibo accounts can have dozens, and wrapping them all into the header buries
 * the timeline. The column drag region, refresh, new-posts bubble and
 * auxiliary-column menu are the same controls the workspace uses everywhere else.
 */
export function HomeTimelineHeader({
  activeTitle,
  onRefresh,
  isRefreshing,
  rightAction,
}: HomeTimelineHeaderProps) {
  const runtime = usePageRuntime()
  const columnControls = useColumnControls()
  const headerClassName = useImmersiveHeaderClassName(
    'bg-card/75 border-border/65 sticky top-0 z-50 border-b backdrop-blur-2xl backdrop-saturate-150',
  )

  return (
    <ColumnToolbarDragRegion>
      <header className={cn('mist-page-header', headerClassName)} data-mist-page-header>
        <h1 className="sr-only">{activeTitle}</h1>
        <div className="flex h-[52px] items-center justify-between gap-2 px-3">
          <div className="flex min-w-0 items-center gap-0.5">
            {columnControls}
            {!columnControls && runtime.canGoBack ? (
              <Button
                type="button"
                variant="ghost"
                size="icon"
                aria-label="返回"
                data-column-control
                className="shrink-0 rounded-full"
                onClick={runtime.back}
              >
                <ArrowLeft />
              </Button>
            ) : null}
            <span className="text-foreground truncate px-1.5 text-[21px] leading-none font-bold tracking-[-0.03em]">
              首页
            </span>
          </div>

          <div className="flex shrink-0 items-center gap-0.5">
            {rightAction}
            <Button
              type="button"
              variant="ghost"
              size="icon"
              aria-label="刷新"
              data-column-control
              className="text-muted-foreground hover:text-foreground rounded-full"
              onPointerDown={(event) => event.stopPropagation()}
              onClick={onRefresh}
              disabled={isRefreshing}
            >
              <RefreshCWIcon className={cn('size-3.5', isRefreshing && 'animate-spin')} />
            </Button>
            <ColumnToolbarMenuButton />
          </div>
        </div>

        <div className="text-muted-foreground/90 -mt-2 truncate px-4 pb-2.5 text-[11px] font-medium tracking-[0.02em]">
          {activeTitle}
        </div>
      </header>
    </ColumnToolbarDragRegion>
  )
}
