import { useMediaQuery } from '@reactuses/core'
import { useQuery } from '@tanstack/react-query'
import { cn } from 'cn'
import { ChevronsLeftIcon, ChevronsRightIcon, FolderHeart, Pencil, Zap } from 'lucide-react'
import { motion, useReducedMotion } from 'motion/react'
import { useMemo } from 'react'
import { Link, useLocation } from 'react-router'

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
import type { AppTheme, HomeTab, NavigationItemId } from '@/lib/app-settings'
import { useAppSettings, useShallow } from '@/lib/app-settings-store'
import { RailControl } from '@/lib/weibo/components/rail-control'
import { ThemeModeToggle } from '@/lib/weibo/components/theme-mode-toggle'
import { UnreadBadge } from '@/lib/weibo/components/unread-badge'
import {
  hasDmBadge,
  hasNotificationBadge,
  unreadNotificationsQueryOptions,
} from '@/lib/weibo/data/weibo-data'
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
  order,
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
  order?: number
}) {
  const shouldReduceMotion = useReducedMotion()
  const hasUnread = Number.isFinite(unreadCount) && unreadCount > 0
  const accessibleLabel = hasUnread ? `${ariaLabel}，有未读` : ariaLabel
  const size = showLabel ? 'default' : 'icon'
  const sharedClassName = cn(
    'mist-nav-item relative isolate h-11 gap-3 rounded-full',
    showLabel
      ? 'w-full justify-start px-3.5 text-[15px] font-medium'
      : '!size-11 shrink-0 justify-center !p-0',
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
      style={{ order }}
    >
      {content}
    </a>
  ) : to && !disabled ? (
    <Link
      to={to}
      replace
      {...linkProps}
      className={cn(buttonVariants({ variant: variant ?? 'ghost', size }), sharedClassName)}
      onClick={onClick}
      style={{ order }}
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
      style={{ order }}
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
  onPrimaryNavigate,
  onSidebarCollapsedChange,
}: NavigationRailProps) {
  const location = useLocation()
  const {
    homeTab,
    homeGroupId,
    showExplore,
    showFavorites,
    showHistory: showHistorySetting,
    showNotifications,
    showDMs,
    showProfile,
    showCompose,
    navigationItemOrder,
    sidebarCollapsed,
  } = useAppSettings(
    useShallow((state) => ({
      homeTab: state.home.homeTab,
      homeGroupId: state.home.homeGroupId,
      showExplore: state.navigation.showExplore,
      showFavorites: state.navigation.showFavorites,
      showHistory: state.navigation.showHistory,
      showNotifications: state.navigation.showNotifications,
      showDMs: state.navigation.showDMs,
      showProfile: state.navigation.showProfile,
      showCompose: state.navigation.showCompose,
      navigationItemOrder: state.navigation.navigationItemOrder,
      sidebarCollapsed: state.navigation.sidebarCollapsed,
    })),
  )
  const currentUserUid = useMemo(() => getCurrentUserUid(), [])
  const isXl = useMediaQuery('(min-width: 1280px)')
  const isCollapsed = !isXl || sidebarCollapsed
  const shouldReduceMotion = useReducedMotion()
  const isFollowGroupsPage =
    pageKind === 'home' &&
    location.pathname === '/mygroups' &&
    new URLSearchParams(location.search).get('view') === 'groups'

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

  const navOrder = (id: NavigationItemId) => navigationItemOrder.indexOf(id)

  return (
    <TooltipProvider>
      <motion.aside
        initial={false}
        animate={isXl && !shouldReduceMotion ? { width: isCollapsed ? 56 : 204 } : undefined}
        transition={{ duration: 0.24, ease: railEase }}
        className={cn(
          'mist-nav-rail scrollbar-none flex h-full min-h-0 flex-col overflow-hidden bg-card/70 py-3 backdrop-blur-2xl backdrop-saturate-150 md:py-4 xl:py-5',
          isCollapsed && 'items-center !px-0',
          isXl ? 'px-3' : isCollapsed ? 'w-14 px-0' : 'w-[204px] px-3',
        )}
        style={isXl ? { width: isCollapsed ? 56 : 204 } : undefined}
      >
        <div className="mb-4 flex shrink-0 justify-start">
          <Link
            to="/"
            replace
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
          <div
            className={cn(
              'scrollbar-none flex min-h-0 flex-1 flex-col gap-1 overflow-y-auto overscroll-contain',
              isCollapsed && 'w-full items-center',
            )}
            data-testid="primary-navigation-scroll"
          >
            <NavButton
              label="主页"
              ariaLabel="主页"
              showLabel={!isCollapsed}
              isActive={!isOwnProfileActive && !isFollowGroupsPage && pageKind === 'home'}
              to={
                homeGroupId
                  ? `/mygroups?gid=${homeGroupId}`
                  : homeTab === 'for-you'
                    ? '/'
                    : '/mygroups'
              }
              onClick={onPrimaryNavigate}
              order={navOrder('home')}
            >
              <HomeIcon aria-hidden="true" data-icon={isCollapsed ? undefined : 'inline-start'} />
            </NavButton>

            <NavButton
              label="分组"
              ariaLabel="分组"
              showLabel={!isCollapsed}
              isActive={isFollowGroupsPage}
              to="/mygroups?view=groups"
              onClick={onPrimaryNavigate}
              order={navOrder('groups')}
            >
              <FolderHeart
                aria-hidden="true"
                data-icon={isCollapsed ? undefined : 'inline-start'}
              />
            </NavButton>

            {showExplore && (
              <NavButton
                label="探索"
                ariaLabel="探索"
                showLabel={!isCollapsed}
                isActive={pageKind === 'explore'}
                to="/hot/weibo/102803"
                onClick={onPrimaryNavigate}
                order={navOrder('explore')}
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
                order={navOrder('favorites')}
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
                order={navOrder('history')}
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
                order={navOrder('notifications')}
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
                order={navOrder('profile')}
              >
                <UserIcon aria-hidden="true" data-icon={isCollapsed ? undefined : 'inline-start'} />
              </NavButton>
            )}

            {showCompose && (
              <div className="mt-2 w-full" style={{ order: navOrder('compose') }}>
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

          <div
            role="group"
            aria-label="界面控制"
            className={cn(
              'relative z-10 shrink-0 pt-3',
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
    </TooltipProvider>
  )
}
