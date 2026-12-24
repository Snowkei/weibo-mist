export const MIST_REPO = 'Snowkei/weibo-mist'
export const MIST_RELEASES_URL = `https://github.com/${MIST_REPO}/releases`
export const MIST_LATEST_RELEASE_API = `https://api.github.com/repos/${MIST_REPO}/releases/latest`
/** Public Atom feed has no unauthenticated GitHub API quota. */
export const MIST_RELEASES_FEED_URL = `https://github.com/${MIST_REPO}/releases.atom`

export interface MistReleaseInfo {
  version: string
  tag: string
  notes: string
  htmlUrl: string
  publishedAt: string | null
  assetUrl: string | null
  assetName: string | null
}

export interface MistUpdateStatus {
  current: string
  latest: string
  hasUpdate: boolean
  release: MistReleaseInfo
}

/** Compare dotted numeric versions; a leading `v` and a `-prerelease` suffix are tolerated. */
export function compareSemver(left: string, right: string): number {
  const parse = (value: string) =>
    value
      .trim()
      .replace(/^v/i, '')
      .split('-')[0]!
      .split('.')
      .map((part) => Number.parseInt(part, 10) || 0)
  const a = parse(left)
  const b = parse(right)
  for (let i = 0; i < Math.max(a.length, b.length); i += 1) {
    const delta = (a[i] ?? 0) - (b[i] ?? 0)
    if (delta !== 0) return delta > 0 ? 1 : -1
  }
  return 0
}

export function parseLatestRelease(payload: unknown): MistReleaseInfo {
  if (!payload || typeof payload !== 'object') throw new Error('更新服务返回了无法识别的数据')
  const data = payload as Record<string, unknown>
  const tag = typeof data.tag_name === 'string' ? data.tag_name.trim() : ''
  const version = tag.replace(/^v/i, '')
  if (!version || !/^\d+(\.\d+)*/.test(version)) throw new Error('未找到有效的版本号')
  const assets = Array.isArray(data.assets) ? data.assets : []
  const zip =
    assets.find(
      (asset) =>
        asset &&
        typeof asset === 'object' &&
        typeof (asset as Record<string, unknown>).name === 'string' &&
        /-chrome\.zip$/i.test((asset as Record<string, unknown>).name as string),
    ) ??
    assets.find(
      (asset) =>
        asset &&
        typeof asset === 'object' &&
        typeof (asset as Record<string, unknown>).name === 'string' &&
        /\.zip$/i.test((asset as Record<string, unknown>).name as string),
    )
  const zipRecord = zip && typeof zip === 'object' ? (zip as Record<string, unknown>) : null
  return {
    version,
    tag,
    notes: typeof data.body === 'string' ? data.body.trim() : '',
    htmlUrl: typeof data.html_url === 'string' ? data.html_url : MIST_RELEASES_URL,
    publishedAt: typeof data.published_at === 'string' ? data.published_at : null,
    assetName: typeof zipRecord?.name === 'string' ? zipRecord.name : null,
    assetUrl:
      typeof zipRecord?.browser_download_url === 'string' ? zipRecord.browser_download_url : null,
  }
}

/** Parse GitHub's public releases Atom feed, avoiding the 60/hour API quota. */
export function parseLatestReleaseFeed(xml: string): MistReleaseInfo {
  const documentNode = new DOMParser().parseFromString(xml, 'application/xml')
  const entry = documentNode.querySelector('feed > entry')
  if (!entry || documentNode.querySelector('parsererror'))
    throw new Error('更新服务返回了无法识别的数据')
  const link = entry.querySelector('link[rel="alternate"]')?.getAttribute('href') ?? ''
  const entryId = entry.querySelector('id')?.textContent ?? ''
  const tag = (
    link.match(/\/releases\/tag\/([^/?#]+)/)?.[1] ??
    entryId.split('/').pop() ??
    ''
  ).trim()
  const version = tag.replace(/^v/i, '')
  if (!version || !/^\d+(\.\d+)+/.test(version)) throw new Error('未找到有效的版本号')
  const rawContent = entry.querySelector('content')?.textContent ?? ''
  const contentDocument = new DOMParser().parseFromString(rawContent, 'text/html')
  const notes = Array.from(contentDocument.querySelectorAll('h2, h3, li, p'))
    .map((node) => {
      const text = node.textContent?.replace(/\s+/g, ' ').trim() ?? ''
      if (!text || text === version || text === tag) return ''
      return node.tagName === 'LI' ? `• ${text}` : text
    })
    .filter(Boolean)
    .join('\n')
  const assetName = `mist-weibo-${version}-chrome.zip`
  return {
    version,
    tag,
    notes,
    htmlUrl: link || `${MIST_RELEASES_URL}/tag/${encodeURIComponent(tag)}`,
    publishedAt: entry.querySelector('updated')?.textContent ?? null,
    assetName,
    assetUrl: `https://github.com/${MIST_REPO}/releases/download/${encodeURIComponent(tag)}/${assetName}`,
  }
}

export async function checkMistUpdate(
  current: string,
  fetchImpl: typeof fetch = fetch,
): Promise<MistUpdateStatus> {
  const response = await fetchImpl(MIST_RELEASES_FEED_URL, {
    headers: { Accept: 'application/atom+xml' },
    cache: 'no-store',
  })
  if (!response.ok) throw new Error(`检查更新失败（HTTP ${response.status}）`)
  const release = parseLatestReleaseFeed(await response.text())
  return {
    current,
    latest: release.version,
    hasUpdate: compareSemver(release.version, current) > 0,
    release,
  }
}
