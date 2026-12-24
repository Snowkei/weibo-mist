import { describe, expect, it } from 'vitest'

import { checkMistUpdate, compareSemver, parseLatestRelease } from '@/lib/extension-update'

const releasePayload = {
  tag_name: 'v3.5.0',
  body: '内联互动与更新中心',
  html_url: 'https://github.com/Snowkei/weibo-mist/releases/tag/v3.5.0',
  published_at: '2026-12-24T12:00:00Z',
  assets: [
    {
      name: 'mist-weibo-3.5.0-chrome.zip',
      browser_download_url:
        'https://github.com/Snowkei/weibo-mist/releases/download/v3.5.0/mist-weibo-3.5.0-chrome.zip',
    },
    {
      name: 'mist-weibo-3.5.0-firefox.zip',
      browser_download_url: 'https://example.com/firefox.zip',
    },
  ],
}

describe('extension update helpers', () => {
  it('compares numeric semver values and leading v', () => {
    expect(compareSemver('3.5.0', '3.4.0')).toBe(1)
    expect(compareSemver('v3.5.0', '3.5')).toBe(0)
    expect(compareSemver('3.4.9', '3.5.0')).toBe(-1)
    expect(compareSemver('v4.0.0-beta.1', '3.9.9')).toBe(1)
  })

  it('selects the Chrome package and exposes release notes', () => {
    const release = parseLatestRelease(releasePayload)
    expect(release.version).toBe('3.5.0')
    expect(release.assetName).toBe('mist-weibo-3.5.0-chrome.zip')
    expect(release.assetUrl).toContain('/download/v3.5.0/')
    expect(release.notes).toBe('内联互动与更新中心')
  })

  it('reports available and up-to-date states', async () => {
    const fetchMock = (async () =>
      new Response(JSON.stringify(releasePayload), { status: 200 })) as typeof fetch
    expect((await checkMistUpdate('3.4.0', fetchMock)).hasUpdate).toBe(true)
    expect((await checkMistUpdate('3.5.0', fetchMock)).hasUpdate).toBe(false)
  })

  it('rejects malformed release data', () => {
    expect(() => parseLatestRelease({ tag_name: '' })).toThrow('未找到有效的版本号')
  })
})
