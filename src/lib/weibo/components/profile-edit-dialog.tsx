import { useMutation, useQueryClient } from '@tanstack/react-query'
import { PenLine, ShieldCheck } from 'lucide-react'
import { useState } from 'react'
import { toast } from 'sonner'

import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { updateProfileBasic } from '@/lib/weibo/data/weibo-data'
import type { UserProfile } from '@/lib/weibo/models/profile'

export function ProfileEditDialog({
  profile,
}: {
  profile: Pick<UserProfile, 'id' | 'name' | 'bio'>
}) {
  const [open, setOpen] = useState(false)
  const [screenName, setScreenName] = useState(profile.name)
  const [description, setDescription] = useState(profile.bio)
  const queryClient = useQueryClient()

  const trimmedName = screenName.trim()
  const trimmedBio = description.trim()
  const isDirty = trimmedName !== profile.name || trimmedBio !== profile.bio
  const canSubmit = isDirty && trimmedName.length > 0 && !/\s/.test(trimmedName)

  const mutation = useMutation({
    mutationFn: () =>
      updateProfileBasic({
        ...(trimmedName !== profile.name ? { screenName: trimmedName } : {}),
        ...(trimmedBio !== profile.bio ? { description: trimmedBio } : {}),
      }),
    onSuccess: (result) => {
      toast.success(result.message || '资料已保存')
      void queryClient.invalidateQueries({ queryKey: ['weibo', 'profile'] })
      void queryClient.invalidateQueries({ queryKey: ['weibo', 'profile-hover'] })
      setOpen(false)
    },
    onError: (error) => {
      toast.error(error instanceof Error ? error.message : '保存资料失败，请稍后重试')
    },
  })

  return (
    <Dialog
      open={open}
      onOpenChange={(nextOpen) => {
        if (nextOpen) {
          setScreenName(profile.name)
          setDescription(profile.bio)
        }
        setOpen(nextOpen)
      }}
    >
      <DialogTrigger asChild>
        <Button
          type="button"
          size="sm"
          variant="outline"
          className="h-9 gap-1.5 rounded-full px-3.5"
        >
          <PenLine className="size-3.5" aria-hidden="true" />
          编辑资料
        </Button>
      </DialogTrigger>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>编辑个人资料</DialogTitle>
          <DialogDescription>
            修改会同步到你的微博账号与个人主页。头像、背景图请在微博客户端或网页版设置中更换。
          </DialogDescription>
        </DialogHeader>
        <form
          className="flex flex-col gap-5 py-1"
          onSubmit={(event) => {
            event.preventDefault()
            if (!canSubmit || mutation.isPending) return
            mutation.mutate()
          }}
        >
          <div className="flex flex-col gap-2">
            <div className="flex items-center justify-between gap-3">
              <Label htmlFor={`profile-name-${profile.id}`}>昵称</Label>
              <span className="text-muted-foreground text-[11px] tabular-nums">
                {screenName.length}/40
              </span>
            </div>
            <Input
              id={`profile-name-${profile.id}`}
              name="screen_name"
              value={screenName}
              maxLength={40}
              autoComplete="nickname"
              onChange={(event) => setScreenName(event.target.value)}
              aria-invalid={Boolean(screenName.trim()) && /\s/.test(trimmedName)}
            />
            {Boolean(screenName.trim()) && /\s/.test(trimmedName) ? (
              <p className="text-destructive text-xs">昵称中不能包含空格。</p>
            ) : null}
          </div>
          <div className="flex flex-col gap-2">
            <div className="flex items-center justify-between gap-3">
              <Label htmlFor={`profile-bio-${profile.id}`}>个人简介</Label>
              <span className="text-muted-foreground text-[11px] tabular-nums">
                {description.length}/240
              </span>
            </div>
            <Textarea
              id={`profile-bio-${profile.id}`}
              name="description"
              value={description}
              maxLength={240}
              rows={4}
              placeholder="介绍一下自己…"
              onChange={(event) => setDescription(event.target.value)}
              className="min-h-28 resize-y rounded-xl leading-relaxed"
            />
          </div>
          <div className="text-muted-foreground bg-muted/40 flex items-start gap-2 rounded-xl border px-3 py-2.5 text-xs leading-relaxed">
            <ShieldCheck className="text-primary mt-0.5 size-3.5 shrink-0" aria-hidden="true" />
            <span>
              昵称修改频率、审核与会员限制由微博官方规则决定；如官方暂不允许修改，会在此显示具体原因。
            </span>
          </div>
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              disabled={mutation.isPending}
              onClick={() => {
                setScreenName(profile.name)
                setDescription(profile.bio)
                setOpen(false)
              }}
            >
              取消
            </Button>
            <Button type="submit" disabled={!canSubmit || mutation.isPending}>
              {mutation.isPending ? '保存中…' : '保存资料'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
