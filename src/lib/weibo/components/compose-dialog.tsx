import { useMutation, useQuery } from '@tanstack/react-query'
import {
  AtSignIcon,
  HashIcon,
  ImagePlusIcon,
  LoaderCircleIcon,
  SparklesIcon,
  XIcon,
} from 'lucide-react'
import { useCallback, useEffect, useMemo, useRef, useState, type ChangeEvent } from 'react'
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
import {
  ImageDropOverlay,
  useImageAttachmentInput,
} from '@/lib/weibo/components/image-attachment-input'
import {
  followedSuperTopicsQueryOptions,
  hotSearchQueryOptions,
  loadFriends,
  loadSearch,
  publishWeiboStatus,
} from '@/lib/weibo/data/weibo-data'
import { getCurrentUserUid } from '@/lib/weibo/platform/current-user'
import { uploadComposeImage, type PendingComposeImage } from '@/lib/weibo/services/compose-media'
import {
  collectTopicSuggestions,
  detectComposeTrigger,
  filterSuperTopicSuggestions,
  replaceComposeTrigger,
} from '@/lib/weibo/utils/compose-autocomplete'

interface ComposeDialogProps {
  open: boolean
  initialText?: string
  onOpenChange: (open: boolean) => void
}

type SuggestionMode = 'mentions' | 'topics'
type TopicTab = 'topics' | 'super-topics'

export function ComposeDialog({ open, initialText = '', onOpenChange }: ComposeDialogProps) {
  const [isSubmitting, setIsSubmitting] = useState(false)
  const submittingRef = useRef(false)
  const handleSubmittingChange = useCallback((submitting: boolean) => {
    submittingRef.current = submitting
    setIsSubmitting(submitting)
  }, [])

  const handleOpenChange = useCallback(
    (nextOpen: boolean) => {
      if (!nextOpen && submittingRef.current) return
      if (!nextOpen) setIsSubmitting(false)
      onOpenChange(nextOpen)
    },
    [onOpenChange],
  )

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <ComposeForm
        key={open ? `open:${initialText}` : 'closed'}
        initialText={initialText}
        isSubmitting={isSubmitting}
        onSubmittingChange={handleSubmittingChange}
        onClose={() => handleOpenChange(false)}
      />
    </Dialog>
  )
}

function ComposeForm({
  onClose,
  onSubmittingChange,
  isSubmitting,
  initialText = '',
}: {
  onClose: () => void
  onSubmittingChange: (submitting: boolean) => void
  isSubmitting: boolean
  initialText?: string
}) {
  const textareaRef = useRef<HTMLTextAreaElement>(null)
  const imageInputRef = useRef<HTMLInputElement>(null)
  const [text, setText] = useState(initialText)
  const [caret, setCaret] = useState(initialText.length)
  const [images, setImages] = useState<PendingComposeImage[]>([])
  const [topicTab, setTopicTab] = useState<TopicTab>('topics')
  const imagesRef = useRef(images)
  const uid = getCurrentUserUid()
  const activeTrigger = useMemo(() => detectComposeTrigger(text, caret), [text, caret])
  const suggestionMode: SuggestionMode | null = activeTrigger?.kind ?? null
  const mentionQuery = activeTrigger?.kind === 'mentions' ? activeTrigger.query.trim() : ''
  const topicQuery = activeTrigger?.kind === 'topics' ? activeTrigger.query.trim() : ''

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

  const topicSearch = useQuery({
    queryKey: ['weibo', 'compose', 'topic-search', topicQuery],
    queryFn: () => loadSearch(topicQuery),
    enabled: suggestionMode === 'topics' && topicQuery.length > 0,
    staleTime: 5 * 60 * 1000,
    retry: false,
  })

  const superTopics = useQuery({
    ...followedSuperTopicsQueryOptions,
    enabled: suggestionMode === 'topics' && topicTab === 'super-topics',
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
    setCaret(caret)
    focusAt(caret)
    return caret
  }

  const openMentionSuggestions = () => {
    if (suggestionMode === 'mentions') {
      textareaRef.current?.focus()
      return
    }
    insertAtCursor('@')
  }

  const openTopicSuggestions = () => {
    if (suggestionMode === 'topics') {
      textareaRef.current?.focus()
      return
    }
    insertAtCursor('#')
    setTopicTab('topics')
  }

  const applySuggestion = (value: string, mode: SuggestionMode) => {
    if (activeTrigger?.kind !== mode) return
    const inserted = mode === 'mentions' ? `@${value} ` : `#${value}# `
    const next = replaceComposeTrigger(text, activeTrigger, inserted)
    setText(next.text)
    setCaret(next.caret)
    focusAt(next.caret)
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
      onSubmittingChange(true)
      try {
        const attachments = []
        for (const image of images) {
          attachments.push(await uploadComposeImage(image.file, uid))
        }
        await publishWeiboStatus(text.trim(), { images: attachments })
      } finally {
        onSubmittingChange(false)
      }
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

  const attachmentInput = useImageAttachmentInput({
    images,
    setImages,
    disabled: mutation.isPending,
  })

  const handleFilesSelected = (event: ChangeEvent<HTMLInputElement>) => {
    const selected = Array.from(event.target.files ?? [])
    event.target.value = ''
    if (selected.length === 0) return
    attachmentInput.appendFiles(selected)
  }

  const isSubmitDisabled = mutation.isPending || (text.trim().length === 0 && images.length === 0)

  const mentionItems = useMemo(() => {
    const items = mentionSuggestions.data?.items ?? []
    const needle = mentionQuery.toLocaleLowerCase()
    if (!needle) return items
    return items.filter((user) =>
      [user.name, user.screenName].some((name) => name?.toLocaleLowerCase().includes(needle)),
    )
  }, [mentionQuery, mentionSuggestions.data])
  const topicItems = useMemo(
    () =>
      collectTopicSuggestions(
        topicQuery,
        topicSearch.data?.suggestions ?? [],
        (topicSuggestions.data?.items ?? []).map((item) => ({ word: item.word, heat: item.num })),
        10,
      ),
    [topicQuery, topicSearch.data, topicSuggestions.data],
  )
  const superTopicItems = useMemo(
    () => filterSuperTopicSuggestions(superTopics.data?.items ?? [], topicQuery),
    [superTopics.data, topicQuery],
  )
  const topicLoading =
    topicTab === 'super-topics'
      ? superTopics.isLoading
      : topicQuery.length > 0
        ? topicSearch.isLoading
        : topicSuggestions.isLoading
  const topicError =
    topicTab === 'super-topics'
      ? superTopics.isError
      : topicQuery.length > 0
        ? topicSearch.isError
        : topicSuggestions.isError

  return (
    <DialogContent
      className="flex max-h-[calc(100dvh-2rem)] flex-col overflow-hidden sm:max-w-2xl"
      showCloseButton={!mutation.isPending && !isSubmitting}
      {...attachmentInput.containerProps}
      onOpenAutoFocus={(e) => {
        e.preventDefault()
        textareaRef.current?.focus()
      }}
    >
      <ImageDropOverlay visible={attachmentInput.isDragging} />
      <DialogHeader className="shrink-0">
        <DialogTitle className="flex items-center gap-2">
          <span className="bg-primary/10 text-primary grid size-8 place-items-center rounded-full">
            <SparklesIcon className="size-4" aria-hidden="true" />
          </span>
          发布微博
        </DialogTitle>
        <DialogDescription>
          写下此刻的想法，添加图片、话题或提及好友。图片可拖入或直接粘贴。
        </DialogDescription>
      </DialogHeader>

      <div
        className="bg-muted/30 flex min-h-0 flex-col gap-2 overflow-y-auto overscroll-contain rounded-2xl border p-3"
        data-testid="compose-scroll-region"
      >
        <Textarea
          ref={textareaRef}
          aria-label="微博内容"
          className="min-h-36 resize-none rounded-xl border-none! bg-transparent! text-[15px] leading-relaxed ring-transparent! dark:bg-transparent!"
          value={text}
          onChange={(event) => {
            setText(event.target.value)
            setCaret(event.target.selectionStart ?? event.target.value.length)
          }}
          onSelect={(event) => setCaret(event.currentTarget.selectionEnd ?? text.length)}
          aria-autocomplete="list"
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
            <EmoticonPicker onSelect={(item) => setText((value) => `${value}${item.phrase}`)} />
            <Button
              type="button"
              size="sm"
              variant="ghost"
              aria-label="添加图片"
              title={`添加图片（${images.length}/9），支持拖拽或粘贴`}
              onClick={() => imageInputRef.current?.click()}
              disabled={mutation.isPending || images.length >= 9}
              onMouseDown={(event) => event.preventDefault()}
            >
              <ImagePlusIcon />
            </Button>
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
            className="bg-popover text-popover-foreground max-h-60 overflow-y-auto rounded-2xl border p-1.5 shadow-lg"
            aria-label="提及用户建议"
          >
            <div className="text-muted-foreground flex items-center gap-1.5 px-2 pt-0.5 pb-1.5 text-[11px] font-medium">
              <AtSignIcon className="size-3.5" aria-hidden="true" />
              {mentionQuery ? `关注的人 · 筛选「${mentionQuery}」` : '提及关注的人'}
            </div>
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
              <p className="text-muted-foreground px-2 py-1.5 text-xs">
                {mentionQuery ? '没有找到匹配的关注用户，继续输入昵称即可。' : '暂无推荐用户'}
              </p>
            ) : (
              <div className="grid gap-0.5 sm:grid-cols-2">
                {mentionItems.map((user) => (
                  <button
                    key={user.id}
                    type="button"
                    className="hover:bg-accent focus-visible:ring-ring flex w-full items-center gap-2 rounded-xl px-2 py-2 text-left text-sm transition-colors focus-visible:ring-2 focus-visible:outline-none"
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
            className="bg-popover text-popover-foreground overflow-hidden rounded-2xl border shadow-lg"
            aria-label="话题建议"
          >
            <div className="bg-muted/35 flex flex-wrap items-center gap-1 border-b px-2 py-1.5">
              <button
                type="button"
                aria-pressed={topicTab === 'topics'}
                className="focus-visible:ring-ring data-[active=true]:bg-background data-[active=true]:text-foreground text-muted-foreground inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-medium transition-colors focus-visible:ring-2 focus-visible:outline-none data-[active=true]:shadow-sm"
                data-active={topicTab === 'topics'}
                onMouseDown={(event) => event.preventDefault()}
                onClick={() => setTopicTab('topics')}
              >
                <HashIcon className="size-3.5" aria-hidden="true" />
                话题
              </button>
              <button
                type="button"
                aria-pressed={topicTab === 'super-topics'}
                className="focus-visible:ring-ring data-[active=true]:bg-background data-[active=true]:text-foreground text-muted-foreground inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-medium transition-colors focus-visible:ring-2 focus-visible:outline-none data-[active=true]:shadow-sm"
                data-active={topicTab === 'super-topics'}
                onMouseDown={(event) => event.preventDefault()}
                onClick={() => setTopicTab('super-topics')}
              >
                超话
              </button>
              <span className="text-muted-foreground ml-auto pr-1 text-[11px]">
                {topicTab === 'topics' && topicLoading && (
                  <LoaderCircleIcon
                    className="mr-1 inline size-3 animate-spin"
                    aria-hidden="true"
                  />
                )}
                {topicQuery
                  ? `搜索「${topicQuery}」`
                  : topicTab === 'topics'
                    ? '实时热搜'
                    : '我关注的超话'}
              </span>
            </div>

            <div className="max-h-56 overflow-y-auto p-1.5">
              {topicTab === 'topics' ? (
                topicLoading && topicItems.length === 0 ? (
                  <p className="text-muted-foreground flex items-center gap-2 px-2 py-2 text-xs">
                    <LoaderCircleIcon className="size-3.5 animate-spin" />
                    {topicQuery ? '正在搜索相关话题…' : '正在加载热门话题…'}
                  </p>
                ) : topicError && topicItems.length === 0 ? (
                  <p className="text-muted-foreground px-2 py-2 text-xs">
                    话题联想加载失败，直接输入 #话题# 即可。
                  </p>
                ) : topicItems.length === 0 ? (
                  <p className="text-muted-foreground px-2 py-2 text-xs">暂无热门话题</p>
                ) : (
                  <div className="grid gap-0.5 sm:grid-cols-2">
                    {topicItems.map((topic) => (
                      <button
                        key={topic.word}
                        type="button"
                        className="hover:bg-accent focus-visible:ring-ring flex w-full items-center justify-between gap-2 rounded-xl px-2 py-2 text-left text-sm transition-colors focus-visible:ring-2 focus-visible:outline-none"
                        onMouseDown={(event) => event.preventDefault()}
                        onClick={() => applySuggestion(topic.word, 'topics')}
                      >
                        <span className="min-w-0 truncate">
                          <span className="text-muted-foreground mr-1">#</span>
                          {topic.word}
                        </span>
                        <span className="text-muted-foreground shrink-0 text-[11px] tabular-nums">
                          {topic.heat
                            ? formatHotSearchHeat(topic.heat)
                            : topic.word === topicQuery
                              ? '直接使用'
                              : '联想'}
                        </span>
                      </button>
                    ))}
                  </div>
                )
              ) : superTopics.isLoading ? (
                <p className="text-muted-foreground flex items-center gap-2 px-2 py-2 text-xs">
                  <LoaderCircleIcon className="size-3.5 animate-spin" /> 正在加载超话…
                </p>
              ) : superTopics.isError ? (
                <p className="text-muted-foreground px-2 py-2 text-xs">
                  超话列表加载失败，继续输入 #超话名# 即可。
                </p>
              ) : superTopicItems.length === 0 ? (
                <p className="text-muted-foreground px-2 py-2 text-xs">
                  {topicQuery ? `没有找到与「${topicQuery}」匹配的超话` : '暂未找到已关注的超话'}
                </p>
              ) : (
                <div className="grid gap-0.5 sm:grid-cols-2">
                  {superTopicItems.map((item) => (
                    <button
                      key={item.id || item.title}
                      type="button"
                      className="hover:bg-accent focus-visible:ring-ring flex w-full items-center justify-between gap-2 rounded-xl px-2 py-2 text-left text-sm transition-colors focus-visible:ring-2 focus-visible:outline-none"
                      onMouseDown={(event) => event.preventDefault()}
                      onClick={() => applySuggestion(`${item.title}[超话]`, 'topics')}
                    >
                      <span className="flex min-w-0 items-center gap-2">
                        {item.pic ? (
                          <img
                            src={item.pic}
                            alt=""
                            className="size-5 shrink-0 rounded-md object-cover"
                          />
                        ) : (
                          <span className="bg-primary/10 text-primary grid size-5 shrink-0 place-items-center rounded-md text-[10px] font-semibold">
                            超
                          </span>
                        )}
                        <span className="truncate">
                          <span className="text-muted-foreground mr-1">#</span>
                          {item.title}
                        </span>
                      </span>
                      {item.fansText && (
                        <span className="text-muted-foreground shrink-0 text-[11px]">
                          {item.fansText}
                        </span>
                      )}
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}
      </div>

      <DialogFooter className="shrink-0">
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
