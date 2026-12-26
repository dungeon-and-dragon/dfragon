import { useEffect, useEffectEvent, useState } from 'react'
import { accountErrorMessage } from '#entities/account/api/account-request'
import { type OwnedAdventure, readOwnedAdventures } from '#entities/account/api/owned-adventures'
import { useAccountSession } from './account-session-context'

type OwnedList =
  | { status: 'loading' }
  | { status: 'ready'; adventures: readonly OwnedAdventure[] }
  | { status: 'error'; message: string }

export function useOwnedAdventures(accountId: string): OwnedList {
  const [list, setList] = useState<OwnedList>({ status: 'loading' })
  const { handleError } = useAccountSession()
  const onError = useEffectEvent((error: unknown) => {
    handleError(error)
    setList({ status: 'error', message: accountErrorMessage(error) })
  })

  useEffect(() => {
    const controller = new AbortController()
    readOwnedAdventures(accountId, controller.signal).then(
      ({ adventures }) => {
        if (!controller.signal.aborted) {
          setList({ status: 'ready', adventures })
        }
      },
      (error) => {
        if (!controller.signal.aborted) {
          onError(error)
        }
      }
    )

    return () => controller.abort()
  }, [accountId])

  return list
}
