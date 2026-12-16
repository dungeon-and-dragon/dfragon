import { useEffect, useState } from 'react'
import {
  type AdventureRecap,
  adventureRecapSchema,
  requestAdventureJson,
  requestSeasonBackfill
} from '#entities/adventure-guild'

type RecapState =
  | { status: 'loading' }
  | { status: 'progress' | 'empty' | 'ready'; recap: AdventureRecap }
  | { status: 'failed'; recap: AdventureRecap | undefined }

const BACKFILL_POLL_MS = 3000

export function useAdventureRecap(adventureName: string): {
  state: RecapState
  retry: () => void
} {
  const [state, setState] = useState<RecapState>({ status: 'loading' })
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    const controller = new AbortController()
    const { signal } = controller
    const started = new Set<number>()
    let recap: AdventureRecap | undefined
    let poll: ReturnType<typeof setTimeout> | undefined

    async function readRecap(): Promise<void> {
      try {
        recap = await requestAdventureJson(adventureName, '/recap', adventureRecapSchema, {
          signal
        })
        if (signal.aborted) {
          return
        }

        if (recap.characterCount === 0) {
          setState({ status: 'empty', recap })

          return
        }

        const incomplete = recap.seasons.filter(({ complete }) => !complete)
        if (incomplete.length === 0) {
          setState({ status: 'ready', recap })

          return
        }

        const idle = incomplete.filter(({ backfill }) => !backfill.running)
        if (idle.some(({ id }) => started.has(id))) {
          setState({ status: 'failed', recap })

          return
        }

        setState({ status: 'progress', recap })
        for (const { id } of incomplete) {
          started.add(id)
        }
        const results = await Promise.allSettled(
          idle.map(({ id }) => requestSeasonBackfill(adventureName, id, signal))
        )
        if (signal.aborted) {
          return
        }

        if (results.some(({ status }) => status === 'rejected')) {
          setState({ status: 'failed', recap })

          return
        }

        poll = setTimeout(readRecap, BACKFILL_POLL_MS)
      } catch {
        if (!signal.aborted) {
          setState({ status: 'failed', recap })
        }
      }
    }

    readRecap()

    return () => {
      clearTimeout(poll)
      controller.abort()
    }
  }, [adventureName, attempt])

  function retry(): void {
    setState({ status: 'loading' })
    setAttempt((current) => current + 1)
  }

  return { state, retry }
}
