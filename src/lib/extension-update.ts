export const MIST_REPO = 'Snowkei/weibo-mist'
export const MIST_RELEASES_URL = `https://github.com/${MIST_REPO}/releases`
export const MIST_LATEST_RELEASE_API = `https://api.github.com/repos/${MIST_REPO}/releases/latest`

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

export async function checkMistUpdate(
  current: string,
  fetchImpl: typeof fetch = fetch,
): Promise<MistUpdateStatus> {
  const response = await fetchImpl(MIST_LATEST_RELEASE_API, {
    headers: { Accept: 'application/vnd.github+json' },
    cache: 'no-store',
  })
  if (!response.ok) {
    if (response.status === 403) throw new Error('GitHub 请求次数受限，请稍后再试')
    throw new Error(`检查更新失败（HTTP ${response.status}）`)
  }
  const release = parseLatestRelease(await response.json())
  return {
    current,
    latest: release.version,
    hasUpdate: compareSemver(release.version, current) > 0,
    release,
  }
}
