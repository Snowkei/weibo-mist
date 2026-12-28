import { ImagePlusIcon } from 'lucide-react'
import {
  useEffect,
  useRef,
  useState,
  type ClipboardEvent as ReactClipboardEvent,
  type Dispatch,
  type DragEvent as ReactDragEvent,
  type SetStateAction,
} from 'react'
import { toast } from 'sonner'

import { validateComposeImage, type PendingComposeImage } from '@/lib/weibo/services/compose-media'

interface ImageAttachmentInputOptions {
  images: PendingComposeImage[]
  setImages: Dispatch<SetStateAction<PendingComposeImage[]>>
  disabled?: boolean
}

function hasDraggedFiles(dataTransfer: DataTransfer | null): boolean {
  if (!dataTransfer) return false
  const types = Array.from(dataTransfer.types ?? [])
  return types.includes('Files') || (dataTransfer.files?.length ?? 0) > 0
}

function clipboardFiles(dataTransfer: DataTransfer | null): File[] {
  if (!dataTransfer) return []
  const files = Array.from(dataTransfer.files ?? [])
  if (files.length > 0) return files
  return Array.from(dataTransfer.items ?? [])
    .filter((item) => item.kind === 'file')
    .map((item) => item.getAsFile())
    .filter((file): file is File => Boolean(file))
}

/**
 * Shared image ingestion for the post composer and every comment editor.
 * File picker, drag/drop and clipboard all pass through the same validation
 * and preview pipeline so the limits stay identical.
 */
export function useImageAttachmentInput({
  images,
  setImages,
  disabled = false,
}: ImageAttachmentInputOptions) {
  const [isDragging, setIsDragging] = useState(false)
  const dragDepth = useRef(0)
  const imagesRef = useRef(images)

  useEffect(() => {
    imagesRef.current = images
  }, [images])

  const appendFiles = (files: File[]) => {
    if (disabled || files.length === 0) return false
    const accepted: PendingComposeImage[] = []
    let rejection: string | null = null
    for (const file of files) {
      const error = validateComposeImage(file, imagesRef.current.length + accepted.length)
      if (error) {
        rejection ??= `${file.name || '剪贴板图片'}：${error}`
        continue
      }
      accepted.push({ file, previewUrl: URL.createObjectURL(file) })
    }
    if (rejection) toast.error(rejection)
    if (accepted.length > 0) {
      const next = [...imagesRef.current, ...accepted]
      imagesRef.current = next
      setImages(next)
    }
    return accepted.length > 0 || Boolean(rejection)
  }

  const resetDrag = () => {
    dragDepth.current = 0
    setIsDragging(false)
  }

  const onDragEnter = (event: ReactDragEvent<HTMLElement>) => {
    if (disabled || !hasDraggedFiles(event.dataTransfer)) return
    event.preventDefault()
    dragDepth.current += 1
    setIsDragging(true)
  }

  const onDragOver = (event: ReactDragEvent<HTMLElement>) => {
    if (disabled || !hasDraggedFiles(event.dataTransfer)) return
    event.preventDefault()
    event.stopPropagation()
    event.dataTransfer.dropEffect = 'copy'
    if (!isDragging) setIsDragging(true)
  }

  const onDragLeave = (event: ReactDragEvent<HTMLElement>) => {
    if (!isDragging && dragDepth.current === 0) return
    if (!hasDraggedFiles(event.dataTransfer)) return
    dragDepth.current = Math.max(0, dragDepth.current - 1)
    if (dragDepth.current === 0) setIsDragging(false)
  }

  const onDrop = (event: ReactDragEvent<HTMLElement>) => {
    if (disabled || !hasDraggedFiles(event.dataTransfer)) return
    event.preventDefault()
    event.stopPropagation()
    const files = Array.from(event.dataTransfer.files ?? [])
    resetDrag()
    appendFiles(files)
  }

  const onPaste = (event: ReactClipboardEvent<HTMLElement>) => {
    if (disabled) return
    const files = clipboardFiles(event.clipboardData)
    if (files.length === 0) return
    event.preventDefault()
    appendFiles(files)
  }

  return {
    isDragging,
    appendFiles,
    containerProps: {
      onDragEnter,
      onDragOver,
      onDragLeave,
      onDrop,
      onPaste,
    },
  }
}

export function ImageDropOverlay({ visible }: { visible: boolean }) {
  if (!visible) return null
  return (
    <div
      role="status"
      aria-label="松开以添加图片"
      className="border-primary/35 bg-background/85 text-foreground pointer-events-none absolute inset-2 z-50 flex flex-col items-center justify-center gap-1.5 rounded-[22px] border-2 border-dashed shadow-[0_18px_50px_-18px_rgba(0,0,0,0.28)] backdrop-blur-xl"
    >
      <span className="bg-primary/12 text-primary grid size-11 place-items-center rounded-2xl">
        <ImagePlusIcon className="size-5" aria-hidden="true" />
      </span>
      <span className="text-sm font-semibold">松开以添加图片</span>
      <span className="text-muted-foreground text-xs">支持 JPG、PNG、GIF、WebP · 最多 9 张</span>
    </div>
  )
}
