import { DEFAULT_APP_SETTINGS, normalizeAppSettings, type AppSettings } from '@/lib/app-settings'

export const SETTINGS_BACKUP_FORMAT = 'mist-settings-backup'
export const SETTINGS_BACKUP_VERSION = 1

export interface SettingsBackupFile {
  format: typeof SETTINGS_BACKUP_FORMAT
  version: typeof SETTINGS_BACKUP_VERSION
  exportedAt: string
  settings: AppSettings
}

/** Only keep persisted groups: store actions and transient flags never enter the file. */
export function settingsSnapshot(settings: Partial<AppSettings>): AppSettings {
  return normalizeAppSettings({ ...DEFAULT_APP_SETTINGS, ...settings })
}

export function serializeSettingsBackup(
  settings: Partial<AppSettings>,
  now: Date = new Date(),
): string {
  const backup: SettingsBackupFile = {
    format: SETTINGS_BACKUP_FORMAT,
    version: SETTINGS_BACKUP_VERSION,
    exportedAt: now.toISOString(),
    settings: settingsSnapshot(settings),
  }
  return `${JSON.stringify(backup, null, 2)}\n`
}

export function parseSettingsBackup(text: string): AppSettings {
  let raw: unknown
  try {
    raw = JSON.parse(text)
  } catch {
    throw new Error('这不是有效的 Mist 配置文件')
  }
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    throw new Error('配置文件内容不完整')
  }
  const file = raw as Partial<SettingsBackupFile>
  if (file.format !== SETTINGS_BACKUP_FORMAT || file.version !== SETTINGS_BACKUP_VERSION) {
    throw new Error('不支持的配置文件格式或版本')
  }
  if (!file.settings || typeof file.settings !== 'object' || Array.isArray(file.settings)) {
    throw new Error('配置文件缺少设置内容')
  }
  // Unknown fields are ignored and invalid values fall back to defaults instead of
  // letting an imported file leave the extension in a half-broken state.
  return normalizeAppSettings(file.settings)
}

export function settingsBackupFilename(now: Date = new Date()): string {
  const stamp = now.toISOString().slice(0, 19).replace(/[:T]/g, '-')
  return `mist-settings-${stamp}.json`
}
