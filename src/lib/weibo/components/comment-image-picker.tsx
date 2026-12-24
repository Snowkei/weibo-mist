import { X } from 'lucide-react'
import { useRef, type ChangeEvent } from 'react'
import { toast } from 'sonner'

import { Button } from '@/components/ui/button'
import { validateComposeImage, type PendingComposeImage } from '@/lib/weibo/services/compose-media'

/** Shared attachment strip for comment and repost editors. */
export function CommentImagePicker({
  images,
  onChange,
  disabled = false,
  compact = false,
}: {
  images: PendingComposeImage[]
  onChange: (next: PendingComposeImage[]) => void
  disabled?: boolean
  compact?: boolean
}) {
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

  function remove(index: number) {
    const target = images[index]
    if (target) URL.revokeObjectURL(target.previewUrl)
    onChange(images.filter((_, i) => i !== index))
  }

  return (
    <div className={compact ? 'flex min-w-0 flex-col gap-1.5' : 'flex min-w-0 flex-col gap-2'}>
      <input
        ref={inputRef}
        type="file"
        accept="image/jpeg,image/png,image/gif,image/webp"
        multiple
        hidden
        data-testid="comment-image-input"
        onChange={handleFiles}
      />
      <div className="flex flex-wrap items-center gap-2">
        <Button
          type="button"
          variant="outline"
          size="sm"
          className="text-foreground hover:bg-foreground hover:text-background h-8 gap-1.5 rounded-full px-3.5 text-xs font-medium transition-colors"
          disabled={disabled || images.length >= 9}
          aria-label="添加图片"
          onClick={() => inputRef.current?.click()}
        >
          <span>添加图片</span>
          {images.length > 0 ? (
            <span className="text-muted-foreground text-[11px] tabular-nums">
              {images.length}/9
            </span>
          ) : null}
        </Button>
      </div>
      {images.length > 0 ? (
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
      ) : null}
    </div>
  )
}
