import { useMutation, useQueryClient } from '@tanstack/react-query'
import { Pin, PinOff, Plus, RotateCcw } from 'lucide-react'
import { useMemo, useState } from 'react'
import { toast } from 'sonner'

import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { useAppSettings, useShallow } from '@/lib/app-settings-store'
import {
  SortableOrderList,
  type SortableOrderItem,
} from '@/lib/weibo/components/sortable-order-list'
import { createProfileGroup } from '@/lib/weibo/data/weibo-data'
import {
  BUILTIN_HOME_GROUP_TABS,
  customGroupTabKey,
  resolveOrderedFollowGroups,
} from '@/lib/weibo/home-group-tabs'
import type { FollowGroup } from '@/lib/weibo/models/explore'

interface HomeGroupDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  customGroups: FollowGroup[]
  /**
   * home: 自定义固定到首页顶部的分组标签。
   * follow-groups: 调整“关注分组”页顶部的全部分组顺序。
   */
  mode?: 'home' | 'follow-groups'
}

export function HomeGroupDialog({
  open,
  onOpenChange,
  customGroups,
  mode = 'home',
}: HomeGroupDialogProps) {
  const queryClient = useQueryClient()
  const { homeGroupOrder, homePinnedGroups, updateSettings } = useAppSettings(
    useShallow((state) => ({
      homeGroupOrder: state.home.homeGroupOrder,
      homePinnedGroups: state.home.homePinnedGroups,
      updateSettings: state.updateSettings,
    })),
  )
  const [newGroupName, setNewGroupName] = useState('')
  const orderedGroups = useMemo(
    () => resolveOrderedFollowGroups(customGroups, homeGroupOrder),
    [customGroups, homeGroupOrder],
  )
  const isHomeMode = mode === 'home'
  const pinnedSet = useMemo(() => new Set(homePinnedGroups), [homePinnedGroups])
  const groupByKey = useMemo(
    () => new Map(orderedGroups.map((group) => [customGroupTabKey(group.gid), group])),
    [orderedGroups],
  )
  const pinnedEntries = useMemo(
    () =>
      homePinnedGroups.flatMap((key) => {
        const group = groupByKey.get(key)
        return group ? [{ key, group }] : []
      }),
    [groupByKey, homePinnedGroups],
  )
  const unpinnedGroups = useMemo(
    () => orderedGroups.filter((group) => !pinnedSet.has(customGroupTabKey(group.gid))),
    [orderedGroups, pinnedSet],
  )

  const createMutation = useMutation({
    mutationFn: (name: string) => createProfileGroup(name, true),
    onSuccess: (group) => {
      const newKey = customGroupTabKey(group.id)
      const allKeys = [...orderedGroups.map((item) => customGroupTabKey(item.gid)), newKey]
      void updateSettings({
        home: {
          homeGroupOrder: allKeys,
          ...(isHomeMode ? { homePinnedGroups: [...homePinnedGroups, newKey] } : {}),
        },
      })
      setNewGroupName('')
      void queryClient.invalidateQueries({ queryKey: ['weibo', 'follow-groups'] })
      toast.success(
        isHomeMode
          ? `分组「${group.name}」已创建，并添加到首页顶部`
          : `分组「${group.name}」已创建`,
      )
    },
    onError: (error) => {
      toast.error(error instanceof Error ? error.message : '创建分组失败，请稍后重试')
    },
  })

  const togglePinned = (key: string) => {
    const next = pinnedSet.has(key)
      ? homePinnedGroups.filter((item) => item !== key)
      : [...homePinnedGroups, key]
    void updateSettings({ home: { homePinnedGroups: next } })
  }

  const reorderGroups = (nextOrder: string[]) => {
    const currentOrder = orderedGroups.map((group) => customGroupTabKey(group.gid))
    if (nextOrder.some((value, index) => value !== currentOrder[index])) {
      void updateSettings({ home: { homeGroupOrder: nextOrder } })
    }
  }

  const reorderPinnedGroups = (nextOrder: string[]) => {
    const currentOrder = pinnedEntries.map((entry) => entry.key)
    if (nextOrder.some((value, index) => value !== currentOrder[index])) {
      void updateSettings({ home: { homePinnedGroups: nextOrder } })
    }
  }

  const renderPinButton = (key: string, title: string, isPinned: boolean) => (
    <Button
      type="button"
      size="icon-sm"
      variant={isPinned ? 'secondary' : 'ghost'}
      className="shrink-0 rounded-full"
      aria-label={`${isPinned ? '从首页移除' : '添加到首页'} ${title}`}
      aria-pressed={isPinned}
      onClick={() => togglePinned(key)}
    >
      {isPinned ? (
        <Pin aria-hidden="true" className="size-3.5 fill-current" />
      ) : (
        <PinOff aria-hidden="true" className="size-3.5 opacity-55" />
      )}
    </Button>
  )

  const pinnedItems: SortableOrderItem[] = pinnedEntries.map(({ key, group }, index) => {
    const title = group.title || '未命名分组'
    return {
      id: key,
      label: title,
      trailing: (
        <div className="flex shrink-0 items-center gap-1">
          <Badge variant="secondary" className="rounded-full px-1.5 py-0 text-[10px] tabular-nums">
            第 {index + 1} 个
          </Badge>
          {renderPinButton(key, title, true)}
        </div>
      ),
    }
  })

  const allGroupItems: SortableOrderItem[] = orderedGroups.map((group) => ({
    id: customGroupTabKey(group.gid),
    label: group.title || '未命名分组',
  }))

  const reset = () => {
    void updateSettings({
      home: isHomeMode
        ? { homePinnedGroups: [] }
        : { homeGroupOrder: BUILTIN_HOME_GROUP_TABS.map((tab) => tab.key) },
    })
  }

  const submitCreate = () => {
    const name = newGroupName.trim()
    if (!name || createMutation.isPending) return
    createMutation.mutate(name)
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="mist-group-dialog sm:max-w-[500px]">
        <DialogHeader>
          <DialogTitle>{isHomeMode ? '首页顶部分组标签' : '分组排序'}</DialogTitle>
          <DialogDescription>
            {isHomeMode
              ? '推荐、关注、特别关注等默认标签固定保留；在这里添加想放到首页顶部的分组，并调整它们的顺序。'
              : '调整“分组”页顶部所有分组的排列顺序。按住左侧拖动柄上下移动，松手立即生效。'}
          </DialogDescription>
        </DialogHeader>

        {isHomeMode ? (
          <div className="flex flex-wrap items-center gap-1.5" aria-label="默认首页标签">
            <span className="text-muted-foreground mr-1 text-xs">默认标签</span>
            {BUILTIN_HOME_GROUP_TABS.map((tab) => (
              <span
                key={tab.key}
                className="bg-muted/70 text-muted-foreground rounded-full px-2.5 py-1 text-xs font-medium"
              >
                {tab.label}
              </span>
            ))}
          </div>
        ) : null}

        {orderedGroups.length > 0 ? (
          isHomeMode ? (
            <div className="flex flex-col gap-3">
              {pinnedEntries.length > 0 ? (
                <div className="flex flex-col gap-1.5">
                  <div className="text-muted-foreground px-1 text-[11px] font-medium">
                    首页顶部 · 按住拖动柄排序
                  </div>
                  <SortableOrderList
                    items={pinnedItems}
                    ariaLabel="首页已置顶分组"
                    onReorder={reorderPinnedGroups}
                    className="max-h-[min(30vh,230px)]"
                  />
                </div>
              ) : null}
              {unpinnedGroups.length > 0 ? (
                <div className="flex flex-col gap-1.5">
                  <div className="text-muted-foreground px-1 text-[11px] font-medium">
                    {pinnedEntries.length > 0
                      ? '更多分组 · 点图钉添加到首页'
                      : '点右侧图钉，把分组添加到首页顶部'}
                  </div>
                  <div
                    role="list"
                    aria-label="可添加到首页的分组"
                    className="flex max-h-[min(32vh,260px)] flex-col gap-1 overflow-y-auto pr-1"
                  >
                    {unpinnedGroups.map((group) => {
                      const key = customGroupTabKey(group.gid)
                      const title = group.title || '未命名分组'
                      return (
                        <div
                          key={key}
                          role="listitem"
                          data-group-key={key}
                          className="mist-group-row flex items-center gap-1 rounded-xl px-3 py-2"
                        >
                          <span className="min-w-0 flex-1 truncate px-1 text-[14px] font-medium">
                            {title}
                          </span>
                          {renderPinButton(key, title, false)}
                        </div>
                      )
                    })}
                  </div>
                </div>
              ) : null}
            </div>
          ) : (
            <SortableOrderList
              items={allGroupItems}
              ariaLabel="分组顺序"
              onReorder={reorderGroups}
              showIndex
              className="max-h-[min(46vh,360px)]"
            />
          )
        ) : (
          <div className="text-muted-foreground rounded-2xl px-3 py-6 text-center text-sm">
            还没有自定义分组，可以在下方新建一个。
          </div>
        )}

        <div className="border-border/65 flex items-center gap-2 border-t pt-4">
          <Input
            value={newGroupName}
            onChange={(event) => setNewGroupName(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === 'Enter') submitCreate()
            }}
            placeholder="新建分组名称"
            maxLength={20}
            aria-label="新分组名称"
            className="rounded-full"
          />
          <Button
            type="button"
            size="sm"
            className="shrink-0 rounded-full"
            disabled={!newGroupName.trim() || createMutation.isPending}
            onClick={submitCreate}
          >
            <Plus aria-hidden="true" className="size-4" />
            {createMutation.isPending ? '创建中…' : '新建'}
          </Button>
        </div>

        <DialogFooter className="flex-row items-center justify-between gap-2 sm:justify-between">
          <Button type="button" variant="ghost" size="sm" className="rounded-full" onClick={reset}>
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
