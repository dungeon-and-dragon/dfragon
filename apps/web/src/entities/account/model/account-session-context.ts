import { createContext, use } from 'react'
import type { Account } from '#entities/account/api/account'

export type Session =
  | { status: 'loading' | 'error'; account: null }
  | { status: 'ready'; account: Account | null }

type SessionContext = Session & {
  refresh: () => void
  handleError: (error: unknown) => void
  signOut: (accountId: string, remove?: boolean) => Promise<void>
}

export const INITIAL_SESSION: Session = { status: 'loading', account: null }
export const AccountContext = createContext<SessionContext | null>(null)
export const ACCOUNT_CHANNEL = 'dfragon-account'

export function notifyAccountChange(): void {
  const channel = new BroadcastChannel(ACCOUNT_CHANNEL)
  channel.postMessage(null)
  channel.close()
}

export function useAccountSession(): SessionContext {
  const session = use(AccountContext)
  if (session === null) {
    return { ...INITIAL_SESSION, refresh() {}, handleError() {}, async signOut() {} }
  }

  return session
}
