import { useMutation, useQueryClient } from '@tanstack/react-query'
import { ArrowLeft, ArrowRight, Pin, PinOff, Plus, RotateCcw } from 'lucide-react'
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

function swapKeys(order: string[], key: string, direction: -1 | 1): string[] {
  const index = order.indexOf(key)
  const target = index + direction
  if (index < 0 || target < 0 || target >= order.length) return order
  const next = [...order]
  const current = next[index]
  const neighbor = next[target]
  if (current === undefined || neighbor === undefined) return order
  next[index] = neighbor
  next[target] = current
  return next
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

  const move = (key: string, direction: -1 | 1) => {
    if (isHomeMode) {
      const nextPinned = swapKeys(homePinnedGroups, key, direction)
      if (nextPinned !== homePinnedGroups) {
        void updateSettings({ home: { homePinnedGroups: nextPinned } })
      }
      return
    }
    const keys = orderedGroups.map((group) => customGroupTabKey(group.gid))
    const nextOrder = swapKeys(keys, key, direction)
    if (nextOrder !== keys) {
      void updateSettings({ home: { homeGroupOrder: nextOrder } })
    }
  }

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
          <DialogTitle>{isHomeMode ? '首页顶部分组标签' : '关注分组排序'}</DialogTitle>
          <DialogDescription>
            {isHomeMode
              ? '推荐、关注、特别关注等默认标签固定保留；在这里添加想放到首页顶部的分组，并调整它们的顺序。'
              : '调整“关注分组”页顶部所有分组的排列顺序。每个标签都会展示该分组里的微博。'}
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
          <div
            role="list"
            aria-label={isHomeMode ? '可添加到首页的分组' : '关注分组顺序'}
            className="flex max-h-[min(46vh,360px)] flex-col gap-1 overflow-y-auto pr-1"
          >
            {orderedGroups.map((group, index) => {
              const key = customGroupTabKey(group.gid)
              const isPinned = pinnedSet.has(key)
              const pinnedIndex = homePinnedGroups.indexOf(key)
              return (
                <div
                  key={key}
                  role="listitem"
                  data-group-key={key}
                  className="mist-group-row flex items-center gap-1 rounded-xl px-2.5 py-2"
                >
                  <span className="min-w-0 flex-1 truncate text-[14px] font-medium">
                    {group.title || '未命名分组'}
                  </span>
                  {isHomeMode && isPinned ? (
                    <Badge
                      variant="secondary"
                      className="rounded-full px-1.5 py-0 text-[10px] tabular-nums"
                    >
                      第 {pinnedIndex + 1} 个
                    </Badge>
                  ) : !isHomeMode ? (
                    <span className="text-muted-foreground w-5 text-center text-[11px] tabular-nums">
                      {index + 1}
                    </span>
                  ) : null}
                  {(!isHomeMode || isPinned) && (
                    <>
                      <Button
                        type="button"
                        size="icon-sm"
                        variant="ghost"
                        className="rounded-full"
                        aria-label={`${group.title} 左移`}
                        disabled={isHomeMode ? pinnedIndex <= 0 : index === 0}
                        onClick={() => move(key, -1)}
                      >
                        <ArrowLeft aria-hidden="true" className="size-3.5" />
                      </Button>
                      <Button
                        type="button"
                        size="icon-sm"
                        variant="ghost"
                        className="rounded-full"
                        aria-label={`${group.title} 右移`}
                        disabled={
                          isHomeMode
                            ? pinnedIndex < 0 || pinnedIndex >= homePinnedGroups.length - 1
                            : index === orderedGroups.length - 1
                        }
                        onClick={() => move(key, 1)}
                      >
                        <ArrowRight aria-hidden="true" className="size-3.5" />
                      </Button>
                    </>
                  )}
                  {isHomeMode ? (
                    <Button
                      type="button"
                      size="icon-sm"
                      variant={isPinned ? 'secondary' : 'ghost'}
                      className="rounded-full"
                      aria-label={`${isPinned ? '从首页移除' : '添加到首页'} ${group.title}`}
                      aria-pressed={isPinned}
                      onClick={() => togglePinned(key)}
                    >
                      {isPinned ? (
                        <Pin aria-hidden="true" className="size-3.5 fill-current" />
                      ) : (
                        <PinOff aria-hidden="true" className="size-3.5 opacity-55" />
                      )}
                    </Button>
                  ) : null}
                </div>
              )
            })}
          </div>
        ) : (
          <div className="text-muted-foreground rounded-2xl px-3 py-6 text-center text-sm">
            还没有自定义关注分组，可以在下方新建一个。
          </div>
        )}

        <div className="border-border/65 flex items-center gap-2 border-t pt-4">
          <Input
            value={newGroupName}
            onChange={(event) => setNewGroupName(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === 'Enter') submitCreate()
            }}
            placeholder="新建关注分组名称"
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
