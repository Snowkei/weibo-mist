import { Download, RotateCcw, Upload } from 'lucide-react'
import { useRef, useState } from 'react'
import { toast } from 'sonner'

import { Button } from '@/components/ui/button'
import { getAppSettingsStore, useAppSettings } from '@/lib/app-settings-store'
import {
  parseSettingsBackup,
  serializeSettingsBackup,
  settingsBackupFilename,
} from '@/lib/settings-backup'

import { Field, SettingsPanel, SettingsSection } from './settings-dialog-ui'

/** 导出/恢复全部 Mist 本地配置（包含主题、字体、导航、分组、互动与扩展设置）。 */
export function SettingsBackupSection() {
  const replaceSettings = useAppSettings((state) => state.replaceSettings)
  const importInputRef = useRef<HTMLInputElement>(null)
  const [busy, setBusy] = useState<'export' | 'import' | null>(null)

  function handleExport() {
    try {
      setBusy('export')
      const json = serializeSettingsBackup(getAppSettingsStore().getState())
      const url = URL.createObjectURL(new Blob([json], { type: 'application/json' }))
      const anchor = document.createElement('a')
      anchor.href = url
      anchor.download = settingsBackupFilename()
      document.body.appendChild(anchor)
      anchor.click()
      anchor.remove()
      URL.revokeObjectURL(url)
      toast.success('配置备份已导出')
    } catch {
      toast.error('导出配置失败，请稍后再试')
    } finally {
      setBusy(null)
    }
  }

  async function handleImport(file: File) {
    try {
      setBusy('import')
      if (file.size > 2 * 1024 * 1024) throw new Error('配置文件过大（最多 2 MB）')
      const text = await file.text()
      const settings = parseSettingsBackup(text)
      await replaceSettings(settings)
      toast.success('配置已恢复，所有页面立即生效')
    } catch (error) {
      toast.error(error instanceof Error ? error.message : '恢复配置失败')
    } finally {
      setBusy(null)
    }
  }

  return (
    <SettingsPanel>
      <SettingsSection
        title="备份与恢复"
        description="把 Mist 的设置导出为一个 JSON 文件；换电脑或重装后可一键恢复。API 密钥也会包含在内，请妥善保管备份。"
      >
        <Field
          label="导出全部配置"
          description="主题、字体、导航与分组、信息流、媒体、操作及扩展设置"
        >
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={busy !== null}
            onClick={handleExport}
          >
            <Download aria-hidden="true" data-icon="inline-start" />
            导出备份
          </Button>
        </Field>
        <Field label="从备份文件恢复" description="选择之前导出的 JSON；当前全部设置会被替换">
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={busy !== null}
            onClick={() => importInputRef.current?.click()}
          >
            <Upload aria-hidden="true" data-icon="inline-start" />
            {busy === 'import' ? '正在恢复…' : '选择备份文件'}
          </Button>
          <input
            ref={importInputRef}
            type="file"
            accept="application/json,.json"
            hidden
            aria-label="选择 Mist 配置文件"
            onChange={(event) => {
              const file = event.target.files?.[0]
              event.target.value = ''
              if (file) void handleImport(file)
            }}
          />
        </Field>
      </SettingsSection>
      <p className="text-muted-foreground flex items-start gap-2 py-3 text-xs leading-relaxed">
        <RotateCcw aria-hidden="true" className="mt-0.5 size-3.5 shrink-0" />
        恢复是整份替换：旧备份里没有的新选项会回到默认值，不会改动微博原站的任何数据。
      </p>
    </SettingsPanel>
  )
}
