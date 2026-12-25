import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { Switch } from '@/components/ui/switch'
import { type FlatAppSettings, type HomeTab, type NavigationItemId } from '@/lib/app-settings'
import { type AppSettingsStoreState, useAppSettings, useShallow } from '@/lib/app-settings-store'

import {
  defaultsFor,
  Field,
  ResetSectionButton,
  SettingsPanel,
  SettingsSection,
} from './settings-dialog-ui'
import { SortableOrderList } from './sortable-order-list'

const LEFT_NAVIGATION_ITEMS = [
  { key: 'showExplore', label: '探索' },
  { key: 'showFavorites', label: '收藏' },
  { key: 'showHistory', label: '历史' },
  { key: 'showNotifications', label: '通知' },
  { key: 'showDMs', label: '私信' },
  { key: 'showProfile', label: '我的' },
  { key: 'showCompose', label: '发微博' },
] as const satisfies ReadonlyArray<{ key: keyof FlatAppSettings; label: string }>

const NAVIGATION_SETTING_KEYS = [
  ...LEFT_NAVIGATION_ITEMS.map((item) => item.key),
  'navigationItemOrder',
  'firstLoadRedirect',
] as const satisfies readonly (keyof FlatAppSettings)[]

const NAVIGATION_ITEM_LABELS: Record<NavigationItemId, string> = {
  home: '主页',
  groups: '分组',
  explore: '探索',
  favorites: '收藏',
  history: '历史',
  notifications: '通知',
  profile: '我的',
  compose: '发微博',
}

export function SettingsNavigationSection({
  updateSettings,
}: {
  updateSettings: AppSettingsStoreState['updateSettings']
}) {
  const settings = useAppSettings(
    useShallow((state) => ({
      showExplore: state.navigation.showExplore,
      showFavorites: state.navigation.showFavorites,
      showHistory: state.navigation.showHistory,
      showNotifications: state.navigation.showNotifications,
      showDMs: state.navigation.showDMs,
      showProfile: state.navigation.showProfile,
      showCompose: state.navigation.showCompose,
      navigationItemOrder: state.navigation.navigationItemOrder,
      firstLoadRedirect: state.home.firstLoadRedirect,
    })),
  )

  function updateBooleanSetting(key: keyof FlatAppSettings, checked: boolean) {
    void updateSettings({ navigation: { [key]: checked } } as never)
  }

  return (
    <div className="flex flex-col">
      <SettingsPanel>
        <SettingsSection title="首次打开">
          <Field label="首页默认时间线" description="仅在新打开微博首页时生效">
            <Select
              value={settings.firstLoadRedirect}
              onValueChange={(value) =>
                void updateSettings({
                  home: { firstLoadRedirect: value as HomeTab },
                })
              }
            >
              <SelectTrigger className="w-36" aria-label="首页默认时间线">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectGroup>
                  <SelectItem value="for-you">推荐</SelectItem>
                  <SelectItem value="following">我关注的</SelectItem>
                  <SelectItem value="special-follow">特别关注</SelectItem>
                  <SelectItem value="friend-circle">朋友圈</SelectItem>
                </SelectGroup>
              </SelectContent>
            </Select>
          </Field>
        </SettingsSection>

        <SettingsSection title="左侧导航" description="主页和设置入口始终保留。">
          {LEFT_NAVIGATION_ITEMS.map((item) => (
            <Field key={item.key} label={item.label}>
              <Switch
                aria-label={`显示${item.label}`}
                checked={settings[item.key]}
                onCheckedChange={(checked) => updateBooleanSetting(item.key, checked)}
              />
            </Field>
          ))}
        </SettingsSection>

        <SettingsSection
          title="左侧导航顺序"
          description="按住拖动柄调整左侧栏目顺序；隐藏的栏目不会出现在侧栏，但会保留在这里。"
        >
          <SortableOrderList
            ariaLabel="左侧导航顺序"
            items={settings.navigationItemOrder.map((id) => ({
              id,
              label: NAVIGATION_ITEM_LABELS[id],
            }))}
            onReorder={(nextOrder) =>
              void updateSettings({
                navigation: { navigationItemOrder: nextOrder as NavigationItemId[] },
              })
            }
          />
        </SettingsSection>

        <ResetSectionButton
          label="导航布局"
          keys={NAVIGATION_SETTING_KEYS}
          onReset={() => void updateSettings(defaultsFor(NAVIGATION_SETTING_KEYS))}
        />
      </SettingsPanel>
    </div>
  )
}
