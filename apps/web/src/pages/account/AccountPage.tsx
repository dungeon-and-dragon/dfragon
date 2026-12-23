import { Button, ConfirmPopover, PlusIcon, Popover, StatusChip } from '@dfragon/ui'
import { Link, useNavigate } from '@tanstack/react-router'
import { useState } from 'react'
import {
  type Account,
  accountErrorMessage,
  MAX_OWNED_ADVENTURES,
  useAccountSession,
  useOwnedAdventures
} from '#entities/account'
import { AccountGate, ProfileAvatar, profileName } from '#features/discord-login'
import { StateMessage } from '#shared/ui/StateMessage'

export function AccountPage(): React.JSX.Element {
  return <AccountGate>{(account) => <AccountSettings account={account} />}</AccountGate>
}

function AccountSettings({ account }: { account: Account }): React.JSX.Element {
  const list = useOwnedAdventures(account.id)
  const { signOut } = useAccountSession()
  const navigate = useNavigate()
  const [failure, setFailure] = useState<string | null>(null)
  const [pending, setPending] = useState(false)
  const count = list.status === 'ready' ? list.adventures.length : null

  async function logout(): Promise<void> {
    setPending(true)
    try {
      await signOut(account.id)
      await navigate({ to: '/adventures', replace: true })
    } catch (error) {
      setFailure(accountErrorMessage(error))
    } finally {
      setPending(false)
    }
  }

  async function withdraw(): Promise<void> {
    await signOut(account.id, true)
    await navigate({ to: '/adventures', replace: true })
  }

  return (
    <div className="site-panels">
      <section className="site-panel">
        <div className="section-title">
          <h1>계정 설정</h1>
        </div>
        <div className="flex flex-wrap items-center justify-between gap-4 p-4 md:p-3">
          <div className="flex min-w-0 items-center gap-3">
            <ProfileAvatar profile={account} large />
            <div className="flex min-w-0 flex-col gap-1">
              <div className="flex min-w-0 items-center gap-2">
                <span className="truncate font-semibold text-fg">{profileName(account)}</span>
                <StatusChip tone="success">Discord 연결됨</StatusChip>
              </div>
              <span className="text-xs text-fg-subtle">마지막 활동 기준 30일 유지</span>
            </div>
          </div>
          <Button size="sm" disabled={pending} onClick={logout}>
            로그아웃
          </Button>
        </div>
        {failure !== null && <StateMessage kind="error">{failure}</StateMessage>}
      </section>

      <section className="site-panel">
        <div className="section-title">
          <h2>연동한 모험단</h2>
          {count !== null && (
            <span className="section-title-count">
              {count} / {MAX_OWNED_ADVENTURES}
            </span>
          )}
          <div className="section-title-actions">
            <Link to="/account/adventure-verification" className="btn btn-secondary btn-sm">
              <PlusIcon aria-hidden="true" className="size-icon-sm" /> 모험단 연동
            </Link>
          </div>
        </div>
        {list.status === 'loading' && (
          <StateMessage kind="pending">연동한 모험단 확인 중</StateMessage>
        )}
        {list.status === 'error' && <StateMessage kind="error">{list.message}</StateMessage>}
        {list.status === 'ready' && list.adventures.length === 0 && (
          <StateMessage kind="empty">연동한 모험단이 없습니다.</StateMessage>
        )}
        {list.status === 'ready' && (
          <div className="divide-y divide-line">
            {list.adventures.map((adventure) => (
              <div
                key={adventure.adventureId}
                className="flex items-center justify-between gap-3 px-4 py-3 md:px-3"
              >
                <div className="flex min-w-0 items-center gap-2">
                  <span aria-hidden="true" className="size-2 shrink-0 rounded-full bg-signal" />
                  <span className="truncate font-semibold text-fg">
                    {adventure.alias ?? adventure.adventureName}
                  </span>
                  {adventure.alias !== null && (
                    <span className="truncate text-xs text-fg-subtle">
                      {adventure.adventureName}
                    </span>
                  )}
                </div>
                <Link
                  to="/adventures"
                  search={{ adventureId: adventure.adventureId }}
                  className="btn btn-ghost btn-sm"
                >
                  관리
                </Link>
              </div>
            ))}
          </div>
        )}
      </section>

      <section className="site-panel">
        <div className="section-title">
          <h2>회원 탈퇴</h2>
        </div>
        <div className="flex flex-wrap items-center justify-between gap-3 p-4 md:p-3">
          <span className="text-xs text-fg-muted">연동 권한, 개인 설정 삭제, 숨김 상태 유지</span>
          <ConfirmPopover
            title="회원 탈퇴하시겠습니까?"
            confirmLabel="회원 탈퇴"
            onConfirm={withdraw}
          >
            <Popover.Trigger render={<Button size="sm" variant="danger" disabled={pending} />}>
              회원 탈퇴
            </Popover.Trigger>
          </ConfirmPopover>
        </div>
      </section>
    </div>
  )
}
