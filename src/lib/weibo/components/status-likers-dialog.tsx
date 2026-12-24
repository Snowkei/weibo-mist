import { useInfiniteQuery } from '@tanstack/react-query'
import { BadgeCheck, Heart, RefreshCw } from 'lucide-react'
import { Link } from 'react-router'

import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { loadStatusLikers } from '@/lib/weibo/data/io/likers'
import { formatWeiboCount } from '@/lib/weibo/utils/format-weibo-count'

/** 点击点赞数打开：展示微博（或评论）的点赞用户，可继续加载。 */
export function StatusLikersDialog({
  open,
  onOpenChange,
  statusId,
  likeCount,
  title = '点赞用户',
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  statusId: string
  likeCount: number
  title?: string
}) {
  const query = useInfiniteQuery({
    queryKey: ['weibo', 'likers', statusId],
    queryFn: ({ pageParam }) => loadStatusLikers(statusId, pageParam),
    initialPageParam: 1,
    getNextPageParam: (lastPage) => (lastPage.hasMore ? lastPage.page + 1 : undefined),
    enabled: open && Boolean(statusId),
  })
  const users = query.data?.pages.flatMap((page) => page.items) ?? []
  const loadedTotal = query.data?.pages[0]?.total ?? likeCount
  const errorMessage = query.error instanceof Error ? query.error.message : null

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="mist-likers-dialog sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <span className="grid size-8 place-items-center rounded-full bg-rose-500/12 text-rose-500">
              <Heart aria-hidden="true" className="size-4 fill-current" />
            </span>
            {title}
          </DialogTitle>
          <DialogDescription>
            共 {formatWeiboCount(Math.max(likeCount, loadedTotal))} 人觉得很赞
          </DialogDescription>
        </DialogHeader>
        <div className="min-h-0 flex-1 scrollbar-none overflow-y-auto">
          {query.isLoading ? (
            <div className="flex justify-center py-8">
              <RefreshCw
                aria-label="正在加载点赞用户"
                className="text-muted-foreground size-5 animate-spin"
              />
            </div>
          ) : null}
          {!query.isLoading && errorMessage ? (
            <div className="flex flex-col items-center gap-3 py-8 text-center">
              <p className="text-muted-foreground text-sm">{errorMessage}</p>
              <Button
                variant="outline"
                size="sm"
                className="rounded-full"
                onClick={() => void query.refetch()}
              >
                重新加载
              </Button>
            </div>
          ) : null}
          {!query.isLoading && !errorMessage && users.length === 0 ? (
            <p className="text-muted-foreground py-8 text-center text-sm">还没有人点赞</p>
          ) : null}
          {users.length > 0 ? (
            <div className="divide-border/60 divide-y">
              {users.map((user) => (
                <Link
                  key={user.id}
                  to={`/n/${encodeURIComponent(user.name)}`}
                  onClick={() => onOpenChange(false)}
                  className="hover:bg-muted/55 flex items-center gap-3 rounded-xl px-2 py-2.5 transition-colors"
                >
                  <Avatar className="size-10 shrink-0">
                    <AvatarImage src={user.avatarUrl ?? undefined} alt="" />
                    <AvatarFallback>{user.name.slice(0, 1)}</AvatarFallback>
                  </Avatar>
                  <span className="text-foreground min-w-0 flex-1 truncate text-sm font-semibold">
                    {user.name}
                  </span>
                  {user.verified ? (
                    <Badge variant="secondary" className="gap-1 rounded-full">
                      <BadgeCheck aria-hidden="true" className="size-3 fill-sky-500 text-sky-500" />
                      认证
                    </Badge>
                  ) : null}
                </Link>
              ))}
            </div>
          ) : null}
          {query.hasNextPage ? (
            <div className="flex justify-center pt-3 pb-1">
              <Button
                variant="outline"
                size="sm"
                className="rounded-full"
                disabled={query.isFetchingNextPage}
                onClick={() => void query.fetchNextPage()}
              >
                {query.isFetchingNextPage ? '加载中…' : '加载更多'}
              </Button>
            </div>
          ) : null}
        </div>
      </DialogContent>
    </Dialog>
  )
}
