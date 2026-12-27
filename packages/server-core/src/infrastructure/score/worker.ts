import { isMainThread, parentPort, workerData } from 'node:worker_threads'
import { type NativeScore, openNativeScore } from './native.js'
import { SCORE_WARMUP_INPUT } from './warmup-input.js'
import type { ScoreWorkerData, ScoreWorkerJob, ScoreWorkerMessage } from './worker-protocol.js'

export type ScoreWorkerPort = {
  postMessage: (message: ScoreWorkerMessage) => void
  on(event: 'message', listener: (request: ScoreWorkerJob) => void): unknown
}

export function serveScoreRequests(port: ScoreWorkerPort, score: NativeScore | null): void {
  if (score === null) {
    port.postMessage({ kind: 'unavailable' })

    return
  }
  // 첫 계산 초기화는 thread마다 따로 들므로, 이후 요청을 계산할 이 thread에서 두 계산기를 먼저 한 번씩 부른다.
  // 그동안 dispatcher가 보낸 첫 요청 하나는 port에서 기다렸다가 아래 listener를 붙인 뒤 계산한다.
  score(SCORE_WARMUP_INPUT, 'equipment')
  score(SCORE_WARMUP_INPUT, 'buff')
  port.on('message', (request) => {
    const text =
      request.calculator === 'main_stat'
        ? score(request.input, 'main_stat')
        : score(request.input, request.calculator)
    port.postMessage({ kind: 'result', id: request.id, text })
  })
}

// 테스트가 main thread에서 serveScoreRequests를 import할 때는 시작하지 않는다.
if (!isMainThread && parentPort !== null) {
  const { path } = workerData as ScoreWorkerData
  serveScoreRequests(parentPort, openNativeScore({ path }))
}
