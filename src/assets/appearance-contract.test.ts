import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'

import { describe, expect, it } from 'vitest'

const css = readFileSync(resolve(process.cwd(), 'src/assets/global.css'), 'utf8')
const railFinish = css.slice(css.indexOf('Mist 3.3.1 · Rail finish'))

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

  it('interpolates mode colours and drives the active pill from the current accent', () => {
    for (const property of [
      '--mist-accent',
      '--mist-accent-bright',
      '--mist-accent-soft',
      '--mist-accent-glow',
    ]) {
      expect(css).toContain(`@property ${property} {`)
      expect(css).toMatch(new RegExp(`transition:[\\s\\S]{0,240}${property} [0-9]+ms ease`))
    }
    expect(css).toContain(
      'border: 1px solid color-mix(in srgb, var(--mist-accent) 10%, var(--mist-hairline));',
    )
    expect(css).toContain(
      'background-color: color-mix(in srgb, var(--mist-accent) 10%, var(--card));',
    )
    expect(css).toContain('color-mix(in srgb, var(--mist-accent) 15%, var(--card))')
    expect(css).not.toContain('rgba(118, 172, 255, 0.2)')
    expect(css).not.toContain('rgba(77, 146, 255, 0.2)')
  })

  it('puts wrapped legacy glyphs into the same 24 / 20 rail box as direct icons', () => {
    expect(railFinish).toMatch(
      /\.mist-nav-icon:not\(\.size-full\) \{[\s\S]*?width: 24px;[\s\S]*?height: 24px;/,
    )
    expect(railFinish).toContain('.mist-nav-icon > div > svg')
    expect(railFinish).toMatch(
      /\.mist-nav-icon\.size-full > div > svg \{[\s\S]*?width: 20px;[\s\S]*?height: 20px;/,
    )
    expect(railFinish).toMatch(
      /\.mist-rail-control-icon > div > svg \{[\s\S]*?width: 16px;[\s\S]*?height: 16px;/,
    )
  })

  it('keeps the unread capsule clear of the bell and its label, including collapsed rail', () => {
    expect(railFinish).toMatch(
      /\.mist-unread-badge \{[\s\S]*?top: -9px;[\s\S]*?right: -7px;[\s\S]*?min-width: 16px;[\s\S]*?height: 16px;/,
    )
    expect(railFinish).toContain(".mist-unread-badge[data-digits='3']")
    expect(railFinish).toMatch(
      /\.mist-nav-icon\.size-full > \.mist-unread-badge \{\s*top: 3px;\s*right: 0;/,
    )
  })

  it('gives glass rail controls a quieter sheen and accent feedback on hover', () => {
    expect(railFinish).toContain(
      ".mist-workspace[data-glass-buttons='on'] .mist-rail-control:hover",
    )
    expect(railFinish).toContain('rgba(255, 255, 255, 0.105)')
    expect(railFinish).toContain(
      'background-color: color-mix(in srgb, var(--mist-accent) 9%, transparent);',
    )
    expect(railFinish).toMatch(
      /@media \(prefers-reduced-motion: reduce\) \{[\s\S]*?\.mist-rail-control,[\s\S]*?transition: none !important;/,
    )
  })

  it('keeps the rail seamless without a border or divider shadow', () => {
    const railRule = css.match(/^\.mist-nav-rail \{([\s\S]*?)^\}/m)?.[1] ?? ''
    expect(railRule).toContain('background: var(--mist-rail-bg);')
    expect(railRule).not.toMatch(/\bborder(?:-right|-image)?\s*:/)
    expect(railRule).not.toMatch(/\bbox-shadow\s*:/)
    expect(css).not.toContain('border-right: 1px solid var(--mist-hairline);')
    expect(css).toContain(".mist-nav-item[aria-current='page'] .mist-nav-label")
  })
})
