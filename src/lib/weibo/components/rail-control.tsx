import { cn } from 'cn'
import { motion, useReducedMotion } from 'motion/react'
import { forwardRef, type ButtonHTMLAttributes, type ReactNode } from 'react'

import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'

const railEase = [0.23, 1, 0.32, 1] as const

export interface RailControlProps extends Omit<
  ButtonHTMLAttributes<HTMLButtonElement>,
  'children'
> {
  label: string
  isCollapsed: boolean
  icon: ReactNode
  tooltip?: string
}

/** 整行都是按钮：展开时点文字或图标都能触发，收起时只显示图标。 */
export const RailControl = forwardRef<HTMLButtonElement, RailControlProps>(function RailControl(
  { label, isCollapsed, icon, tooltip, className, ...props },
  ref,
) {
  const shouldReduceMotion = useReducedMotion()
  const accessibleLabel = props['aria-label'] ?? tooltip ?? label

  const button = (
    <button
      {...props}
      ref={ref}
      type="button"
      data-glass-control
      data-collapsed={isCollapsed || undefined}
      aria-label={accessibleLabel}
      title={isCollapsed ? (tooltip ?? label) : undefined}
      className={cn(
        'mist-rail-control group relative flex h-8 w-full cursor-pointer items-center rounded-full border-0 bg-transparent text-muted-foreground outline-none transition-colors duration-150 hover:bg-muted/70 hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring active:bg-muted',
        isCollapsed ? 'justify-center px-0' : 'justify-end pr-0 pl-2',
        className,
      )}
    >
      <motion.span
        aria-hidden={isCollapsed || undefined}
        animate={{ opacity: isCollapsed ? 0 : 1 }}
        className={cn(
          'mist-rail-control-label pointer-events-none min-w-0 flex-1 select-none truncate text-left text-xs font-medium',
          isCollapsed && 'sr-only',
        )}
        initial={false}
        transition={shouldReduceMotion ? { duration: 0 } : { duration: 0.16, ease: railEase }}
      >
        {label}
      </motion.span>
      <span className="mist-rail-control-icon pointer-events-none grid size-8 shrink-0 place-items-center rounded-full">
        {icon}
      </span>
    </button>
  )

  if (!isCollapsed) return button

  return (
    <Tooltip>
      <TooltipTrigger asChild>{button}</TooltipTrigger>
      <TooltipContent side="right">{tooltip ?? label}</TooltipContent>
    </Tooltip>
  )
})
