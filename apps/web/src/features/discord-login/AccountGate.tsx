import { Button } from '@dfragon/ui'
import { Fragment, type ReactNode } from 'react'
import { type Account, useAccountSession } from '#entities/account'
import { DiscordLogin } from './DiscordLogin'
import { StateMessage } from '#shared/ui/StateMessage'

export function AccountGate({
  children,
  guest
}: {
  children: (account: Account) => ReactNode
  guest?: ReactNode
}): ReactNode {
  const { status, account, refresh } = useAccountSession()

  if (status === 'loading') {
    return <StateMessage kind="pending">로그인 확인 중</StateMessage>
  }

  if (status === 'error') {
    return (
      <section className="site-panel flex flex-col items-center">
        <StateMessage kind="error">로그인 상태를 확인하지 못했습니다.</StateMessage>
        <div className="mb-4">
          <Button onClick={refresh}>다시 시도</Button>
        </div>
      </section>
    )
  }

  if (account === null) {
    if (guest !== undefined) {
      return guest
    }

    return (
      <section className="site-panel site-panel-fill flex flex-col items-center justify-center gap-3 p-4">
        <img src="/icons/dfragon-192.png" alt="" width={64} height={64} />
        <h1 className="screen-title text-center">로그인이 필요합니다.</h1>
        <DiscordLogin size="md" />
      </section>
    )
  }

  return <Fragment key={account.id}>{children(account)}</Fragment>
}
