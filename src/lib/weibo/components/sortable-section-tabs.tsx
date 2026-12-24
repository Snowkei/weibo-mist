import { cn } from 'cn'
import { ArrowLeft, ArrowRight, RotateCcw, SlidersHorizontal } from 'lucide-react'
import { motion, useReducedMotion } from 'motion/react'
import { type ReactNode, useEffect, useId, useRef } from 'react'

import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { RefreshCWIcon } from '@/components/ui/refresh-cw'
import { useImmersiveHeaderClassName } from '@/lib/weibo/app/immersive-header'
import { usePageRuntime } from '@/lib/weibo/app/page-runtime'
import type { TabOption } from '@/lib/weibo/tab-order'
import {
  ColumnToolbarDragRegion,
  ColumnToolbarMenuButton,
  useColumnControls,
} from '@/lib/weibo/workspace/column-controls'

interface SectionTabsHeaderProps<Value extends string> {
  title: string
  /** 当前选中的标签，供读屏读取页面标题。 */
  activeTitle: string
  tabListLabel: string
  manageLabel: string
  options: TabOption<Value>[]
  value: Value
  onChange: (value: Value) => void
  onManage: () => void
  onRefresh: () => void
  isRefreshing: boolean
  rightAction?: ReactNode
}

/** 探索 / 收藏等一级页面的横向可滚动标签栏，视觉语言与首页时间线一致。 */
export function SectionTabsHeader<Value extends string>({
  title,
  activeTitle,
  tabListLabel,
  manageLabel,
  options,
  value,
  onChange,
  onManage,
  onRefresh,
  isRefreshing,
  rightAction,
}: SectionTabsHeaderProps<Value>) {
  const runtime = usePageRuntime()
  const columnControls = useColumnControls()
  const shouldReduceMotion = useReducedMotion()
  const indicatorId = `mist-section-tabs-${useId()}`
  const tabListRef = useRef<HTMLDivElement>(null)
  const headerClassName = useImmersiveHeaderClassName(
    'bg-card/75 border-border/65 sticky top-0 z-50 border-b backdrop-blur-2xl backdrop-saturate-150',
  )

  useEffect(() => {
    const active = tabListRef.current?.querySelector<HTMLElement>(
      '[role="tab"][aria-selected="true"]',
    )
    if (active && typeof active.scrollIntoView === 'function') {
      active.scrollIntoView({
        block: 'nearest',
        inline: 'nearest',
        behavior: shouldReduceMotion ? 'auto' : 'smooth',
      })
    }
  }, [value, options.length, shouldReduceMotion])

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
            className="flex min-w-0 flex-1 scrollbar-none items-center gap-0.5 overflow-x-auto overscroll-x-contain"
          >
            {options.map((option) => {
              const isActive = option.value === value
              return (
                <button
                  key={option.value}
                  type="button"
                  role="tab"
                  aria-selected={isActive}
                  data-section-tab={option.value}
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
                      layoutId={indicatorId}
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
            <SlidersHorizontal aria-hidden="true" className="size-3.5" />
          </Button>
        </div>
      </header>
    </ColumnToolbarDragRegion>
  )
}

interface TabOrderDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  title: string
  description: string
  listLabel: string
  items: TabOption[]
  onMove: (value: string, direction: -1 | 1) => void
  onReset: () => void
}

/** 顺序调整即时生效；同样由设置快照统一持久化与备份。 */
export function TabOrderDialog({
  open,
  onOpenChange,
  title,
  description,
  listLabel,
  items,
  onMove,
  onReset,
}: TabOrderDialogProps) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="mist-group-dialog sm:max-w-[480px]">
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>{description}</DialogDescription>
        </DialogHeader>
        <div
          role="list"
          aria-label={listLabel}
          className="flex max-h-[min(48vh,380px)] flex-col gap-1 overflow-y-auto pr-1"
        >
          {items.map((item, index) => (
            <div
              key={item.value}
              role="listitem"
              data-tab-order-key={item.value}
              className="mist-group-row flex items-center gap-1 rounded-xl px-3 py-2"
            >
              <span className="text-muted-foreground w-5 shrink-0 text-center text-[11px] tabular-nums">
                {index + 1}
              </span>
              <span className="min-w-0 flex-1 truncate text-[14px] font-medium">{item.label}</span>
              <Button
                type="button"
                size="icon-sm"
                variant="ghost"
                className="rounded-full"
                aria-label={`${item.label} 左移`}
                disabled={index === 0}
                onClick={() => onMove(item.value, -1)}
              >
                <ArrowLeft aria-hidden="true" className="size-3.5" />
              </Button>
              <Button
                type="button"
                size="icon-sm"
                variant="ghost"
                className="rounded-full"
                aria-label={`${item.label} 右移`}
                disabled={index === items.length - 1}
                onClick={() => onMove(item.value, 1)}
              >
                <ArrowRight aria-hidden="true" className="size-3.5" />
              </Button>
            </div>
          ))}
        </div>
        <p className="text-muted-foreground text-xs leading-relaxed">
          调整立即生效，顺序会随“备份与恢复”一起导出和还原。
        </p>
        <DialogFooter className="flex-row items-center justify-between gap-2 sm:justify-between">
          <Button
            type="button"
            variant="ghost"
            size="sm"
            className="rounded-full"
            onClick={onReset}
          >
            <RotateCcw aria-hidden="true" className="size-3.5" />
            恢复默认
          </Button>
          <Button
            type="button"
            variant="secondary"
            size="sm"
            className="rounded-full px-5"
            onClick={() => onOpenChange(false)}
          >
            完成
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
