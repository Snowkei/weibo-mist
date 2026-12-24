import { cn } from 'cn'
import { ArrowLeft, Check, ChevronDown } from 'lucide-react'
import { motion, useReducedMotion } from 'motion/react'
import type { ReactNode } from 'react'

import { Button } from '@/components/ui/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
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
  tabs,
  groups,
  activeTabValue,
  activeGroupValue,
  onChange,
  onRefresh,
  isRefreshing,
  rightAction,
}: HomeTimelineHeaderProps) {
  const runtime = usePageRuntime()
  const columnControls = useColumnControls()
  const shouldReduceMotion = useReducedMotion()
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

        <div className="flex items-stretch px-3">
          <div role="tablist" aria-label="首页时间线" className="flex min-w-0 flex-1 items-stretch">
            {tabs.map((tab) => {
              const isActive = tab.value === activeTabValue
              return (
                <button
                  key={tab.value}
                  type="button"
                  role="tab"
                  aria-selected={isActive}
                  data-column-control
                  onPointerDown={(event) => event.stopPropagation()}
                  onClick={(event) => {
                    event.stopPropagation()
                    onChange(tab.value)
                  }}
                  className={cn(
                    'mist-tab group relative flex h-11 min-w-0 flex-1 items-center justify-center px-1 text-[14px] transition-colors duration-200 focus-visible:ring-2 focus-visible:ring-ring/60 focus-visible:outline-none',
                    isActive
                      ? 'text-foreground font-semibold'
                      : 'text-muted-foreground hover:text-foreground font-medium',
                  )}
                >
                  <span className="relative z-[1] truncate">{tab.label}</span>
                  {isActive ? (
                    <motion.span
                      aria-hidden="true"
                      layoutId={shouldReduceMotion ? undefined : 'mist-home-active-tab'}
                      className="mist-tab-underline absolute bottom-0 z-[1] h-[3px] w-10 rounded-full"
                      transition={{ type: 'spring', stiffness: 460, damping: 36, mass: 0.7 }}
                    />
                  ) : (
                    <span
                      aria-hidden="true"
                      className="mist-tab-underline absolute bottom-0 h-[3px] w-6 origin-center scale-x-50 rounded-full opacity-0 transition-all duration-200 ease-out group-hover:scale-x-75 group-hover:opacity-25"
                    />
                  )}
                </button>
              )
            })}
          </div>

          {groups.length > 0 ? (
            <>
              <span aria-hidden="true" className="bg-border/70 my-auto h-4 w-px shrink-0" />
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <button
                    type="button"
                    aria-label="切换自定义分组"
                    data-column-control
                    onPointerDown={(event) => event.stopPropagation()}
                    className={cn(
                      'ml-1.5 flex h-8 max-w-[7.5rem] shrink-0 items-center gap-0.5 self-center rounded-full px-2.5 text-[12px] font-medium transition-colors duration-150 focus-visible:ring-2 focus-visible:ring-ring/60 focus-visible:outline-none',
                      activeGroupValue
                        ? 'bg-foreground text-background'
                        : 'text-muted-foreground hover:bg-muted hover:text-foreground',
                    )}
                  >
                    <span className="truncate">{activeGroupValue ? activeTitle : '分组'}</span>
                    <ChevronDown className="size-3 shrink-0 opacity-70" />
                  </button>
                </DropdownMenuTrigger>
                <DropdownMenuContent
                  align="end"
                  className="max-h-[min(60vh,28rem)] w-52 overflow-y-auto rounded-2xl"
                >
                  <DropdownMenuLabel className="text-muted-foreground text-[11px] font-medium">
                    自定义分组 · {groups.length}
                  </DropdownMenuLabel>
                  {groups.map((group) => {
                    const isActive = group.value === activeGroupValue
                    return (
                      <DropdownMenuItem
                        key={group.value}
                        onSelect={() => onChange(group.value)}
                        className="justify-between rounded-xl"
                      >
                        <span className="truncate">{group.label}</span>
                        {isActive ? <Check className="text-[#0071e3] dark:text-[#0a84ff]" /> : null}
                      </DropdownMenuItem>
                    )
                  })}
                </DropdownMenuContent>
              </DropdownMenu>
            </>
          ) : null}
        </div>
      </header>
    </ColumnToolbarDragRegion>
  )
}
