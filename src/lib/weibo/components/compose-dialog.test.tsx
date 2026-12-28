import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { ComposeDialog } from '@/lib/weibo/components/compose-dialog'

vi.mock('sonner', () => ({
  toast: {
    success: vi.fn(),
    error: vi.fn(),
  },
}))

vi.mock('@/lib/weibo/components/emoticon-picker', () => ({
  EmoticonPicker: () => <div data-testid="emoticon-picker" />,
}))

vi.mock('@/lib/weibo/services/compose-media', async () => {
  const actual = await vi.importActual<typeof import('@/lib/weibo/services/compose-media')>(
    '@/lib/weibo/services/compose-media',
  )
  return {
    ...actual,
    uploadComposeImage: vi.fn(async () => ({ pid: 'pid-uploaded', type: 'image/jpeg' })),
  }
})

vi.mock('@/lib/weibo/data/weibo-io', async () => {
  const actual = await vi.importActual<typeof import('@/lib/weibo/data/weibo-io')>(
    '@/lib/weibo/data/weibo-io',
  )

  return {
    ...actual,
    publishWeiboStatus: vi.fn(async () => {}),
  }
})

function renderCompose(onOpenChange = vi.fn()) {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  })

  return {
    onOpenChange,
    ...render(
      <QueryClientProvider client={queryClient}>
        <ComposeDialog open={true} onOpenChange={onOpenChange} />
      </QueryClientProvider>,
    ),
  }
}

async function fillAndSubmit(text: string) {
  const textarea = screen.getByRole('textbox', { name: '微博内容' })
  fireEvent.change(textarea, { target: { value: text } })

  const submit = screen.getByRole('button', { name: '发布微博' })
  await waitFor(() => {
    expect(submit).not.toBeDisabled()
  })
  fireEvent.click(submit)
}

describe('ComposeDialog', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  afterEach(() => {
    cleanup()
  })

  it('renders title and disables submit when text is empty', () => {
    renderCompose()

    expect(
      screen.getByText('发布微博', { selector: '[data-slot="dialog-title"]' }),
    ).toBeInTheDocument()
    expect(screen.getByRole('button', { name: '发布微博' })).toBeDisabled()
  })

  it('publishes content and closes on success', async () => {
    const { publishWeiboStatus } = await import('@/lib/weibo/data/weibo-io')
    const { toast } = await import('sonner')
    vi.mocked(publishWeiboStatus).mockImplementation(async () => {})

    const { onOpenChange } = renderCompose()
    await fillAndSubmit('hello weibo')

    await waitFor(() => {
      expect(vi.mocked(publishWeiboStatus)).toHaveBeenCalledWith('hello weibo', expect.anything())
    })
    await waitFor(() => {
      expect(toast.success).toHaveBeenCalled()
      expect(onOpenChange).toHaveBeenCalledWith(false)
    })
  })

  it('shows an error toast when publish fails', async () => {
    const { publishWeiboStatus } = await import('@/lib/weibo/data/weibo-io')
    const { toast } = await import('sonner')
    vi.mocked(publishWeiboStatus).mockImplementation(async () => {
      throw new Error('publish failed')
    })

    const { onOpenChange } = renderCompose()
    await fillAndSubmit('hello weibo')

    await waitFor(() => {
      expect(toast.error).toHaveBeenCalledWith('publish failed')
    })
    expect(onOpenChange).not.toHaveBeenCalledWith(false)
  })

  it('keeps a bounded, scrollable body and ignores close requests while publishing', async () => {
    const { publishWeiboStatus } = await import('@/lib/weibo/data/weibo-io')
    let resolvePublish: () => void = () => {}
    vi.mocked(publishWeiboStatus).mockImplementation(
      () =>
        new Promise<void>((resolve) => {
          resolvePublish = resolve
        }),
    )

    const { onOpenChange } = renderCompose()
    await fillAndSubmit('slow publish')

    await waitFor(() => {
      expect(screen.getByRole('button', { name: '发布微博' })).toBeDisabled()
    })
    expect(screen.getByRole('button', { name: '发布微博' })).toHaveTextContent('发布中…')
    const dialog = screen.getByRole('dialog')
    expect(dialog).toHaveClass('max-h-[calc(100dvh-2rem)]', 'flex-col', 'overflow-hidden')
    expect(screen.getByTestId('compose-scroll-region')).toHaveClass(
      'min-h-0',
      'overflow-y-auto',
      'overscroll-contain',
    )
    expect(screen.queryByRole('button', { name: '关闭' })).not.toBeInTheDocument()

    fireEvent.keyDown(dialog, { key: 'Escape' })
    expect(onOpenChange).not.toHaveBeenCalled()
    expect(screen.getByRole('dialog')).toBeInTheDocument()

    await act(async () => {
      resolvePublish()
    })
    await waitFor(() => expect(onOpenChange).toHaveBeenCalledWith(false))
  })

  it('offers image, mention and topic tools and inserts their tokens', async () => {
    renderCompose()

    const textarea = screen.getByRole('textbox', { name: '微博内容' }) as HTMLTextAreaElement
    expect(screen.getByRole('button', { name: '添加图片' })).toBeEnabled()
    expect(screen.getByRole('button', { name: '提及用户' })).toHaveAttribute(
      'aria-expanded',
      'false',
    )

    fireEvent.click(screen.getByRole('button', { name: '提及用户' }))
    expect(textarea.value).toBe('@')
    expect(screen.getByLabelText('提及用户建议')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: '提及用户' }))
    expect(textarea.value).toBe('@')

    fireEvent.click(screen.getByRole('button', { name: '插入话题' }))
    expect(textarea.value).toBe('@#')
    expect(screen.getByLabelText('话题建议')).toBeInTheDocument()
  })

  it('previews selected images, blocks unsupported files and uploads before publishing', async () => {
    const createObjectURL = vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:preview-1')
    const revokeObjectURL = vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => {})
    const { publishWeiboStatus } = await import('@/lib/weibo/data/weibo-io')
    const { uploadComposeImage } = await import('@/lib/weibo/services/compose-media')
    const { toast } = await import('sonner')
    vi.mocked(uploadComposeImage).mockResolvedValue({ pid: 'pid-uploaded', type: 'image/jpeg' })
    vi.mocked(publishWeiboStatus).mockResolvedValue(undefined)

    renderCompose()
    const fileInput = screen.getByLabelText('选择要发布的图片')
    const valid = new File(['jpeg-bytes'], 'photo.jpg', { type: 'image/jpeg' })
    fireEvent.change(fileInput, { target: { files: [valid] } })

    expect(screen.getByAltText('已选图片 1')).toHaveAttribute('src', 'blob:preview-1')
    expect(createObjectURL).toHaveBeenCalledWith(valid)

    const svg = new File(['<svg/>'], 'bad.svg', { type: 'image/svg+xml' })
    fireEvent.change(fileInput, { target: { files: [svg] } })
    expect(toast.error).toHaveBeenCalledWith(expect.stringContaining('仅支持 JPG'))

    fireEvent.click(screen.getByRole('button', { name: '发布 1 张图片' }))
    await waitFor(() => {
      expect(uploadComposeImage).toHaveBeenCalledWith(valid, null)
      expect(publishWeiboStatus).toHaveBeenCalledWith('', {
        images: [{ pid: 'pid-uploaded', type: 'image/jpeg' }],
      })
      expect(toast.success).toHaveBeenCalledWith('微博与 1 张图片已发布')
    })
    revokeObjectURL.mockRestore()
    createObjectURL.mockRestore()
  })

  it('removes a selected image without publishing', async () => {
    vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:preview-remove')
    const revokeObjectURL = vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => {})
    renderCompose()
    fireEvent.change(screen.getByLabelText('选择要发布的图片'), {
      target: { files: [new File(['x'], 'a.png', { type: 'image/png' })] },
    })
    fireEvent.click(screen.getByRole('button', { name: '移除图片 1' }))
    expect(screen.queryByAltText('已选图片 1')).not.toBeInTheDocument()
    expect(revokeObjectURL).toHaveBeenCalledWith('blob:preview-remove')
    expect(screen.getByRole('button', { name: '发布微博' })).toBeDisabled()
    revokeObjectURL.mockRestore()
  })
})
