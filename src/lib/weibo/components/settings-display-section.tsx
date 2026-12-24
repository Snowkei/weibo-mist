import { useState } from 'react'

import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from '@/components/ui/alert-dialog'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { Switch } from '@/components/ui/switch'
import {
  BACKGROUND_PRESETS,
  clampColumnWidth,
  CUSTOM_COLUMN_WIDTH_MIN,
  type FlatAppSettings,
  type BackgroundPreset,
  type ColumnWidth,
  type MotionPreference,
} from '@/lib/app-settings'
import { type AppSettingsStoreState, useAppSettings, useShallow } from '@/lib/app-settings-store'
import { useWorkspace } from '@/lib/weibo/workspace/workspace-store'

import {
  defaultsFor,
  Field,
  OptionPills,
  ResetSectionButton,
  SettingsPanel,
} from './settings-dialog-ui'

const DISPLAY_SETTING_KEYS = [
  'columnWidth',
  'customColumnWidth',
  'motionPreference',
  'darkModeImageDim',
  'glassButtons',
  'backgroundPreset',
  'backgroundImageUrl',
  'backgroundIntensity',
] as const satisfies readonly (keyof FlatAppSettings)[]

const WIDTH_OPTIONS = [
  { value: 'narrower', label: '更窄' },
  { value: 'narrow', label: '窄' },
  { value: 'standard', label: '标准' },
  { value: 'wide', label: '宽' },
  { value: 'wider', label: '更宽' },
  { value: 'custom', label: '自定义' },
] as const

function CustomColumnWidthInput({
  label,
  value,
  onCommit,
}: {
  label: string
  value: number
  onCommit: (value: number) => void
}) {
  const [draft, setDraft] = useState<string | null>(null)
  const shown = draft ?? String(value)

  const commit = () => {
    const numeric = Number(shown)
    setDraft(null)
    if (!Number.isFinite(numeric)) return
    const next = clampColumnWidth(numeric)
    if (next !== value) onCommit(next)
  }

  return (
    <div className="flex items-center gap-1.5">
      <Input
        type="number"
        inputMode="numeric"
        min={CUSTOM_COLUMN_WIDTH_MIN}
        step={1}
        aria-label={label}
        value={shown}
        className="w-24 font-mono tabular-nums"
        onChange={(event) => setDraft(event.target.value)}
        onBlur={commit}
        onKeyDown={(event) => {
          if (event.key === 'Enter') {
            event.currentTarget.blur()
          }
        }}
      />
      <span className="text-muted-foreground text-xs">px</span>
    </div>
  )
}

function WidthControl({
  label,
  description,
  value,
  customValue,
  customLabel,
  onValueChange,
  onCustomValueChange,
}: {
  label: string
  description: string
  value: string
  customValue: number
  customLabel: string
  onValueChange: (value: string) => void
  onCustomValueChange: (value: number) => void
}) {
  return (
    <Field label={label} description={description}>
      <div className="flex min-w-0 items-center justify-end gap-2">
        <Select value={value} onValueChange={onValueChange}>
          <SelectTrigger className="w-fit" aria-label={label}>
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectGroup>
              {WIDTH_OPTIONS.map((option) => (
                <SelectItem key={option.value} value={option.value}>
                  {option.label}
                </SelectItem>
              ))}
            </SelectGroup>
          </SelectContent>
        </Select>
        {value === 'custom' ? (
          <CustomColumnWidthInput
            label={customLabel}
            value={customValue}
            onCommit={onCustomValueChange}
          />
        ) : null}
      </div>
    </Field>
  )
}

function BackgroundImageInput({
  value,
  onCommit,
}: {
  value: string
  onCommit: (value: string) => void
}) {
  const [draft, setDraft] = useState<string | null>(null)
  return (
    <Input
      type="url"
      aria-label="自定义背景图片地址"
      placeholder="https://…/wallpaper.jpg"
      className="w-64"
      value={draft ?? value}
      onChange={(event) => setDraft(event.target.value)}
      onBlur={() => {
        const next = (draft ?? value).trim()
        setDraft(null)
        if (next !== value) onCommit(next)
      }}
      onKeyDown={(event) => {
        if (event.key === 'Enter') event.currentTarget.blur()
      }}
    />
  )
}

export function SettingsDisplaySection({
  updateSettings,
}: {
  updateSettings: AppSettingsStoreState['updateSettings']
}) {
  const settings = useAppSettings(
    useShallow((state) => ({
      columnWidth: state.navigation.columnWidth,
      customColumnWidth: state.navigation.customColumnWidth,
      motionPreference: state.appearance.motionPreference,
      darkModeImageDim: state.appearance.darkModeImageDim,
      glassButtons: state.appearance.glassButtons,
      backgroundPreset: state.appearance.backgroundPreset,
      backgroundImageUrl: state.appearance.backgroundImageUrl,
      backgroundIntensity: state.appearance.backgroundIntensity,
    })),
  )
  const hasCustomColumnWidths = useWorkspace(
    (state) =>
      state.auxiliaryColumns.some((column) => column.width !== undefined) ||
      Object.keys(state.columnWidths).length > 0,
  )
  const resetColumnWidths = useWorkspace((state) => state.resetColumnWidths)
  return (
    <div className="flex flex-col">
      <SettingsPanel>
        <WidthControl
          label="列宽度"
          description="调整每一列的宽度"
          value={settings.columnWidth}
          customValue={settings.customColumnWidth}
          customLabel="自定义列宽度"
          onValueChange={(value) =>
            void updateSettings({
              navigation: { columnWidth: value as ColumnWidth },
            })
          }
          onCustomValueChange={(value) =>
            void updateSettings({
              navigation: { customColumnWidth: value },
            })
          }
        />

        <Field label="重置列宽" description="忘记拖动调整过的列宽，改用上面的列宽度">
          <AlertDialog>
            <AlertDialogTrigger asChild>
              <Button type="button" variant="outline" size="sm" disabled={!hasCustomColumnWidths}>
                重置
              </Button>
            </AlertDialogTrigger>
            <AlertDialogContent>
              <AlertDialogHeader>
                <AlertDialogTitle>重置列宽度？</AlertDialogTitle>
                <AlertDialogDescription>
                  拖动调整过的列宽会被忘记，所有列改用当前的列宽度设置。
                </AlertDialogDescription>
              </AlertDialogHeader>
              <AlertDialogFooter>
                <AlertDialogCancel>取消</AlertDialogCancel>
                <AlertDialogAction onClick={() => void resetColumnWidths()}>重置</AlertDialogAction>
              </AlertDialogFooter>
            </AlertDialogContent>
          </AlertDialog>
        </Field>

        <Field label="动态效果" description="控制 Mist 动画是否跟随系统的减少动态效果设置">
          <OptionPills
            label="动态效果"
            value={settings.motionPreference}
            options={[
              { value: 'system', label: '跟随系统' },
              { value: 'full', label: '完整' },
              { value: 'reduced', label: '减少' },
            ]}
            onChange={(value) =>
              void updateSettings({
                appearance: { motionPreference: value as MotionPreference },
              })
            }
          />
        </Field>

        <Field label="暗色模式降低图片亮度" description="降低卡片缩略图亮度，打开原图后恢复正常">
          <Switch
            aria-label="暗色模式降低图片亮度"
            checked={settings.darkModeImageDim}
            onCheckedChange={(checked) =>
              void updateSettings({
                appearance: { darkModeImageDim: checked },
              })
            }
          />
        </Field>

        <Field label="iOS 27 液态玻璃按钮" description="为按钮叠加半透明材质、高光与背景模糊">
          <Switch
            aria-label="iOS 27 液态玻璃按钮"
            checked={settings.glassButtons}
            onCheckedChange={(checked) =>
              void updateSettings({ appearance: { glassButtons: checked } })
            }
          />
        </Field>

        <Field label="个性化背景" description="为整个信息流选择一套柔和的光感背景">
          <OptionPills
            label="个性化背景"
            value={settings.backgroundPreset}
            options={BACKGROUND_PRESETS.map((preset) => ({
              value: preset.value,
              label: preset.label,
            }))}
            onChange={(value) =>
              void updateSettings({ appearance: { backgroundPreset: value as BackgroundPreset } })
            }
          />
        </Field>

        <Field label="自定义背景图" description="填入 https 图片地址；留空使用上面的预设背景">
          <BackgroundImageInput
            value={settings.backgroundImageUrl}
            onCommit={(value) => void updateSettings({ appearance: { backgroundImageUrl: value } })}
          />
        </Field>

        <Field label="背景强度" description="控制个性化背景的显隐程度，0 为隐藏">
          <div className="flex items-center gap-3">
            <input
              type="range"
              min={0}
              max={100}
              step={1}
              aria-label="背景强度"
              value={settings.backgroundIntensity}
              onChange={(event) =>
                void updateSettings({
                  appearance: { backgroundIntensity: Number(event.target.value) },
                })
              }
              className="accent-primary w-36"
            />
            <output className="text-muted-foreground w-10 text-right font-mono text-xs tabular-nums">
              {settings.backgroundIntensity}%
            </output>
          </div>
        </Field>

        <ResetSectionButton
          label="显示"
          keys={DISPLAY_SETTING_KEYS}
          onReset={() => void updateSettings(defaultsFor(DISPLAY_SETTING_KEYS))}
        />
      </SettingsPanel>
    </div>
  )
}
