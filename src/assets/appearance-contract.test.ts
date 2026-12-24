import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'

import { describe, expect, it } from 'vitest'

const css = readFileSync(resolve(process.cwd(), 'src/assets/global.css'), 'utf8')

describe('appearance mode contract', () => {
  it.each(['dawn', 'aurora', 'sunset', 'coast', 'blossom'])(
    'gives %s a full palette in both light and dark rooms',
    (preset) => {
      const rules = css.match(
        new RegExp(`\\.mist-workspace\\[data-bg-preset='${preset}'\\] \\{[^}]*\\}`, 'g'),
      )
      expect(rules).toHaveLength(2)
      for (const rule of rules ?? []) {
        for (const token of [
          '--mist-accent:',
          '--mist-accent-soft:',
          '--mist-accent-glow:',
          '--mist-column-bg:',
          '--mist-card-border:',
          '--mist-pill-fg:',
          '--mist-badge-ring:',
        ]) {
          expect(rule).toContain(token)
        }
      }
    },
  )

  it('keeps motion ambient, eligible for reduced-motion, and unread signal fixed', () => {
    expect(css).toContain('mist-ambient-drift')
    expect(css).toContain('mist-feed-reveal')
    expect(css).toContain('mist-badge-breathe')
    expect(css).toMatch(
      /@media \(prefers-reduced-motion: reduce\) \{[\s\S]*mist-ambient-drift[\s\S]*animation: none/,
    )
    // Presets move accent tokens, never the coral unread bead.
    expect(css.match(/--mist-badge-start:/g)).toHaveLength(2)
    expect(css.match(/--mist-badge-end:/g)).toHaveLength(2)
  })
})
