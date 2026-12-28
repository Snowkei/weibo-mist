import { useEffect, useState } from 'react'

import { AdvancedSearchDialog } from '@/lib/weibo/components/advanced-search-dialog'

/**
 * Keeps the global search shortcut available when the right discovery rail is
 * replaced by auxiliary columns.
 */
export function GlobalSearchShortcut() {
  const [open, setOpen] = useState(false)

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (
        event.defaultPrevented ||
        !(event.metaKey || event.ctrlKey) ||
        event.altKey ||
        event.key.toLowerCase() !== 'k'
      ) {
        return
      }
      event.preventDefault()
      setOpen(true)
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [])

  return <AdvancedSearchDialog open={open} onOpenChange={setOpen} />
}
