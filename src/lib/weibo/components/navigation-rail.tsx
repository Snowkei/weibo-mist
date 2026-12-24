import { useMediaQuery } from '@reactuses/core'
import { useQuery } from '@tanstack/react-query'
import { cn } from 'cn'
import {
  ChevronsLeftIcon,
  ChevronsRightIcon,
  FolderHeart,
  HeartHandshake,
  Pencil,
  SlidersHorizontal,
  Sparkles,
  Star,
  UsersRound,
  Zap,
} from 'lucide-react'
import { motion, useReducedMotion } from 'motion/react'
import { useMemo, useState } from 'react'
import { Link } from 'react-router'

import { MistMark } from '@/components/mist-mark'
import { BellIcon } from '@/components/ui/bell'
import { BookmarkIcon } from '@/components/ui/bookmark'
import { Button, buttonVariants } from '@/components/ui/button'
import { CogIcon } from '@/components/ui/cog'
import { CompassIcon } from '@/components/ui/compass'
import { HistoryIcon } from '@/components/ui/history'
import { HomeIcon } from '@/components/ui/home'
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '@/components/ui/tooltip'
import { UserIcon } from '@/components/ui/user'
import { ZapOffIcon } from '@/components/ui/zap-off'
import type { AppTheme, HomeTab } from '@/lib/app-settings'
import { useAppSettings, useShallow } from '@/lib/app-settings-store'
import { HomeGroupDialog } from '@/lib/weibo/components/home-group-dialog'
import { RailControl } from '@/lib/weibo/components/rail-control'
import { ThemeModeToggle } from '@/lib/weibo/components/theme-mode-toggle'
import { UnreadBadge } from '@/lib/weibo/components/unread-badge'
import {
  followGroupsQueryOptions,
  hasDmBadge,
  hasNotificationBadge,
  unreadNotificationsQueryOptions,
} from '@/lib/weibo/data/weibo-data'
import { activeHomeTabKey, resolveHomeGroupTabs } from '@/lib/weibo/home-group-tabs'
import { getCurrentUserUid } from '@/lib/weibo/platform/current-user'
import type { WeiboPageDescriptor } from '@/lib/weibo/route/page-descriptor'

const railEase = [0.23, 1, 0.32, 1] as const

function NavButton({
  children,
  label,
  ariaLabel,
  showLabel,
  isActive,
  onClick,
  href,
  to,
  isExternal,
  variant,
  unreadCount = 0,
  disabled,
  pressable = false,
}: {
  children: React.ReactNode
  label: React.ReactNode
  ariaLabel: string
  showLabel: boolean
  isActive?: boolean
  onClick?: () => void
  href?: string
  to?: string
  isExternal?: boolean
  variant?: React.ComponentProps<typeof Button>['variant']
  unreadCount?: number
  disabled?: boolean
  pressable?: boolean
}) {
  const shouldReduceMotion = useReducedMotion()
  const hasUnread = Number.isFinite(unreadCount) && unreadCount > 0
  const accessibleLabel = hasUnread ? `${ariaLabel}，有未读` : ariaLabel
  const size = showLabel ? 'default' : 'icon'
  const sharedClassName = cn(
    'mist-nav-item relative isolate h-11 gap-3 rounded-full',
    showLabel ? 'w-full justify-start px-3.5 text-[15px] font-medium' : 'size-11',
    variant === 'default' && 'mist-primary-action',
    isActive && 'text-foreground font-semibold',
    pressable && 'active:scale-[0.96]',
  )
  const content = (
    <>
      {isActive ? (
        <motion.span
          aria-hidden="true"
          className="mist-nav-active-pill pointer-events-none absolute inset-0 z-0 rounded-full"
          layoutId="mist-nav-active-pill"
          transition={
            shouldReduceMotion
              ? { duration: 0 }
              : { type: 'spring', stiffness: 420, damping: 34, mass: 0.72 }
          }
        />
      ) : null}
      <span
        className={cn(
          'mist-nav-icon relative z-[1] inline-flex shrink-0 items-center justify-center',
          showLabel ? 'size-5' : 'size-full',
        )}
      >
        {children}
        <UnreadBadge count={unreadCount} />
      </span>
      {showLabel ? <NavLabel label={label} /> : null}
    </>
  )
  const linkProps = {
    'aria-label': hasUnread || disabled || !showLabel ? accessibleLabel : undefined,
    'aria-current': isActive ? ('page' as const) : undefined,
  }

  const button = href ? (
    <a
      href={href}
      target={isExternal ? '_blank' : undefined}
      rel={isExternal ? 'noopener noreferrer' : undefined}
      {...linkProps}
      className={cn(buttonVariants({ variant: variant ?? 'ghost', size }), sharedClassName)}
      onClick={onClick}
    >
      {content}
    </a>
  ) : to && !disabled ? (
    <Link
      to={to}
      {...linkProps}
      className={cn(buttonVariants({ variant: variant ?? 'ghost', size }), sharedClassName)}
      onClick={onClick}
    >
      {content}
    </Link>
  ) : (
    <Button
      type="button"
      variant={variant ?? 'ghost'}
      aria-label={hasUnread || disabled || !showLabel ? accessibleLabel : undefined}
      aria-current={isActive ? 'page' : undefined}
      className={sharedClassName}
      onClick={onClick}
      size={size}
      disabled={disabled}
      static={!pressable}
    >
      {content}
    </Button>
  )

  return showLabel ? (
    button
  ) : (
    <Tooltip>
      <TooltipTrigger asChild>{button}</TooltipTrigger>
      <TooltipContent side="right">{label}</TooltipContent>
    </Tooltip>
  )
}

function NavLabel({ label }: { label: React.ReactNode }) {
  const shouldReduceMotion = useReducedMotion()

  return (
    <motion.span
      animate={{ opacity: 1 }}
      className="mist-nav-label pointer-events-none relative z-[1] min-w-0 flex-1 truncate text-left select-none"
      initial={shouldReduceMotion ? false : { opacity: 0 }}
      transition={shouldReduceMotion ? { duration: 0 } : { duration: 0.16, ease: railEase }}
    >
      {label}
    </motion.span>
  )
}

interface NavigationRailProps {
  pageKind: WeiboPageDescriptor['kind']
  viewingProfileUserId?: string | null
  rewriteEnabled: boolean
  theme: AppTheme
  onRewriteEnabledChange: (enabled: boolean) => void
  onThemeChange: (theme: AppTheme) => void
  onSettingsOpen: () => void
  onComposeOpen: () => void
  onColumnPickerOpen?: () => void
  onHomeTabChange?: (tab: HomeTab) => void
  onFollowGroupChange?: (gid: string | null) => void
  onPrimaryNavigate?: () => void
  onSidebarCollapsedChange: (collapsed: boolean) => void
}

export function NavigationRail({
  pageKind,
  viewingProfileUserId,
  rewriteEnabled,
  theme,
  onRewriteEnabledChange,
  onThemeChange,
  onSettingsOpen,
  onComposeOpen,
  onHomeTabChange,
  onFollowGroupChange,
  onPrimaryNavigate,
  onSidebarCollapsedChange,
}: NavigationRailProps) {
  const {
    homeTab,
    homeGroupId,
    homeGroupOrder,
    homeHiddenGroups,
    showExplore,
    showFavorites,
    showHistory: showHistorySetting,
    showNotifications,
    showDMs,
    showProfile,
    showCompose,
    sidebarCollapsed,
  } = useAppSettings(
    useShallow((state) => ({
      homeTab: state.home.homeTab,
      homeGroupId: state.home.homeGroupId,
      homeGroupOrder: state.home.homeGroupOrder,
      homeHiddenGroups: state.home.homeHiddenGroups,
      showExplore: state.navigation.showExplore,
      showFavorites: state.navigation.showFavorites,
      showHistory: state.navigation.showHistory,
      showNotifications: state.navigation.showNotifications,
      showDMs: state.navigation.showDMs,
      showProfile: state.navigation.showProfile,
      showCompose: state.navigation.showCompose,
      sidebarCollapsed: state.navigation.sidebarCollapsed,
    })),
  )
  const currentUserUid = useMemo(() => getCurrentUserUid(), [])
  const isXl = useMediaQuery('(min-width: 1280px)')
  const isCollapsed = !isXl || sidebarCollapsed
  const shouldReduceMotion = useReducedMotion()
  const [groupDialogOpen, setGroupDialogOpen] = useState(false)
  const hasHomeGroups = Boolean(onHomeTabChange && onFollowGroupChange)
  const groupsQuery = useQuery({ ...followGroupsQueryOptions, enabled: hasHomeGroups })
  const customGroups = useMemo(() => groupsQuery.data?.groups ?? [], [groupsQuery.data?.groups])
  const leftGroupTabs = useMemo(
    () => resolveHomeGroupTabs(customGroups, homeGroupOrder, homeHiddenGroups),
    [customGroups, homeGroupOrder, homeHiddenGroups],
  )
  const activeGroupKey =
    pageKind === 'home'
      ? activeHomeTabKey(
          homeTab,
          homeTab === 'following' &&
            homeGroupId &&
            customGroups.some((group) => group.gid === homeGroupId)
            ? homeGroupId
            : null,
        )
      : null

  const profileHref = useMemo(
    () => (currentUserUid ? `/u/${currentUserUid}` : null),
    [currentUserUid],
  )
  const favoritesHref = useMemo(
    () => (currentUserUid ? `/u/page/fav/${currentUserUid}` : null),
    [currentUserUid],
  )
  const isOwnProfileActive =
    pageKind === 'profile' &&
    Boolean(currentUserUid) &&
    Boolean(viewingProfileUserId) &&
    currentUserUid === viewingProfileUserId
  const isSavedItemsActive = pageKind === 'favorites' || pageKind === 'liked'

  const shouldPollUnread = showNotifications || showDMs
  const { data: unreadCounts } = useQuery({
    ...unreadNotificationsQueryOptions,
    enabled: shouldPollUnread,
  })
  const showNotificationBadge = unreadCounts ? hasNotificationBadge(unreadCounts) : false
  const showDmBadge = unreadCounts ? hasDmBadge(unreadCounts) : false
  const unreadTotal =
    showNotificationBadge || showDmBadge
      ? Math.max(0, unreadCounts?.mentions ?? 0) +
        Math.max(0, unreadCounts?.comments ?? 0) +
        Math.max(0, unreadCounts?.likes ?? 0) +
        Math.max(0, unreadCounts?.dm ?? 0)
      : 0

  const groupTabIcon = (key: string) => {
    switch (key) {
      case 'tab:for-you':
        return Sparkles
      case 'tab:following':
        return UsersRound
      case 'tab:special-follow':
        return Star
      case 'tab:friend-circle':
        return HeartHandshake
      default:
        return FolderHeart
    }
  }

  return (
    <TooltipProvider>
      <motion.aside
        initial={false}
        animate={isXl && !shouldReduceMotion ? { width: isCollapsed ? 56 : 204 } : undefined}
        transition={{ duration: 0.24, ease: railEase }}
        className={cn(
          'mist-nav-rail scrollbar-none flex h-full min-h-0 flex-col overflow-hidden bg-card/70 py-3 backdrop-blur-2xl backdrop-saturate-150 md:py-4 xl:py-5',
          isCollapsed && 'items-center',
          isXl ? 'px-3' : isCollapsed ? 'w-10 px-1 md:w-14' : 'w-[204px] px-3',
        )}
        style={isXl ? { width: isCollapsed ? 56 : 204 } : undefined}
      >
        <div className="mb-4 flex shrink-0 justify-start">
          <Link
            to="/"
            aria-label="返回主页"
            className={cn(
              'mist-brand-lockup focus-visible:ring-ring/50 rounded-2xl transition-opacity duration-150 ease-out hover:opacity-90 focus-visible:ring-3 focus-visible:outline-none',
              isCollapsed ? 'p-1' : 'flex items-center gap-2.5 px-1.5 py-1',
            )}
            onClick={onPrimaryNavigate}
          >
            <MistMark className="size-9" />
            {!isCollapsed ? (
              <span className="flex min-w-0 flex-col leading-none">
                <span className="text-[18px] font-semibold tracking-[-0.02em]">Mist</span>
                <span className="text-muted-foreground mt-1 text-[10px] tracking-[0.16em]">
                  雾微博
                </span>
              </span>
            ) : null}
          </Link>
        </div>

        <nav
          aria-label="主导航"
          className={cn(
            'flex min-h-0 flex-1 flex-col overflow-hidden',
            isCollapsed && 'w-full items-center',
          )}
        >
          <div className={cn('flex shrink-0 flex-col gap-1', isCollapsed && 'items-center')}>
            <NavButton
              label="主页"
              ariaLabel="主页"
              showLabel={!isCollapsed}
              isActive={!isOwnProfileActive && pageKind === 'home'}
              to={
                homeGroupId
                  ? `/mygroups?gid=${homeGroupId}`
                  : homeTab === 'for-you'
                    ? '/'
                    : '/mygroups'
              }
              onClick={onPrimaryNavigate}
            >
              <HomeIcon aria-hidden="true" data-icon={isCollapsed ? undefined : 'inline-start'} />
            </NavButton>

            {showExplore && (
              <NavButton
                label="探索"
                ariaLabel="探索"
                showLabel={!isCollapsed}
                isActive={pageKind === 'explore'}
                to="/hot/weibo/102803"
                onClick={onPrimaryNavigate}
              >
                <CompassIcon
                  aria-hidden="true"
                  data-icon={isCollapsed ? undefined : 'inline-start'}
                />
              </NavButton>
            )}

            {showFavorites && (
              <NavButton
                label="收藏"
                ariaLabel={favoritesHref ? '收藏' : '收藏，登录后可用'}
                showLabel={!isCollapsed}
                isActive={isSavedItemsActive}
                to={favoritesHref ?? undefined}
                disabled={!favoritesHref}
                onClick={onPrimaryNavigate}
              >
                <BookmarkIcon
                  aria-hidden="true"
                  data-icon={isCollapsed ? undefined : 'inline-start'}
                />
              </NavButton>
            )}

            {showHistorySetting && (
              <NavButton
                label="历史"
                ariaLabel="历史"
                showLabel={!isCollapsed}
                isActive={pageKind === 'history'}
                to="/history"
                onClick={onPrimaryNavigate}
              >
                <HistoryIcon
                  aria-hidden="true"
                  data-icon={isCollapsed ? undefined : 'inline-start'}
                />
              </NavButton>
            )}

            {(showNotifications || showDMs) && (
              <NavButton
                label="通知"
                ariaLabel="通知"
                showLabel={!isCollapsed}
                isActive={pageKind === 'notifications'}
                unreadCount={unreadTotal}
                to="/chat/inbox"
                onClick={onPrimaryNavigate}
              >
                <BellIcon aria-hidden="true" data-icon={isCollapsed ? undefined : 'inline-start'} />
              </NavButton>
            )}

            {showProfile && (
              <NavButton
                label="我的"
                ariaLabel={profileHref ? '我的' : '我的，登录后可用'}
                showLabel={!isCollapsed}
                isActive={isOwnProfileActive}
                to={profileHref ?? undefined}
                disabled={!profileHref}
                onClick={onPrimaryNavigate}
              >
                <UserIcon aria-hidden="true" data-icon={isCollapsed ? undefined : 'inline-start'} />
              </NavButton>
            )}

            {showCompose && (
              <div className="mt-2 w-full">
                <NavButton
                  label="发微博"
                  ariaLabel="发微博"
                  showLabel={!isCollapsed}
                  onClick={onComposeOpen}
                  variant="default"
                  pressable
                >
                  <Pencil aria-hidden="true" data-icon={isCollapsed ? undefined : 'inline-start'} />
                </NavButton>
              </div>
            )}
          </div>

          {hasHomeGroups ? (
            <section
              aria-label="首页时间线分组"
              className={cn(
                'border-border/55 mt-4 flex min-h-0 flex-1 flex-col border-t pt-3',
                isCollapsed && 'w-full',
              )}
            >
              {!isCollapsed ? (
                <div className="mb-1.5 flex h-6 items-center justify-between pr-0.5 pl-3">
                  <span className="text-muted-foreground text-[10px] font-semibold tracking-[0.14em]">
                    时间线
                  </span>
                  <button
                    type="button"
                    aria-label="自定义分组"
                    title="自定义分组"
                    className="mist-group-edit text-muted-foreground hover:text-foreground hover:bg-muted focus-visible:ring-ring/60 inline-flex size-6 items-center justify-center rounded-full transition-colors focus-visible:ring-2 focus-visible:outline-none"
                    onClick={() => setGroupDialogOpen(true)}
                  >
                    <SlidersHorizontal aria-hidden="true" className="size-3.5" />
                  </button>
                </div>
              ) : null}
              <div
                role="tablist"
                aria-label="首页时间线分组"
                aria-orientation="vertical"
                className="flex min-h-0 flex-1 scrollbar-none flex-col gap-0.5 overflow-y-auto overscroll-contain pr-0.5"
              >
                {leftGroupTabs.map((group) => {
                  const isActive = activeGroupKey === group.key
                  const Icon = groupTabIcon(group.key)
                  return (
                    <button
                      key={group.key}
                      type="button"
                      role="tab"
                      aria-selected={isActive}
                      aria-label={group.label}
                      title={group.label}
                      data-home-group={group.key}
                      onClick={() => {
                        if (group.kind === 'custom' && group.gid) {
                          onFollowGroupChange?.(group.gid)
                        } else if (group.tab) {
                          onHomeTabChange?.(group.tab)
                        }
                        onPrimaryNavigate?.()
                      }}
                      className={cn(
                        'mist-rail-group-tab relative isolate flex h-9 w-full items-center gap-2.5 rounded-full px-3 text-left text-[13.5px] font-medium transition-colors duration-150 focus-visible:ring-2 focus-visible:ring-ring/60 focus-visible:outline-none',
                        isCollapsed && 'justify-center px-0',
                        isActive
                          ? 'text-foreground font-semibold'
                          : 'text-muted-foreground hover:text-foreground hover:bg-muted/45',
                      )}
                    >
                      {isActive ? (
                        <motion.span
                          aria-hidden="true"
                          layoutId="mist-rail-group-active"
                          className="mist-nav-active-pill mist-rail-group-pill absolute inset-0 z-0 rounded-full"
                          transition={
                            shouldReduceMotion
                              ? { duration: 0 }
                              : { type: 'spring', stiffness: 420, damping: 34, mass: 0.72 }
                          }
                        />
                      ) : null}
                      <Icon
                        aria-hidden="true"
                        className={cn(
                          'relative z-[1] size-[15px] shrink-0 transition-colors',
                          isActive ? 'text-[color:var(--mist-accent)] opacity-100' : 'opacity-75',
                        )}
                      />
                      <span
                        className={cn('relative z-[1] min-w-0 truncate', isCollapsed && 'sr-only')}
                      >
                        {group.label}
                      </span>
                    </button>
                  )
                })}
              </div>
            </section>
          ) : null}

          <div
            role="group"
            aria-label="界面控制"
            className={cn(
              'relative z-10 mt-auto shrink-0 pt-3',
              isCollapsed && 'flex w-full justify-center',
            )}
          >
            <div
              className={cn(
                'mist-rail-divider border-border/60 flex flex-col gap-1 border-t pt-3',
                isCollapsed && 'items-center',
              )}
            >
              <RailControl
                label="设置"
                isCollapsed={isCollapsed}
                icon={<CogIcon aria-hidden="true" className="size-4" />}
                tooltip="设置"
                onClick={onSettingsOpen}
              />

              <RailControl
                label={rewriteEnabled ? '返回原模式' : '切换 Mist 重写'}
                aria-label="切换 Mist 重写"
                isCollapsed={isCollapsed}
                icon={
                  rewriteEnabled ? (
                    <ZapOffIcon aria-hidden="true" className="size-4" />
                  ) : (
                    <Zap aria-hidden="true" className="size-4" />
                  )
                }
                tooltip={rewriteEnabled ? '返回原模式' : '切换 Mist 重写'}
                aria-pressed={rewriteEnabled}
                onClick={() => onRewriteEnabledChange(!rewriteEnabled)}
              />

              <ThemeModeToggle value={theme} onChange={onThemeChange} rail={{ isCollapsed }} />

              {isXl ? (
                <RailControl
                  label={sidebarCollapsed ? '展开' : '收起'}
                  isCollapsed={isCollapsed}
                  tooltip={sidebarCollapsed ? '展开边栏' : '收起边栏'}
                  icon={
                    sidebarCollapsed ? (
                      <ChevronsRightIcon aria-hidden="true" className="size-4" />
                    ) : (
                      <ChevronsLeftIcon aria-hidden="true" className="size-4" />
                    )
                  }
                  onClick={() => onSidebarCollapsedChange(!sidebarCollapsed)}
                />
              ) : null}
            </div>
          </div>
        </nav>
      </motion.aside>
      <HomeGroupDialog
        open={groupDialogOpen}
        onOpenChange={setGroupDialogOpen}
        customGroups={customGroups}
      />
    </TooltipProvider>
  )
}
