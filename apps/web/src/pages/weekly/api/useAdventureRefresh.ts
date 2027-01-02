import { useMutation, useQueries, useQueryClient } from '@tanstack/react-query'
import { useEffect, useRef, useState } from 'react'
import { z } from 'zod'
import { requestPublicAdventureRefresh } from '#entities/adventure-guild'
import { createAdventureRequest } from './adventure-access'
import type { Owner } from './owned-management'

const REFRESH_COOLDOWN_MS = 5 * 60_000
const REFRESH_POLL_MS = 3000
const REFRESH_CHECK_MS = 90_000
const refreshResponse = z.object({ accepted: z.literal(true) })
const refreshStatus = z.object({ pending: z.boolean() })

type Waiting = { phase: 'waiting'; acceptedAt: number; checkUntil: number }

type RefreshState =
  | { phase: 'idle' | 'submitting' | 'request-failed' }
  | { phase: 'done' | 'status-failed'; acceptedAt: number }
  | Waiting

type RefreshAccess =
  | (Owner & { onError: (error: unknown) => void })
  | { accountId?: never; adventureId: string }

export type RefreshTarget = RefreshAccess & {
  onComplete: (signal: AbortSignal) => Promise<number | void>
}

function stateKey({ accountId, adventureId }: RefreshAccess) {
  if (accountId === undefined) {
    return ['public-adventure-refresh', adventureId] as const
  }

  return ['adventure-refresh', accountId, adventureId] as const
}

function requestRefresh<Schema extends z.ZodType>(
  target: RefreshAccess,
  schema: Schema,
  options: { method?: 'post'; signal?: AbortSignal }
) {
  if (target.accountId === undefined) {
    return requestPublicAdventureRefresh(target.adventureId, schema, options)
  }

  return createAdventureRequest(target)('/refresh', schema, options)
}

export function useAdventureRefresh(
  targets: readonly RefreshTarget[],
  onRefreshComplete?: (characterCount: number) => void
) {
  const client = useQueryClient()
  const attempt = useRef<{ remaining: Set<string>; characterCount: number } | null>(null)
  const states = useQueries({
    queries: targets.map((target) => {
      const queryKey = stateKey(target)

      return {
        queryKey,
        initialData: { phase: 'idle' } as const,
        queryFn: (): RefreshState => ({ phase: 'idle' }),
        enabled: false,
        gcTime: Number.POSITIVE_INFINITY
      }
    })
  })

  function setProgress(target: RefreshTarget, state: RefreshState): void {
    client.setQueryData<RefreshState>(stateKey(target), state)
  }

  function watchRefresh(target: RefreshTarget, acceptedAt: number): void {
    const checkUntil = Date.now() + REFRESH_CHECK_MS
    setProgress(target, {
      phase: 'waiting',
      acceptedAt,
      checkUntil
    })
  }

  const { mutate } = useMutation({
    mutationFn: async (target: RefreshTarget) => {
      await requestRefresh(target, refreshResponse, { method: 'post' })
    },
    onSuccess: (_, target) => watchRefresh(target, Date.now()),
    onError: (_, target) => setProgress(target, { phase: 'request-failed' })
  })

  async function checkStatus(
    target: RefreshTarget,
    { acceptedAt, checkUntil }: Waiting,
    signal: AbortSignal
  ) {
    if (deadlinePassed(checkUntil)) {
      setProgress(target, { phase: 'status-failed', acceptedAt })

      return null
    }

    try {
      const status = await requestRefresh(target, refreshStatus, { signal })

      if (!status.pending) {
        signal.throwIfAborted()
        const characterCount = await target.onComplete(signal)
        signal.throwIfAborted()
        setProgress(target, { phase: 'done', acceptedAt })
        recordCompletion(target.adventureId, characterCount)
      }

      return status
    } catch (error) {
      signal.throwIfAborted()
      setProgress(target, { phase: 'status-failed', acceptedAt })

      throw error
    }
  }

  useQueries({
    queries: targets.flatMap((target, index) => {
      const progress = states[index]?.data

      if (progress?.phase !== 'waiting') {
        return []
      }

      const queryKey = [...stateKey(target), 'status', progress.checkUntil]

      return [
        {
          queryKey,
          staleTime: 0,
          retry: false,
          refetchInterval: REFRESH_POLL_MS,
          queryFn: ({ signal }: { signal: AbortSignal }) => checkStatus(target, progress, signal)
        }
      ]
    })
  })

  const statusFailed = states.some(({ data }) => data?.phase === 'status-failed')
  const requestFailed = states.some(({ data }) => data?.phase === 'request-failed')

  function recordCompletion(adventureId: string, characterCount: number | void): void {
    const current = attempt.current
    if (
      current === null ||
      characterCount === undefined ||
      !current.remaining.delete(adventureId)
    ) {
      return
    }

    current.characterCount += characterCount
    if (current.remaining.size === 0) {
      attempt.current = null
      onRefreshComplete?.(current.characterCount)
    }
  }

  function refresh(): void {
    const retryOnly = statusFailed || requestFailed
    const started = new Set<string>()

    for (const target of targets) {
      const current = client.getQueryData<RefreshState>(stateKey(target))

      if (current?.phase === 'waiting' || current?.phase === 'submitting') {
        continue
      }

      if (current?.phase === 'status-failed') {
        started.add(target.adventureId)
        watchRefresh(target, current.acceptedAt)
        continue
      }

      if (retryOnly && current?.phase !== 'request-failed') {
        continue
      }

      if (current?.phase === 'done' && !deadlinePassed(current.acceptedAt + REFRESH_COOLDOWN_MS)) {
        continue
      }

      started.add(target.adventureId)
      setProgress(target, { phase: 'submitting' })
      mutate(target)
    }

    if (onRefreshComplete !== undefined && started.size > 0) {
      attempt.current = { remaining: started, characterCount: 0 }
    }
  }

  const loading = states.some(
    ({ data }) => data?.phase === 'submitting' || data?.phase === 'waiting'
  )

  const completed = states.flatMap(({ data }) => (data?.phase === 'done' ? [data.acceptedAt] : []))
  const coolingDown = useCoolingDown(
    completed.length > 0 && completed.length === targets.length ? Math.min(...completed) : undefined
  )

  const disabled = loading || coolingDown

  return { refresh, loading, disabled, statusFailed, requestFailed }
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
