import { Menu } from '@base-ui/react/menu'
import { AdventureIcon, Button, ChevronDownIcon } from '@dfragon/ui'
import { Link, useLocation, useRouterState } from '@tanstack/react-router'
import { useState } from 'react'
import { accountErrorMessage, useAccountSession } from '#entities/account'
import { DiscordLogin, ProfileAvatar, profileName } from '#features/discord-login'
import { confirmPageExit } from '#shared/lib/confirmPageExit'
import { SitePathTrail } from './SitePathTrail'

const ADVENTURE_PATH = /^\/adventures(?:\/|$)/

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
  const [failure, setFailure] = useState<string | null>(null)
  const [pending, setPending] = useState(false)
  if (account === null) {
    return null
  }
  const currentAccount = account

  async function logout(): Promise<void> {
    if (!confirmPageExit()) {
      return
    }
    setFailure(null)
    setPending(true)
    try {
      await signOut(currentAccount.id)
    } catch (error) {
      setFailure(accountErrorMessage(error))
    } finally {
      setPending(false)
    }
  }

  return (
    <span className="relative inline-flex items-center">
      <Menu.Root>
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
                onClick={logout}
                className="account-menu-item account-menu-logout focus-ring-inset"
              >
                로그아웃
              </Menu.Item>
              {failure !== null && (
                <span role="alert" className="p-2 text-xs text-fg-danger">
                  {failure}
                </span>
              )}
            </Menu.Popup>
          </Menu.Positioner>
        </Menu.Portal>
      </Menu.Root>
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

export function SiteAccountBar(): React.JSX.Element {
  const { pathname } = useLocation()
  const { account } = useAccountSession()
  const title = useRouterState({
    select: ({ matches }) =>
      matches.flatMap(({ meta }) => meta ?? []).findLast((meta) => meta?.title)?.title
  })
  const titleSuffix = ' - DFragon'
  const page = title?.endsWith(titleSuffix) ? title.slice(0, -titleSuffix.length) : title
  const segments = pathSegments(pathname, page, account !== null)

  return (
    <header className="site-panel site-account-bar" aria-label="화면 경로 및 계정">
      <SitePathTrail segments={segments} />
      <SiteAccount />
    </header>
  )
}
