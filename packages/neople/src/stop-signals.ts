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

interface Delivery {
  signal: NeopleStopSignal
  saved: boolean
  reported: boolean
  sending?: Promise<void>
}

const RETRY_MS = 1000

export function createStopSignals(
  report: (signal: NeopleStopSignal) => Promise<boolean>,
  journal?: NeopleSignalJournal
) {
  const pending = new Set<Delivery>()
  let retry: NodeJS.Timeout | undefined
  let closed = false

  function save(entry: Delivery) {
    if (!journal || entry.saved) {
      return
    }

    try {
      journal.save(entry.signal)
      entry.saved = true
    } catch {
      // 디스크가 복구되면 다음 DB 보고를 시도할 때 같은 신호를 저장한다.
    }
  }

  async function deliver(entry: Delivery) {
    if (!entry.reported) {
      save(entry)

      try {
        entry.reported = await report(entry.signal)
      } catch {
        // 커밋 응답을 잃어도 같은 ID로 보내면 DB에서 한 번만 적용한다.
        return
      }
    }

    if (!entry.reported) {
      return
    }

    try {
      journal?.remove(entry.signal)
      pending.delete(entry)
    } catch {
      // DB에 반영한 뒤에는 파일 정리만 재시도한다.
    }
  }

  function attempt(entry: Delivery) {
    entry.sending ??= deliver(entry).finally(() => {
      entry.sending = undefined

      if (!closed && pending.has(entry) && !retry) {
        retry = setTimeout(() => {
          retry = undefined
          flush()
        }, RETRY_MS).unref()
      }
    })

    return entry.sending
  }

  function priority(entry: Delivery) {
    if (entry.reported) {
      return 2
    }

    if (entry.signal.reason === 'keyRejected') {
      return 0
    }

    return 1
  }

  async function flush() {
    if (closed) {
      return
    }

    const entries = [...pending].sort((a, b) => priority(a) - priority(b))
    await Promise.all(entries.map(attempt))
  }

  for (const signal of journal?.read() ?? []) {
    pending.add({ signal, saved: true, reported: false })
  }

  if (pending.size > 0) {
    flush()
  }

  return {
    flush,
    blocked() {
      return closed || [...pending].some((entry) => !entry.reported)
    },
    async enqueue(reason: StopReason): Promise<{ readonly reported: boolean }> {
      const id = randomUUID()
      const entry = { signal: { id, reason }, saved: false, reported: false }
      pending.add(entry)
      await attempt(entry)

      return entry
    },
    async close() {
      closed = true
      clearTimeout(retry)
      await Promise.all([...pending].map((entry) => entry.sending))
    }
  }
}
