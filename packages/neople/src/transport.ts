import ky, {
  SchemaValidationError,
  type SearchParamsOption,
  type StandardSchemaV1,
  type StandardSchemaV1InferOutput,
  isTimeoutError
} from 'ky'
import type { NeopleBudget } from './budget.js'
import type { NeopleRequestLogging } from './request-log.js'
import type { NeopleOperation } from './call-counter.js'
import {
  NeopleRequestFailure,
  classifyNeopleUpstreamFailure,
  isCharacterNotFound,
  isNeopleKeyRejected,
  neopleStatusFailureKind,
  toUpstreamResponse
} from './failure.js'

export type FetchTransport = (request: Request, init?: RequestInit) => Promise<Response>
export type ScheduleNeopleRequest = <Result>(
  request: (onFetch?: () => void, scheduledSignal?: AbortSignal) => Promise<Result>,
  signal?: AbortSignal
) => Promise<Result>

export const sendNeopleRequest: ScheduleNeopleRequest = (request) => request()

export function scheduledFetch(
  transport: FetchTransport | undefined,
  onFetch?: () => void
): FetchTransport {
  return (request, init) => {
    const fetch = transport ?? globalThis.fetch.bind(globalThis)

    try {
      return fetch(request, init)
    } finally {
      onFetch?.()
    }
  }
}

export interface NeopleMaintenanceGuard {
  refresh(): Promise<void> | undefined
  isBlocked(): boolean
  observeMaintenance(): void
}

export interface TransportDependencies extends Partial<NeopleRequestLogging> {
  maintenance?: NeopleMaintenanceGuard
  budget?: NeopleBudget
  fetch?: FetchTransport
  origin: string
  schedule?: ScheduleNeopleRequest
}

export interface RequestOptions {
  searchParams?: SearchParamsOption
  signal?: AbortSignal
}

export interface Transport {
  get<Schema extends StandardSchemaV1>(
    operation: NeopleOperation,
    path: string,
    schema: Schema,
    options?: RequestOptions
  ): Promise<StandardSchemaV1InferOutput<Schema>>
}

function readBody(
  rawBody: string,
  response: Response,
  maintenance?: NeopleMaintenanceGuard
): unknown {
  let body: unknown
  try {
    body = JSON.parse(rawBody)
  } catch (error) {
    throw new NeopleRequestFailure(neopleStatusFailureKind(response.status), {
      cause: error,
      invalidResponse: response.ok,
      upstream: { status: response.status, code: undefined }
    })
  }
  const failure = classifyNeopleUpstreamFailure(body, response.status, response.ok)
  if (failure) {
    const upstream = toUpstreamResponse(body, response.status)

    if (upstream.code === 'DNF980') {
      // 대기열이 다음 요청을 실행하기 전에 같은 프로세스의 호출을 막는다.
      maintenance?.observeMaintenance()
    }

    const characterNotFound = isCharacterNotFound(body)

    throw new NeopleRequestFailure(failure, {
      characterNotFound,
      upstream
    })
  }

  return body
}

function requestFailure(error: unknown): NeopleRequestFailure {
  if (error instanceof NeopleRequestFailure) {
    return error
  }

  // 검증 issue에 응답 값이 담길 수 있어 원인으로 넘기지 않는다.
  if (error instanceof SchemaValidationError) {
    return new NeopleRequestFailure('api', { invalidResponse: true })
  }

  if (isTimeoutError(error)) {
    return new NeopleRequestFailure('timeout')
  }

  return new NeopleRequestFailure('api', { cause: error })
}

export function createTransport(apiKey: string, deps: TransportDependencies): Transport {
  const { maintenance, recordCall, schedule = sendNeopleRequest } = deps

  function checkMaintenance() {
    if (maintenance?.isBlocked()) {
      throw new NeopleRequestFailure('unavailable', { blockedBy: 'maintenance' })
    }
  }

  const neople = ky.create({
    baseUrl: deps.origin,
    headers: { apikey: apiKey },
    redirect: 'error',
    retry: 0,
    throwHttpErrors: false
  })

  return {
    async get(operation, path, schema, options = {}) {
      const observation = deps.observe?.(operation)
      let sent = false

      try {
        const refresh = maintenance?.refresh()

        if (refresh) {
          await refresh
        }

        checkMaintenance()

        return await schedule((onFetch, scheduledSignal) => {
          let lease: Awaited<ReturnType<NeopleBudget['acquire']>> | undefined
          let errorStatus: number | undefined

          const send = scheduledFetch(deps.fetch, () => {
            lease?.dispatched()
            onFetch?.()
          })

          return neople
            .get(path, {
              ...options,
              signal: scheduledSignal ?? options.signal,
              fetch: async (request: Request, init?: RequestInit) => {
                if (deps.budget) {
                  lease = await deps.budget.acquire(request.signal, maintenance)
                  checkMaintenance()
                  request.signal.throwIfAborted()
                  await lease.confirm()
                } else {
                  const refresh = maintenance?.refresh()

                  if (refresh) {
                    await refresh
                  }
                }

                checkMaintenance()
                request.signal.throwIfAborted()
                recordCall?.(operation)
                observation?.start()
                sent = true

                // 본문 수신이 끊기면 ky가 parseJson을 호출하지 않는다.
                const response = await send(request, init)
                errorStatus = response.ok ? undefined : response.status

                if (errorStatus !== undefined) {
                  lease?.observe({ status: errorStatus })
                }

                return response
              },
              // ky의 .json()을 써야 본문을 읽는 동안에도 timeout이 적용된다.
              parseJson: (rawBody, { response }) => readBody(rawBody, response, maintenance)
            })
            .json(schema)
            .then(
              (result) => {
                observation?.succeed(result)

                return result
              },
              (error) => {
                const failure =
                  !sent && deps.budget && isTimeoutError(error)
                    ? new NeopleRequestFailure('unavailable', { blockedBy: 'queueTimeout' })
                    : requestFailure(error)

                if (sent) {
                  // 헤더의 HTTP 상태와 뒤늦게 읽은 본문 코드는 각각 별도 신호다.
                  if (failure.upstream?.code) {
                    lease?.observe({ code: failure.upstream.code })
                  }

                  observation?.fail(failure, options.signal?.aborted ?? false, errorStatus)

                  // 본문이 끊겨도 헤더로 이미 키를 중단했다면 worker가 요청 행을 보존해야 한다.
                  if (
                    lease &&
                    !failure.upstream &&
                    (errorStatus === 429 || isNeopleKeyRejected({ status: errorStatus }))
                  ) {
                    throw new NeopleRequestFailure(failure.kind, {
                      keyUnavailable: true,
                      cause: failure
                    })
                  }
                }

                throw failure
              }
            )
            .finally(() => lease?.release())
        }, options.signal)
      } catch (error) {
        const failure = requestFailure(error)

        if (!sent) {
          observation?.reject(failure, options.signal?.aborted ?? false)
        }

        throw failure
      }
    }
  }
}
