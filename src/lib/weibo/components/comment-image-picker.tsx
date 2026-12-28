import { ImagePlus, X } from 'lucide-react'
import { useRef, type ChangeEvent } from 'react'
import { toast } from 'sonner'

import { Button } from '@/components/ui/button'
import { validateComposeImage, type PendingComposeImage } from '@/lib/weibo/services/compose-media'

interface CommentImageProps {
  images: PendingComposeImage[]
  onChange: (next: PendingComposeImage[]) => void
  disabled?: boolean
}

/** 评论/回复编辑器里的选图触发器，与表情按钮并排显示为同尺寸图标。 */
export function CommentImagePicker({ images, onChange, disabled = false }: CommentImageProps) {
  const inputRef = useRef<HTMLInputElement>(null)

  function handleFiles(event: ChangeEvent<HTMLInputElement>) {
    const files = Array.from(event.target.files ?? [])
    event.target.value = ''
    if (files.length === 0) return
    const accepted: PendingComposeImage[] = []
    let rejection: string | null = null
    for (const file of files) {
      const error = validateComposeImage(file, images.length + accepted.length)
      if (error) {
        rejection ??= `${file.name}：${error}`
        continue
      }
      accepted.push({ file, previewUrl: URL.createObjectURL(file) })
    }
    if (rejection) toast.error(rejection)
    if (accepted.length > 0) onChange([...images, ...accepted])
  }

  return (
    <>
      <input
        ref={inputRef}
        type="file"
        accept="image/jpeg,image/png,image/gif,image/webp"
        multiple
        hidden
        data-testid="comment-image-input"
        onChange={handleFiles}
      />
      <Button
        type="button"
        variant="ghost"
        size="sm"
        aria-label="添加图片"
        title={
          images.length > 0
            ? `添加图片（${images.length}/9），支持拖拽或粘贴`
            : '添加图片，支持拖拽或粘贴'
        }
        disabled={disabled || images.length >= 9}
        onClick={() => inputRef.current?.click()}
      >
        <ImagePlus aria-hidden="true" />
      </Button>
    </>
  )
}

/** 已选图片的缩略图条，独立放在输入框与操作栏之间。 */
export function CommentImagePreviews({ images, onChange, disabled = false }: CommentImageProps) {
  if (images.length === 0) return null

  function remove(index: number) {
    const target = images[index]
    if (target) URL.revokeObjectURL(target.previewUrl)
    onChange(images.filter((_, itemIndex) => itemIndex !== index))
  }

  return (
    <div className="flex flex-wrap gap-2" aria-label="已选图片">
      {images.map((image, index) => (
        <div
          key={image.previewUrl}
          className="group relative size-20 overflow-hidden rounded-xl border shadow-sm"
        >
          <img
            src={image.previewUrl}
            alt={`待上传图片 ${index + 1}`}
            className="size-full object-cover"
          />
          <button
            type="button"
            aria-label={`移除图片 ${index + 1}`}
            disabled={disabled}
            onClick={() => remove(index)}
            className="bg-background/85 text-foreground absolute top-1 right-1 grid size-5 place-items-center rounded-full shadow-sm backdrop-blur"
          >
            <X className="size-3" />
          </button>
        </div>
      ))}
    </div>
  )
}
