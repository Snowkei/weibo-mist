import {
  closestCenter,
  DndContext,
  KeyboardSensor,
  PointerSensor,
  useSensor,
  useSensors,
  type DragEndEvent,
} from '@dnd-kit/core'
import {
  SortableContext,
  sortableKeyboardCoordinates,
  useSortable,
  verticalListSortingStrategy,
} from '@dnd-kit/sortable'
import { CSS } from '@dnd-kit/utilities'
import { cn } from 'cn'
import { GripVertical } from 'lucide-react'
import type { ReactNode } from 'react'

import { reorderTabOrder } from '@/lib/weibo/tab-order'

export interface SortableOrderItem {
  id: string
  label: string
  trailing?: ReactNode
}

interface SortableOrderListProps {
  items: readonly SortableOrderItem[]
  ariaLabel: string
  onReorder: (nextOrder: string[]) => void
  /** 在拖动柄后显示 1、2、3… 的位置序号。 */
  showIndex?: boolean
  /** 内容为空时的占位文案。 */
  emptyLabel?: string
  className?: string
}

interface SortableOrderRowProps {
  item: SortableOrderItem
  index: number
  showIndex: boolean
}

function SortableOrderRow({ item, index, showIndex }: SortableOrderRowProps) {
  const {
    attributes,
    listeners,
    setNodeRef,
    setActivatorNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({ id: item.id })

  return (
    <div
      ref={setNodeRef}
      role="listitem"
      data-order-key={item.id}
      data-tab-order-key={item.id}
      data-group-key={item.id}
      style={{
        transform: CSS.Transform.toString(transform),
        transition,
        zIndex: isDragging ? 20 : undefined,
      }}
      className={cn(
        'mist-group-row flex items-center gap-1 rounded-xl px-2 py-2',
        isDragging &&
          'relative shadow-lg shadow-black/15 ring-1 ring-[color:var(--mist-accent)]/35',
      )}
    >
      <button
        ref={setActivatorNodeRef}
        type="button"
        {...attributes}
        {...listeners}
        aria-label={`拖动排序 ${item.label}`}
        title="按住拖动排序"
        className={cn(
          'text-muted-foreground hover:text-foreground hover:bg-muted/70 focus-visible:ring-ring/60 flex size-7 shrink-0 touch-none cursor-grab items-center justify-center rounded-lg transition-colors focus-visible:ring-2 focus-visible:outline-none active:cursor-grabbing',
          isDragging && 'cursor-grabbing bg-muted/70 text-foreground',
        )}
      >
        <GripVertical aria-hidden="true" className="size-4" />
      </button>
      {showIndex ? (
        <span className="text-muted-foreground w-5 shrink-0 text-center text-[11px] tabular-nums">
          {index + 1}
        </span>
      ) : null}
      <span className="min-w-0 flex-1 truncate px-1 text-[14px] font-medium">{item.label}</span>
      {item.trailing}
    </div>
  )
}

/**
 * 弹窗里的纵向拖动排序列表。
 * 鼠标 / 触摸按住左侧拖动柄即可移动；键盘可聚焦拖动柄后按空格拿起、上下方向键移动、再按空格放下。
 */
export function SortableOrderList({
  items,
  ariaLabel,
  onReorder,
  showIndex = false,
  emptyLabel = '暂无可排序项目',
  className,
}: SortableOrderListProps) {
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 5 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  )
  const ids = items.map((item) => item.id)

  const handleDragEnd = (event: DragEndEvent) => {
    const { active, over } = event
    if (!over || String(active.id) === String(over.id)) return
    const next = reorderTabOrder(ids, String(active.id), String(over.id))
    if (next !== ids) onReorder(next)
  }

  if (items.length === 0) {
    return (
      <div className="text-muted-foreground rounded-2xl px-3 py-6 text-center text-sm">
        {emptyLabel}
      </div>
    )
  }

  return (
    <DndContext
      sensors={sensors}
      collisionDetection={closestCenter}
      accessibility={{
        screenReaderInstructions: {
          draggable: '按空格键拿起项目，使用上下方向键移动位置，再按空格键放下，按 Escape 取消。',
        },
      }}
      onDragEnd={handleDragEnd}
    >
      <SortableContext items={ids} strategy={verticalListSortingStrategy}>
        <div
          role="list"
          aria-label={ariaLabel}
          className={cn(
            'flex max-h-[min(48vh,380px)] flex-col gap-1 overflow-y-auto pr-1',
            className,
          )}
        >
          {items.map((item, index) => (
            <SortableOrderRow key={item.id} item={item} index={index} showIndex={showIndex} />
          ))}
        </div>
      </SortableContext>
    </DndContext>
  )
}
