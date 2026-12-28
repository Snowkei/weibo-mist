import { useQuery } from '@tanstack/react-query'
import { cn } from 'cn'
import { Pencil, Search, SlidersHorizontal, X } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router'

import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar'
import { Button } from '@/components/ui/button'
import { DropdownMenuItem } from '@/components/ui/dropdown-menu'
import { Input } from '@/components/ui/input'
import { Spinner } from '@/components/ui/spinner'
import { useAppSettings } from '@/lib/app-settings-store'
import { useOptionalAppShellContext } from '@/lib/weibo/app/app-shell-context'
import { cleanTopicName } from '@/lib/weibo/components/topic-compose-button'
import { searchQueryOptions } from '@/lib/weibo/data/weibo-data'
import type { SearchHotQueryItem, SearchUserItem } from '@/lib/weibo/data/weibo-data'

import { AdvancedSearchDialog } from './advanced-search-dialog'

interface SearchCardProps {
  className?: string
  variant?: 'rail' | 'column'
  columnQuery?: string
  columnActiveQuery?: string
  onColumnQueryChange?: (query: string) => void
  onColumnActiveQueryChange?: (query: string) => void
}

function userProfilePath(user: SearchUserItem) {
  const id = user.idstr || user.uid
  return `/n/${encodeURIComponent(user.screen_name || id)}`
}

function UserResult({ user, column = false }: { user: SearchUserItem; column?: boolean }) {
  const name = user.name || user.screen_name
  const statusText = user.status?.text?.trim()

  return (
    <Link
      to={userProfilePath(user)}
      className={cn(
        'group flex min-w-0 items-start gap-3 transition-colors',
        column
          ? 'rounded-xl px-3 py-3 hover:bg-accent/70 focus-visible:bg-accent/70 focus-visible:outline-none'
          : 'py-2',
      )}
    >
      <Avatar className={cn(column ? 'size-10' : 'h-8 w-8', 'shrink-0')}>
        <AvatarImage src={user.avatar_large || user.profile_image_url} alt={name} />
        <AvatarFallback>{name?.slice(0, 1) || '?'}</AvatarFallback>
      </Avatar>
      <div className="min-w-0 flex-1">
        <div className="flex min-w-0 items-center gap-1">
          <span className="text-sm font-medium break-words group-hover:underline">{name}</span>
          {user.verified ? <span className="text-primary shrink-0 text-xs">认证</span> : null}
        </div>
        <div className="text-muted-foreground text-xs break-words">
          @{user.screen_name || user.idstr}
          {user.followers_count_str ? ` · ${user.followers_count_str} 粉丝` : ''}
        </div>
        {user.description ? (
          <div className="text-muted-foreground mt-1 text-xs leading-relaxed break-words">
            {user.description}
          </div>
        ) : null}
        {column && statusText ? (
          <div className="bg-muted/50 text-muted-foreground mt-2 rounded-lg px-2 py-1.5 text-xs leading-relaxed break-words whitespace-pre-wrap">
            {statusText}
          </div>
        ) : null}
      </div>
    </Link>
  )
}

function HotQueryResult({
  item,
  index,
  column = false,
  onSelect,
}: {
  item: SearchHotQueryItem
  index: number
  column?: boolean
  onSelect?: () => void
}) {
  const xbTopicPage = useAppSettings((s) => s.features.xbTopicPage)
  const content = (
    <>
      <span
        className={cn(
          'shrink-0 text-xs font-medium tabular-nums',
          index < 3 ? 'text-orange-500' : 'text-muted-foreground',
          column ? 'w-5 text-center' : 'w-4',
        )}
      >
        {index + 1}
      </span>
      <span className="min-w-0 flex-1 text-sm break-words">{item.suggestion}</span>
    </>
  )
  const className = cn(
    'group flex w-full min-w-0 items-center gap-2 transition-colors',
    column
      ? 'rounded-lg px-2.5 py-2 hover:bg-accent/70 focus-visible:bg-accent/70 focus-visible:outline-none'
      : 'px-2 py-2 hover:bg-accent/80',
  )

  if (column || !xbTopicPage) {
    const url = `https://s.weibo.com/weibo?q=${encodeURIComponent(item.suggestion)}`
    return column ? (
      <a href={url} target="_blank" rel="noopener noreferrer" className={className}>
        {content}
      </a>
    ) : (
      <DropdownMenuItem onSelect={onSelect} className={className}>
        {content}
      </DropdownMenuItem>
    )
  }

  return (
    <Link
      to={`/topic?q=${encodeURIComponent(item.suggestion)}`}
      onClick={onSelect}
      className={className}
    >
      <DropdownMenuItem className="w-full">{content}</DropdownMenuItem>
    </Link>
  )
}

function SearchColumnResults({
  query,
  data,
  isLoading,
  isError,
}: {
  query: string
  data: { hotQueries: SearchHotQueryItem[]; users: SearchUserItem[] } | undefined
  isLoading: boolean
  isError: boolean
}) {
  if (!query) {
    return (
      <div className="flex min-h-56 flex-col items-center justify-center px-6 text-center">
        <div className="bg-muted mb-3 flex size-12 items-center justify-center rounded-2xl">
          <Search className="text-muted-foreground size-5" />
        </div>
        <p className="text-sm font-medium">搜索微博与用户</p>
        <p className="text-muted-foreground mt-1 text-xs">输入关键词，发现热门话题和相关用户</p>
      </div>
    )
  }
  if (isLoading)
    return (
      <div className="flex justify-center py-12">
        <Spinner />
      </div>
    )
  if (isError)
    return (
      <p className="text-muted-foreground px-4 py-8 text-center text-sm">搜索失败，请稍后重试</p>
    )

  const hotQueries = data?.hotQueries ?? []
  const users = data?.users ?? []
  if (hotQueries.length === 0 && users.length === 0) {
    return <p className="text-muted-foreground px-4 py-12 text-center text-sm">没有找到相关结果</p>
  }

  return (
    <div className="space-y-5 px-2 py-4">
      {users.length > 0 ? (
        <section>
          <div className="mb-2 flex items-baseline justify-between px-2">
            <h2 className="text-sm font-semibold">相关用户</h2>
            <span className="text-muted-foreground text-xs">{users.length} 位</span>
          </div>
          <div className="divide-border/60 divide-y">
            {users.map((user) => (
              <UserResult key={user.uid || user.idstr} user={user} column />
            ))}
          </div>
        </section>
      ) : null}
      {hotQueries.length > 0 ? (
        <section>
          <div className="mb-2 flex items-baseline justify-between px-2">
            <h2 className="text-sm font-semibold">热门话题</h2>
            <span className="text-muted-foreground text-xs">{hotQueries.length} 条</span>
          </div>
          <div className="space-y-0.5">
            {hotQueries.map((item, index) => (
              <HotQueryResult
                key={`${item.suggestion}-${index}`}
                item={item}
                index={index}
                column
              />
            ))}
          </div>
        </section>
      ) : null}
    </div>
  )
}

function SearchColumnCard({
  className,
  query: controlledQuery,
  activeQuery: controlledActiveQuery,
  onQueryChange,
  onActiveQueryChange,
}: {
  className?: string
  query?: string
  activeQuery?: string
  onQueryChange?: (query: string) => void
  onActiveQueryChange?: (query: string) => void
}) {
  const [localQuery, setLocalQuery] = useState('')
  const [localActiveQuery, setLocalActiveQuery] = useState('')
  const [advancedOpen, setAdvancedOpen] = useState(false)
  const query = controlledQuery ?? localQuery
  const activeQuery = controlledActiveQuery ?? localActiveQuery
  const setQuery = onQueryChange ?? setLocalQuery
  const setActiveQuery = onActiveQueryChange ?? setLocalActiveQuery
  const inputRef = useRef<HTMLInputElement>(null)
  const searchQuery = useQuery(searchQueryOptions(activeQuery))
  const shell = useOptionalAppShellContext()
  const contextualTopic = cleanTopicName(activeQuery)

  const handleSearch = () => {
    const nextQuery = query.trim()
    if (nextQuery) setActiveQuery(nextQuery)
  }
  const handleClear = () => {
    setQuery('')
    setActiveQuery('')
    inputRef.current?.focus()
  }

  return (
    <div className={cn('relative flex min-h-full flex-col', className)}>
      <form
        className="bg-background/95 sticky top-16 z-20 border-b px-3 py-3 supports-backdrop-filter:backdrop-blur"
        onSubmit={(event) => {
          event.preventDefault()
          handleSearch()
        }}
      >
        <div className="flex items-center gap-2">
          <div className="relative min-w-0 flex-1">
            <Search className="text-muted-foreground pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2" />
            <Input
              ref={inputRef}
              placeholder="搜索微博、话题或用户"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              className="h-9 rounded-lg pr-8 pl-9"
              aria-label="搜索微博、话题或用户"
            />
            {query ? (
              <button
                type="button"
                onClick={handleClear}
                className="text-muted-foreground hover:text-foreground absolute top-1/2 right-2 -translate-y-1/2 rounded p-1"
                aria-label="清除搜索"
              >
                <X className="size-3.5" />
              </button>
            ) : null}
          </div>
          <Button
            type="button"
            variant="outline"
            size="icon"
            className="mist-search-advanced shrink-0 rounded-full"
            aria-label="高级搜索"
            title="高级搜索"
            onClick={() => setAdvancedOpen(true)}
          >
            <SlidersHorizontal aria-hidden="true" />
          </Button>
          <Button
            type="submit"
            size="sm"
            className="shrink-0 rounded-full"
            disabled={!query.trim()}
          >
            搜索
          </Button>
        </div>
        {activeQuery ? (
          <div className="text-muted-foreground mt-2 flex items-center gap-1 px-1 text-xs">
            <span>搜索结果</span>
            <span>·</span>
            <span className="text-foreground font-medium">{activeQuery}</span>
          </div>
        ) : null}
      </form>
      <SearchColumnResults
        query={activeQuery}
        data={searchQuery.data}
        isLoading={searchQuery.isLoading}
        isError={searchQuery.isError}
      />
      {activeQuery && contextualTopic ? (
        <button
          type="button"
          data-glass-control="true"
          data-testid="search-column-topic-compose"
          aria-label={`带上话题 #${contextualTopic}# 发微博`}
          title={`带 #${contextualTopic}# 发微博`}
          onClick={() => shell?.openComposeDraft?.(`#${contextualTopic}# `)}
          className="mist-topic-compose bg-foreground text-background sticky bottom-4 z-20 mr-4 ml-auto grid size-11 place-items-center rounded-full shadow-[0_10px_30px_rgba(0,0,0,.24)] transition-transform duration-200 hover:scale-105 active:scale-95 motion-reduce:transition-none"
        >
          <Pencil className="size-4" strokeWidth={2} aria-hidden="true" />
        </button>
      ) : null}
      <AdvancedSearchDialog
        open={advancedOpen}
        onOpenChange={setAdvancedOpen}
        initialQuery={query}
      />
    </div>
  )
}

export function SearchCard({
  className,
  variant = 'rail',
  columnQuery,
  columnActiveQuery,
  onColumnQueryChange,
  onColumnActiveQueryChange,
}: SearchCardProps) {
  if (variant === 'column') {
    return (
      <SearchColumnCard
        className={className}
        query={columnQuery}
        activeQuery={columnActiveQuery}
        onQueryChange={onColumnQueryChange}
        onActiveQueryChange={onColumnActiveQueryChange}
      />
    )
  }

  const [advancedOpen, setAdvancedOpen] = useState(false)

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (!(event.metaKey || event.ctrlKey) || event.altKey || event.key.toLowerCase() !== 'k') {
        return
      }
      event.preventDefault()
      setAdvancedOpen(true)
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [])

  return (
    <div className={cn('relative', className)}>
      <button
        type="button"
        aria-label="搜索微博、用户或话题"
        aria-haspopup="dialog"
        onClick={() => setAdvancedOpen(true)}
        className="mist-rail-search-trigger group relative flex h-[54px] w-full items-center gap-3 rounded-[19px] border py-2 pr-2.5 pl-2.5 text-left transition-all duration-200 focus-visible:ring-4 focus-visible:ring-sky-400/15 focus-visible:outline-none motion-reduce:transition-none"
      >
        <span
          aria-hidden="true"
          className="mist-search-orbit relative grid size-9 shrink-0 place-items-center rounded-[13px]"
        >
          <Search className="size-[17px]" strokeWidth={2.15} />
        </span>
        <span className="flex min-w-0 flex-1 flex-col gap-0.5">
          <span className="text-foreground truncate text-[14px] leading-5 font-semibold tracking-[-0.01em]">
            搜索微博
          </span>
          <span className="text-muted-foreground/85 truncate text-[11px] leading-4 font-normal">
            用户、话题与实时内容
          </span>
        </span>
        <kbd
          aria-hidden="true"
          className="mist-search-shortcut hidden shrink-0 items-center gap-1 rounded-[10px] px-1.5 py-1 font-sans text-[10px] font-semibold min-[1180px]:inline-flex"
        >
          <span className="grid size-[19px] place-items-center rounded-[6px]">⌘</span>
          <span className="grid size-[19px] place-items-center rounded-[6px]">K</span>
        </kbd>
      </button>
      <AdvancedSearchDialog open={advancedOpen} onOpenChange={setAdvancedOpen} />
    </div>
  )
}
