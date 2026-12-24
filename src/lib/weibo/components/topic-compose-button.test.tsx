import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { PageRuntimeProvider, type PageRuntime } from '@/lib/weibo/app/page-runtime'
import { TopicComposeButton } from '@/lib/weibo/components/topic-compose-button'

const runtime: PageRuntime = {
  page: { kind: 'topic', topic: '测试话题' },
  navigationMode: 'browser',
  scrollRootRef: { current: null },
  navigate: vi.fn(),
  openStatus: vi.fn(),
  canGoBack: false,
  back: vi.fn(),
  resetScroll: vi.fn(),
  scrollToTop: vi.fn(),
}

describe('TopicComposeButton', () => {
  afterEach(() => {
    document.querySelector('[data-primary-column]')?.remove()
  })

  it('mounts once the workspace attaches its primary column and prefills the topic', async () => {
    const onCompose = vi.fn()
    render(
      <PageRuntimeProvider runtime={runtime}>
        <TopicComposeButton topic="#测试话题#" onCompose={onCompose} />
      </PageRuntimeProvider>,
    )

    expect(screen.queryByTestId('topic-compose')).not.toBeInTheDocument()

    // This mirrors a cold topic page: React commits before the imperative
    // workspace canvas creates the primary-column node.
    const column = document.createElement('div')
    column.setAttribute('data-primary-column', '')
    document.body.appendChild(column)

    const button = await waitFor(() => screen.getByTestId('topic-compose'))
    fireEvent.click(button)
    expect(onCompose).toHaveBeenCalledWith('#测试话题# ')
    expect(button).toHaveAttribute('aria-label', '带上话题 #测试话题# 发微博')
  })

  it('stays inside the content-script shadow root where the workspace styles live', async () => {
    const host = document.createElement('div')
    document.body.appendChild(host)
    const shadow = host.attachShadow({ mode: 'open' })
    const container = document.createElement('div')
    shadow.appendChild(container)
    const onCompose = vi.fn()

    const rendered = render(
      <PageRuntimeProvider runtime={runtime}>
        <div data-primary-column>
          <TopicComposeButton topic="#测试话题#" onCompose={onCompose} />
        </div>
      </PageRuntimeProvider>,
      { container },
    )

    const button = shadow.querySelector<HTMLButtonElement>('[data-testid="topic-compose"]')
    expect(button).not.toBeNull()
    expect(shadow.contains(button)).toBe(true)
    if (button) fireEvent.click(button)
    expect(onCompose).toHaveBeenCalledWith('#测试话题# ')

    rendered.unmount()
    host.remove()
  })
})
