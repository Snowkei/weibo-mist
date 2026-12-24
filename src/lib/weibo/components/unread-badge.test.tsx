import { cleanup, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'

import { UnreadBadge, formatUnreadCount } from '@/lib/weibo/components/unread-badge'

describe('formatUnreadCount', () => {
  it('formats positive counts, caps large counts and hides empty values', () => {
    expect(formatUnreadCount(1)).toBe('1')
    expect(formatUnreadCount(42.4)).toBe('42')
    expect(formatUnreadCount(99)).toBe('99')
    expect(formatUnreadCount(100)).toBe('99+')
    expect(formatUnreadCount(0)).toBe('')
    expect(formatUnreadCount(-3)).toBe('')
    expect(formatUnreadCount(Number.NaN)).toBe('')
    expect(formatUnreadCount(Number.POSITIVE_INFINITY)).toBe('')
  })
})

describe('UnreadBadge', () => {
  afterEach(() => {
    cleanup()
  })

  it('renders nothing without a positive unread count', () => {
    const { container } = render(<UnreadBadge count={0} />)
    expect(container).toBeEmptyDOMElement()
  })

  it('is decorative when the surrounding control already announces unread state', () => {
    const { container } = render(<UnreadBadge count={12} />)
    const badge = container.querySelector('[data-unread-badge="12"]')
    expect(badge).toHaveClass('mist-unread-badge')
    expect(badge).toHaveAttribute('aria-hidden', 'true')
    expect(badge).toHaveAttribute('data-digits', '2')
  })

  it('carries a readable label on inline badges such as direct-message rows', () => {
    render(<UnreadBadge count={120} label="120 条未读" />)
    const badge = screen.getByLabelText('120 条未读')
    expect(badge).toHaveTextContent('99+')
    expect(badge).not.toHaveAttribute('aria-hidden')
  })
})
