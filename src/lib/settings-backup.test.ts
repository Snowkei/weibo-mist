import { describe, expect, it } from 'vitest'

import { DEFAULT_APP_SETTINGS } from '@/lib/app-settings'
import {
  SETTINGS_BACKUP_FORMAT,
  SETTINGS_BACKUP_VERSION,
  parseSettingsBackup,
  serializeSettingsBackup,
  settingsBackupFilename,
  settingsSnapshot,
} from '@/lib/settings-backup'

describe('settings backup', () => {
  it('round-trips every persisted settings group with a versioned envelope', () => {
    const custom = {
      ...DEFAULT_APP_SETTINGS,
      appearance: { ...DEFAULT_APP_SETTINGS.appearance, theme: 'dark' as const },
      navigation: {
        ...DEFAULT_APP_SETTINGS.navigation,
        sidebarCollapsed: true,
        customColumnWidth: 520,
      },
      feed: { ...DEFAULT_APP_SETTINGS.feed, detailOriginalComposer: false },
      home: {
        ...DEFAULT_APP_SETTINGS.home,
        homeGroupOrder: ['tab:following', 'tab:for-you'],
        homeHiddenGroups: ['tab:friend-circle'],
      },
      tabs: {
        exploreGroupOrder: ['4378092220776854', '102803'],
        savedListOrder: ['liked', 'favorites'] as ('favorites' | 'liked')[],
      },
    }
    const serialized = serializeSettingsBackup(custom, new Date('2026-12-24T12:00:00.000Z'))
    const parsed = JSON.parse(serialized)

    expect(parsed).toMatchObject({
      format: SETTINGS_BACKUP_FORMAT,
      version: SETTINGS_BACKUP_VERSION,
      exportedAt: '2026-12-24T12:00:00.000Z',
    })
    expect(parsed.settings).not.toHaveProperty('isHydrated')
    expect(parsed.settings).not.toHaveProperty('updateSettings')
    expect(parseSettingsBackup(serialized)).toEqual(settingsSnapshot(custom))
    expect(parseSettingsBackup(serialized).feed.detailOriginalComposer).toBe(false)
    expect(parseSettingsBackup(serialized).home.homeGroupOrder).toEqual([
      'tab:following',
      'tab:for-you',
    ])
    expect(parseSettingsBackup(serialized).tabs).toEqual({
      exploreGroupOrder: ['4378092220776854', '102803'],
      savedListOrder: ['liked', 'favorites'],
    })
  })

  it.each([
    ['not-json', '不是有效的', '这不是有效的 Mist 配置文件'],
    ['[]', '内容不完整', '配置文件内容不完整'],
    [
      JSON.stringify({ format: 'weibo-other', version: 1, settings: {} }),
      '格式',
      '不支持的配置文件格式或版本',
    ],
    [
      JSON.stringify({ format: 'mist-settings-backup', version: 99, settings: {} }),
      '版本',
      '不支持的配置文件格式或版本',
    ],
    [
      JSON.stringify({ format: 'mist-settings-backup', version: 1 }),
      '缺少设置',
      '配置文件缺少设置内容',
    ],
  ])('rejects malformed backup: %s', (text, _label, message) => {
    expect(() => parseSettingsBackup(text)).toThrow(message)
  })

  it('falls back invalid fields to defaults without losing valid groups', () => {
    const parsed = parseSettingsBackup(
      JSON.stringify({
        format: SETTINGS_BACKUP_FORMAT,
        version: SETTINGS_BACKUP_VERSION,
        settings: {
          appearance: { theme: 'invalid' },
          feed: { detailOriginalComposer: 'yes', feedInteractionMode: 'weibo' },
          home: { homeGroupOrder: ['tab:following', 42], homeHiddenGroups: ['tab:for-you'] },
          tabs: {
            exploreGroupOrder: ['102803', 'invalid gid', 42],
            savedListOrder: ['liked', 'removed-tab'],
          },
        },
      }),
    )

    expect(parsed.appearance.theme).toBe(DEFAULT_APP_SETTINGS.appearance.theme)
    expect(parsed.feed.detailOriginalComposer).toBe(
      DEFAULT_APP_SETTINGS.feed.detailOriginalComposer,
    )
    expect(parsed.feed.feedInteractionMode).toBe('weibo')
    expect(parsed.home.homeGroupOrder).toEqual(['tab:following'])
    expect(parsed.home.homeHiddenGroups).toEqual(['tab:for-you'])
    expect(parsed.tabs.exploreGroupOrder).toEqual(['102803'])
    expect(parsed.tabs.savedListOrder).toEqual(['liked', 'favorites'])
  })

  it('旧备份缺少 tabs 时恢复为默认顺序', () => {
    const parsed = parseSettingsBackup(
      JSON.stringify({
        format: SETTINGS_BACKUP_FORMAT,
        version: SETTINGS_BACKUP_VERSION,
        settings: { appearance: { theme: 'dark' } },
      }),
    )

    expect(parsed.tabs).toEqual(DEFAULT_APP_SETTINGS.tabs)
    expect(parsed.tabs).toEqual({
      exploreGroupOrder: [],
      savedListOrder: ['favorites', 'liked'],
    })
  })

  it('builds a filesystem-safe timestamped filename', () => {
    expect(settingsBackupFilename(new Date('2026-12-24T12:34:56.000Z'))).toBe(
      'mist-settings-2026-12-24-12-34-56.json',
    )
  })
})
