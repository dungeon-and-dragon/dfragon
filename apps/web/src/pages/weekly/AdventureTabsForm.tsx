import { useMutation, useMutationState, useQuery, useQueryClient } from '@tanstack/react-query'
import { useEffect, useState } from 'react'
import { z } from 'zod'
import { Button, RefreshIcon } from '@dfragon/ui'
import { AdventureNameForm } from '#features/adventure-search'
import { useAdventureRequest } from './api/adventure-access'

const REFRESH_COOLDOWN_MS = 5 * 60_000
const REFRESH_POLL_MS = 3000
const REFRESH_CHECK_MS = 90_000
const refreshResponse = z.object({ accepted: z.literal(true) })
const refreshStatus = z.object({ pending: z.boolean() })

type RefreshState =
  | { phase: 'idle' | 'request-failed' }
  | { phase: 'done' | 'status-failed'; acceptedAt: number }
  | { phase: 'waiting'; acceptedAt: number; checkUntil: number }

export function AdventureTabsForm({
  adventureName,
  onAdventureOpen
}: {
  adventureName: string
  onAdventureOpen?: (adventureName: string) => void
}): React.JSX.Element {
  const requestAdventureJson = useAdventureRequest()
  const queryClient = useQueryClient()
  const stateKey = ['adventure', adventureName, 'refresh-state'] as const
  const { data: progress } = useQuery<RefreshState>({
    queryKey: stateKey,
    initialData: { phase: 'idle' },
    queryFn: () => ({ phase: 'idle' }),
    enabled: false,
    gcTime: Number.POSITIVE_INFINITY
  })
  const coolingDown = useCoolingDown('acceptedAt' in progress ? progress.acceptedAt : undefined)
  const mutationKey = ['adventure', adventureName, 'refresh'] as const
  const pending = { mutationKey, status: 'pending' } as const
  const submitting = useMutationState({ filters: pending }).length > 0
  const { mutate } = useMutation({
    mutationKey,
    mutationFn: async () => {
      await requestAdventureJson(adventureName, '/refresh', refreshResponse, { method: 'post' })

      return Date.now()
    },
    onSuccess: watchRefresh,
    onError: () => setRefreshState({ phase: 'request-failed' })
  })

  const watching = progress.phase === 'waiting'
  useQuery({
    queryKey: ['adventure', adventureName, 'refresh-status', watching ? progress.checkUntil : null],
    enabled: watching,
    staleTime: 0,
    retryOnMount: false,
    refetchInterval: REFRESH_POLL_MS,
    queryFn: async ({ signal }) => {
      if (progress.phase !== 'waiting') {
        return null
      }

      const { acceptedAt, checkUntil } = progress
      if (deadlinePassed(checkUntil)) {
        setRefreshState({ phase: 'status-failed', acceptedAt })

        return null
      }

      try {
        const status = await requestAdventureJson(adventureName, '/refresh', refreshStatus, {
          signal
        })
        if (!status.pending) {
          await queryClient.invalidateQueries({
            queryKey: ['adventure', adventureName],
            predicate: ({ queryKey }) =>
              queryKey[2] !== 'refresh-state' && queryKey[2] !== 'refresh-status'
          })
          signal.throwIfAborted()
          setRefreshState({ phase: 'done', acceptedAt })
        }

        return status
      } catch (error) {
        signal.throwIfAborted()
        setRefreshState({ phase: 'status-failed', acceptedAt })
        throw error
      }
    }
  })

  function setRefreshState(state: RefreshState): void {
    queryClient.setQueryData<RefreshState>(stateKey, () => state)
  }

  function watchRefresh(acceptedAt: number): void {
    setRefreshState({
      phase: 'waiting',
      acceptedAt,
      checkUntil: Date.now() + REFRESH_CHECK_MS
    })
  }

  function handleRefresh(): void {
    const current = queryClient.getQueryData<RefreshState>(stateKey)
    if (current?.phase === 'waiting' || queryClient.isMutating(pending)) {
      return
    }

    if (current?.phase === 'status-failed') {
      watchRefresh(current.acceptedAt)

      return
    }

    if (current?.phase === 'done' && !deadlinePassed(current.acceptedAt + REFRESH_COOLDOWN_MS)) {
      return
    }

    mutate()
  }

  const label = progress.phase === 'status-failed' ? '상태 다시 확인' : '갱신'
  const refreshLabel = progress.phase === 'request-failed' ? '갱신 다시 시도' : label

  if (onAdventureOpen === undefined) {
    return (
      <div className="px-3 py-1">
        <Button
          size="sm"
          loading={submitting || watching}
          disabled={submitting || watching || (progress.phase === 'done' && coolingDown)}
          onClick={handleRefresh}
        >
          <RefreshIcon aria-hidden="true" className="size-icon-sm" />
          {refreshLabel}
        </Button>
      </div>
    )
  }

  return (
    <AdventureNameForm
      initialName={adventureName}
      onAdventureOpen={onAdventureOpen}
      refreshing={submitting || watching}
      refreshLabel={refreshLabel}
      refreshDisabled={progress.phase === 'done' && coolingDown}
      onRefresh={handleRefresh}
      className="px-4 max-sm:w-full max-sm:border-t max-sm:border-line max-sm:py-2"
    />
  )
}

function deadlinePassed(deadline: number): boolean {
  return Date.now() >= deadline
}

function useCoolingDown(refreshedAt: number | undefined): boolean {
  const [cooledAt, setCooledAt] = useState<number>()

  useEffect(() => {
    if (refreshedAt === undefined) {
      return
    }

    const timer = window.setTimeout(
      () => setCooledAt(refreshedAt),
      refreshedAt + REFRESH_COOLDOWN_MS - Date.now()
    )

    return () => window.clearTimeout(timer)
  }, [refreshedAt])

  return refreshedAt !== undefined && cooledAt !== refreshedAt
}
