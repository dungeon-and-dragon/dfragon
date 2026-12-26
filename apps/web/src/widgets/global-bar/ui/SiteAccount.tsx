import { Menu } from '@base-ui/react/menu'
import { AdventureIcon, Button, ChevronDownIcon } from '@dfragon/ui'
import { Link, useLocation } from '@tanstack/react-router'
import { type ReactNode, useState } from 'react'
import { accountErrorMessage, useAccountSession } from '#entities/account'
import { DiscordLogin, ProfileAvatar, profileName } from '#features/discord-login'
import { confirmPageExit } from '#shared/lib/confirmPageExit'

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
  const [feedback, setFeedback] = useState<{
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

  async function logout(): Promise<void> {
    if (pending || !confirmPageExit()) {
      return
    }

    setFeedback({ pathname })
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

  return (
    <span className="inline-flex shrink-0 items-center">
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
              {feedback?.message && (
                <span role="alert" className="p-2 text-xs text-fg-danger">
                  {feedback.message}
                </span>
              )}
            </Menu.Popup>
          </Menu.Positioner>
        </Menu.Portal>
      </Menu.Root>
    </span>
  )
}

export function SiteAccountBar({ children }: { children?: ReactNode }): React.JSX.Element {
  return (
    <header className="site-panel site-account-bar" aria-label="사이트 상단 바">
      {children}
      <SiteAccount />
    </header>
  )
}
