import { useMutation, useQueryClient } from '@tanstack/react-query'
import { ArrowDown, ArrowUp, Eye, EyeOff, Plus, RotateCcw } from 'lucide-react'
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
  allHomeGroupTabs,
  completeHomeGroupOrder,
  customGroupTabKey,
} from '@/lib/weibo/home-group-tabs'
import type { FollowGroup } from '@/lib/weibo/models/explore'

interface HomeGroupDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  customGroups: FollowGroup[]
}

/** 编辑首页左侧分组列表：显隐、顺序与新建关注分组。 */
export function HomeGroupDialog({ open, onOpenChange, customGroups }: HomeGroupDialogProps) {
  const queryClient = useQueryClient()
  const { homeGroupOrder, homeHiddenGroups, updateSettings } = useAppSettings(
    useShallow((state) => ({
      homeGroupOrder: state.home.homeGroupOrder,
      homeHiddenGroups: state.home.homeHiddenGroups,
      updateSettings: state.updateSettings,
    })),
  )
  const [newGroupName, setNewGroupName] = useState('')
  const tabs = useMemo(() => allHomeGroupTabs(customGroups), [customGroups])
  const tabsByKey = useMemo(() => new Map(tabs.map((tab) => [tab.key, tab])), [tabs])
  const order = useMemo(
    () =>
      completeHomeGroupOrder(
        tabs.map((tab) => tab.key),
        homeGroupOrder,
      ),
    [homeGroupOrder, tabs],
  )
  const hidden = useMemo(() => new Set(homeHiddenGroups), [homeHiddenGroups])
  const visibleCount = order.filter((key) => !hidden.has(key)).length

  const createMutation = useMutation({
    mutationFn: (name: string) => createProfileGroup(name, true),
    onSuccess: (group) => {
      const newKey = customGroupTabKey(group.id)
      const nextOrder = [...order, newKey]
      void updateSettings({
        home: {
          homeGroupOrder: nextOrder,
          homeHiddenGroups: homeHiddenGroups.filter((key) => key !== newKey),
        },
      })
      setNewGroupName('')
      void queryClient.invalidateQueries({ queryKey: ['weibo', 'follow-groups'] })
      toast.success(`分组「${group.name}」已创建，并添加到左侧列表`)
    },
    onError: (error) => {
      toast.error(error instanceof Error ? error.message : '创建分组失败，请稍后重试')
    },
  })

  const toggleVisible = (key: string) => {
    if (hidden.has(key)) {
      void updateSettings({
        home: { homeHiddenGroups: homeHiddenGroups.filter((item) => item !== key) },
      })
      return
    }
    if (visibleCount <= 1) {
      toast.error('至少保留一个时间线分组')
      return
    }
    void updateSettings({ home: { homeHiddenGroups: [...homeHiddenGroups, key] } })
  }

  const move = (key: string, direction: -1 | 1) => {
    const index = order.indexOf(key)
    const target = index + direction
    if (index < 0 || target < 0 || target >= order.length) return
    const current = order[index]
    const neighbor = order[target]
    if (current === undefined || neighbor === undefined) return
    const next = [...order]
    next[index] = neighbor
    next[target] = current
    void updateSettings({ home: { homeGroupOrder: next } })
  }

  const reset = () => {
    void updateSettings({ home: { homeGroupOrder: [], homeHiddenGroups: [] } })
  }

  const submitCreate = () => {
    const name = newGroupName.trim()
    if (!name || createMutation.isPending) return
    createMutation.mutate(name)
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="mist-group-dialog sm:max-w-[480px]">
        <DialogHeader>
          <DialogTitle>自定义分组</DialogTitle>
          <DialogDescription>
            调整首页左侧列表的顺序与显隐。修改会立即生效，并随配置一起备份。
          </DialogDescription>
        </DialogHeader>

        <div
          role="list"
          aria-label="时间线分组设置"
          className="flex max-h-[min(46vh,360px)] flex-col gap-1 overflow-y-auto pr-1"
        >
          {order.map((key, index) => {
            const tab = tabsByKey.get(key)
            if (!tab) return null
            const isVisible = !hidden.has(key)
            return (
              <div
                key={key}
                role="listitem"
                className="mist-group-row flex items-center gap-1 rounded-xl px-2.5 py-2"
              >
                <span className="min-w-0 flex-1 truncate text-[14px] font-medium">
                  {tab.label}
                  {tab.kind === 'custom' ? (
                    <Badge
                      variant="secondary"
                      className="ml-2 rounded-full px-1.5 py-0 text-[10px]"
                    >
                      自定义
                    </Badge>
                  ) : null}
                </span>
                <Button
                  type="button"
                  size="icon-sm"
                  variant="ghost"
                  className="rounded-full"
                  aria-label={`上移 ${tab.label}`}
                  disabled={index === 0}
                  onClick={() => move(key, -1)}
                >
                  <ArrowUp aria-hidden="true" className="size-3.5" />
                </Button>
                <Button
                  type="button"
                  size="icon-sm"
                  variant="ghost"
                  className="rounded-full"
                  aria-label={`下移 ${tab.label}`}
                  disabled={index === order.length - 1}
                  onClick={() => move(key, 1)}
                >
                  <ArrowDown aria-hidden="true" className="size-3.5" />
                </Button>
                <Button
                  type="button"
                  size="icon-sm"
                  variant="ghost"
                  className="rounded-full"
                  aria-label={`${isVisible ? '隐藏' : '显示'} ${tab.label}`}
                  aria-pressed={isVisible}
                  onClick={() => toggleVisible(key)}
                >
                  {isVisible ? (
                    <Eye aria-hidden="true" className="size-3.5" />
                  ) : (
                    <EyeOff aria-hidden="true" className="size-3.5 opacity-55" />
                  )}
                </Button>
              </div>
            )
          })}
        </div>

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
