import { cn } from 'cn'
import { ArrowLeft, RotateCcw, SlidersHorizontal } from 'lucide-react'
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
import { SortableOrderList } from '@/lib/weibo/components/sortable-order-list'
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
            data-liquid-tabs="fit"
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
  onReorder: (nextOrder: string[]) => void
  onReset: () => void
}

/** 拖动排序即时生效；同样由设置快照统一持久化与备份。 */
export function TabOrderDialog({
  open,
  onOpenChange,
  title,
  description,
  listLabel,
  items,
  onReorder,
  onReset,
}: TabOrderDialogProps) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="mist-group-dialog sm:max-w-[480px]">
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>{description}</DialogDescription>
        </DialogHeader>
        <SortableOrderList
          items={items.map((item) => ({ id: item.value, label: item.label }))}
          ariaLabel={listLabel}
          onReorder={onReorder}
          showIndex
        />
        <p className="text-muted-foreground text-xs leading-relaxed">
          按住左侧拖动柄上下拖动即可排序，松手立即生效；顺序会随“备份与恢复”一起导出和还原。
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
