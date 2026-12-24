import { useMutation, useQuery } from '@tanstack/react-query'
import {
  AtSignIcon,
  HashIcon,
  ImagePlusIcon,
  LoaderCircleIcon,
  SparklesIcon,
  XIcon,
} from 'lucide-react'
import { useEffect, useMemo, useRef, useState, type ChangeEvent } from 'react'
import { toast } from 'sonner'

import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Textarea } from '@/components/ui/textarea'
import { EmoticonPicker } from '@/lib/weibo/components/emoticon-picker'
import { formatHotSearchHeat } from '@/lib/weibo/components/hotsearch-list'
import { hotSearchQueryOptions, loadFriends, publishWeiboStatus } from '@/lib/weibo/data/weibo-data'
import { getCurrentUserUid } from '@/lib/weibo/platform/current-user'
import {
  uploadComposeImage,
  validateComposeImage,
  type PendingComposeImage,
} from '@/lib/weibo/services/compose-media'

interface ComposeDialogProps {
  open: boolean
  initialText?: string
  onOpenChange: (open: boolean) => void
}

type SuggestionMode = 'mentions' | 'topics' | null

export function ComposeDialog({ open, initialText = '', onOpenChange }: ComposeDialogProps) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <ComposeForm
        key={open ? `open:${initialText}` : 'closed'}
        initialText={initialText}
        onClose={() => onOpenChange(false)}
      />
    </Dialog>
  )
}

function ComposeForm({ onClose, initialText = '' }: { onClose: () => void; initialText?: string }) {
  const textareaRef = useRef<HTMLTextAreaElement>(null)
  const imageInputRef = useRef<HTMLInputElement>(null)
  const [text, setText] = useState(initialText)
  const [images, setImages] = useState<PendingComposeImage[]>([])
  const [suggestionMode, setSuggestionMode] = useState<SuggestionMode>(null)
  const imagesRef = useRef(images)
  const uid = getCurrentUserUid()

  useEffect(() => {
    imagesRef.current = images
  }, [images])

  useEffect(
    () => () => {
      // The dialog may close with images still selected; free their preview URLs.
      imagesRef.current.forEach((image) => URL.revokeObjectURL(image.previewUrl))
    },
    [],
  )

  const mentionSuggestions = useQuery({
    queryKey: ['weibo', 'compose', 'mention-suggestions', uid],
    queryFn: () => loadFriends(uid!, { count: 12 }),
    enabled: suggestionMode === 'mentions' && Boolean(uid),
    staleTime: 5 * 60 * 1000,
    retry: false,
  })

  const topicSuggestions = useQuery({
    ...hotSearchQueryOptions('hot'),
    enabled: suggestionMode === 'topics',
  })

  const openVideoUpload = () => {
    window.open('https://weibo.com/upload/channel', '_blank')
  }

  const focusAt = (position: number) => {
    requestAnimationFrame(() => {
      const el = textareaRef.current
      if (!el) return
      el.focus()
      el.setSelectionRange(position, position)
    })
  }

  const insertAtCursor = (inserted: string): number => {
    const el = textareaRef.current
    const start = el?.selectionStart ?? text.length
    const end = el?.selectionEnd ?? text.length
    const next = `${text.slice(0, start)}${inserted}${text.slice(end)}`
    const caret = start + inserted.length
    setText(next)
    focusAt(caret)
    return caret
  }

  const openMentionSuggestions = () => {
    if (suggestionMode === 'mentions') {
      setSuggestionMode(null)
      textareaRef.current?.focus()
      return
    }
    insertAtCursor('@')
    setSuggestionMode('mentions')
  }

  const openTopicSuggestions = () => {
    if (suggestionMode === 'topics') {
      setSuggestionMode(null)
      textareaRef.current?.focus()
      return
    }
    insertAtCursor('#')
    setSuggestionMode('topics')
  }

  const applySuggestion = (value: string, mode: Exclude<SuggestionMode, null>) => {
    const el = textareaRef.current
    const start = el?.selectionStart ?? text.length
    const end = el?.selectionEnd ?? text.length
    const before = text.slice(0, start)
    const marker = mode === 'mentions' ? '@' : '#'
    const inserted = mode === 'mentions' ? `@${value} ` : `#${value}# `
    const markerIndex = before.lastIndexOf(marker)
    const typedFragment = markerIndex >= 0 ? before.slice(markerIndex + 1) : ''
    const shouldReplace = markerIndex >= 0 && !/[\s@#]/.test(typedFragment)
    const nextBefore = shouldReplace ? before.slice(0, markerIndex) : before
    const nextText = `${nextBefore}${inserted}${text.slice(end)}`
    const caret = nextBefore.length + inserted.length
    setText(nextText)
    setSuggestionMode(null)
    focusAt(caret)
  }

  const handleFilesSelected = (event: ChangeEvent<HTMLInputElement>) => {
    const selected = Array.from(event.target.files ?? [])
    event.target.value = ''
    if (selected.length === 0) return
    const accepted: PendingComposeImage[] = []
    let rejection: string | null = null
    for (const file of selected) {
      const error = validateComposeImage(file, images.length + accepted.length)
      if (error) {
        rejection ??= `${file.name}：${error}`
        continue
      }
      accepted.push({ file, previewUrl: URL.createObjectURL(file) })
    }
    if (rejection) toast.error(rejection)
    if (accepted.length > 0) setImages((current) => [...current, ...accepted])
  }

  const removeImage = (index: number) => {
    setImages((current) => {
      const target = current[index]
      if (target) URL.revokeObjectURL(target.previewUrl)
      return current.filter((_, i) => i !== index)
    })
  }

  const mutation = useMutation({
    mutationFn: async () => {
      const attachments = []
      for (const image of images) {
        attachments.push(await uploadComposeImage(image.file, uid))
      }
      await publishWeiboStatus(text.trim(), { images: attachments })
    },
    meta: {
      invalidates: [['weibo']],
    },
    onSuccess: () => {
      toast.success(images.length > 0 ? `微博与 ${images.length} 张图片已发布` : '微博已发布')
      onClose()
    },
    onError: (error) => {
      toast.error(error instanceof Error ? error.message : '发布失败，请稍后再试')
    },
  })

  const isSubmitDisabled = mutation.isPending || (text.trim().length === 0 && images.length === 0)

  const mentionItems = mentionSuggestions.data?.items ?? []
  const topicItems = useMemo(
    () => (topicSuggestions.data?.items ?? []).slice(0, 12),
    [topicSuggestions.data],
  )

  return (
    <DialogContent
      className="sm:max-w-2xl"
      onOpenAutoFocus={(e) => {
        e.preventDefault()
        textareaRef.current?.focus()
      }}
    >
      <DialogHeader>
        <DialogTitle className="flex items-center gap-2">
          <span className="bg-primary/10 text-primary grid size-8 place-items-center rounded-full">
            <SparklesIcon className="size-4" aria-hidden="true" />
          </span>
          发布微博
        </DialogTitle>
        <DialogDescription>写下此刻的想法，添加图片、话题或提及好友。</DialogDescription>
      </DialogHeader>

      <div className="bg-muted/30 flex flex-col gap-2 rounded-2xl border p-3">
        <Textarea
          ref={textareaRef}
          aria-label="微博内容"
          className="min-h-36 resize-none rounded-xl border-none! bg-transparent! text-[15px] leading-relaxed ring-transparent! dark:bg-transparent!"
          value={text}
          onChange={(event) => setText(event.target.value)}
          placeholder="写下此刻的想法…"
        />

        {images.length > 0 && (
          <div
            className="grid grid-cols-3 gap-2 sm:grid-cols-4"
            data-testid="compose-image-previews"
            aria-label="已选图片"
          >
            {images.map((image, index) => (
              <div
                key={image.previewUrl}
                className="group bg-muted relative aspect-square overflow-hidden rounded-xl"
              >
                <img
                  src={image.previewUrl}
                  alt={`已选图片 ${index + 1}`}
                  className="size-full object-cover"
                />
                <Button
                  type="button"
                  variant="secondary"
                  size="icon-xs"
                  aria-label={`移除图片 ${index + 1}`}
                  onClick={() => removeImage(index)}
                  className="absolute top-1.5 right-1.5 rounded-full bg-black/60 text-white opacity-100 backdrop-blur-md hover:bg-black/75"
                  disabled={mutation.isPending}
                >
                  <XIcon />
                </Button>
              </div>
            ))}
          </div>
        )}

        <input
          ref={imageInputRef}
          type="file"
          className="hidden"
          accept="image/jpeg,image/png,image/gif,image/webp"
          multiple
          aria-label="选择要发布的图片"
          onChange={handleFilesSelected}
        />

        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-0.5">
            <Button
              type="button"
              size="sm"
              variant="ghost"
              aria-label="添加图片"
              title={`添加图片（${images.length}/9）`}
              onClick={() => imageInputRef.current?.click()}
              disabled={mutation.isPending || images.length >= 9}
              onMouseDown={(event) => event.preventDefault()}
            >
              <ImagePlusIcon />
            </Button>
            <EmoticonPicker onSelect={(item) => setText((value) => `${value}${item.phrase}`)} />
            <Button
              type="button"
              size="sm"
              variant={suggestionMode === 'mentions' ? 'secondary' : 'ghost'}
              aria-label="提及用户"
              title="提及用户"
              aria-expanded={suggestionMode === 'mentions'}
              onClick={openMentionSuggestions}
              onMouseDown={(event) => event.preventDefault()}
            >
              <AtSignIcon />
            </Button>
            <Button
              type="button"
              size="sm"
              variant={suggestionMode === 'topics' ? 'secondary' : 'ghost'}
              aria-label="插入话题"
              title="插入话题"
              aria-expanded={suggestionMode === 'topics'}
              onClick={openTopicSuggestions}
              onMouseDown={(event) => event.preventDefault()}
            >
              <HashIcon />
            </Button>
            <span className="text-muted-foreground ml-1 text-xs tabular-nums">
              {text.length}/2000{images.length > 0 ? ` · ${images.length}/9 图` : ''}
            </span>
          </div>
          <Button
            type="button"
            size="sm"
            variant="ghost"
            onClick={openVideoUpload}
            disabled={mutation.isPending}
          >
            上传视频
          </Button>
        </div>

        {suggestionMode === 'mentions' && (
          <div
            className="bg-popover text-popover-foreground max-h-52 overflow-y-auto rounded-xl border p-1.5 shadow-lg"
            aria-label="提及用户建议"
          >
            {!uid ? (
              <p className="text-muted-foreground px-2 py-1.5 text-xs">
                未识别到当前账号，直接输入 @昵称 即可。
              </p>
            ) : mentionSuggestions.isLoading ? (
              <p className="text-muted-foreground flex items-center gap-2 px-2 py-1.5 text-xs">
                <LoaderCircleIcon className="size-3.5 animate-spin" /> 正在加载关注的人…
              </p>
            ) : mentionSuggestions.isError ? (
              <p className="text-muted-foreground px-2 py-1.5 text-xs">
                推荐加载失败，直接输入 @昵称 即可。
              </p>
            ) : mentionItems.length === 0 ? (
              <p className="text-muted-foreground px-2 py-1.5 text-xs">暂无推荐用户</p>
            ) : (
              <div className="grid gap-0.5 sm:grid-cols-2">
                {mentionItems.map((user) => (
                  <button
                    key={user.id}
                    type="button"
                    className="hover:bg-accent flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-left text-sm transition-colors"
                    onMouseDown={(event) => event.preventDefault()}
                    onClick={() => applySuggestion(user.name || user.screenName, 'mentions')}
                  >
                    {user.avatarUrl ? (
                      <img
                        src={user.avatarUrl}
                        alt=""
                        className="size-6 shrink-0 rounded-full object-cover"
                      />
                    ) : (
                      <span className="bg-muted size-6 shrink-0 rounded-full" />
                    )}
                    <span className="min-w-0 truncate">@{user.name || user.screenName}</span>
                  </button>
                ))}
              </div>
            )}
          </div>
        )}

        {suggestionMode === 'topics' && (
          <div
            className="bg-popover text-popover-foreground max-h-52 overflow-y-auto rounded-xl border p-1.5 shadow-lg"
            aria-label="话题建议"
          >
            {topicSuggestions.isLoading ? (
              <p className="text-muted-foreground flex items-center gap-2 px-2 py-1.5 text-xs">
                <LoaderCircleIcon className="size-3.5 animate-spin" /> 正在加载热门话题…
              </p>
            ) : topicSuggestions.isError ? (
              <p className="text-muted-foreground px-2 py-1.5 text-xs">
                热门话题加载失败，直接输入 #话题# 即可。
              </p>
            ) : topicItems.length === 0 ? (
              <p className="text-muted-foreground px-2 py-1.5 text-xs">暂无热门话题</p>
            ) : (
              <div className="grid gap-0.5 sm:grid-cols-2">
                {topicItems.map((topic) => (
                  <button
                    key={`${topic.type}-${topic.word}`}
                    type="button"
                    className="hover:bg-accent flex w-full items-center justify-between gap-2 rounded-lg px-2 py-1.5 text-left text-sm transition-colors"
                    onMouseDown={(event) => event.preventDefault()}
                    onClick={() => applySuggestion(topic.word.replace(/^#|#$/g, ''), 'topics')}
                  >
                    <span className="min-w-0 truncate"># {topic.word.replace(/^#|#$/g, '')}</span>
                    {topic.num > 0 && (
                      <span className="text-muted-foreground shrink-0 text-[11px] tabular-nums">
                        {formatHotSearchHeat(topic.num)}
                      </span>
                    )}
                  </button>
                ))}
              </div>
            )}
          </div>
        )}
      </div>

      <DialogFooter>
        <Button type="button" variant="outline" onClick={onClose} disabled={mutation.isPending}>
          放弃编辑
        </Button>
        <Button
          type="button"
          aria-label={images.length > 0 ? `发布 ${images.length} 张图片` : '发布微博'}
          disabled={isSubmitDisabled}
          onClick={() => mutation.mutate()}
        >
          {mutation.isPending
            ? '发布中…'
            : images.length > 0
              ? `发布 ${images.length} 张图片`
              : '发布微博'}
        </Button>
      </DialogFooter>
    </DialogContent>
  )
}
