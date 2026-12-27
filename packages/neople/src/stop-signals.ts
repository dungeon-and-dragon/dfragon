import { randomUUID } from 'node:crypto'

export type StopReason = 'keyRejected' | 'rateLimited'
export interface NeopleStopSignal {
  id: string
  reason: StopReason
}

export interface NeopleSignalJournal {
  read(): NeopleStopSignal[]
  save(signal: NeopleStopSignal): void
  remove(signal: NeopleStopSignal): void
}

const RETRY_MS = 1000

export function createStopSignals(
  report: (signal: NeopleStopSignal) => Promise<boolean>,
  journal?: NeopleSignalJournal
) {
  const pending = new Map<string, NeopleStopSignal>()
  let sending: Promise<void> | undefined
  let retry: NodeJS.Timeout | undefined
  let closed = false

  async function drain() {
    for (const [id, signal] of pending) {
      try {
        if (!(await report(signal))) {
          return
        }

        journal?.remove(signal)
        pending.delete(id)
      } catch {
        // 커밋 응답을 잃어도 같은 ID로 보내면 DB에서 한 번만 적용한다.
        return
      }
    }
  }

  function flush() {
    if (sending) {
      return sending
    }

    clearTimeout(retry)
    sending = drain().finally(() => {
      sending = undefined

      if (!closed && pending.size > 0) {
        retry = setTimeout(flush, RETRY_MS).unref()
      }
    })

    return sending
  }

  for (const signal of journal?.read() ?? []) {
    pending.set(signal.id, signal)
  }

  if (pending.size > 0) {
    flush()
  }

  return {
    flush,
    blocked() {
      return closed || pending.size > 0
    },
    enqueue(reason: StopReason) {
      const id = randomUUID()
      const signal = { id, reason }
      pending.set(id, signal)

      try {
        journal?.save(signal)
      } catch {
        // 로컬 저장소가 고장 나도 메모리에서 DB 전송을 계속 시도한다.
      }

      return flush()
    },
    async close() {
      closed = true
      clearTimeout(retry)
      await sending
    }
  }
}
