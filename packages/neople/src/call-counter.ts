const CALL_COUNT_INTERVAL_MS = 10_000
const CALL_COUNT_CODE = 'NEOPLE_API_CALLS'

export type NeopleOperation =
  | 'searchCharacters'
  | 'character'
  | 'characterBasic'
  | 'characterTimeline'
  | 'multiItems'
  | 'searchItems'
  | 'itemShop'
  | 'auction'
  | 'auctionSold'
  | 'skill'

export type RecordNeopleCall = (operation: NeopleOperation) => void

export function startNeopleCallCounter(writeLine: (line: string) => void) {
  let counts = new Map<NeopleOperation, number>()

  const flush = () => {
    const pending = counts
    counts = new Map()
    for (const [operation, count] of pending) {
      try {
        writeLine(JSON.stringify({ code: CALL_COUNT_CODE, operation, count }))
      } catch {
        // 호출량 로그를 쓰지 못해도 다른 집계와 요청은 계속 처리한다.
      }
    }
  }

  const timer = setInterval(flush, CALL_COUNT_INTERVAL_MS).unref()

  return {
    record(operation: NeopleOperation) {
      counts.set(operation, (counts.get(operation) ?? 0) + 1)
    },
    stop() {
      clearInterval(timer)
      flush()
    }
  }
}
