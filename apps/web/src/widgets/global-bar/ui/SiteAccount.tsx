import { Menu } from '@base-ui/react/menu'
import { AdventureIcon, Button, ChevronDownIcon } from '@dfragon/ui'
import { Link, useLocation, useRouterState } from '@tanstack/react-router'
import { type ReactNode, useState } from 'react'
import { accountErrorMessage, useAccountSession } from '#entities/account'
import { DiscordLogin, ProfileAvatar, profileName } from '#features/discord-login'
import { confirmPageExit } from '#shared/lib/confirmPageExit'
import { SitePathTrail } from './SitePathTrail'

const ADVENTURE_PATH = /^\/adventures(?:\/|$)/

type LogoutSource = 'button' | 'menu'

export function SiteAccount({ compact = false }: { compact?: boolean }): React.JSX.Element | null {
  const { status, account } = useAccountSession()
  const pathname = useLocation({ select: (location) => location.pathname })

  if (status !== 'ready') {
    return null
  }

  if (account === null) {
    return <DiscordLogin compact />
  }

  return <AccountMenu key={account.id} compact={compact} pathname={pathname} />
}

function AccountMenu({
  compact,
  pathname
}: {
  compact: boolean
  pathname: string
}): React.JSX.Element | null {
  const { account, signOut } = useAccountSession()
  const [feedback, setFeedback] = useState<{
    source: LogoutSource
    message?: string
    pathname: string
  } | null>(null)
  const [pending, setPending] = useState(false)

  if (feedback !== null && feedback.pathname !== pathname) {
    setFeedback(null)
  }

  if (account === null) {
    return null
  }

  const currentAccount = account

  async function logout(source: LogoutSource): Promise<void> {
    if (pending || !confirmPageExit()) {
      return
    }

    setFeedback({ source, pathname })
    setPending(true)

    try {
      await signOut(currentAccount.id)
    } catch (error) {
      const message = accountErrorMessage(error)
      setFeedback((current) => {
        if (current === null) {
          return null
        }

        return { ...current, message }
      })
    } finally {
      setPending(false)
    }
  }

  function dismissLogoutError(): void {
    if (feedback?.source === 'button') {
      setFeedback(null)
    }
  }

  function onMenuOpenChange(open: boolean): void {
    if (open) {
      dismissLogoutError()
    }
  }

  function logoutFromMenu(): Promise<void> {
    return logout('menu')
  }

  function logoutFromButton(): Promise<void> {
    return logout('button')
  }

  return (
    <span className="relative inline-flex shrink-0 items-center gap-2">
      <Menu.Root onOpenChange={onMenuOpenChange}>
        <Menu.Trigger render={<Button size="sm" variant="ghost" aria-label="계정 메뉴" />}>
          <ProfileAvatar profile={account} />
          {!compact && (
            <span className="max-w-[18ch] truncate font-semibold">{profileName(account)}</span>
          )}
          <ChevronDownIcon aria-hidden="true" className="size-icon-sm text-fg-muted" />
        </Menu.Trigger>
        <Menu.Portal>
          <Menu.Positioner align="end" sideOffset={4} className="popover-positioner">
            <Menu.Popup aria-label="계정 메뉴" className="popover account-menu">
              <div className="flex min-w-0 items-center gap-2 border-b border-line p-2">
                <ProfileAvatar profile={account} />
                <span className="flex min-w-0 flex-col">
                  <span className="max-w-[18ch] truncate text-sm font-semibold text-fg">
                    {profileName(account)}
                  </span>
                  <span className="text-xs text-fg-subtle">Discord</span>
                </span>
              </div>
              <Menu.LinkItem
                render={<Link to="/adventures" />}
                aria-current={ADVENTURE_PATH.test(pathname) ? 'page' : undefined}
                className="account-menu-item focus-ring-inset"
              >
                <AdventureIcon aria-hidden="true" className="size-icon-sm text-fg-muted" />내 모험단
              </Menu.LinkItem>
              <Menu.LinkItem
                render={<Link to="/account" />}
                aria-current={
                  pathname === '/account' || pathname === '/account/' ? 'page' : undefined
                }
                className="account-menu-item focus-ring-inset"
              >
                계정 설정
              </Menu.LinkItem>
              <div className="my-1 border-t border-line" />
              <Menu.Item
                disabled={pending}
                closeOnClick={false}
                onClick={logoutFromMenu}
                className="account-menu-item account-menu-logout focus-ring-inset"
              >
                로그아웃
              </Menu.Item>
              {feedback?.source === 'menu' && feedback.message && (
                <span role="alert" className="p-2 text-xs text-fg-danger">
                  {feedback.message}
                </span>
              )}
            </Menu.Popup>
          </Menu.Positioner>
        </Menu.Portal>
      </Menu.Root>
      {!compact && (
        <Button
          type="button"
          size="sm"
          aria-disabled={pending || undefined}
          loading={pending}
          onBlur={dismissLogoutError}
          onClick={logoutFromButton}
        >
          로그아웃
        </Button>
      )}
      {feedback?.source === 'button' && feedback.message && (
        <span role="alert" className="site-logout-error popover text-xs text-fg-danger">
          {feedback.message}
        </span>
      )}
    </span>
  )
}

function pathSegments(
  pathname: string,
  page: string | undefined,
  signedIn: boolean
): readonly string[] {
  if (pathname === '/adventures' || pathname === '/adventures/') {
    const title = signedIn ? '내 모험단' : '모험단'

    return [title]
  }

  if (pathname === '/account/adventure-verification') {
    const title = page ?? '모험단 인증'

    return ['내 모험단', title]
  }

  if (pathname.startsWith('/account')) {
    const fallback = pathname === '/account/consent' ? '가입 약관' : '계정 설정'
    const title = page ?? fallback

    return ['계정', title]
  }

  if (page === undefined) {
    return []
  }

  return [page]
}

export function SiteAccountBar({
  children,
  pageLabel
}: {
  children?: ReactNode
  pageLabel?: string
}): React.JSX.Element {
  const { pathname } = useLocation()
  const { account } = useAccountSession()
  const title = useRouterState({
    select: ({ matches }) =>
      matches.flatMap(({ meta }) => meta ?? []).findLast((meta) => meta?.title)?.title
  })
  const titleSuffix = ' - DFragon'
  const page = title?.endsWith(titleSuffix) ? title.slice(0, -titleSuffix.length) : title
  const segments = pathSegments(pathname, page ?? pageLabel, account !== null)

  return (
    <header className="site-panel site-account-bar" aria-label="화면 경로 및 계정">
      {children}
      <div className="site-account-controls">
        <SitePathTrail segments={segments} />
        <SiteAccount />
      </div>
    </header>
  )
}
