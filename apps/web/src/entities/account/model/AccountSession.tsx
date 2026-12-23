import { type ReactNode, useCallback, useEffect, useRef, useState } from 'react'
import { AccountRequestError } from '#entities/account/api/account-request'
import { deleteAccount, logoutAccount, readAccountSession } from '#entities/account/api/account'

import {
  ACCOUNT_CHANNEL,
  AccountContext,
  INITIAL_SESSION,
  type Session,
  notifyAccountChange
} from './account-session-context'

export function AccountSessionProvider({ children }: { children: ReactNode }): React.JSX.Element {
  const [session, setSession] = useState<Session>(INITIAL_SESSION)
  const request = useRef<AbortController | null>(null)

  const refresh = useCallback((): void => {
    request.current?.abort()
    const controller = new AbortController()
    request.current = controller
    readAccountSession(controller.signal).then(
      ({ account }) => {
        if (!controller.signal.aborted) {
          setSession({ status: 'ready', account })
        }
      },
      () => {
        if (!controller.signal.aborted) {
          setSession({ status: 'error', account: null })
        }
      }
    )
  }, [])

  const requireFreshSession = useCallback((): void => {
    setSession(INITIAL_SESSION)
    refresh()
  }, [refresh])

  function handleError(error: unknown): void {
    if (error instanceof AccountRequestError && error.status === 401) {
      requireFreshSession()
    }
  }

  async function signOut(accountId: string, remove = false): Promise<void> {
    try {
      await (remove ? deleteAccount(accountId) : logoutAccount(accountId))
    } catch (error) {
      handleError(error)
      throw error
    }

    requireFreshSession()
    notifyAccountChange()
  }

  useEffect(() => {
    function onVisibilityChange(): void {
      if (document.visibilityState === 'visible') {
        refresh()
      }
    }

    function onPageShow(event: PageTransitionEvent): void {
      if (event.persisted) {
        requireFreshSession()
      }
    }

    refresh()
    const channel = new BroadcastChannel(ACCOUNT_CHANNEL)
    channel.addEventListener('message', requireFreshSession)
    document.addEventListener('visibilitychange', onVisibilityChange)
    window.addEventListener('pageshow', onPageShow)

    return () => {
      channel.close()
      document.removeEventListener('visibilitychange', onVisibilityChange)
      window.removeEventListener('pageshow', onPageShow)
      request.current?.abort()
    }
  }, [refresh, requireFreshSession])

  return (
    <AccountContext value={{ ...session, refresh, handleError, signOut }}>
      {children}
    </AccountContext>
  )
}
