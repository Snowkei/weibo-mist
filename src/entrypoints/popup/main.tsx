import { useEffect, useState } from 'react'
import { createRoot } from 'react-dom/client'

import { checkMistUpdate, MIST_RELEASES_URL, type MistUpdateStatus } from '@/lib/extension-update'

import './style.css'

const appVersion = browser.runtime.getManifest().version

function PopupApp() {
  const [state, setState] = useState<'checking' | 'ready' | 'error'>('checking')
  const [status, setStatus] = useState<MistUpdateStatus | null>(null)
  const [error, setError] = useState('')
  const [downloading, setDownloading] = useState(false)
  const [downloaded, setDownloaded] = useState('')

  async function check() {
    setState('checking')
    setError('')
    try {
      setStatus(await checkMistUpdate(appVersion))
      setState('ready')
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : '检查更新失败，请稍后再试')
      setState('error')
    }
  }

  useEffect(() => {
    let active = true
    void checkMistUpdate(appVersion)
      .then((result) => {
        if (!active) return
        setStatus(result)
        setState('ready')
      })
      .catch((cause: unknown) => {
        if (!active) return
        setError(cause instanceof Error ? cause.message : '检查更新失败，请稍后再试')
        setState('error')
      })
    return () => {
      active = false
    }
  }, [])

  async function downloadUpdate() {
    if (!status?.release.assetUrl) return
    setDownloading(true)
    setError('')
    try {
      const filename = `Mist-updates/${status.release.assetName ?? `mist-weibo-${status.latest}-chrome.zip`}`
      await browser.downloads.download({
        url: status.release.assetUrl,
        filename,
        conflictAction: 'overwrite',
        saveAs: false,
      })
      setDownloaded(filename)
      try {
        await browser.tabs.create({ url: `chrome://extensions/?id=${browser.runtime.id}` })
      } catch {
        /* user can open extensions page */
      }
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : '下载更新包失败')
    } finally {
      setDownloading(false)
    }
  }

  return (
    <main className="popup">
      <header className="hero">
        <div className="mark" aria-hidden="true">
          M
        </div>
        <div>
          <h1>Mist · 雾微博</h1>
          <div className="sub">安静、清晰的微博重构体验</div>
        </div>
      </header>
      <section className="card" aria-live="polite">
        <div className="row">
          <span className="label">当前版本</span>
          <span className="version">v{appVersion}</span>
        </div>
        {state === 'checking' ? <p className="status">正在检查更新…</p> : null}
        {state === 'error' ? <p className="status">{error || '检查更新失败，请稍后再试'}</p> : null}
        {state === 'ready' && status ? (
          status.hasUpdate ? (
            <>
              <div className="row" style={{ marginTop: 12 }}>
                <span className="pill">
                  <i className="dot" />
                  发现新版本
                </span>
                <span className="version">v{status.latest}</span>
              </div>
              <div className="notes">{status.release.notes || '包含体验优化与问题修复。'}</div>
              <button
                type="button"
                onClick={() => void downloadUpdate()}
                disabled={downloading || !status.release.assetUrl}
              >
                {downloading ? '正在获取更新…' : `下载 v${status.latest} 更新包`}
              </button>
              {downloaded ? (
                <p className="fine">
                  已保存到「下载 / {downloaded}
                  」并打开扩展管理。解压后覆盖原扩展目录，点击「重新加载」即可生效。
                </p>
              ) : null}
            </>
          ) : (
            <p className="status">
              <span className="pill">
                <i className="dot" />
                已是最新版本
              </span>
            </p>
          )
        ) : null}
        {state !== 'checking' ? (
          <button type="button" onClick={() => void check()} disabled={downloading}>
            {status?.hasUpdate ? '重新检查' : '检查更新'}
          </button>
        ) : null}
        <div className="link">
          <a href={MIST_RELEASES_URL} target="_blank" rel="noreferrer">
            查看发布记录
          </a>
        </div>
      </section>
      <p className="fine">
        扩展由微博官方登录态驱动，Mist 不保存密码。更新检查只读取 GitHub 公开版本信息。
      </p>
    </main>
  )
}

createRoot(document.getElementById('root')!).render(<PopupApp />)
