import { EyeOff, Filter, Plus, RotateCcw, UserX, X } from 'lucide-react'
import { useState } from 'react'
import { toast } from 'sonner'

import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Switch } from '@/components/ui/switch'
import {
  addBlockedKeyword,
  removeBlockedKeyword,
  unblockStatus,
  unblockUser,
  updateContentFilter,
  useContentFilter,
} from '@/lib/content-filter'

import { Field, SettingsPanel, StackedField } from './settings-dialog-ui'

export function SettingsContentFilterSection() {
  const filter = useContentFilter()
  const [keyword, setKeyword] = useState('')

  const handleAddKeyword = () => {
    const value = keyword.trim()
    if (!value) return
    if (!addBlockedKeyword(value)) {
      toast.info('这个关键词已经在列表里了')
      return
    }
    setKeyword('')
    toast.success('已添加屏蔽关键词')
  }

  const handleReset = () => {
    updateContentFilter({ keywords: [], blockedUsers: [], blockedStatuses: [] })
    toast.success('已清空内容筛选名单')
  }

  const hasRules =
    filter.keywords.length > 0 ||
    filter.blockedUsers.length > 0 ||
    filter.blockedStatuses.length > 0

  return (
    <SettingsPanel>
      <Field label="启用内容筛选" description="按关键词、用户和微博名单隐藏信息流与评论中的内容">
        <Switch
          aria-label="启用内容筛选"
          checked={filter.enabled}
          onCheckedChange={(checked) => updateContentFilter({ enabled: checked })}
        />
      </Field>

      <Field label="同时过滤评论" description="屏蔽用户与关键词同样作用于评论区和回复">
        <Switch
          aria-label="同时过滤评论"
          checked={filter.filterComments}
          disabled={!filter.enabled}
          onCheckedChange={(checked) => updateContentFilter({ filterComments: checked })}
        />
      </Field>

      <StackedField
        label="屏蔽关键词"
        description="正文、标题或转发内容命中即隐藏；支持 /正则/i 写法"
      >
        <form
          className="flex items-center gap-2"
          onSubmit={(event) => {
            event.preventDefault()
            handleAddKeyword()
          }}
        >
          <div className="relative min-w-0 flex-1">
            <Filter className="text-muted-foreground pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2" />
            <Input
              aria-label="添加屏蔽关键词"
              value={keyword}
              onChange={(event) => setKeyword(event.target.value)}
              placeholder="输入关键词，回车添加；/正则/i 也可以"
              maxLength={200}
              className="pl-9"
            />
          </div>
          <Button type="submit" size="sm" disabled={!keyword.trim()} aria-label="添加关键词">
            <Plus />
            添加
          </Button>
        </form>
        {filter.keywords.length > 0 ? (
          <div className="flex flex-wrap gap-1.5" data-testid="blocked-keywords">
            {filter.keywords.map((item) => (
              <span
                key={item}
                className="bg-muted/70 text-foreground inline-flex h-7 max-w-full items-center gap-1 rounded-full pr-1 pl-3 text-xs"
              >
                <span className="truncate">{item}</span>
                <button
                  type="button"
                  aria-label={`移除关键词 ${item}`}
                  onClick={() => removeBlockedKeyword(item)}
                  className="text-muted-foreground hover:bg-background hover:text-foreground grid size-5 shrink-0 place-items-center rounded-full transition-colors"
                >
                  <X className="size-3" />
                </button>
              </span>
            ))}
          </div>
        ) : (
          <p className="text-muted-foreground text-xs">还没有屏蔽关键词</p>
        )}
      </StackedField>

      <StackedField
        label={`已屏蔽用户${filter.blockedUsers.length ? ` · ${filter.blockedUsers.length}` : ''}`}
        description="也可以在微博右上角的「···」菜单里直接屏蔽用户"
      >
        {filter.blockedUsers.length > 0 ? (
          <div className="divide-border/60 divide-y rounded-lg border" data-testid="blocked-users">
            {filter.blockedUsers.map((user) => (
              <div key={user.id} className="flex items-center gap-3 px-3 py-2.5">
                <span className="bg-muted text-muted-foreground relative grid size-8 shrink-0 place-items-center overflow-hidden rounded-full text-xs font-semibold">
                  {user.avatarUrl ? (
                    <img
                      src={user.avatarUrl}
                      alt=""
                      referrerPolicy="no-referrer"
                      className="size-full object-cover"
                    />
                  ) : (
                    user.name.slice(0, 1)
                  )}
                </span>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium">{user.name}</p>
                  <p className="text-muted-foreground truncate text-xs">UID {user.id}</p>
                </div>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  aria-label={`取消屏蔽用户 ${user.name}`}
                  onClick={() => unblockUser(user.id)}
                >
                  <UserX />
                  取消屏蔽
                </Button>
              </div>
            ))}
          </div>
        ) : (
          <p className="text-muted-foreground text-xs">还没有屏蔽用户</p>
        )}
      </StackedField>

      <StackedField
        label={`已屏蔽微博${filter.blockedStatuses.length ? ` · ${filter.blockedStatuses.length}` : ''}`}
        description="从微博右上角菜单屏蔽的内容会收在这里"
      >
        {filter.blockedStatuses.length > 0 ? (
          <div
            className="divide-border/60 divide-y rounded-lg border"
            data-testid="blocked-statuses"
          >
            {filter.blockedStatuses.map((status) => (
              <div key={status.id} className="flex items-start gap-3 px-3 py-2.5">
                <EyeOff className="text-muted-foreground mt-0.5 size-4 shrink-0" />
                <div className="min-w-0 flex-1">
                  <p className="line-clamp-2 text-sm leading-relaxed break-words">{status.text}</p>
                  <p className="text-muted-foreground mt-0.5 text-xs">@{status.authorName}</p>
                </div>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  aria-label={`恢复微博 ${status.id}`}
                  onClick={() => unblockStatus(status.id)}
                >
                  恢复
                </Button>
              </div>
            ))}
          </div>
        ) : (
          <p className="text-muted-foreground text-xs">还没有屏蔽微博</p>
        )}
      </StackedField>

      {hasRules ? (
        <div className="flex justify-end pt-1">
          <Button type="button" variant="outline" size="sm" onClick={handleReset}>
            <RotateCcw />
            清空名单
          </Button>
        </div>
      ) : null}
    </SettingsPanel>
  )
}
