import { cn } from 'cn'
import { ArrowLeft, Plus } from 'lucide-react'
import { motion, useReducedMotion } from 'motion/react'
import { type ReactNode, useEffect, useRef } from 'react'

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
  title?: string
  tabListLabel?: string
  manageLabel?: string
  /** The active timeline, exposed as the page heading for assistive tech. */
  activeTitle: string
  tabs: HomeTimelineHeaderOption[]
  /** 用户手动固定到首页顶部的自定义分组。 */
  groups: HomeTimelineHeaderOption[]
  activeTabValue: HomeTimelineMenuValue
  activeGroupValue?: HomeTimelineMenuValue
  onChange: (value: HomeTimelineMenuValue) => void
  onManage: () => void
  onRefresh: () => void
  isRefreshing: boolean
  rightAction?: ReactNode
}

/** X 式横向时间线标签栏：内置标签 + 手动固定的自定义分组 + 添加入口。 */
export function HomeTimelineHeader({
  title = '首页',
  tabListLabel = '首页时间线标签',
  manageLabel = '添加或管理首页分组标签',
  activeTitle,
  tabs,
  groups,
  activeTabValue,
  activeGroupValue,
  onChange,
  onManage,
  onRefresh,
  isRefreshing,
  rightAction,
}: HomeTimelineHeaderProps) {
  const runtime = usePageRuntime()
  const columnControls = useColumnControls()
  const shouldReduceMotion = useReducedMotion()
  const activeValue = activeGroupValue ?? activeTabValue
  const tabListRef = useRef<HTMLDivElement>(null)
  const options = [...tabs, ...groups]

  useEffect(() => {
    const active = tabListRef.current?.querySelector<HTMLElement>(
      '[role="tab"][aria-selected="true"]',
    )
    if (!active) return
    if (typeof active.scrollIntoView === 'function') {
      active.scrollIntoView({
        block: 'nearest',
        inline: 'nearest',
        behavior: shouldReduceMotion ? 'auto' : 'smooth',
      })
    }
  }, [activeValue, options.length, shouldReduceMotion])

  const headerClassName = useImmersiveHeaderClassName(
    'bg-card/75 border-border/65 sticky top-0 z-50 border-b backdrop-blur-2xl backdrop-saturate-150',
  )

  return (
    <ColumnToolbarDragRegion>
      <header className={cn('mist-page-header', headerClassName)} data-mist-page-header>
        <h1 className="sr-only">{activeTitle}</h1>
        <div className="flex h-[46px] items-center justify-between gap-2 px-3">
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
              {title}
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

        <div className="flex min-w-0 items-center gap-1 px-2.5 pb-1.5">
          <div
            ref={tabListRef}
            role="tablist"
            aria-label={tabListLabel}
            data-liquid-tabs="fit"
            className="flex min-w-0 flex-1 scrollbar-none items-center gap-0.5 overflow-x-auto overscroll-x-contain"
          >
            {options.map((option) => {
              const isActive = activeValue === option.value
              const isCustom = option.value.startsWith('group:')
              return (
                <button
                  key={option.value}
                  type="button"
                  role="tab"
                  aria-selected={isActive}
                  data-home-tab={option.value}
                  data-custom-tab={isCustom ? 'true' : undefined}
                  title={option.label}
                  onClick={() => onChange(option.value)}
                  className={cn(
                    'relative flex h-9 shrink-0 items-center justify-center px-3 text-[13.5px] font-medium whitespace-nowrap transition-colors duration-150 focus-visible:ring-2 focus-visible:ring-ring/60 focus-visible:outline-none',
                    isActive
                      ? 'text-foreground font-semibold'
                      : 'text-muted-foreground hover:text-foreground',
                  )}
                >
                  <span className="relative z-[1]">{option.label}</span>
                  {isActive ? (
                    <motion.span
                      aria-hidden="true"
                      layoutId="mist-home-tab-indicator"
                      className="absolute inset-x-3 -bottom-1.5 h-[3px] rounded-full bg-[color:var(--mist-accent)]"
                      transition={
                        shouldReduceMotion
                          ? { duration: 0 }
                          : { type: 'spring', stiffness: 420, damping: 34, mass: 0.72 }
                      }
                    />
                  ) : null}
                </button>
              )
            })}
          </div>
          <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            className="text-muted-foreground hover:text-foreground shrink-0 rounded-full"
            aria-label={manageLabel}
            title={manageLabel}
            onClick={onManage}
          >
            <Plus aria-hidden="true" className="size-4" />
          </Button>
        </div>
      </header>
    </ColumnToolbarDragRegion>
  )
}
