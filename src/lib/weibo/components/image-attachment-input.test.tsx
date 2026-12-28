import { act, renderHook } from '@testing-library/react'
import type { DragEvent as ReactDragEvent, ClipboardEvent as ReactClipboardEvent } from 'react'
import { useState } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { useImageAttachmentInput } from '@/lib/weibo/components/image-attachment-input'
import type { PendingComposeImage } from '@/lib/weibo/services/compose-media'

vi.mock('sonner', () => ({
  toast: {
    success: vi.fn(),
    error: vi.fn(),
  },
}))

function image(name = 'photo.png', type = 'image/png') {
  return new File(['image-bytes'], name, { type })
}

function dragEvent(files: File[] = []) {
  const preventDefault = vi.fn()
  const stopPropagation = vi.fn()
  return {
    preventDefault,
    stopPropagation,
    dataTransfer: {
      files,
      types: ['Files'],
      dropEffect: 'none' as DataTransfer['dropEffect'],
    },
  }
}

function renderAttachmentHook(disabled = false) {
  return renderHook(() => {
    const [images, setImages] = useState<PendingComposeImage[]>([])
    const input = useImageAttachmentInput({ images, setImages, disabled })
    return { images, ...input }
  })
}

describe('useImageAttachmentInput', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    let next = 0
    vi.spyOn(URL, 'createObjectURL').mockImplementation(() => `blob:attachment-${++next}`)
    vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => {})
  })

  afterEach(() => {
    vi.restoreAllMocks()
  })

  it('accepts a dropped image, removes the overlay and creates a preview entry', () => {
    const { result } = renderAttachmentHook()
    const file = image()
    const enter = dragEvent([file])

    act(() => {
      result.current.containerProps.onDragEnter(enter as unknown as ReactDragEvent<HTMLElement>)
    })
    expect(result.current.isDragging).toBe(true)
    expect(enter.preventDefault).toHaveBeenCalled()

    const over = dragEvent([file])
    act(() => {
      result.current.containerProps.onDragOver(over as unknown as ReactDragEvent<HTMLElement>)
    })
    expect(over.dataTransfer.dropEffect).toBe('copy')

    const drop = dragEvent([file])
    act(() => {
      result.current.containerProps.onDrop(drop as unknown as ReactDragEvent<HTMLElement>)
    })
    expect(drop.preventDefault).toHaveBeenCalled()
    expect(result.current.isDragging).toBe(false)
    expect(result.current.images).toEqual([{ file, previewUrl: 'blob:attachment-1' }])
  })

  it('handles nested drag enter/leave without flickering the overlay', () => {
    const { result } = renderAttachmentHook()
    const fire = (name: 'onDragEnter' | 'onDragLeave', event: ReturnType<typeof dragEvent>) => {
      act(() => {
        result.current.containerProps[name](event as unknown as ReactDragEvent<HTMLElement>)
      })
    }

    fire('onDragEnter', dragEvent())
    fire('onDragEnter', dragEvent())
    fire('onDragLeave', dragEvent())
    expect(result.current.isDragging).toBe(true)
    fire('onDragLeave', dragEvent())
    expect(result.current.isDragging).toBe(false)
  })

  it('extracts pasted image files from clipboard items and ignores plain text', () => {
    const { result } = renderAttachmentHook()
    const file = image('screenshot.png')
    const plain = {
      preventDefault: vi.fn(),
      clipboardData: { files: [], items: [{ kind: 'string', type: 'text/plain' }] },
    }
    act(() => {
      result.current.containerProps.onPaste(plain as unknown as ReactClipboardEvent<HTMLElement>)
    })
    expect(plain.preventDefault).not.toHaveBeenCalled()
    expect(result.current.images).toHaveLength(0)

    const pasted = {
      preventDefault: vi.fn(),
      clipboardData: {
        files: [],
        items: [{ kind: 'file', type: 'image/png', getAsFile: () => file }],
      },
    }
    act(() => {
      result.current.containerProps.onPaste(pasted as unknown as ReactClipboardEvent<HTMLElement>)
    })
    expect(pasted.preventDefault).toHaveBeenCalled()
    expect(result.current.images).toEqual([{ file, previewUrl: 'blob:attachment-1' }])
  })

  it('rejects unsupported files with a toast and respects loading/disabled state', async () => {
    const { toast } = await import('sonner')
    const { result, rerender } = renderAttachmentHook()
    const invalid = image('vector.svg', 'image/svg+xml')

    act(() => {
      expect(result.current.appendFiles([invalid])).toBe(true)
    })
    expect(toast.error).toHaveBeenCalledWith(expect.stringContaining('仅支持 JPG'))
    expect(result.current.images).toHaveLength(0)

    rerender()
    const disabledHook = renderAttachmentHook(true)
    const drop = dragEvent([image()])
    act(() => {
      disabledHook.result.current.containerProps.onDrop(
        drop as unknown as ReactDragEvent<HTMLElement>,
      )
    })
    expect(drop.preventDefault).not.toHaveBeenCalled()
    expect(disabledHook.result.current.images).toHaveLength(0)
  })
})
