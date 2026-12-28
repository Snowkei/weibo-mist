import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { GlobalSearchShortcut } from '@/lib/weibo/components/global-search-shortcut'

vi.mock('@/lib/weibo/components/advanced-search-dialog', () => ({
  AdvancedSearchDialog: ({
    open,
    onOpenChange,
  }: {
    open: boolean
    onOpenChange: (open: boolean) => void
  }) =>
    open ? (
      <div role="dialog" aria-label="全局搜索">
        <button type="button" onClick={() => onOpenChange(false)}>
          关闭全局搜索
        </button>
      </div>
    ) : null,
}))

describe('GlobalSearchShortcut', () => {
  afterEach(() => {
    cleanup()
  })

  it('opens global search with Cmd+K or Ctrl+K and can be closed again', () => {
    render(<GlobalSearchShortcut />)

    expect(screen.queryByRole('dialog', { name: '全局搜索' })).not.toBeInTheDocument()
    fireEvent.keyDown(window, { key: 'k', metaKey: true })
    expect(screen.getByRole('dialog', { name: '全局搜索' })).toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: '关闭全局搜索' }))
    expect(screen.queryByRole('dialog', { name: '全局搜索' })).not.toBeInTheDocument()

    act(() => {
      fireEvent.keyDown(window, { key: 'K', ctrlKey: true })
    })
    expect(screen.getByRole('dialog', { name: '全局搜索' })).toBeInTheDocument()
  })

  it('ignores unmodified, modified-alt, and already handled key presses', () => {
    render(<GlobalSearchShortcut />)

    fireEvent.keyDown(window, { key: 'k' })
    fireEvent.keyDown(window, { key: 'k', metaKey: true, altKey: true })
    const handled = new KeyboardEvent('keydown', {
      key: 'k',
      ctrlKey: true,
      cancelable: true,
    })
    handled.preventDefault()
    fireEvent(window, handled)

    expect(screen.queryByRole('dialog', { name: '全局搜索' })).not.toBeInTheDocument()
  })
})
