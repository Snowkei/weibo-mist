import { describe, expect, it } from 'vitest'

import { checkMistUpdate, compareSemver, parseLatestReleaseFeed } from '@/lib/extension-update'

const atomFeed = `<?xml version="1.0" encoding="UTF-8"?>
<feed xmlns="http://www.w3.org/2005/Atom">
  <title>Release notes from weibo-mist</title>
  <entry>
    <id>tag:github.com,2008:Repository/123/v3.5.0</id>
    <updated>2026-12-24T12:56:21Z</updated>
    <link rel="alternate" type="text/html" href="https://github.com/Snowkei/weibo-mist/releases/tag/v3.5.0"/>
    <title>Mist 3.5.0 — 内联互动与更新中心</title>
    <content type="html">&lt;h2&gt;3.5.0&lt;/h2&gt;&lt;ul&gt;&lt;li&gt;内联互动与&lt;strong&gt;更新中心&lt;/strong&gt;&lt;/li&gt;&lt;li&gt;话题参与&lt;/li&gt;&lt;/ul&gt;</content>
  </entry>
</feed>`

describe('extension update helpers', () => {
  it('compares numeric semver values and leading v', () => {
    expect(compareSemver('3.5.0', '3.4.0')).toBe(1)
    expect(compareSemver('v3.5.0', '3.5')).toBe(0)
    expect(compareSemver('3.4.9', '3.5.0')).toBe(-1)
    expect(compareSemver('v4.0.0-beta.1', '3.9.9')).toBe(1)
  })

  it('reads the latest version and notes from the rate-limit-free releases Atom feed', () => {
    const release = parseLatestReleaseFeed(atomFeed)
    expect(release.version).toBe('3.5.0')
    expect(release.tag).toBe('v3.5.0')
    expect(release.assetName).toBe('mist-weibo-3.5.0-chrome.zip')
    expect(release.assetUrl).toBe(
      'https://github.com/Snowkei/weibo-mist/releases/download/v3.5.0/mist-weibo-3.5.0-chrome.zip',
    )
    expect(release.notes).toContain('内联互动与更新中心')
    expect(release.notes).not.toContain('<strong>')
  })

  it('reports update availability from the feed without calling the rate-limited API', async () => {
    let requested = ''
    const fetchMock = (async (input: RequestInfo | URL) => {
      requested = String(input)
      return new Response(atomFeed, {
        status: 200,
        headers: { 'Content-Type': 'application/atom+xml' },
      })
    }) as typeof fetch
    const older = await checkMistUpdate('3.4.0', fetchMock)
    expect(older.hasUpdate).toBe(true)
    expect(older.release.notes).toContain('话题参与')
    expect((await checkMistUpdate('3.5.0', fetchMock)).hasUpdate).toBe(false)
    expect(requested).toContain('github.com/Snowkei/weibo-mist/releases.atom')
    expect(requested).not.toContain('api.github.com')
  })

  it('rejects malformed feeds', () => {
    expect(() => parseLatestReleaseFeed('<feed><entry><id>bad</id></entry></feed>')).toThrow(
      '未找到有效的版本号',
    )
    expect(() => parseLatestReleaseFeed('not xml')).toThrow()
  })
})
