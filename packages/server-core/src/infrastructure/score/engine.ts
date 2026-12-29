import { Worker } from 'node:worker_threads'
import { z } from 'zod'
import {
  type MainStatInput,
  type MainStatResult,
  type ScoreCalculator,
  type ScoreEngineInput,
  ScoreEngineOverloadedError,
  type ScoreEngineResult,
  type ScoreOutcome
} from '#domain/score/index.js'
import type {
  MainStatWorkerRequest,
  ScoreWorkerData,
  ScoreWorkerJob,
  ScoreWorkerMessage,
  ScoreWorkerRequest
} from './worker-protocol.js'

export type ScoreEngineDiagnostic = 'SCORE_ENGINE_UNAVAILABLE' | 'SCORE_ENGINE_FAILED'

const DEFAULT_MAX_PENDING_REQUESTS = 64

const nonblank = z.string().refine((value) => value.trim().length > 0)
const nullableNumber = z.number().nullable()
const skippedSchema = z.object({ kind: nonblank, message: nonblank }).nullable()
const mainStatSchema = z.enum(['힘', '지능', '체력', '정신력'])
const mainStatResultSchema = z.union([
  z.strictObject({ mainStat: mainStatSchema }),
  z.strictObject({ needs: z.enum(['status', 'full']) })
]) satisfies z.ZodType<MainStatResult>
const explanation = z.object({
  factors: z.array(z.record(z.string(), z.unknown())).nonempty(),
  steps: z.array(z.record(z.string(), z.unknown())).nonempty()
})
const optionalExplanation = z
  .unknown()
  .transform((input) => {
    const parsed = explanation.safeParse(input)

    if (parsed.success) {
      return parsed.data
    }

    return undefined
  })
  .optional()

function hasOneOutcome(outcome: ScoreOutcome): boolean {
  return (outcome.score === null) !== (outcome.skipped === null)
}

function hasConsistentApproximation(outcome: ScoreOutcome): boolean {
  if (outcome.approximate_score === null && outcome.approximate_source === null) {
    return outcome.warning === null || outcome.score !== null
  }

  return (
    outcome.approximate_score !== null &&
    outcome.approximate_source !== null &&
    outcome.warning !== null &&
    outcome.score === null
  )
}

const simulationSchema = z
  .object({
    score: z.int().nullable(),
    solo_score: z.int().optional(),
    skipped: skippedSchema,
    approximate_score: z.int().nullable(),
    approximate_source: nonblank.nullable(),
    warning: nonblank.nullable(),
    explanation: optionalExplanation,
    display: z.object({ buff30: nullableNumber, buff50: nullableNumber })
  })
  .refine(hasOneOutcome)
  .refine(hasConsistentApproximation)

const dealerBreakdown = z.object({
  S: z.number().nonnegative(),
  A: z.number().positive(),
  E: z.int().nonnegative()
})

const resultSchema = z
  .object({
    calculator: z.enum(['equipment', 'buff']),
    breakdown: z.unknown().optional(),
    score: z.int().nullable(),
    solo_score: z.int().optional(),
    skipped: skippedSchema,
    // rev14 이전 엔진은 근사값 칸을 보내지 않으므로 빠진 칸은 null로 받는다.
    approximate_score: z.int().nullable().default(null),
    approximate_source: nonblank.nullable().default(null),
    warning: nonblank.nullable().default(null),
    explanation: optionalExplanation,
    versions: z.object({ package: nonblank, rules_rev: nonblank, bundle_id: nonblank }),
    display: z.object({
      role: z.enum(['dealer', 'buffer']),
      switchingLevel: nullableNumber,
      buff30: nullableNumber,
      buff50: nullableNumber,
      mainStat: mainStatSchema.optional()
    }),
    simulation: simulationSchema.optional()
  })
  .refine(hasOneOutcome)
  .refine(hasConsistentApproximation)
  .transform(({ breakdown, ...result }) => {
    if (result.calculator !== 'equipment' || result.score === null) {
      return result
    }

    const parsed = dealerBreakdown.safeParse(breakdown)

    if (!parsed.success) {
      return result
    }

    const { S: mainStat, A: partyAttack, E: dungeonElement } = parsed.data

    return { ...result, dealerStats: { mainStat, partyAttack, dungeonElement } }
  }) satisfies z.ZodType<ScoreEngineResult>

export type ScoreWorker = {
  postMessage: (request: ScoreWorkerJob) => void
  on(event: 'message', listener: (message: ScoreWorkerMessage) => void): unknown
  on(event: 'error', listener: (error: Error) => void): unknown
  on(event: 'exit', listener: (exitCode: number) => void): unknown
  terminate: () => Promise<unknown>
}

export type ScoreEngineOptions = Readonly<{
  /** null이면 worker를 띄우지 않고 모든 점수를 null로 둔다. */
  path: string | null
  report: (code: ScoreEngineDiagnostic) => void
  /** 실행 중인 계산을 포함해 받아 둘 최대 계산 수다. */
  maxPendingRequests?: number
  spawn?: (data: ScoreWorkerData) => ScoreWorker
}>

type ScoreReply = Extract<ScoreWorkerMessage, { kind: 'result' }>
type ScoreRequest = Omit<ScoreWorkerRequest, 'id'> | Omit<MainStatWorkerRequest, 'id'>
type PendingRequest = {
  id: number
  message: ScoreWorkerJob
  resolve: (reply: ScoreReply | null) => void
  reject: (reason: unknown) => void
}
type RunningWorker = {
  worker: ScoreWorker
  active: PendingRequest | null
  queue: PendingRequest[]
}

function spawnScoreWorker(data: ScoreWorkerData): ScoreWorker {
  return new Worker(new URL('./worker.js', import.meta.url), { workerData: data })
}

function parseResult<T>(text: string, schema: z.ZodType<T>): T | null {
  let value: unknown
  try {
    value = JSON.parse(text)
  } catch {
    return null
  }
  const parsed = schema.safeParse(value)
  if (!parsed.success) {
    return null
  }

  return parsed.data
}

/**
 * 네이티브 엔진은 첫 계산 초기화를 OS thread마다 따로 하므로, 만들 때 worker 하나를 띄워 준비와 모든 계산을 그
 * worker에서 한다. worker가 끝나면 다시 띄우지 않고 이후 점수를 null로 둔다.
 */
export function createScoreEngine(options: ScoreEngineOptions) {
  const {
    path,
    report,
    maxPendingRequests = DEFAULT_MAX_PENDING_REQUESTS,
    spawn = spawnScoreWorker
  } = options
  if (!Number.isSafeInteger(maxPendingRequests) || maxPendingRequests < 1) {
    throw new RangeError('maxPendingRequests must be a positive safe integer')
  }

  let running: RunningWorker | null = null
  let nextRequestId = 0

  function stop(worker: ScoreWorker, code: ScoreEngineDiagnostic | null): Promise<unknown> {
    if (running?.worker !== worker) {
      return Promise.resolve()
    }
    const current = running
    running = null
    if (code !== null) {
      report(code)
    }

    const pending = [current.active, ...current.queue]
    current.active = null
    current.queue.length = 0
    for (const request of pending) {
      request?.resolve(null)
    }

    return worker.terminate()
  }

  function dispatch(current: RunningWorker): void {
    if (running !== current || current.active !== null) {
      return
    }

    const request = current.queue.shift()
    if (request === undefined) {
      return
    }

    current.active = request
    try {
      current.worker.postMessage(request.message)
    } catch {
      stop(current.worker, 'SCORE_ENGINE_FAILED').catch(() => undefined)
    }
  }

  function start(libraryPath: string): void {
    let worker: ScoreWorker
    try {
      worker = spawn({ path: libraryPath })
    } catch {
      report('SCORE_ENGINE_FAILED')

      return
    }
    running = { worker, active: null, queue: [] }
    const fail = (): void => {
      stop(worker, 'SCORE_ENGINE_FAILED').catch(() => undefined)
    }
    worker.on('message', (message) => {
      if (message.kind === 'unavailable') {
        stop(worker, 'SCORE_ENGINE_UNAVAILABLE').catch(() => undefined)

        return
      }

      const current = running
      if (current?.worker !== worker || current.active?.id !== message.id) {
        return
      }

      const completed = current.active
      current.active = null
      completed.resolve(message)
      dispatch(current)
    })
    worker.on('error', fail)
    worker.on('exit', fail)
  }

  function request(
    current: RunningWorker,
    message: ScoreRequest,
    signal: AbortSignal
  ): Promise<ScoreReply | null> {
    const pendingCount = current.queue.length + (current.active === null ? 0 : 1)
    if (pendingCount >= maxPendingRequests) {
      throw new ScoreEngineOverloadedError()
    }

    const id = nextRequestId
    nextRequestId += 1

    let resolvePromise!: (reply: ScoreReply | null) => void
    let rejectPromise!: (reason: unknown) => void
    const promise = new Promise<ScoreReply | null>((resolve, reject) => {
      resolvePromise = resolve
      rejectPromise = reject
    })
    let settled = false
    let pending: PendingRequest
    const resolve = (reply: ScoreReply | null): void => {
      if (settled) {
        return
      }

      settled = true
      signal.removeEventListener('abort', abort)
      resolvePromise(reply)
    }
    const reject = (reason: unknown): void => {
      if (settled) {
        return
      }

      settled = true
      signal.removeEventListener('abort', abort)
      rejectPromise(reason)
    }
    const abort = (): void => {
      const index = current.queue.indexOf(pending)
      if (index !== -1) {
        current.queue.splice(index, 1)
      }
      // 실행 중인 네이티브 호출 하나는 멈출 수 없으므로 응답까지 active 자리를 유지하고, 늦은 응답은 버린다.
      reject(signal.reason)
    }
    pending = { id, message: { id, ...message }, resolve, reject }
    signal.addEventListener('abort', abort, { once: true })
    current.queue.push(pending)
    dispatch(current)

    return promise
  }

  async function run<T>(
    message: ScoreRequest,
    signal: AbortSignal,
    parse: (text: string) => T | null
  ): Promise<T | null> {
    signal.throwIfAborted()
    if (running === null) {
      return null
    }
    const reply = await request(running, message, signal)
    if (reply === null) {
      return null
    }
    const result = reply.text !== null ? parse(reply.text) : null
    if (result === null) {
      report('SCORE_ENGINE_FAILED')
    }

    return result
  }

  if (path !== null) {
    start(path)
  }

  return {
    /** 엔진이 없거나 계산하지 못하면 null이다. 신호가 취소되면 그 이유로 거절한다. */
    calculate(
      input: ScoreEngineInput,
      calculator: ScoreCalculator,
      signal: AbortSignal
    ): Promise<ScoreEngineResult | null> {
      return run({ input, calculator }, signal, (text) => {
        const result = parseResult(text, resultSchema)
        if (result?.calculator !== calculator) {
          return null
        }

        return result
      })
    },
    mainStat(input: MainStatInput, signal: AbortSignal): Promise<MainStatResult | null> {
      return run({ input, calculator: 'main_stat' }, signal, (text) =>
        parseResult(text, mainStatResultSchema)
      )
    },
    /** 라이브러리를 열지 못했거나 worker가 멈추면 false가 되고, 그 뒤 계산은 모두 null이다. */
    isRunning(): boolean {
      return running !== null
    },
    async close() {
      if (running !== null) {
        await stop(running.worker, null)
      }
    }
  }
}

export type ScoreEngine = ReturnType<typeof createScoreEngine>
