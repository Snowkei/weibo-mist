import { useMutation, useQueryClient } from '@tanstack/react-query'
import { cn } from 'cn'
import { useEffect, useRef, useState } from 'react'
import { toast } from 'sonner'

import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import {
  CommentImagePicker,
  CommentImagePreviews,
} from '@/lib/weibo/components/comment-image-picker'
import { EmoticonPicker } from '@/lib/weibo/components/emoticon-picker'
import {
  ImageDropOverlay,
  useImageAttachmentInput,
} from '@/lib/weibo/components/image-attachment-input'
import { submitComposeAction } from '@/lib/weibo/data/weibo-data'
import type { ComposeTarget } from '@/lib/weibo/models/compose'
import { getCurrentUserUid } from '@/lib/weibo/platform/current-user'
import {
  optimisticallyIncrementStatusComments,
  refreshStatusCommentLists,
  restoreStatusCacheMutation,
} from '@/lib/weibo/queries/status-cache'
import { uploadComposeImage, type PendingComposeImage } from '@/lib/weibo/services/compose-media'

interface CommentBoxProps {
  target: ComposeTarget
  placeholder?: string
  onSubmitSuccess?: () => void
  compact?: boolean
  /** Bump to focus the editor after tapping comment / repost in detail. */
  focusKey?: string | number
}

export function CommentBox({
  target,
  placeholder,
  onSubmitSuccess,
  compact = false,
  focusKey,
}: CommentBoxProps) {
  const textareaRef = useRef<HTMLTextAreaElement>(null)
  const [text, setText] = useState('')
  const [alsoSecondaryAction, setAlsoSecondaryAction] = useState(false)
  const [images, setImages] = useState<PendingComposeImage[]>([])
  const uid = getCurrentUserUid()
  const queryClient = useQueryClient()
  useEffect(() => {
    if (focusKey === undefined) return
    const textarea = textareaRef.current
    if (!textarea) return
    textarea.focus({ preventScroll: true })
    if (typeof textarea.scrollIntoView === 'function') {
      textarea.scrollIntoView({ block: 'nearest', behavior: 'smooth' })
    }
  }, [focusKey])

  const isRepost = target.mode === 'repost'
  const checkboxLabel = isRepost ? '同时评论原微博' : '同时转发原微博'
  const submitLabel = isRepost ? '转发微博' : '发布评论'

  const mutation = useMutation({
    mutationFn: async (input: {
      target: ComposeTarget
      text: string
      alsoSecondaryAction: boolean
    }) => {
      const uploaded = await Promise.all(images.map((image) => uploadComposeImage(image.file, uid)))
      await submitComposeAction({
        ...input,
        ...(uploaded.length > 0
          ? { images: uploaded.map(({ pid, type }) => ({ pid, type })) }
          : {}),
      })
    },
    onMutate: () => {
      if (target.mode !== 'comment') return undefined
      return optimisticallyIncrementStatusComments(queryClient, target.statusId)
    },
    onSuccess: () => {
      toast.success(isRepost ? '微博已转发' : '评论已发布')
      setText('')
      setAlsoSecondaryAction(false)
      images.forEach((image) => URL.revokeObjectURL(image.previewUrl))
      setImages([])
      if (target.mode === 'comment') {
        refreshStatusCommentLists(queryClient, target.statusId)
      }
      onSubmitSuccess?.()
    },
    onError: (error, _vars, context) => {
      restoreStatusCacheMutation(queryClient, context)
      toast.error(error instanceof Error ? error.message : '发布失败，请稍后再试')
    },
  })

  const attachmentInput = useImageAttachmentInput({
    images,
    setImages,
    disabled: mutation.isPending,
  })

  const isSubmitDisabled = mutation.isPending || (text.trim().length === 0 && images.length === 0)

  const handleSubmit = () => {
    mutation.mutate({
      target,
      text,
      alsoSecondaryAction,
    })
  }

  return (
    <div
      className="border-border/80 bg-background/55 relative flex flex-col gap-2 rounded-2xl border p-2 shadow-[inset_0_1px_0_rgba(255,255,255,.08)] backdrop-blur-sm"
      data-compose-mode={target.mode}
      {...attachmentInput.containerProps}
    >
      <ImageDropOverlay visible={attachmentInput.isDragging} />
      <Textarea
        ref={textareaRef}
        aria-label={isRepost ? '转发内容' : '评论内容'}
        placeholder={placeholder || (isRepost ? '补充转发内容' : '写下你的评论')}
        className={cn(
          'rounded-lg bg-transparent! ring-transparent! border-none! resize-none',
          compact ? 'h-12' : 'h-16',
        )}
        value={text}
        onChange={(event) => setText(event.target.value)}
        onKeyDown={(event) => {
          if (event.key === 'Enter' && (event.metaKey || event.ctrlKey)) {
            event.preventDefault()
            if (!isSubmitDisabled) {
              handleSubmit()
            }
          }
        }}
      />

      <CommentImagePreviews images={images} onChange={setImages} disabled={mutation.isPending} />

      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-0.5">
          <EmoticonPicker onSelect={(item) => setText((value) => `${value}${item.phrase}`)} />
          <CommentImagePicker images={images} onChange={setImages} disabled={mutation.isPending} />
        </div>

        <div className="flex items-center gap-2">
          <div className="flex items-center gap-1.5">
            <Checkbox
              checked={alsoSecondaryAction}
              onCheckedChange={(checked: boolean) => setAlsoSecondaryAction(checked)}
              id={`alsoSecondaryAction-${target.statusId}`}
            />
            <Label
              htmlFor={`alsoSecondaryAction-${target.statusId}`}
              className="text-muted-foreground text-xs"
            >
              {checkboxLabel}
            </Label>
          </div>

          <Button type="button" size="sm" disabled={isSubmitDisabled} onClick={handleSubmit}>
            {mutation.isPending ? '发布中…' : submitLabel}
          </Button>
        </div>
      </div>
    </div>
  )
}
